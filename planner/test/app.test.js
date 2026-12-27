// The routes, against a stand-in for AgentFellows: no model, no real server.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { createClient } from "@agentfellows/sdk";
import { createApp } from "../src/app.js";
import { labelOf } from "../src/visitors.js";

const RUN = "11111111-1111-4111-8111-111111111111";
const NEXT = "22222222-2222-4222-8222-222222222222";
const AGENT = "33333333-3333-4333-8333-333333333333";
const ALICE = "a".repeat(32);
const BOB = "b".repeat(32);

/** What the stand-in AgentFellows was asked, and what it keeps for each run. */
const asked = [];
const labels = new Map([
  [RUN, [labelOf(ALICE), "origin:planner"]],
  [NEXT, [labelOf(ALICE), "origin:planner"]],
]);
const events = [
  { key: "run.started", event: { type: "RUN_STARTED" } },
  { key: "tool", event: { type: "TOOL_CALL_ARGS", delta: "{}" } },
  { key: "canvas.1", event: { type: "CUSTOM", name: "canvas", value: { n: 1, text: "A plan" } } },
  { key: "cost", event: { type: "CUSTOM", name: "cost", value: {} } },
  { key: "end", event: { type: "RUN_FINISHED" } },
];

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const fellaServer = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  let body = "";
  for await (const chunk of req) body += chunk;
  asked.push({ method: req.method, path: url.pathname, query: url.search, auth: req.headers.authorization, body });
  const run = url.pathname.match(/^\/v1\/runs\/([^/]+)/)?.[1];
  if (req.method === "POST" && url.pathname === "/v1/runs") {
    return json(res, 201, { id: RUN, labels: JSON.parse(body).labels });
  }
  if (url.pathname === "/v1/runs" && req.method === "GET") {
    // Newest first: the run the agent was woken into comes before the first.
    return json(res, 200, { runs: [{ id: NEXT }, { id: RUN }] });
  }
  if (url.pathname.endsWith("/ag-ui")) return json(res, 200, { events, ended: true });
  if (req.method === "PUT") {
    if (JSON.parse(body).choice === "again") {
      return json(res, 409, { error: { code: "already_answered", message: "Answered.", answer: { choice: "pg" } } });
    }
    return json(res, 200, { status: "answered", answer: JSON.parse(body), woken: true });
  }
  if (run && labels.has(run)) return json(res, 200, { id: run, labels: labels.get(run) });
  json(res, 404, { error: { code: "not_found", message: "No." } });
});

let app;
let base;
before(async () => {
  await new Promise((ok) => fellaServer.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${fellaServer.address().port}`;
  app = createApp({
    fella: createClient({ baseUrl: url, key: "key-main" }),
    answers: createClient({ baseUrl: url, key: "key-answers" }),
    agent: AGENT,
    rendererDir: new URL("../node_modules/@agentfellows/canvas/renderer", import.meta.url).pathname,
  });
  await new Promise((ok) => app.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => {
  app.close();
  fellaServer.close();
});

const as = (visitor) => ({ cookie: `visitor=${visitor}`, "content-type": "application/json" });

test("starting a plan marks the run with the visitor and gives a new visitor a cookie", async () => {
  asked.length = 0;
  const res = await fetch(`${base}/api/plans`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ task: "Plan our move" }),
  });
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { run: RUN });
  const cookie = res.headers.get("set-cookie");
  assert.match(cookie, /^visitor=[0-9a-f]{32}; HttpOnly/);
  const start = asked.find((a) => a.method === "POST");
  assert.equal(start.auth, "Bearer key-main");
  const body = JSON.parse(start.body);
  assert.equal(body.agent_id, AGENT);
  assert.equal(body.task, "Plan our move");
  assert.ok(body.labels.includes(labelOf(cookie.match(/visitor=([0-9a-f]+)/)[1])));
});

test("an empty or very long task is refused before the server is asked", async () => {
  asked.length = 0;
  for (const task of ["", "  ", "x".repeat(1001)]) {
    const res = await fetch(`${base}/api/plans`, { method: "POST", headers: as(ALICE), body: JSON.stringify({ task }) });
    assert.equal(res.status, 400);
  }
  assert.equal(asked.length, 0);
});

test("the events route follows the run and passes only canvases and the end", async () => {
  asked.length = 0;
  const res = await fetch(`${base}/api/plans/${RUN}/events`, { headers: as(ALICE) });
  assert.equal(res.headers.get("content-type"), "text/event-stream");
  const text = await res.text();
  const data = text.split("\n").filter((l) => l.startsWith("data: ")).map((l) => JSON.parse(l.slice(6)));
  assert.deepEqual(data.map((e) => e.type), ["CUSTOM", "RUN_FINISHED"]);
  assert.equal(data[0].name, "canvas");
  assert.ok(!text.includes("TOOL_CALL"));
  assert.ok(!text.includes("cost"));
  const read = asked.find((a) => a.path.endsWith("/ag-ui"));
  assert.match(read.query, /known=0/);
  assert.match(read.query, /wait=20/);
});

test("a browser that reconnects goes on from the last event it had", async () => {
  asked.length = 0;
  const res = await fetch(`${base}/api/plans/${RUN}/events`, { headers: { ...as(ALICE), "last-event-id": "3" } });
  await res.text();
  assert.match(asked.find((a) => a.path.endsWith("/ag-ui")).query, /known=3/);
});

test("another visitor cannot follow, answer or look past a run that is not theirs", async () => {
  asked.length = 0;
  for (const [path, init] of [
    [`events`, {}],
    [`next`, {}],
    [`choice`, { method: "POST", body: JSON.stringify({ n: 1, sourceComponentId: "decision_1", context: { choice: "pg" } }) }],
  ]) {
    const res = await fetch(`${base}/api/plans/${RUN}/${path}`, { headers: as(BOB), ...init });
    assert.equal(res.status, 404, path);
  }
  // A visitor with no cookie at all is a stranger as well.
  const res = await fetch(`${base}/api/plans/${RUN}/choice`, { method: "POST", body: "{}" });
  assert.equal(res.status, 404);
  assert.equal(asked.filter((a) => a.method === "PUT").length, 0);
});

test("a choice goes to the answer endpoint with the key that only answers", async () => {
  asked.length = 0;
  const res = await fetch(`${base}/api/plans/${RUN}/choice`, {
    method: "POST",
    headers: as(ALICE),
    body: JSON.stringify({ n: 1, sourceComponentId: "decision_1", context: { choice: null, declined: true, note: "Neither" } }),
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).woken, true);
  const put = asked.find((a) => a.method === "PUT");
  assert.equal(put.path, `/v1/runs/${RUN}/canvases/1/answers/decision_1`);
  assert.equal(put.auth, "Bearer key-answers");
  assert.deepEqual(JSON.parse(put.body), { choice: null, declined: true, note: "Neither" });
});

test("the server's refusal reaches the page with its status", async () => {
  const res = await fetch(`${base}/api/plans/${RUN}/choice`, {
    method: "POST",
    headers: as(ALICE),
    body: JSON.stringify({ n: 1, sourceComponentId: "decision_1", context: { choice: "again" } }),
  });
  assert.equal(res.status, 409);
  assert.deepEqual((await res.json()).error.answer, { choice: "pg" });
});

test("a choice without a canvas number or a block is refused", async () => {
  asked.length = 0;
  const res = await fetch(`${base}/api/plans/${RUN}/choice`, {
    method: "POST",
    headers: as(ALICE),
    body: JSON.stringify({ n: "1; drop", sourceComponentId: "../x", context: {} }),
  });
  assert.equal(res.status, 400);
  assert.equal(asked.filter((a) => a.method === "PUT").length, 0);
});

test("next is the run the agent was woken into", async () => {
  const res = await fetch(`${base}/api/plans/${RUN}/next`, { headers: as(ALICE) });
  assert.deepEqual(await res.json(), { run: NEXT });
  const last = await fetch(`${base}/api/plans/${NEXT}/next`, { headers: as(ALICE) });
  assert.deepEqual(await last.json(), { run: null });
});

test("the page holds no key and calls no AgentFellows address", async () => {
  const page = await fetch(base).then((r) => r.text());
  const script = await fetch(`${base}/app.js`).then((r) => r.text());
  for (const text of [page, script]) {
    assert.ok(!text.includes("key-main") && !text.includes("key-answers"));
    assert.ok(!/\/v1\//.test(text));
    assert.ok(!text.includes("127.0.0.1"));
  }
  // Every path the script names is one of this app's own routes (or the
  // renderer's files), and none is an address of another host.
  const paths = [...script.matchAll(/[`"'](\/[a-z][^`"']*)[`"']/g)].map((m) => m[1]);
  assert.ok(paths.length >= 4);
  for (const path of paths) assert.match(path, /^\/(api\/plans|canvas\/canvas\.js|results\/v2\/)/);
  assert.ok(!/https?:\/\//.test(script.replace(/\/\/.*$/gm, "")));
  const res = await fetch(base);
  assert.match(res.headers.get("content-security-policy"), /connect-src 'self'/);
});

test("the renderer is served from the package, and nothing else is", async () => {
  const ok = await fetch(`${base}/canvas/canvas.js`);
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /agent-canvas/);
  const block = await fetch(`${base}/canvas/blocks/index.js`);
  assert.equal(block.status, 200);
  for (const path of ["/canvas/../package.json", "/canvas/%2e%2e/package.json", "/canvas/package.json"]) {
    const res = await fetch(`${base}${path}`);
    assert.notEqual(res.status, 200, path);
  }
  assert.ok((await readFile(new URL("../public/index.html", import.meta.url), "utf8")).length > 0);
});
