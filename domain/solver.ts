import type { Plan, Post, Route, Resources, Solution } from "./model";
import { meters } from "./space";
export function solve(
  posts: Post[],
  routes: Route[],
  res: Resources,
  old: string[] = [],
): Solution {
  const all = routes.map((r) => r.origin.id),
    costs = new Map(routes.map((r) => [r.origin.id, r.extra]));
  const result: Solution = { plans: {}, count: 0, error: "", limited: false };
  if (posts.length > 6) throw Error("最多 6 个候选岗");
  const feasible: Plan[] = [];
  const count = (ps: Post[], type: string) =>
    ps.filter((p) => p.id.startsWith(type)).length;
  for (let mask = 0; mask < 1 << posts.length; mask++) {
    const picked = posts.filter((_, i) => mask & (1 << i));
    if (count(picked, "P") > res.people || count(picked, "S") > res.signs)
      continue;
    const ids = picked.map((p) => p.id).sort();
    if (
      posts.some((p) => p.rule === "lock" && !ids.includes(p.id)) ||
      picked.some(
        (p) => p.rule === "ban" || p.conflicts?.some((i) => ids.includes(i)),
      )
    )
      continue;
    const covered = all.filter((i) =>
        picked.some((p) => p.origins.includes(i)),
      ),
      missed = all.filter((i) => !covered.includes(i));
    const unknown = missed.filter((i) => costs.get(i) == null),
      known = missed.flatMap((i) => costs.get(i) ?? []);
    feasible.push({
      ids,
      covered,
      missed,
      unknown,
      worst: !missed.length ? 0 : known.length ? Math.max(...known) : null,
    });
  }
  result.count = feasible.length;
  if (!feasible.length) {
    const locks = posts.filter((p) => p.rule === "lock");
    const missing = [
      ["P", res.people, "名志愿者"],
      ["S", res.signs, "块指示牌"],
    ] as const;
    result.error =
      "必守岗 " +
      locks.map((p) => p.id).join("、") +
      " " +
      (missing
        .map(([t, n, u]) =>
          count(locks, t) > n ? "还缺 " + (count(locks, t) - n) + " " + u : "",
        )
        .filter(Boolean)
        .join("，") || "存在互斥，请解除锁定");
    return result;
  }
  const choices = feasible.filter(
    (p) =>
      !feasible.some(
        (q) =>
          q.covered.length > p.covered.length &&
          p.covered.every((x) => q.covered.includes(x)),
      ),
  );
  result.limited = choices.some((p) => p.worst === null);
  const cover = (a: Plan, b: Plan) => b.covered.length - a.covered.length;
  const risk = (a: Plan, b: Plan) =>
    result.limited ? 0 : (a.worst ?? 0) - (b.worst ?? 0);
  const tie = (a: Plan, b: Plan) =>
    a.ids.length - b.ids.length || a.ids.join().localeCompare(b.ids.join());
  const best = (a: Plan, b: Plan) => risk(a, b) || cover(a, b) || tie(a, b);
  result.plans.risk = [...choices].sort(best)[0];
  result.plans.coverage = [...choices].sort(
    (a, b) => cover(a, b) || risk(a, b) || tie(a, b),
  )[0];
  const kept = (p: Plan) => p.ids.filter((i) => old.includes(i)).length;
  result.plans.stable = [...feasible].sort(
    (a, b) => kept(b) - kept(a) || best(a, b),
  )[0];
  // Along-route distance remaining from the post, with a straight-line connector to the nearest vertex.
  const remaining = (p: Post) =>
    Math.min(
      ...routes
        .filter((r) => p.origins.includes(r.origin.id))
        .map((r) => {
          let d = 0,
            best = Infinity,
            left = Infinity;
          const path = r.direct.path;
          for (let i = path.length - 1; i >= 0; i--) {
            if (i < path.length - 1) d += meters(path[i], path[i + 1]);
            const gap = meters(path[i], p.xy);
            if (gap < best) {
              best = gap;
              left = d + gap;
            }
          }
          return left;
        }),
    );
  const order = posts
    .map((p) => ({ id: p.id, d: remaining(p) }))
    .sort((a, b) => a.d - b.d);
  const score = (p: Plan) =>
    order.reduce((v, item) => 2 * v + Number(p.ids.includes(item.id)), 0);
  result.plans.near = [...feasible].sort(
    (a, b) => score(b) - score(a) || tie(a, b),
  )[0];
  return result;
}
