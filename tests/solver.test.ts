import test from "node:test";
import assert from "node:assert/strict";
import { event } from "../worker/actions";
import { solve } from "../domain/solver";
import {
  assess,
  buildInsights,
  candidates,
  divergence,
  leg,
} from "../domain/space";
import { distText, makeSpeech, type Strategy, type XY } from "../domain/model";
import { dirConsistent } from "../worker/amap";
const sample = () =>
  event("1", {
    mode: "fixture",
    resources: { people: 3, signs: 1, strategy: "risk" },
    notice: "",
  });
for (const [people, strategy, ids, count, worst, covered] of [
  [3, "risk", "P1,P2,P3,S1", 8, 0, 5],
  [2, "risk", "P1,P3,S1", 6, 240, 3],
  [2, "coverage", "P1,P2,S1", 6, 900, 4],
  [0, "risk", undefined, 0, undefined, undefined],
] as const)
  test(people + " people " + strategy, () => {
    const e = sample(),
      s = solve(e.posts, e.routes, { people, signs: 1, strategy }),
      plan = s.plans[strategy as Strategy];
    assert.equal(s.count, count);
    assert.equal(plan?.ids.join(), ids);
    assert.equal(plan?.worst, worst);
    assert.equal(plan?.covered.length, covered);
    if (!people) assert.match(s.error, /还缺 1 名志愿者/);
  });
test("duplicate coverage, incompatible posts and all unknown costs", () => {
  const { posts, routes, resources } = sample();
  routes.forEach((r) => (r.extra = null));
  posts[2].origins.push(...posts[1].origins);
  posts[1].conflicts = ["P3"];
  const sol = solve(posts, routes, { ...resources, signs: 0 });
  assert.equal(sol.plans.risk!.worst, null);
  assert.deepEqual(sol.plans.risk!.ids, ["P1", "P3"]);
  assert.equal(sol.plans.coverage!.covered.length, 4);
  assert.equal(solve([], [], resources).plans.risk!.worst, 0);
});
test("real meter sampling: split vs shallow jitter and endpoint", () => {
  const a: XY[] = [
      [113, 23],
      [113.001, 23],
      [113.002, 23],
    ],
    b: XY[] = [
      [113, 23],
      [113.001, 23],
      [113.001, 23.002],
    ];
  const d = divergence(a, b)!;
  assert.ok(d.split[0] > 113.0005 && d.split[0] < 113.0011);
  assert.equal(divergence(a, a), undefined);
  assert.equal(divergence(a, b.slice(0, 2)), undefined);
  assert.equal(
    divergence(a, [
      [113, 23.00001],
      [113.002, 23.00001],
    ]),
    undefined,
  );
});
test("no false zero on missing, invalid and prohibited legs", () => {
  const e = sample(),
    { origin, direct, wrong, via, fix } = e.routes[3];
  assert.equal(assess(origin, direct, wrong, via).extra, null);
  assert.equal(assess(origin, direct, wrong, via, fix, true).extra, null);
  assert.equal(
    assess(origin, { ...direct, s: 9999 }, wrong, via, fix).extra,
    null,
  );
  const bad = leg(origin, wrong!, "test", {
    route: {
      paths: [
        {
          duration: "10",
          distance: "12",
          steps: [{ polyline: "113,23;113.1,23" }],
        },
      ],
    },
  });
  assert.equal(bad.status, "review");
});
test("makeSpeech strips empty segments and candidates extracts posts", () => {
  const e = sample();
  e.facts.credential = "";
  e.facts.checkin = "服务台签到。";
  assert.equal(makeSpeech(e), "您好，外校选手请前往海岚大学南门。服务台签到。");
  const generated = candidates(e.routes);
  assert.ok(generated.length >= 3 && generated.length <= 6);
  assert.ok(
    generated.some((p) => p.id.startsWith("P")) &&
      generated.some((p) => p.id.startsWith("S")),
  );
});
test("compass gate consistency, distance formatting and spatial insights", () => {
  const center: XY = [113.281465, 23.106027];
  assert.equal(dirConsistent("西南门", [113.281909, 23.104891], center), true);
  assert.equal(dirConsistent("滨江路北门", [113.28065, 23.1095], center), true);
  assert.equal(
    dirConsistent("滨江路北门", [113.281909, 23.104891], center),
    false,
  );
  assert.equal(dirConsistent("西南门", [113.28065, 23.1095], center), false);
  assert.equal(distText(726), "726 米");
  assert.equal(distText(1480), "1.48 km");
  const e = sample();
  assert.ok((e.insight?.length ?? 0) >= 2);
  e.multiGate = true;
  e.openGates = e.gates;
  e.routes.forEach((r, i) => {
    r.targetGate = e.gates[i % 2];
  });
  const multiPosts = candidates(e.routes, true);
  assert.equal(multiPosts.length, 2);
  assert.ok(buildInsights(e).some((s) => s.includes("多门开放智能分流")));
});
