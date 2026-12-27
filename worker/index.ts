import { Hono, type Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { bodyLimit } from "hono/body-limit";
import { ZodError } from "zod";
import { action, event } from "./actions";
import { card, view } from "./publish";
import { check, digest, limit, uid, Problem, type Env } from "./common";
import type { EventData } from "../domain/model";
type Scope = {
  Bindings: Env;
  Variables: { owner: string; ip: string; cookie: string };
};
type C = Context<Scope>;
const app = new Hono<Scope>();
app.onError((err, c) => {
  const status =
    err instanceof Problem
      ? err.status
      : err instanceof ZodError || err instanceof SyntaxError
        ? 422
        : 500;
  const message =
    err instanceof Problem
      ? err.message
      : err instanceof ZodError
        ? "请检查填写内容 · " + err.issues[0]?.path.join(" / ")
        : status === 422
          ? "请求格式有误"
          : "服务暂不可用，请刷新后重试";
  if (status === 500)
    console.error(
      "worker error",
      err.name,
      err.stack
        ?.split("\n")
        .slice(1, 3)
        .join(" ")
        .replace(/https?:\S+/g, ""),
    );
  return c.json(
    { message, code: status, request_id: uid(), retryable: status >= 500 },
    status as 422,
  );
});
app.get("/health", (c) => c.json({ status: "ok", build: "1.0.0" }));
app.get("/ready", async (c) => {
  await c.env.DB.prepare("SELECT id FROM events LIMIT 1").all();
  const { AMAP_WEB_KEY, AMAP_JS_KEY, AMAP_SECURITY_CODE, DEEPSEEK_API_KEY } =
    c.env;
  return c.json({
    db: true,
    maps: !!AMAP_WEB_KEY,
    js: !!(AMAP_JS_KEY && AMAP_SECURITY_CODE),
    ai: !!DEEPSEEK_API_KEY,
  });
});
app.get("/_AMapService/*", async (c) => {
  const src = new URL(c.req.url),
    path = src.pathname.slice("/_AMapService".length);
  check(
    c.req.header("Sec-Fetch-Site") !== "cross-site" &&
      /^\/(v4\/map\/styles|v[34]\/map\/[^/]+|v3\/config\/district|v3\/ip|v3\/log\/init|v5\/map\/[^/]+|v4\/map\/styles\/[^/]+)$/.test(
        path,
      ) &&
      c.env.AMAP_SECURITY_CODE,
    "地图代理未开放此路径",
    403,
  );
  const target = new URL(
    path,
    path.startsWith("/v4/map/styles")
      ? "https://webapi.amap.com"
      : "https://restapi.amap.com",
  );
  target.search = src.search;
  target.searchParams.set("key", c.env.AMAP_JS_KEY);
  target.searchParams.set("jscode", c.env.AMAP_SECURITY_CODE);
  const r = await fetch(target, {
    redirect: "manual",
    signal: AbortSignal.timeout(9000),
  });
  const ct = r.headers.get("Content-Type");
  return new Response(r.body, {
    status: r.status,
    headers: {
      "Content-Type":
        r.ok &&
        src.searchParams.has("callback") &&
        (!ct || ct.startsWith("application/octet-stream"))
          ? "application/javascript; charset=utf-8"
          : ct || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
const api = app.basePath("/api/v1");
api.use(
  "*",
  bodyLimit({
    maxSize: 48000,
    onError: (c) => c.json({ message: "内容过长" }, 413),
  }),
);
api.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Content-Type-Options", "nosniff");
  const url = new URL(c.req.url);
  if (c.req.method !== "GET") {
    check(
      c.req.header("Origin") === url.origin &&
        c.req.header("content-type")?.includes("application/json"),
      "请在本站使用",
      403,
    );
  }
  c.set(
    "ip",
    Math.floor(Date.now() / 3600000) +
      ":" +
      (await digest(c.req.header("CF-Connecting-IP") || "local")).slice(0, 24),
  );
  if (!/\/guest\/|\/task($|\/)/.test(url.pathname)) {
    let cookie = getCookie(c, "wp");
    if (!cookie || !/^[a-f0-9]{64}$/.test(cookie)) {
      cookie = uid() + uid();
      setCookie(c, "wp", cookie, {
        httpOnly: true,
        secure: url.protocol === "https:",
        sameSite: "Lax",
        path: "/",
        maxAge: 86400 * 90,
      });
    }
    c.set("cookie", cookie);
    c.set("owner", await digest(cookie));
  }
  await next();
});
function base(c: C) {
  const url = new URL(c.req.url);
  if (c.env.PUBLIC_BASE_URL) return new URL(c.env.PUBLIC_BASE_URL).origin;
  check(
    ["localhost", "127.0.0.1"].includes(url.hostname) ||
      (url.protocol === "https:" &&
        (url.hostname.endsWith(".workers.dev") ||
          ["waypilot.dongtao.cloud", "waypilot-ai-e4ba83a.pages.dev"].includes(
            url.hostname,
          ))),
    "未配置分享域名",
  );
  return url.origin;
}
async function load(c: C, id: string, admin = true): Promise<EventData> {
  const row = await c.env.DB.prepare("SELECT data,owner FROM events WHERE id=?")
    .bind(id)
    .first<{ data: string; owner: string }>();
  check(row, "找不到活动", 404);
  check(!admin || row.owner === c.get("owner"), "当前浏览器无管理权限", 403);
  return JSON.parse(row.data);
}
const key = (c: C) => {
  const id = c.req.header("Idempotency-Key");
  check(id && /^[a-zA-Z0-9-]{12,80}$/.test(id), "缺少请求编号");
  return id;
};
api.get("/session", async (c) => {
  const owner = c.get("owner");
  const { results } = await c.env.DB.prepare(
    "SELECT id,json_extract(data,'$.facts.title') title,json_extract(data,'$.mode') mode,updated FROM events WHERE owner=? ORDER BY updated DESC LIMIT 20",
  )
    .bind(owner)
    .all();
  return c.json({
    events: results,
    mapKey: c.env.AMAP_SECURITY_CODE ? c.env.AMAP_JS_KEY : "",
    live: !!(c.env.DEEPSEEK_API_KEY && c.env.AMAP_WEB_KEY),
    workspaceId: owner.slice(0, 6).toUpperCase(),
    workspaceKey: c.get("cookie"),
  });
});
api.post("/workspace", async (c) => {
  await limit(c.env.DB, "ws:" + c.get("ip"), 60);
  const url = new URL(c.req.url),
    b = await c.req.json<{ action: string; key?: string }>();
  let next = "";
  if (b.action === "new") next = uid() + uid();
  else if (b.action === "switch") {
    check(
      b.key && /^[a-f0-9]{64}$/.test(b.key.trim()),
      "工作区通行码格式无效（应为 64 位十六进制字符）",
    );
    next = b.key.trim();
  } else throw new Problem("不支持的工作区操作");
  setCookie(c, "wp", next, {
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "Lax",
    path: "/",
    maxAge: 86400 * 90,
  });
  const owner = await digest(next);
  const { results } = await c.env.DB.prepare(
    "SELECT id,json_extract(data,'$.facts.title') title,json_extract(data,'$.mode') mode,updated FROM events WHERE owner=? ORDER BY updated DESC LIMIT 20",
  )
    .bind(owner)
    .all();
  return c.json({
    events: results,
    mapKey: c.env.AMAP_SECURITY_CODE ? c.env.AMAP_JS_KEY : "",
    live: !!(c.env.DEEPSEEK_API_KEY && c.env.AMAP_WEB_KEY),
    workspaceId: owner.slice(0, 6).toUpperCase(),
    workspaceKey: next,
  });
});
api.post("/events", async (c) => {
  const db = c.env.DB,
    k = key(c),
    owner = c.get("owner"),
    id = (await digest(owner + k)).slice(0, 32),
    now = Date.now();
  const b = await c.req.json(),
    hash = await digest(JSON.stringify(b));
  const prior = await db
    .prepare("SELECT digest FROM changes WHERE event=? AND request=?")
    .bind(id, k)
    .first<{ digest: string }>();
  if (prior) {
    check(prior.digest === hash, "请求编号重复", 409);
    return c.json(await view(db, await load(c, id), base(c)));
  }
  await limit(db, "create:" + c.get("ip"), 30);
  const e = event(id, b);
  await db.batch([
    db
      .prepare(
        "INSERT INTO events(id,owner,revision,data,created,updated) VALUES(?,?,1,?,?,?)",
      )
      .bind(id, owner, JSON.stringify(e), now, now),
    db
      .prepare("INSERT INTO changes VALUES(?,1,?,?,?,?,NULL)")
      .bind(id, now, "create", k, hash),
  ]);
  return c.json(await view(db, e, base(c)), 201);
});
api.get("/events/:id", async (c) =>
  c.json(await view(c.env.DB, await load(c, c.req.param("id")), base(c))),
);
api.get("/events/:id/log", async (c) => {
  const e = await load(c, c.req.param("id"));
  const after = Number(c.req.header("Last-Event-ID") || 0);
  return c.body(
    e.log
      .map((l, i) =>
        i + 1 <= after
          ? ""
          : "id: " + (i + 1) + "\ndata: " + JSON.stringify(l) + "\n\n",
      )
      .join(""),
    200,
    { "Content-Type": "text/event-stream" },
  );
});
api.post("/events/:id", async (c) => {
  const db = c.env.DB,
    k = key(c),
    e = await load(c, c.req.param("id")),
    b = await c.req.json<{ kind: string; revision: number }>(),
    prev = e.revision;
  const hash = await digest(JSON.stringify(b));
  const prior = await db
    .prepare("SELECT digest FROM changes WHERE event=? AND request=?")
    .bind(e.id, k)
    .first<{ digest: string }>();
  if (prior) {
    check(prior.digest === hash, "请求编号重复", 409);
    return c.json(await view(db, e, base(c)));
  }
  check(b?.revision === prev, "草稿已更新，刷新后请重新确认", 409);
  if (b.kind === "advance") {
    const lease = await db
      .prepare(
        "UPDATE events SET lease=? WHERE id=? AND revision=? AND lease<?",
      )
      .bind(Date.now() + 65000, e.id, prev, Date.now())
      .run();
    check(lease.meta.changes, "另一页面正在分析，请稍后刷新", 409);
  }
  try {
    await action(e, b, c.env, c.get("ip"));
  } catch (error) {
    if (b.kind === "advance")
      await db
        .prepare("UPDATE events SET lease=0 WHERE id=? AND revision=?")
        .bind(e.id, prev)
        .run();
    throw error;
  }
  e.revision++;
  const now = Date.now(),
    json = JSON.stringify(e);
  check(
    new TextEncoder().encode(json).length < 1700000,
    "当前路线数据过大，请减少来路",
  );
  const [updated] = await db.batch([
    db
      .prepare(
        "UPDATE events SET revision=?, data=?,updated=?,lease=0 WHERE id=? AND revision=?",
      )
      .bind(e.revision, json, now, e.id, prev),
    db
      .prepare("INSERT INTO changes SELECT ?,?,?,?,?,?,? WHERE changes()=1")
      .bind(
        e.id,
        e.revision,
        now,
        b.kind,
        k,
        hash,
        ["release", "pause", "revoke"].includes(b.kind) || e.phase === "review"
          ? json
          : null,
      ),
  ]);
  check(updated.meta.changes, "该操作已过期，请刷新", 409);
  return c.json(await view(db, e, base(c)));
});
function credential(raw: string | undefined) {
  const match = raw?.match(/^([a-f0-9]{32})\.([a-f0-9]{32,64})$/);
  check(match, "链接不完整", 403);
  return match;
}
api.get("/guest/:token", async (c) => {
  const [, id, auth] = credential(c.req.param("token"));
  return c.json(await card(c.env.DB, await load(c, id, false), "guest", auth));
});
api.get("/task", async (c) => {
  const [, id, auth] = credential(c.req.header("X-Task"));
  return c.json(await card(c.env.DB, await load(c, id, false), "staff", auth));
});
api.post("/task/receipts", async (c) => {
  await limit(c.env.DB, "rcpt:" + c.get("ip"), 120);
  const [, id, auth] = credential(c.req.header("X-Task")),
    b = await c.req.json<{ kind: string; version: number }>();
  const db = c.env.DB,
    e = await load(c, id, false),
    info = await card(db, e, "staff", auth);
  check(
    info.task?.version === b.version && info.task,
    "任务已更新，请重新查看",
    409,
  );
  check(b.kind === "received" || b.kind === "arrived", "回执类型无效");
  check(b.kind !== "arrived" || info.receipts?.received, "请先确认接收");
  const h = await digest(auth);
  await db
    .prepare(
      "INSERT OR IGNORE INTO receipts SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM events WHERE id=? AND revision=? AND json_extract(data,'$.staff.expires')>?)",
    )
    .bind(id, h, b.version, b.kind, Date.now(), id, e.revision, Date.now())
    .run();
  const latest = await card(db, await load(c, id, false), "staff", auth);
  check(
    latest.task?.version === b.version && latest.receipts?.[b.kind],
    "任务发生变化，请重新确认",
    409,
  );
  return c.json(latest);
});
app.notFound((c) => c.json({ message: "接口不存在" }, 404));
export default app;
