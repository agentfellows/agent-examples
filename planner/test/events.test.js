import assert from "node:assert/strict";
import { test } from "node:test";
import { frame, frames, passes } from "../src/events.js";

test("the page is given canvases, answers and the end of the run, and nothing else", () => {
  assert.equal(passes({ type: "CUSTOM", name: "canvas" }), true);
  assert.equal(passes({ type: "CUSTOM", name: "canvas_answer" }), true);
  assert.equal(passes({ type: "RUN_FINISHED" }), true);
  for (const event of [
    { type: "RUN_STARTED" },
    { type: "TEXT_MESSAGE_CONTENT", delta: "a secret thought" },
    { type: "TOOL_CALL_ARGS", delta: "{}" },
    { type: "CUSTOM", name: "cost" },
    { type: "CUSTOM", name: "approval" },
    { type: "RUN_ERROR" },
  ]) {
    assert.equal(passes(event), false, JSON.stringify(event));
  }
});

test("a frame carries how many events were read, for a browser that reconnects", () => {
  assert.equal(frame(3, { type: "RUN_FINISHED" }), 'id: 3\ndata: {"type":"RUN_FINISHED"}\n\n');
});

test("frames skip what the page already has and what it may not see", () => {
  const events = [
    { key: "a", event: { type: "RUN_STARTED" } },
    { key: "b", event: { type: "CUSTOM", name: "canvas", value: { n: 1 } } },
    { key: "c", event: { type: "TEXT_MESSAGE_CONTENT", delta: "x" } },
    { key: "d", event: { type: "CUSTOM", name: "canvas_answer", value: { n: 1 } } },
    { key: "e", event: { type: "RUN_FINISHED" } },
  ];
  assert.deepEqual(
    frames(events, 0).map((f) => f.split("\n")[0]),
    ["id: 2", "id: 4", "id: 5"],
  );
  assert.deepEqual(
    frames(events, 3).map((f) => f.split("\n")[0]),
    ["id: 4", "id: 5"],
  );
});
