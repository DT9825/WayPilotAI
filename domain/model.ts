export type XY = [number, number];
export type TravelMode = "walk" | "bike";
export type Place = {
  id: string;
  name: string;
  xy: XY;
  address: string;
  kind: "gate" | "bus" | "metro" | "parking" | "manual";
  source: string;
};
export type Leg = {
  from: string;
  to: string;
  source: string;
  status: "valid" | "missing" | "review";
  s: number | null;
  m: number | null;
  path: XY[];
  reason?: string;
  time: number;
};
export type Route = {
  origin: Place;
  targetGate?: Place;
  wrong?: Place;
  direct: Leg;
  via?: Leg;
  fix?: Leg;
  extra: number | null;
  extraM?: number | null;
  reason: string;
  split?: XY;
  facing?: string;
  road?: string;
  blocked?: boolean;
};
export type GateRec = {
  originId: string;
  originName: string;
  kind: Place["kind"];
  gate: Place;
  s: number | null;
  m: number | null;
  savedS: number | null;
  savedM: number | null;
};
export type Post = {
  id: string;
  name: string;
  xy: XY;
  origins: string[];
  facing: string;
  rule: "normal" | "lock" | "ban";
  verified: boolean;
  conflicts?: string[];
  manual?: boolean;
};
export type ChatTurn = { q: string; a: string; at: number; act?: string };
export type Strategy = "risk" | "coverage" | "stable" | "near";
export type Resources = { people: number; signs: number; strategy: Strategy };
export type Plan = {
  ids: string[];
  covered: string[];
  missed: string[];
  unknown: string[];
  worst: number | null;
};
export type Solution = {
  plans: Partial<Record<Strategy, Plan>>;
  count: number;
  error: string;
  limited: boolean;
};
export const labels = {
  title: "活动名称",
  city: "城市",
  campus: "场地 / 校区",
  gate: "指定入口",
  wrong: "易误到入口",
  audience: "适用人群",
  arrival: "到场时间",
  where: "到场地点",
  credential: "入场凭证",
  checkin: "签到说明",
  tips: "其他入场要求",
  restriction: "交通调整",
  shift: "值守班次",
};
export type Field = keyof typeof labels;
export type Facts = Record<Field, string>;
export const emptyFacts = () =>
  Object.fromEntries(Object.keys(labels).map((k) => [k, ""])) as Facts;
export type Evidence = {
  node: string;
  tool: string;
  time: number;
  ms: number;
  detail: string;
  ok: boolean;
  run: string;
};
export type Phase =
  | "parse"
  | "gates"
  | "choose"
  | "survey"
  | "routes"
  | "solve"
  | "review"
  | "failed"
  | "cancelled";
export type Channel = "guest" | "staff";
export type PublicInfo = Pick<
  Facts,
  | "title"
  | "audience"
  | "arrival"
  | "where"
  | "credential"
  | "checkin"
  | "tips"
  | "campus"
>;
export type Task = {
  name: string;
  post: Post;
  shift: string;
  contact: string;
  speech: string;
  from: string;
  version: number;
  hash: string;
  nonce: string;
};
export type Release = {
  state: "active" | "paused" | "revoked";
  version: number;
  gate: Place;
  multiGate?: boolean;
  openGates?: Place[];
  recs?: GateRec[];
  gateVersion: number;
  at: number;
  expires: number;
  info: PublicInfo;
  tasks?: Task[];
  signs?: Post[];
  plan?: Plan;
};
export type Card = {
  version: number;
  gate: Place;
  multiGate?: boolean;
  openGates?: Place[];
  recs?: GateRec[];
  info: PublicInfo;
  at: number;
  expires: number;
  training: boolean;
  sandbox?: boolean;
  travel?: TravelMode;
  changed: boolean;
  task?: Omit<Task, "hash" | "nonce">;
  receipts?: Record<string, number>;
};
export type EventData = {
  id: string;
  revision: number;
  mode: "fixture" | "live" | "history";
  travel?: TravelMode;
  multiGate?: boolean;
  openGates?: Place[];
  notice: string;
  supplement: string;
  run: string;
  facts: Facts;
  quotes: Partial<Record<Field, string>>;
  stops: string[];
  resources: Resources;
  phase: Phase;
  gate?: Place;
  gates: Place[];
  wrong?: Place;
  gateVersion: number;
  origins: Place[];
  options: Place[];
  routes: Route[];
  posts: Post[];
  solution: Solution;
  log: Evidence[];
  issue: string;
  guest?: Release;
  staff?: Release;
  guestId: string;
  expires: number;
  approved?: { at: number; revision: number };
  lastPlan?: Plan;
  amend?: string;
  manual?: boolean;
  insight?: string[];
  chat?: ChatTurn[];
};
export type View = EventData & {
  links: { guest?: string; staff?: string[] };
  receipts: Record<string, Record<string, number>>;
};
export const minute = (seconds: number | null | undefined) =>
  seconds == null
    ? "待核"
    : seconds === 0
      ? "0 分钟"
      : seconds < 60
        ? seconds + " 秒"
        : Number((seconds / 60).toFixed(1)) + " 分钟";
export const distText = (m: number | null | undefined) =>
  m == null
    ? ""
    : m >= 1000
      ? (m / 1000).toFixed(2).replace(/\.?0+$/, "") + " km"
      : Math.round(m) + " 米";
export const postRole = (id: string) =>
  id.startsWith("S") ? "指示牌岗" : "志愿者岗";
export const travelLabel: Record<TravelMode, string> = {
  walk: "步行",
  bike: "共享单车 / 骑行",
};
export const selected = (e: EventData) =>
  e.solution.plans[e.resources.strategy];
export function originNames(e: EventData, ids: string[]) {
  return e.origins
    .filter((o) => ids.includes(o.id))
    .map((o) => o.name)
    .join("、");
}
export const strategyNames = {
  risk: "减少绕行",
  coverage: "优先覆盖",
  stable: "少换岗",
  near: "就近布岗",
};
export function makeSpeech(e: EventData, gateName?: string) {
  const g = gateName || e.gate?.name || "当前入口";
  const body =
    e.multiGate && e.facts.where
      ? "入校后请前往" + e.facts.where
      : "请前往" + g;
  return (
    [
      "您好，" + (e.facts.audience || "来宾") + body,
      e.facts.credential,
      e.facts.checkin,
    ]
      .map((s) => s.trim().replace(/[。！!]+$/, ""))
      .filter(Boolean)
      .join("。") + "。"
  );
}
export function diff(a?: Plan, b?: Plan) {
  const old = a?.ids ?? [],
    next = b?.ids ?? [];
  return {
    keep: next.filter((i) => old.includes(i)),
    add: next.filter((i) => !old.includes(i)),
    drop: old.filter((i) => !next.includes(i)),
  };
}
