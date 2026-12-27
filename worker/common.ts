import type { EventData } from "../domain/model";
export interface Env {
  DB: D1Database;
  AMAP_WEB_KEY: string;
  AMAP_JS_KEY: string;
  AMAP_SECURITY_CODE: string;
  DEEPSEEK_API_KEY: string;
  PUBLIC_BASE_URL?: string;
}
export class Problem extends Error {
  constructor(
    message: string,
    public status = 422,
  ) {
    super(message);
  }
}
export function check(test: unknown, msg: string, status = 422): asserts test {
  if (!test) throw new Problem(msg, status);
}
export const uid = () => crypto.randomUUID().replaceAll("-", "");
export async function digest(s: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  )
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
export function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a),
    y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
export function record(
  e: EventData,
  tool: string,
  detail: string,
  at = Date.now(),
  ok = true,
) {
  e.log.push({
    node: e.phase,
    tool,
    time: Date.now(),
    ms: Date.now() - at,
    ok,
    detail,
    run: e.run,
  });
  e.log = e.log.slice(-150);
}
export async function limit(db: D1Database, id: string, max: number) {
  const r = await db
    .prepare(
      "INSERT INTO quota(id,count) VALUES(?,1) ON CONFLICT(id) DO UPDATE SET count=count+1 WHERE count<?",
    )
    .bind(id, max)
    .run();
  check(r.meta.changes, "本时段请求已达上限，请稍后再试", 429);
}
