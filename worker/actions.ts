import { z } from "zod";
import {
  emptyFacts,
  labels,
  selected,
  type EventData,
  type Resources,
  type Place,
  type Field,
  type Post,
  type Strategy,
} from "../domain/model";
import { fixture, historical, transit } from "../domain/sample";
import { assess, meters } from "../domain/space";
import { consult } from "./ai";
import { chooseMulti, compute, moving, reroute, run } from "./graph";
import { check, limit, record, uid, type Env, Problem } from "./common";
import { publication, publish } from "./publish";
const num = z.number().int().min(0).max(99);
const resources = z.object({
  people: num,
  signs: num,
  strategy: z.enum(["risk", "coverage", "stable", "near"]),
});
const string = z.string().trim().min(1).max(160);
const xy = z.tuple([z.number().min(70).max(138), z.number().min(1).max(56)]);
const point = z.object({ name: string, xy });
const facts = z.object(
  Object.fromEntries(
    Object.keys(labels).map((k) => [k, z.string().trim().max(300)]),
  ) as Record<Field, z.ZodString>,
);
const postId = z
  .string()
  .trim()
  .regex(/^[PS]\d{1,2}$/i);
const aiPatch = z.object({
  people: num.nullish(),
  signs: num.nullish(),
  strategy: z.enum(["risk", "coverage", "stable", "near"]).nullish(),
  lock: postId.nullish(),
  ban: postId.nullish(),
  unlock: postId.nullish(),
});
const create = z.object({
  notice: z.string().trim().max(5000),
  supplement: z.string().max(1500).default(""),
  mode: z.enum(["live", "fixture", "history"]),
  resources,
});
export function event(id: string, data: unknown) {
  const b = create.parse(data);
  check(b.mode !== "live" || b.notice, "请粘贴通知");
  const e: EventData = {
    ...b,
    travel: "walk",
    id,
    revision: 1,
    run: uid(),
    gateVersion: 0,
    guestId: uid(),
    expires: Date.now() + 86400000 * 7,
    facts: emptyFacts(),
    quotes: {},
    stops: [],
    gates: [],
    origins: [],
    options: [],
    routes: [],
    posts: [],
    solution: { plans: {}, count: 0, error: "", limited: false },
    phase: "parse",
    log: [],
    issue: "",
    insight: [],
    chat: [],
  };
  if (b.mode === "history") {
    e.notice = historical;
    e.supplement = transit;
  }
  if (b.mode === "fixture") {
    fixture(e);
    e.gateVersion = 1;
    e.notice =
      "海岚大学校园创新赛（虚构）。外校选手请于活动日 08:00 前由南门进入，持参赛证到创新楼签到。西站必守。";
    record(e, "合成算例", "项目书第 5 页 · 不调用外部导航");
  }
  return e;
}
function manual(p: z.infer<typeof point>): Place {
  return { ...p, id: uid(), kind: "manual", source: "组长选点", address: "" };
}
function next(posts: Post[], type: string) {
  for (let i = 1; ; i++)
    if (!posts.some((p) => p.id === type + i)) return type + i;
}
export async function action(e: EventData, b: any, env: Env, ip: string) {
  const kind = b.kind;
  const current = selected(e);
  const quota = () => limit(env.DB, "map:" + ip, 30);
  const live = () => check(e.mode !== "fixture", "合成样例不能调用真实接口");
  const review = () => check(e.phase === "review", "请先完成路线分析");
  const plan = () => {
    e.lastPlan = current;
    compute(e);
  };
  switch (kind) {
    case "advance":
      check(b.run === e.run, "运行已过期", 409);
      if (e.phase === "parse") await limit(env.DB, "model:" + ip, 5);
      else if (e.phase !== "solve") await limit(env.DB, "step:" + ip, 90);
      await run(e, env, undefined, false, ip);
      break;
    case "cancel":
      check(moving.includes(e.phase), "分析已结束");
      e.phase = "cancelled";
      record(e, "取消", "已保留最后一次有效进度");
      break;
    case "search": {
      live();
      await quota();
      const f = facts.parse(b.facts);
      e.facts = f;
      reroute(e);
      break;
    }
    case "gate": {
      live();
      await quota();
      check(
        ["review", "choose", "failed", "cancelled"].includes(e.phase),
        "请等待当前分析结束",
      );
      const chosen = point.parse(b.gate),
        other = b.wrong ? point.parse(b.wrong) : undefined;
      const lookup = (p: z.infer<typeof point>) => {
        const hit = e.gates.find((g) => meters(g.xy, p.xy) < 1);
        return hit
          ? { ...hit, name: p.name, source: hit.source + " · 人工核准" }
          : manual(p);
      };
      const gate = lookup(chosen),
        wrong = other ? lookup(other) : undefined;
      if (e.phase !== "choose") e.run = uid();
      e.phase = "choose";
      await run(e, env, { gate, wrong });
      break;
    }
    case "multigate": {
      live();
      await quota();
      check(
        ["review", "choose", "failed", "cancelled"].includes(e.phase),
        "请等待当前分析结束",
      );
      const spaced: Place[] = [];
      for (const g of e.gates.filter((x) => !/车场/.test(x.source))) {
        if (!spaced.some((s) => meters(s.xy, g.xy) < 180)) spaced.push(g);
        if (spaced.length >= 4) break;
      }
      check(
        spaced.length >= 2,
        "当前场地未发现多处不同方向校门，请使用地图选点确认入口",
      );
      e.run = uid();
      chooseMulti(e, spaced);
      break;
    }
    case "origins": {
      live();
      review();
      await quota();
      const ids = z.array(string).max(5).parse(b.ids);
      if (b.add) {
        const p = manual(point.parse(b.add));
        check(meters(p.xy, e.gate!.xy) < 6000, "起点距入口超过 6 公里");
        e.options.push(p);
        ids.push(p.id);
      }
      const origins = e.options.filter((o) => ids.includes(o.id));
      check(origins.length && origins.length <= 5, "请选择 1 到 5 条来路");
      e.origins = origins;
      e.routes = e.routes.filter((r) => ids.includes(r.origin.id) && !b.retry);
      e.run = uid();
      e.posts = [];
      e.phase = "routes";
      e.issue = "";
      delete e.lastPlan;
      break;
    }
    case "travel": {
      live();
      review();
      await quota();
      const nextMode = z.enum(["walk", "bike"]).parse(b.travel);
      if (nextMode === (e.travel || "walk")) return;
      e.travel = nextMode;
      e.routes = [];
      e.posts = [];
      e.run = uid();
      e.phase = "routes";
      e.issue = "";
      delete e.lastPlan;
      record(
        e,
        "切换出行方式",
        nextMode === "bike"
          ? "按共享单车 / 骑行重算路线与分岔点"
          : "按步行重算路线与分岔点",
      );
      break;
    }
    case "ask": {
      review();
      await limit(env.DB, "ask:" + ip, 25);
      const q = z.string().trim().min(1).max(300).parse(b.question);
      const { reply, action: rawPatch } = await consult(e, q, env);
      const parsedPatch = rawPatch ? aiPatch.safeParse(rawPatch) : undefined;
      const patch = parsedPatch?.success ? parsedPatch.data : undefined;
      const applied: string[] = [];
      if (patch) {
        let changed = false;
        const res = { ...e.resources };
        if (patch.people != null) {
          res.people = patch.people;
          applied.push("志愿者→" + res.people);
          changed = true;
        }
        if (patch.signs != null) {
          res.signs = patch.signs;
          applied.push("指示牌→" + res.signs);
          changed = true;
        }
        if (patch.strategy != null) {
          res.strategy = patch.strategy as Strategy;
          applied.push("策略切换");
          changed = true;
        }
        for (const [key, rule, tag] of [
          ["lock", "lock", "必守"],
          ["ban", "ban", "禁用"],
          ["unlock", "normal", "解锁"],
        ] as const) {
          const pid = patch[key]?.toUpperCase() || "";
          const hit = pid ? e.posts.find((p) => p.id === pid) : undefined;
          if (hit) {
            hit.rule = rule;
            applied.push(hit.id + tag);
            changed = true;
          }
        }
        if (changed) {
          e.resources = res;
          plan();
        }
      }
      e.chat = [
        ...(e.chat || []).slice(-11),
        { q, a: reply, at: Date.now(), act: applied.join(" · ") || undefined },
      ];
      break;
    }
    case "access": {
      live();
      review();
      e.routes = e.routes.map((r) =>
        assess(
          r.origin,
          r.direct,
          r.wrong,
          r.via,
          r.fix,
          z.boolean().parse(b.blocked),
        ),
      );
      e.posts.forEach((p) => (p.verified = false));
      plan();
      break;
    }
    case "resources": {
      review();
      e.resources = resources.parse(b.resources);
      if (b.lock) {
        const post = e.posts.find((p) => p.id === b.lock);
        check(post, "找不到该岗");
        post.rule = "lock";
      }
      plan();
      break;
    }
    case "post": {
      review();
      const rule = z.enum(["normal", "lock", "ban"]).parse(b.rule);
      const existing = e.posts.find((p) => p.id === b.id);
      const type = z.enum(["P", "S"]).parse(b.type);
      const pos =
        e.mode === "fixture" && existing ? existing.xy : xy.parse(b.xy);
      const origins = z.array(string).min(1).max(5).parse(b.origins);
      check(
        origins.every((id) => e.origins.some((o) => o.id === id)),
        "关联站点无效",
      );
      const changed =
        !existing ||
        existing.id[0] !== type ||
        meters(existing.xy, pos) > 1 ||
        existing.origins.join() !== origins.join() ||
        existing.facing !== b.facing;
      const p: Post = {
        id: existing?.id[0] === type ? existing.id : next(e.posts, type),
        name: string.parse(b.name),
        xy: pos,
        origins,
        facing: string.parse(b.facing),
        rule,
        manual: !existing || existing.manual || changed,
        verified: !changed && b.verified === true,
      };
      if (existing) e.posts[e.posts.indexOf(existing)] = p;
      else {
        live();
        check(e.posts.length < 6, "最多 6 个候选岗");
        e.posts.push(p);
      }
      plan();
      break;
    }
    case "facts": {
      review();
      const f = facts.parse(b.facts);
      check(
        f.gate === e.facts.gate &&
          f.campus === e.facts.campus &&
          f.city === e.facts.city &&
          f.wrong === e.facts.wrong,
        "请通过换门重新核查空间信息",
      );
      if (f.audience !== e.facts.audience && e.mode !== "fixture") {
        await quota();
        e.facts = f;
        reroute(e);
      } else e.facts = f;
      delete e.approved;
      break;
    }
    case "release": {
      review();
      const parsed = publication.parse(b);
      await run(e, env, undefined, true);
      await publish(e, parsed, env.DB);
      break;
    }
    case "pause":
    case "revoke": {
      const ch = z.enum(["guest", "staff", "both"]).parse(b.channel);
      for (const c of ["guest", "staff"] as const) {
        const rel = e[c];
        if (rel && rel.state !== "revoked" && (c === ch || ch === "both"))
          rel.state = kind === "pause" ? "paused" : "revoked";
      }
      record(e, kind === "pause" ? "暂停" : "撤回", ch);
      break;
    }
    default:
      throw new Problem("操作不存在", 404);
  }
}
