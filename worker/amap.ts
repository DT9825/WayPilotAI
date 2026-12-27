import { skill } from "./vendor/amap.js";
import type { EventData, Place, XY, Leg } from "../domain/model";
import { compass, coord, leg, meters, assess } from "../domain/space";
import { record, check, type Env, Problem } from "./common";
type Params = Record<string, string>;
const options = (ms = 8500) => ({
  signal: AbortSignal.timeout(ms),
  redirect: "manual" as const,
});
const safe = (x: any) => (typeof x === "string" ? x.slice(0, 150) : "");
const clean = (x: string) => x.replace(/[ \-·—（）()【】]/g, "");
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export function dirConsistent(label: string, xy: XY, center?: XY) {
  if (!center) return true;
  if (meters(center, xy) < 65) return !/[东西南北]/.test(label);
  const dx = xy[0] - center[0],
    dy = xy[1] - center[1];
  if (/北/.test(label) && !/南北/.test(label) && dy < -0.0005) return false;
  if (/南/.test(label) && !/南北/.test(label) && dy > 0.0005) return false;
  if (
    /东/.test(label) &&
    !/东西|东南|东北|西南|西北/.test(label) &&
    dx < -0.0005
  )
    return false;
  if (
    /西/.test(label) &&
    !/东西|东南|东北|西南|西北/.test(label) &&
    dx > 0.0005
  )
    return false;
  return true;
}
export class Amap {
  private session?: string;
  private tools?: string[];
  private counter = 0;
  constructor(
    private e: EventData,
    private env: Env,
  ) {}
  private async rpc(method: string, params: unknown) {
    const res = await fetch(
      "https://mcp.amap.com/mcp?key=" +
        encodeURIComponent(this.env.AMAP_WEB_KEY),
      {
        ...options(),
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          ...(this.session ? { "Mcp-Session-Id": this.session } : {}),
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          method,
          params,
          ...(method.startsWith("notifications") ? {} : { id: ++this.counter }),
        }),
      },
    );
    check(res.ok, "MCP HTTP " + res.status);
    this.session = res.headers.get("mcp-session-id") || this.session;
    const text = await res.text();
    if (method.startsWith("notifications")) return;
    const payload = JSON.parse(
      text
        .split("\n")
        .find((l) => l.startsWith("data:"))
        ?.slice(5) || text,
    );
    check(!payload.error && !payload.result?.isError, "MCP 未返回可用结果");
    return payload.result;
  }
  private async mcp(name: string, args: Params) {
    const start = Date.now();
    try {
      if (!this.tools) {
        await this.rpc("initialize", {
          protocolVersion: "2025-03-26",
          clientInfo: { name: "WayPilot", version: "1.0" },
          capabilities: {},
        });
        if (this.session) await this.rpc("notifications/initialized", {});
        this.tools = (await this.rpc("tools/list", {})).tools.map(
          (t: any) => t.name,
        );
      }
      check(this.tools?.includes(name), "当前服务未提供此工具");
      const call = () => this.rpc("tools/call", { name, arguments: args });
      const result = await call().catch(async () => {
        await pause(600);
        return call();
      });
      const data = JSON.parse(
        result.content.find((c: any) => c.type === "text").text,
      );
      const list: any[] = data.pois ?? data.results ?? (data.id ? [data] : []);
      record(
        this.e,
        "MCP · " + name,
        Object.values(args).join(" · ") +
          " → " +
          list.length +
          " 项 " +
          list
            .slice(0, 2)
            .map((p) => p.name || p.level || p.location || "")
            .filter(Boolean)
            .join("、"),
        start,
        list.length > 0,
      );
      return list;
    } catch (err) {
      record(
        this.e,
        "MCP · " + name,
        err instanceof Problem
          ? err.message
          : "服务超时或格式不符，改用 Web 服务",
        start,
        false,
      );
      this.tools = [];
      return [];
    }
  }
  private async rest(url: string, params: Params) {
    await pause(370);
    const resp = await fetch(
      url + "?" + new URLSearchParams(params),
      options(),
    );
    check(resp.ok, "地图 HTTP " + resp.status);
    const data: any = await resp.json();
    check(
      data.status === "1" || data.errcode === 0,
      "高德服务 " +
        String(data.infocode ?? data.errmsg ?? "未响应").slice(0, 10),
    );
    return data;
  }
  private async geo(
    address: string,
    city: string,
  ): Promise<{ xy: XY; label: string; source: string } | undefined> {
    if (!address.trim()) return;
    const mcpHits = await this.mcp("maps_geo", {
      address,
      ...(city ? { city } : {}),
    });
    const pick = (item: any, src: string) => {
      const xy = coord(item?.location),
        lv = safe(item?.level);
      if (xy && ["兴趣点", "门址"].includes(lv))
        return {
          xy,
          label: safe(item?.formatted_address) || address,
          source: src + " · " + lv + "核准",
        };
    };
    for (const h of mcpHits) {
      const p = pick(h, "高德门址 · MCP 地理编码");
      if (p) return p;
    }
    const start = Date.now();
    try {
      const data = await this.rest("https://restapi.amap.com/v3/geocode/geo", {
        address,
        ...(city ? { city } : {}),
        key: this.env.AMAP_WEB_KEY,
      });
      const list: any[] = data.geocodes || [];
      record(
        this.e,
        "Web · v3/geocode/geo",
        address + " → " + list.length + " 项",
        start,
        list.length > 0,
      );
      for (const h of list) {
        const p = pick(h, "高德门址 · 地理编码");
        if (p) return p;
      }
    } catch {
      record(
        this.e,
        "Web · v3/geocode/geo",
        address + " · 未命中精确门址",
        start,
        false,
      );
    }
  }
  private async places(params: Params): Promise<any[]> {
    const start = Date.now(),
      op = params.location ? "around" : "text";
    try {
      const read = () =>
        this.rest("https://restapi.amap.com/v5/place/" + op, {
          page_size: "25",
          show_fields: "children,navi,business",
          key: this.env.AMAP_WEB_KEY,
          ...params,
        });
      const data = await read().catch(async () => {
        await pause(750);
        return read();
      });
      record(
        this.e,
        "Web · v5/place/" + op,
        Object.values(params).join(" · ") + " → " + data.pois.length + " 项",
        start,
      );
      return data.pois;
    } catch (err) {
      record(
        this.e,
        "Web · v5/place/" + op,
        err instanceof Problem ? err.message : "地点服务超时或格式异常",
        start,
        false,
      );
      return [];
    }
  }
  async gates() {
    const e = this.e,
      { city } = e.facts;
    const campus =
      e.facts.campus
        .replace(
          /[ \-·]*(?:大讲堂|礼堂|体育馆|图书馆|报告厅|会议中心|学术厅|行政楼|教学楼).*$/,
          "",
        )
        .trim() || e.facts.campus;
    const gate = /各.*门|多门|不限|均可/.test(e.facts.gate) ? "" : e.facts.gate;
    if (!campus) {
      e.issue = "请先补充活动场地名称与城市";
      return [];
    }
    const hits = await this.mcp("maps_text_search", {
      keywords: campus + gate,
      city,
    });
    const anchor = hits[0]?.id
      ? (await this.mcp("maps_search_detail", { id: hits[0].id }))[0]
      : undefined;
    const full = await this.places({
      keywords: campus,
      region: city,
      ...(city ? { city_limit: "true" } : {}),
    });
    const target = clean(campus);
    const core =
      target.match(/^.*?(大学|学院|公园|中心|场馆|体育馆|展馆|校区)/)?.[0] ||
      target;
    const sub =
      target.match(
        /(?:东|西|南|北|海珠|白云|大学城|五山|番禺|珠海|深圳|昌平|闵行|紫金港|玉泉|邯郸|江湾|张江|松江|临港|仙林|鼓楼|良乡|沙河|清水河|望江)(?:校[区园]|园)/,
      )?.[0] || "";
    const sameCampus = (name: string) => {
      if (!sub) return true;
      const other = clean(name).match(
        /(?:东|西|南|北|海珠|白云|大学城|五山|番禺|珠海|深圳|昌平|闵行|紫金港|玉泉|邯郸|江湾|张江|松江|临港|仙林|鼓楼|良乡|沙河|清水河|望江)(?:校[区园]|园)/,
      )?.[0];
      return !other || other === sub;
    };
    const out: Place[] = [];
    const add = (p: any, name: string, location: unknown, source: string) => {
      const xy = coord(location);
      if (!xy || !sameCampus(name) || out.some((g) => meters(g.xy, xy) < 5))
        return;
      out.push({
        id: safe(p.id) || "g" + out.length,
        xy,
        name,
        address: [safe(p.adname), safe(p.address)].join(" "),
        kind: "gate",
        source,
      });
    };
    const top = full.find((p) => clean(p.name) === target) ?? full[0] ?? anchor;
    const center = coord(top?.location);
    if (top?.location) e.amend = top.location;
    const stripCampus = (g: string) =>
      g
        .replace(campus, "")
        .replace(core, "")
        .replace(/^.*?校[区园]/, "")
        .replace(/^[ ·\-—()（）]+/, "")
        .trim() || g;
    if (gate) {
      const sg = stripCampus(gate),
        gHit = await this.geo(target + sg, city);
      if (
        gHit &&
        dirConsistent(sg, gHit.xy, center) &&
        (!center || meters(center, gHit.xy) < 2200)
      )
        add(
          { id: "geo_gate", adname: city, address: gHit.label },
          campus + " · " + sg,
          gHit.xy,
          gHit.source,
        );
    }
    if (e.facts.wrong) {
      const sw = stripCampus(e.facts.wrong),
        wHit = await this.geo(target + sw, city);
      if (
        wHit &&
        dirConsistent(sw, wHit.xy, center) &&
        (!center || meters(center, wHit.xy) < 2200)
      )
        add(
          { id: "geo_wrong", adname: city, address: wHit.label },
          campus + " · " + sw,
          wHit.xy,
          wHit.source,
        );
    }
    if (!gate) {
      for (const dir of ["南门", "北门", "东门", "西门"]) {
        const dHit = await this.geo(target + dir, city);
        if (
          dHit &&
          center &&
          meters(center, dHit.xy) > 120 &&
          meters(center, dHit.xy) < 2400 &&
          dirConsistent(dir, dHit.xy, center)
        )
          add(
            { id: "geo_" + dir, adname: city, address: dHit.label },
            campus + " · " + dir,
            dHit.xy,
            dHit.source,
          );
      }
    }
    const named = (p: any) =>
      clean(p.name || "").includes(core) &&
      sameCampus(p.name || "") &&
      !/^1203/.test(safe(p.typecode)) &&
      /(门|[出入]口|通道|门岗|门广场|门牌坊)[)）]?$/.test(p.name) &&
      !/停车场|车库|公寓|宿舍|地铁|公交站|银行|\d+栋/.test(p.name);
    const candidates = [
      ...full,
      ...full.slice(0, 3).flatMap((p) => p.children || []),
      ...hits,
      anchor,
    ].filter(Boolean);
    if (gate)
      candidates.push(
        ...(await this.places({ keywords: campus + " " + gate, region: city })),
      );
    if (e.facts.wrong)
      candidates.push(
        ...(await this.places({
          keywords: campus + " " + e.facts.wrong,
          region: city,
        })),
      );
    for (const p of candidates.filter(named)) {
      const xy = coord(p.location);
      if (xy && dirConsistent(p.name, xy, center))
        add(
          p,
          p.name,
          p.location,
          /牌坊|广场/.test(p.name) ? "门旁地标 · 方位吻合" : "高德门址",
        );
    }
    for (const p of full.slice(0, !gate ? 10 : 4)) {
      if (
        !clean(p.name).includes(core) ||
        !sameCampus(p.name || "") ||
        /停车场|车库|公寓|宿舍|酒店|餐厅|银行|便利店/.test(p.name)
      )
        continue;
      if (gate && clean(p.name).length > target.length + 7) continue;
      const entr = coord(p.navi?.entr_location);
      if (!entr || (center && meters(center, entr) > 2200)) continue;
      const side =
        center && meters(center, entr) > 60 ? compass(center, entr) + "侧" : "";
      if (!gate && out.some((g) => meters(g.xy, entr) < 180)) continue;
      const subTag = safe(p.name)
        .replace(/[()（）]/g, "")
        .replace(clean(campus), "")
        .replace(core, "")
        .replace(sub, "")
        .replace(/^[\-· ]+/, "")
        .slice(0, 10);
      const label =
        !gate && clean(p.name) !== target
          ? campus +
            " · " +
            (side || "分") +
            "入校口" +
            (subTag ? "（" + subTag + "）" : "")
          : p.name +
            " · " +
            (side ? side + "正门入口" : "默认导航入口") +
            (p.address ? "（" + safe(p.address).slice(0, 14) + "）" : "");
      add(
        p,
        label,
        entr,
        !gate
          ? "高德分区导航入校口" + (side ? " · " + side : "")
          : "高德默认导航落点" + (side ? " · 位于校区" + side : ""),
      );
    }
    if (top?.location) {
      const nearby = await this.places({
        location: top.location,
        radius: "1600",
        keywords: core + " 出入口",
      });
      for (const p of nearby.filter(named))
        add(p, p.name, p.location, "高德周边门址");
      for (const p of nearby
        .filter(
          (p) =>
            clean(p.name).includes(core) && /停车场.*(入口|出口)/.test(p.name),
        )
        .slice(0, 3))
        add(p, p.name, p.location, "车场出入口 · 行人权限待核");
    }
    return out.slice(0, 12);
  }
  async survey() {
    const e = this.e,
      g = e.gate!;
    const hub = e.multiGate && coord(e.amend) ? coord(e.amend)! : g.xy,
      location = hub.join(",");
    const found = await this.mcp("maps_around_search", {
      location,
      radius: e.multiGate ? "2200" : "1800",
      keywords: "地铁站|公交站",
    });
    const ids = new Set(found.map((x) => x.id));
    const places: Place[] = [];
    const specs = e.multiGate
      ? ([
          ["150500", "metro", "3200"],
          ["150700", "bus", "2200"],
          ["150900", "parking", "1200"],
        ] as const)
      : ([
          ["150500", "metro", "3000"],
          ["150700", "bus", "1800"],
          ["150900", "parking", "800"],
        ] as const);
    for (const [types, kind, radius] of specs) {
      const data = await this.places({
        location,
        radius,
        types,
        sortrule: "distance",
      });
      const push = (p: any) => {
        const xy = coord(p.location);
        if (
          !xy ||
          !p.id ||
          meters(g.xy, xy) < 12 ||
          places.some((i) => i.id === p.id)
        )
          return;
        places.push({
          xy,
          name: safe(p.name),
          id: safe(p.id),
          address: safe(p.address),
          kind,
          source: ids.has(p.id) ? "MCP + 高德 Web" : "高德 Web",
        });
      };
      for (const p of data) {
        if (kind === "metro" && !/口|出入/.test(p.name)) continue;
        if (kind === "parking" && !/停车场/.test(p.name)) continue;
        push(p);
      }
      if (kind === "metro" && !places.some((p) => p.kind === "metro"))
        for (const p of data.slice(0, 3)) push(p);
    }
    const picks: Place[] = [];
    function pick(p?: Place) {
      if (p && !picks.includes(p) && picks.length < 5) picks.push(p);
    }
    const base = (s: string) =>
      clean(s).replace(/地铁站?|公交站?|站$|停车场/g, "");
    for (const stop of e.stops) {
      const n = base(stop);
      if (n) pick(places.find((p) => base(p.name).includes(n)));
    }
    if (e.multiGate && e.openGates && e.openGates.length >= 2) {
      pick(places.find((p) => p.kind === "metro"));
      for (const og of e.openGates) {
        const nearStop = [...places]
          .filter(
            (p) =>
              p.kind !== "parking" &&
              !picks.some((x) => meters(x.xy, p.xy) < 220),
          )
          .sort((a, b) => meters(a.xy, og.xy) - meters(b.xy, og.xy))[0];
        pick(nearStop);
      }
      pick(places.find((p) => p.kind === "parking"));
    } else {
      for (const kind of ["metro", "bus", "parking"])
        pick(places.find((p) => p.kind === kind));
    }
    for (const p of [...places].sort(
      (a, b) => meters(a.xy, hub) - meters(b.xy, hub),
    ))
      pick(p);
    e.options = places;
    e.origins = picks;
    if (!picks.length) e.issue = "未发现附近有效站点，可在地图上补充起点";
  }
  private async walk(from: Place, to: Place): Promise<Leg> {
    const start = Date.now(),
      params = { origin: from.xy.join(","), destination: to.xy.join(",") };
    const refs = from.name + " → " + to.name;
    if (this.e.travel === "bike") {
      const source = "Web · v4/direction/bicycling";
      try {
        const data = await this.rest(
          "https://restapi.amap.com/v4/direction/bicycling",
          { ...params, key: this.env.AMAP_WEB_KEY },
        );
        const result = leg(from, to, source, data, 30000);
        record(
          this.e,
          source,
          refs +
            " · " +
            (result.reason ||
              "骑行 " +
                result.s +
                " 秒 / " +
                result.m +
                " 米 · " +
                result.path.length +
                " 点"),
          start,
          result.status === "valid",
        );
        return result;
      } catch (err) {
        const msg = err instanceof Problem ? err.message : "骑行规划异常";
        record(this.e, source, refs + " · " + msg, start, false);
        return {
          from: from.id,
          to: to.id,
          time: Date.now(),
          source,
          s: null,
          m: null,
          path: [],
          reason: msg,
          status: "missing",
        };
      }
    }
    const provider = "Skill · walkingRoute";
    let error = "";
    const client = skill(
      () => this.env.AMAP_WEB_KEY,
      {
        get: async (url: string, { params }: { params: Params }) => {
          try {
            return { data: await this.rest(url, params) };
          } catch (err) {
            error = err instanceof Problem ? err.message : "步行请求超时";
            throw err;
          }
        },
      },
      { log: () => {}, error: () => {} },
    );
    const data = await client.walkingRoute(params);
    let result = leg(from, to, provider, data);
    record(
      this.e,
      provider,
      refs +
        " · " +
        (error ||
          result.reason ||
          result.s +
            " 秒 / " +
            result.m +
            " 米 · " +
            result.path.length +
            " 点"),
      start,
      result.status === "valid",
    );
    if (result.status === "missing") {
      await pause(850);
      const t = Date.now(),
        source = "Web · v3/direction/walking";
      try {
        result = leg(
          from,
          to,
          source,
          await this.rest("https://restapi.amap.com/v3/direction/walking", {
            ...params,
            key: this.env.AMAP_WEB_KEY,
          }),
        );
        record(
          this.e,
          source,
          refs + " · " + (result.reason || result.s + " 秒"),
          t,
          result.status === "valid",
        );
      } catch {
        record(this.e, source, refs + " · 补查失败", t, false);
      }
    }
    return result;
  }
  async nextRoute() {
    const e = this.e,
      g = e.gate!,
      w = e.wrong;
    const o = e.origins.find(
      (p) => !e.routes.some((r) => r.origin.id === p.id),
    );
    if (!o) return;
    if (e.multiGate && e.openGates && e.openGates.length >= 2) {
      const ranked = [...e.openGates].sort(
        (a, b) => meters(o.xy, a.xy) - meters(o.xy, b.xy),
      );
      let bestGate = ranked[0],
        altGate =
          ranked.find(
            (x) => x.id !== bestGate.id && meters(x.xy, bestGate.xy) > 220,
          ) ?? ranked[1];
      let bestLeg = await this.walk(o, bestGate);
      let altLeg = altGate ? await this.walk(o, altGate) : undefined;
      if (
        altGate &&
        altLeg?.status === "valid" &&
        bestLeg.status === "valid" &&
        altLeg.s != null &&
        bestLeg.s != null &&
        altLeg.s < bestLeg.s
      ) {
        [bestGate, altGate] = [altGate, bestGate];
        [bestLeg, altLeg] = [altLeg, bestLeg];
      }
      const savedS =
        altLeg?.status === "valid" &&
        bestLeg.status === "valid" &&
        altLeg.s != null &&
        bestLeg.s != null &&
        altLeg.s > bestLeg.s
          ? altLeg.s - bestLeg.s
          : 0;
      const savedM =
        altLeg?.m != null && bestLeg.m != null && altLeg.m > bestLeg.m
          ? altLeg.m - bestLeg.m
          : 0;
      const short = (s: string) =>
        s
          .replace(e.facts.campus, "")
          .replace(e.facts.campus.replace(/（/g, "(").replace(/）/g, ")"), "")
          .replace(/^[()（） ·\-]+/, "") || s;
      e.routes.push({
        origin: o,
        targetGate: bestGate,
        wrong: altGate,
        direct: bestLeg,
        via: altLeg,
        extra: savedS,
        extraM: savedM,
        reason:
          savedS > 60
            ? "就近推荐走「" +
              short(bestGate.name) +
              "」，比绕行「" +
              short(altGate?.name || "远端校门") +
              "」少走 " +
              savedM +
              " 米、省 " +
              Math.round((savedS / 60) * 10) / 10 +
              " 分钟"
            : "最近入口为「" + short(bestGate.name) + "」",
      });
      return;
    }
    const direct = await this.walk(o, g);
    let via, fix;
    if (w) {
      via = await this.walk(o, w);
      fix =
        e.routes.find((r) => r.fix?.status === "valid")?.fix ??
        (await this.walk(w, g));
    }
    e.routes.push(
      assess(
        o,
        direct,
        w,
        via,
        fix,
        e.routes.some((r) => r.blocked),
      ),
    );
  }
}
