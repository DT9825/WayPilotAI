import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.argv[2] || "http://127.0.0.1:8787";
const api = base + "/api/v1/";
let session = "";
async function req(
  path,
  data,
  { status = 200, key = randomUUID(), task, owner = true } = {},
) {
  const r = await fetch(api + path, {
    method: data ? "POST" : "GET",
    headers: {
      Origin: base,
      ...(owner ? { Cookie: session } : {}),
      "Content-Type": "application/json",
      "Idempotency-Key": key,
      ...(task ? { "X-Task": task } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (owner) session = r.headers.get("set-cookie")?.split(";")[0] || session;
  const body = await r.json();
  assert.equal(
    r.status,
    status,
    path.split("/")[0] + " " + (body.message || r.status),
  );
  return body;
}
const sessionData = await req("session");
let e = await req(
  "events",
  {
    mode: "fixture",
    notice: "",
    resources: { people: 3, signs: 1, strategy: "risk" },
  },
  { status: 201 },
);
const path = "events/" + e.id;
async function act(kind, params = {}, opt = {}) {
  const v = await req(path, { revision: e.revision, kind, ...params }, opt);
  if (v.id) e = v;
  return v;
}
assert.equal(e.solution.plans.risk.covered.length, 5);
await req(path, undefined, { owner: false, status: 403 });
const key = randomUUID(),
  params = {
    kind: "resources",
    revision: e.revision,
    resources: { people: 2, signs: 1, strategy: "risk" },
  };
const logs = e.log.length;
e = await req(path, params, { key });
assert.deepEqual(e.solution.plans.risk.ids, ["P1", "P3", "S1"]);
assert.equal(e.log.length, logs + 1);
assert.equal((await req(path, params, { key })).revision, e.revision);
await req(path, params, { status: 409 });
await req(path, { ...params, kind: "gate" }, { key, status: 409 });
console.log("OK owner isolation, repeat, stale revision, local-only solver");
const publish = (channel, extra = {}, status = 200) =>
  act(
    "release",
    {
      channel,
      expires: Date.now() + 86400000,
      gateVersion: e.gateVersion,
      approved: true,
      ...extra,
    },
    { status },
  );
await publish("guest");
const publicLink = e.links.guest;
const getGuest = (status = 200) =>
  req("guest/" + publicLink.split("/").at(-1), undefined, {
    status,
    owner: false,
  });
const guest = await getGuest();
assert.equal(guest.training, true);
assert.equal(guest.task, undefined);
assert.equal(guest.info.shift, undefined);
assert.equal(guest.info.credential, "参赛证");
const assign = (speech = "请前往南门") => ({
  reviewed: true,
  shift: "7—9",
  contact: "测试组长",
  assignments: [
    { name: "甲", post: "P1", speech },
    { name: "乙", post: "P3", speech: "引导" },
  ],
});
await publish("staff", assign(), 422);
for (const p of e.posts)
  await act("post", { ...p, type: p.id[0], verified: true });
await publish("staff", assign());
const [a, b] = e.links.staff.map((link) => link.split("/").at(-1));
const task = (t, status = 200) =>
  req("task", undefined, { task: t, status, owner: false });
const receive = (t, version, kind = "received", status = 200) =>
  req("task/receipts", { kind, version }, { task: t, status, owner: false });
assert.equal((await task(a)).task.name, "甲");
assert.ok(!JSON.stringify(await task(a)).includes("乙"));
assert.ok(!JSON.stringify(await getGuest()).includes("测试组长"));
await task(publicLink.split("/").at(-1), 403);
await req("guest/" + a, undefined, { owner: false, status: 403 });
await receive(a, 1, "arrived", 422);
const receipt = await receive(a, 1);
assert.equal(
  receipt.receipts.received,
  (await receive(a, 1)).receipts.received,
);
await receive(a, 1, "arrived");
assert.ok((await req(path)).receipts.P1.arrived);
console.log(
  "OK independent QR grants, publication guards and receipt idempotency",
);
await publish("staff", assign("新版引导"));
assert.equal(e.links.staff[0].split("/").at(-1), a);
assert.equal((await task(a)).task.version, 2);
assert.equal((await task(b)).task.version, 1);
await receive(a, 1, "received", 409);
await act("resources", {
  resources: { people: 1, signs: 1, strategy: "risk" },
});
await publish("staff", {
  ...assign(),
  assignments: assign().assignments.slice(0, 1),
});
await task(b, 403);
assert.equal((await getGuest()).version, 1);
await act("pause", { channel: "both" });
await task(a, 410);
await getGuest(410);
await publish("guest");
assert.equal(publicLink, e.links.guest);
assert.equal((await getGuest()).version, 2);
await act("revoke", { channel: "guest" });
await getGuest(410);
await publish("guest");
assert.notEqual(publicLink, e.links.guest);
await getGuest(403);
await act("revoke", { channel: "both" });
console.log("OK reassign, remove, stale receipt, pause, republish and revoke");
