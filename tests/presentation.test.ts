import assert from "node:assert/strict";
import test from "node:test";
import type { Card, Place, XY } from "../domain/model";
import {
  overlap,
  placeLabels,
  venueBounds,
  type Box,
  type Label,
} from "../web/mapLayout";
import { passContent } from "../web/pass";

function mark(
  kind: string,
  x: number,
  y: number,
  w: number,
  h: number,
  selected = false,
): Label {
  return { kind, x, y, w, h, selected };
}
function checkVisible(placed: (Box | null)[], bounds: Box, blocked: Box[]) {
  const taken = blocked.slice();
  for (const r of placed) {
    if (!r) continue;
    assert.ok(
      r.x >= bounds.x &&
        r.y >= bounds.y &&
        r.x + r.w <= bounds.x + bounds.w &&
        r.y + r.h <= bounds.y + bounds.h,
    );
    assert.ok(!taken.some((other) => overlap(r, other, 0)));
    taken.push(r);
  }
}
test("coincident gate, post, origin and cost are laid out independently of input order", () => {
  const bounds = { x: 410, y: 10, w: 700, h: 610 };
  const marks = [
    mark("routeCost", 740, 310, 144, 24),
    mark("bus", 746, 319, 118, 33),
    mark("gate", 740, 310, 144, 35),
    mark("post", 740, 310, 34, 34, true),
  ];
  const placed = placeLabels(marks, bounds);
  checkVisible(placed, bounds, []);
  assert.equal(placed.filter(Boolean).length, marks.length);
  assert.deepEqual(placed[3], { x: 723, y: 293, w: 34, h: 34 });
  assert.deepEqual(placeLabels([...marks].reverse(), bounds).reverse(), placed);
});
test("small screen preserves the selected post, avoids controls, skips offscreen labels", () => {
  const bounds = { x: 6, y: 6, w: 367, h: 268 };
  const controls = [
    { x: 10, y: 10, w: 195, h: 35 },
    { x: 295, y: 10, w: 70, h: 44 },
    { x: 320, y: 60, w: 49, h: 114 },
  ];
  const labels = [
    mark("gate", 50, 70, 126, 24),
    mark("bus", 50, 70, 109, 27),
    mark("post", 50, 70, 25, 25, true),
    mark("gate", 337, 93, 112, 24),
    mark("post", 336, 93, 25, 25),
    mark("metro", -20, 120, 135, 21),
  ];
  const placed = placeLabels(labels, bounds, controls);
  checkVisible(placed, bounds, controls);
  assert.ok(placed[2] && placed[3] && placed[4]);
  assert.equal(placed[5], null);
});
test("labels never collide when the available view or zoom changes", () => {
  for (const w of [308, 394, 701, 1170]) {
    const view = { x: 10, y: 10, w, h: 380 };
    const block = [{ x: w / 2 - 75, y: 320, w: 150, h: 60 }];
    for (const zoom of [0.04, 0.5, 1, 2, 4]) {
      const marks = Array.from({ length: 20 }, (_, i) =>
        mark(
          ["post", "gate", "metro", "routeCost"][i % 4],
          w / 2 + zoom * ((i % 5) - 2) * 40,
          178 + zoom * ((i % 3) - 1) * 47,
          i % 4 ? 119 : 30,
          28,
          i === 0,
        ),
      );
      const pivot = mark("post", w / 2, 178, 30, 28, true);
      marks[0] = pivot;
      const result = placeLabels(marks, view, block);
      assert.deepEqual(result[0], {
        x: Math.round(w / 2 - 15),
        y: 164,
        w: 30,
        h: 28,
      });
      marks.forEach(({ x, y }, i) => {
        if (x < view.x || x > view.x + w || y < view.y || y > view.y + view.h)
          assert.equal(result[i], null);
      });
      checkVisible(result, view, block);
    }
  }
});
test("venue envelope needs actual local points and excludes unrelated destinations", () => {
  const center: XY = [113, 23],
    gate: XY = [113.003, 22.999],
    other: XY = [115, 25];
  assert.equal(venueBounds(undefined, [gate]), undefined);
  assert.equal(venueBounds(center, [other]), undefined);
  const area = venueBounds(center, [gate], other)!;
  assert.deepEqual(area, venueBounds(center, [gate]));
  assert.ok(
    area.nw[0] < center[0] &&
      area.nw[1] > center[1] &&
      area.se[0] > gate[0] &&
      area.se[1] < gate[1],
  );
});
const gate: Place = {
  name: "访客南门",
  id: "s",
  xy: [113, 23],
  kind: "gate",
  source: "测试",
  address: "校园路",
};
const sample: Card = {
  version: 2,
  gate,
  info: {
    title: "预约参观",
    campus: "测试校区",
    audience: "参观者",
    arrival: "活动日 09:00 前",
    credential: "预约凭证",
    where: "服务台",
    checkin: "出示预约码",
    tips: "携带证件",
  },
  at: 1,
  expires: 2,
  training: false,
  changed: false,
};
test("guest poster has admission fields and never suggests a single mandatory gate for a multi-gate release", () => {
  const guest = passContent(sample);
  assert.equal(guest.role, "来宾导航卡");
  assert.ok(
    guest.rows.some(
      ([label, value]) => label === "指定入口" && value === gate.name,
    ),
  );
  assert.ok(
    guest.rows.some(
      ([label, value]) => label === "注意事项" && value === sample.info.tips,
    ),
  );
  const multi = passContent({
    ...sample,
    multiGate: true,
    recs: [
      {
        originName: "西站",
        originId: "W",
        gate,
        kind: "bus",
        m: 123,
        s: 60,
        savedM: null,
        savedS: null,
      },
    ],
  });
  assert.ok(multi.rows.some(([label]) => label === "就近入口"));
  assert.ok(!multi.rows.some(([label]) => label === "指定入口"));
  assert.ok(
    !passContent({ ...sample, multiGate: true, recs: [] }).rows.some(
      ([label]) => label === "指定入口",
    ),
  );
});
test("personal poster identifies one volunteer, place, shift, speech and sandbox restrictions", () => {
  const task: NonNullable<Card["task"]> = {
    name: "测试员",
    version: 1,
    post: {
      id: "P1",
      name: "西路口",
      xy: [113, 23],
      origins: [],
      facing: "面向西站",
      verified: true,
      rule: "normal",
    },
    from: "西站",
    speech: "请前往南门",
    shift: "07:30–09:15",
    contact: "内部联络",
  };
  const staff = passContent({ ...sample, task, sandbox: true });
  const content = JSON.stringify(staff);
  assert.equal(staff.role, "志愿者任务卡");
  for (const field of [
    task.name,
    task.post.id,
    task.shift,
    task.speech,
    task.post.name,
    task.post.facing,
    "注意事项",
    "历史案例",
  ])
    assert.ok(content.includes(field));
  assert.ok(!content.includes(task.contact));
  assert.ok(!JSON.stringify(passContent(sample)).includes(task.name));
  assert.match(passContent({ ...sample, training: true }).notice, /合成演练/);
});
