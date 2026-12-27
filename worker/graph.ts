import { Annotation, StateGraph, START, END } from "@langchain/langgraph";
import { type EventData, type Place, selected } from "../domain/model";
import { buildInsights, candidates, coord, meters } from "../domain/space";
import { solve } from "../domain/solver";
import { parse, resolveGates } from "./ai";
import { Amap, dirConsistent } from "./amap";
import { check, Problem, record, type Env, uid } from "./common";
export const moving = ["parse", "gates", "survey", "routes", "solve"];
export function compute(e: EventData) {
  e.solution = solve(
    e.posts,
    e.routes,
    e.resources,
    e.staff?.state === "active" && e.staff.gateVersion === e.gateVersion
      ? e.staff.plan?.ids
      : [],
  );
  e.insight = buildInsights(e);
  record(
    e,
    "精确枚举",
    e.solution.error ||
      e.solution.count +
        " 个可行组合 · " +
        (selected(e)?.ids.join("、") || "暂未选岗"),
  );
}
export function reset(e: EventData) {
  e.routes = [];
  e.posts = [];
  e.origins = [];
  e.options = [];
  e.solution = { plans: {}, count: 0, error: "", limited: false };
  delete e.lastPlan;
  delete e.approved;
}
export function choose(e: EventData, g: Place, w?: Place) {
  check(
    g && (!w || meters(g.xy, w.xy) > 15),
    "指定入口和误到点应至少相隔 15 米",
  );
  reset(e);
  e.multiGate = false;
  delete e.openGates;
  e.gate = g;
  e.wrong = w;
  e.gateVersion++;
  e.phase = "survey";
  e.issue = "";
  e.facts.gate = g.name;
  e.facts.wrong = w?.name || "";
  record(
    e,
    "入口定位",
    g.name +
      " · " +
      g.xy.join(",") +
      " · " +
      g.source +
      (w ? " / 对照 " + w.name : " / 仅直达"),
  );
}
export function chooseMulti(e: EventData, gates: Place[]) {
  check(gates.length >= 2, "多门分流至少需要 2 处可用入口");
  reset(e);
  e.multiGate = true;
  e.openGates = gates.slice(0, 4);
  e.gate = gates[0];
  delete e.wrong;
  e.gateVersion++;
  e.phase = "survey";
  e.issue = "";
  e.facts.wrong = "";
  record(
    e,
    "多门就近分流",
    "启用 " +
      e.openGates.length +
      " 处开放入口：" +
      e.openGates.map((g) => g.name).join("、"),
  );
}
const Schema = Annotation.Root({
  event: Annotation<EventData>(),
  env: Annotation<Env>(),
  resume: Annotation<{ gate: Place; wrong?: Place } | undefined>(),
  confirm: Annotation<boolean>(),
  ip: Annotation<string | undefined>(),
});
type State = typeof Schema.State;
async function activity({ event: e, env }: State) {
  await parse(e, env);
  e.phase = "gates";
  return { event: e };
}
async function locate({ event: e, env, ip }: State) {
  e.gates = await new Amap(e, env).gates();
  const center = coord(e.amend),
    norm = (s: string) => s.replace(/[()（） ·\-—]/g, "");
  const findGate = (want: string) => {
    if (!want) return undefined;
    const w = norm(want);
    const real = e.gates.filter(
      (g) => !/车场/.test(g.source) && dirConsistent(want, g.xy, center),
    );
    return (
      real.find(
        (g) =>
          g.source.includes("高德门址") &&
          (norm(g.name).endsWith(w) || norm(g.name).includes(w)),
      ) ??
      real.find((g) => /门旁地标/.test(g.source) && norm(g.name).includes(w))
    );
  };
  let target = findGate(e.facts.gate);
  let wrong = e.facts.wrong ? findGate(e.facts.wrong) : undefined;
  const defaultNav = e.gates.find((g) => g.source.includes("高德默认导航落点"));
  if (
    target &&
    !wrong &&
    defaultNav &&
    meters(target.xy, defaultNav.xy) > 180 &&
    (!e.facts.wrong || dirConsistent(e.facts.wrong, defaultNav.xy, center))
  ) {
    wrong = e.facts.wrong
      ? {
          ...defaultNav,
          name: e.facts.campus + " · " + e.facts.wrong + "（高德默认导航落点）",
        }
      : defaultNav;
  }
  if (!target && e.gates.length > 0 && e.facts.gate) {
    const aiPick = await resolveGates(e, env, ip);
    if (aiPick.gate && dirConsistent(e.facts.gate, aiPick.gate.xy, center)) {
      target = aiPick.gate;
      if (
        aiPick.wrong &&
        meters(target.xy, aiPick.wrong.xy) > 120 &&
        (!e.facts.wrong ||
          dirConsistent(e.facts.wrong, aiPick.wrong.xy, center))
      )
        wrong = aiPick.wrong;
      else if (!wrong && defaultNav && meters(target.xy, defaultNav.xy) > 180)
        wrong = defaultNav;
    }
  }
  const openAll =
    !e.facts.gate.trim() || /各.*门|多门|不限|均可/.test(e.facts.gate);
  if (openAll && !e.facts.wrong.trim()) {
    const spaced: Place[] = [];
    for (const g of e.gates.filter((x) => !/车场/.test(x.source))) {
      if (!spaced.some((s) => meters(s.xy, g.xy) < 180)) spaced.push(g);
      if (spaced.length >= 4) break;
    }
    if (spaced.length >= 2) {
      chooseMulti(e, spaced);
      return { event: e };
    }
    if (spaced.length === 1) {
      choose(e, spaced[0]);
      return { event: e };
    }
  }
  if (target && (!wrong || meters(target.xy, wrong.xy) > 15)) {
    choose(e, target, wrong);
  } else {
    e.phase = "choose";
    e.issue ||=
      "通知未指明唯一门名或存在同名候选，请核对入口位置（后续也可随时微调）。";
    record(e, "人工核查", "暂停等待选门 · " + e.gates.length + " 处候选");
  }
  return { event: e };
}
async function investigate({ event: e, env }: State) {
  const map = new Amap(e, env);
  if (e.phase === "survey") await map.survey();
  else await map.nextRoute();
  e.phase = e.routes.length < e.origins.length ? "routes" : "solve";
  return { event: e };
}
function plan({ event: e }: State) {
  e.posts = candidates(e.routes, !!e.multiGate);
  compute(e);
  e.phase = "review";
  return { event: e };
}
function human({ event: e, resume, confirm }: State) {
  if (resume) {
    check(e.phase === "choose", "暂停点已过期", 409);
    choose(e, resume.gate, resume.wrong);
  } else if (confirm) {
    check(e.gate && e.phase === "review", "请先完成空间核查");
    for (const field of [
      "title",
      "arrival",
      "where",
      "audience",
      "credential",
      "checkin",
    ] as const)
      check(
        e.facts[field].trim(),
        "请补齐活动、身份、到场时间地点、凭证和签到说明",
      );
    e.approved = { at: Date.now(), revision: e.revision };
    record(e, "人工确认", "组长核准入口、时间、身份及公开信息");
  }
  return { event: e };
}
// One bounded external stage per invocation. D1 owns the durable cursor, never process memory.
const graph = new StateGraph(Schema)
  .addNode("interpret", activity)
  .addNode("locate", locate)
  .addNode("investigate", investigate)
  .addNode("allocate", plan)
  .addNode("human", human)
  .addConditionalEdges(START, (s: State) =>
    s.resume || s.confirm
      ? "human"
      : s.event.phase === "parse"
        ? "interpret"
        : s.event.phase === "gates"
          ? "locate"
          : s.event.phase === "solve"
            ? "allocate"
            : "investigate",
  )
  .addEdge("interpret", END)
  .addEdge("locate", END)
  .addConditionalEdges("investigate", (s: State) =>
    s.event.phase === "solve" ? "allocate" : END,
  )
  .addEdge("allocate", END)
  .addEdge("human", END)
  .compile();
export async function run(
  e: EventData,
  env: Env,
  resume?: State["resume"],
  confirm = false,
  ip?: string,
) {
  check(
    resume || confirm || moving.includes(e.phase),
    "该分析已暂停或完成",
    409,
  );
  try {
    const outcome = await graph.invoke(
      { event: e, env, resume, confirm, ip },
      { configurable: { thread_id: e.id + ":" + e.run } },
    );
    Object.assign(e, outcome.event);
  } catch (err) {
    if (resume || confirm) throw err;
    e.issue =
      err instanceof Problem
        ? err.message
        : "分析中断，可手动补充或重试当前步骤。";
    record(e, "运行中断", e.issue, Date.now(), false);
    e.phase = "failed";
  }
}
export function reroute(e: EventData) {
  reset(e);
  e.run = uid();
  e.phase = "gates";
  delete e.gate;
  delete e.wrong;
  e.gates = [];
  e.issue = "";
}
