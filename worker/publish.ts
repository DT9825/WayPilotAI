import {
  originNames,
  selected,
  type EventData,
  type Release,
  type Card,
  type Channel,
  type View,
  type Task,
} from "../domain/model";
import { check, uid, digest, record, safeEqual } from "./common";
import { z } from "zod";
const item = z.string().trim().min(1).max(300);
export const publication = z.object({
  channel: z.enum(["guest", "staff"]),
  expires: z.number().int(),
  gateVersion: z.number().int(),
  approved: z.literal(true),
  reviewed: z.boolean().optional(),
  shift: item.optional(),
  contact: item.optional(),
  assignments: z
    .array(z.object({ post: item, name: item, speech: item }))
    .max(6)
    .default([]),
});
async function privateKey(db: D1Database) {
  const row = await db
    .prepare("SELECT val FROM settings WHERE id='signing'")
    .first<{ val: string }>();
  if (row) return row.val;
  await db
    .prepare("INSERT OR IGNORE INTO settings VALUES('signing',?)")
    .bind(uid() + uid())
    .run();
  return (await db
    .prepare("SELECT val FROM settings WHERE id='signing'")
    .first<{ val: string }>())!.val;
}
async function token(e: EventData, nonce: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(e.id + nonce));
  return Array.from(new Uint8Array(sig))
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
export async function publish(
  e: EventData,
  b: z.infer<typeof publication>,
  db: D1Database,
) {
  check(
    e.approved?.revision === e.revision &&
      e.gate &&
      e.gateVersion === b.gateVersion,
    "请核准当前入口及通知版本",
  );
  const effectiveExpires =
    e.mode === "history"
      ? Math.min(
          b.expires > Date.now() ? b.expires : Date.now() + 30 * 60000,
          Date.now() + 30 * 60000,
        )
      : b.expires;
  check(
    effectiveExpires > Date.now() &&
      effectiveExpires < Date.now() + 90 * 86400000,
    "有效期需在未来 90 天内",
  );
  const c = b.channel,
    prior = e[c],
    other = c === "guest" ? e.staff : e.guest;
  const { title, audience, arrival, where, credential, checkin, tips, campus } =
    e.facts;
  const recs = e.multiGate
    ? e.routes.map((r) => ({
        originId: r.origin.id,
        originName: r.origin.name,
        kind: r.origin.kind,
        gate: r.targetGate || e.gate!,
        s: r.direct.s,
        m: r.direct.m,
        savedS: r.extra,
        savedM: r.extraM ?? null,
      }))
    : undefined;
  const release: Release = {
    at: Date.now(),
    expires: effectiveExpires,
    version: (prior?.version ?? 0) + 1,
    state: "active",
    gate: e.gate,
    multiGate: e.multiGate,
    openGates: e.openGates,
    recs,
    gateVersion: e.gateVersion,
    info: {
      title,
      audience,
      arrival,
      where,
      credential,
      checkin,
      tips,
      campus,
    },
  };
  if (c === "staff") {
    const plan = selected(e);
    check(plan && plan.ids.length && !e.solution.error, "没有可执行的岗位组合");
    const posts = e.posts.filter((p) => plan.ids.includes(p.id)),
      humans = posts.filter((p) => p.id.startsWith("P"));
    check(
      posts.every((p) => p.verified && p.facing.trim()),
      "请先逐岗确认来向、同侧可见与摆放许可",
    );
    check(b.reviewed, "请确认已检查遗漏补救和现场安排");
    check(
      b.assignments.length === humans.length &&
        new Set(b.assignments.map((a) => a.name)).size === humans.length,
      "每岗须分配不同人员",
    );
    check(!humans.length || (b.shift && b.contact), "请填写班次和应急联络方式");
    release.tasks = [];
    release.plan = plan;
    release.signs = posts.filter((p) => p.id.startsWith("S"));
    const secret = await privateKey(db);
    for (const post of humans) {
      const a = b.assignments.find((a) => a.post === post.id);
      check(a, "人岗分配不完整");
      const prev =
        prior?.state !== "revoked"
          ? prior?.tasks?.find((t) => t.name === a.name)
          : undefined;
      const nonce = prev?.nonce ?? uid();
      const hash = await digest(await token(e, nonce, secret));
      const task: Task = {
        post,
        name: a.name,
        speech: a.speech,
        from: originNames(e, post.origins),
        shift: b.shift!,
        contact: b.contact!,
        nonce,
        hash,
        version: release.version,
      };
      if (
        prev &&
        prior?.gateVersion === release.gateVersion &&
        JSON.stringify({ ...task, version: prev.version }) ===
          JSON.stringify(prev) &&
        JSON.stringify(prior.info) === JSON.stringify(release.info)
      )
        task.version = prev.version;
      release.tasks.push(task);
    }
  } else if (prior?.state === "revoked") e.guestId = uid();
  if (other?.state === "active" && other.gateVersion !== e.gateVersion)
    other.state = "paused";
  e[c] = release;
  e.expires = effectiveExpires;
  record(
    e,
    "发布 " + (c === "guest" ? "来宾" : "内部") + " v" + release.version,
    (e.mode === "history" ? "30分钟沙盒体验 · " : "") +
      "入口版本 " +
      e.gateVersion,
  );
}
export function active(r?: Release) {
  check(
    r && r.state === "active" && r.expires > Date.now(),
    !r
      ? "链接无效"
      : r.state === "paused"
        ? "指引已暂停，请联系主办方"
        : r.state === "revoked"
          ? "该链接已撤回"
          : "活动已结束",
    410,
  );
  return r;
}
export async function receipts(db: D1Database, e: EventData, t: Task) {
  const { results } = await db
    .prepare(
      "SELECT kind,at FROM receipts WHERE event=? AND grant=? AND version=?",
    )
    .bind(e.id, t.hash, t.version)
    .all<{ kind: string; at: number }>();
  return Object.fromEntries(results.map((row) => [row.kind, row.at]));
}
export async function card(
  db: D1Database,
  e: EventData,
  c: Channel,
  auth: string,
): Promise<Card> {
  let t: Task | undefined;
  if (c === "guest") {
    check(safeEqual(auth, e.guestId), "无效的来宾链接", 403);
  } else {
    const h = await digest(auth);
    t = e.staff?.tasks?.find((item) => safeEqual(item.hash, h));
    check(t, "该任务已撤销或无权访问", 403);
  }
  const release = active(e[c]);
  const { version, gate, multiGate, openGates, recs, info, at, expires } =
    release;
  const view: Card = {
    version,
    gate,
    multiGate,
    openGates,
    recs,
    info,
    at,
    expires,
    training: e.mode === "fixture",
    sandbox: e.mode === "history",
    travel: e.travel || "walk",
    changed: release.gateVersion > 1,
  };
  if (t) {
    const { hash, nonce, ...task } = t;
    view.task = task;
    view.receipts = await receipts(db, e, t);
  }
  return view;
}
export async function view(
  db: D1Database,
  e: EventData,
  base: string,
): Promise<View> {
  const links: View["links"] = {},
    receiptsByName: View["receipts"] = {};
  if (e.guest?.state !== "revoked" && e.guest)
    links.guest = base + "/guest/" + e.id + "." + e.guestId;
  if (e.staff?.tasks && e.staff.state !== "revoked") {
    const secret = await privateKey(db);
    links.staff = await Promise.all(
      e.staff.tasks.map(async (t) => {
        receiptsByName[t.post.id] = await receipts(db, e, t);
        return base + "/task/" + e.id + "." + (await token(e, t.nonce, secret));
      }),
    );
  }
  return { ...e, links, receipts: receiptsByName };
}
