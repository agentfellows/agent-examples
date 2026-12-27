// The planner: one Node process with no build step. It holds the keys,
// serves the page and the renderer, and relays what the page asks for.

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { createClient } from "@agentfellows/sdk";
import { createApp } from "./app.js";

function env(name, fallback) {
  const value = process.env[name]?.trim() || fallback;
  if (value === undefined) {
    console.error(`planner: set ${name}`);
    process.exit(1);
  }
  return value;
}

/** A key from the variable, or from the file named by the same variable with _FILE. */
async function key(name, fallback) {
  const file = process.env[`${name}_FILE`]?.trim();
  if (!process.env[name]?.trim() && file) return (await readFile(file, "utf8")).trim();
  return env(name, fallback);
}

const baseUrl = env("FELLA_URL", "http://127.0.0.1:7080");
const main = await key("FELLA_KEY");
// The key that answers canvases and does nothing else. When it is not given,
// the main key answers too, and it needs the scope runs:answer as well.
const hasAnswerKey = process.env.PLANNER_ANSWER_KEY || process.env.PLANNER_ANSWER_KEY_FILE;
const answerKey = hasAnswerKey ? await key("PLANNER_ANSWER_KEY") : main;

// The renderer is plain ES modules, so the page loads them as they are.
const rendererDir = `${dirname(createRequire(import.meta.url).resolve("@agentfellows/canvas/package.json"))}/renderer`;

const port = Number(env("PLANNER_PORT", "7100"));
createApp({
  fella: createClient({ baseUrl, key: main }),
  answers: createClient({ baseUrl, key: answerKey }),
  agent: env("PLANNER_AGENT"),
  rendererDir,
}).listen(port, "127.0.0.1", () => {
  console.log(`planner: http://localhost:${port}`);
});
