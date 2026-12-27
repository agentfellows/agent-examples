// Makes the planner agent on your system, with canvases switched on, and
// prints its id for PLANNER_AGENT. A name that exists is left as it is.
//
//   FELLA_URL=... FELLA_KEY_FILE=... node scripts/setup.js
//
// PLANNER_PROFILE names the provider profile (the project's only one when
// not given), PLANNER_MODEL the model, PLANNER_HARNESS the harness
// (claude-code by default) and PLANNER_NAME the agent's name.
//
// A planner only shows canvases, so it is given no built-in tools of its
// harness (`builtins: none`): no shell and no files, only the server's
// tools. It then never waits on a command for someone's approval. pi
// reaches tools through its shell, so on pi the harness keeps its own.

import { readFile } from "node:fs/promises";
import { createClient, orThrow } from "@agentfellows/sdk";

const url = process.env.FELLA_URL?.trim() || "http://127.0.0.1:7080";
const file = process.env.FELLA_KEY_FILE?.trim();
const key = process.env.FELLA_KEY?.trim() || (file ? (await readFile(file, "utf8")).trim() : "");
if (!key) {
  console.error("setup: set FELLA_KEY, or FELLA_KEY_FILE with the project's key");
  process.exit(1);
}
const fella = createClient({ baseUrl: url, key });
const name = process.env.PLANNER_NAME?.trim() || "Planner";

const members = await orThrow(fella.GET("/v1/members"));
const existing = members.members.find((m) => m.kind === "agent" && m.name === name);
if (existing) {
  console.error(`setup: ${name} exists already; its id is below. Change its settings in the console.`);
  console.log(existing.id);
  process.exit(0);
}

const { profiles } = await orThrow(fella.GET("/v1/profiles"));
const wanted = process.env.PLANNER_PROFILE?.trim();
const profile = wanted ? profiles.find((p) => p.name === wanted) : profiles.length === 1 ? profiles[0] : undefined;
if (!profile) {
  console.error("setup: set PLANNER_PROFILE to the name of one of your provider profiles");
  process.exit(1);
}

const { groups } = await orThrow(fella.GET("/v1/groups"));
const group =
  groups.find((g) => g.name === "Planners") ??
  (await orThrow(fella.POST("/v1/groups", { body: { name: "Planners" } })));
const agent = await orThrow(
  fella.POST("/v1/members", { body: { kind: "agent", name, group_id: group.id } }),
);

// The harnesses that can run without their own tools.
const NO_SHELL_HARNESSES = ["claude-code", "opencode", "kodelet", "goose"];
const harness = process.env.PLANNER_HARNESS?.trim() || "claude-code";

await orThrow(
  fella.PUT("/v1/agents/{id}/settings", {
    params: { path: { id: agent.id } },
    body: {
      instructions: await readFile(new URL("../instructions.md", import.meta.url), "utf8"),
      profile_id: profile.id,
      model: process.env.PLANNER_MODEL?.trim() || undefined,
      harness,
      builtins: NO_SHELL_HARNESSES.includes(harness) ? "none" : undefined,
      canvas: "on",
      daily_budget_usd: 2,
      run_minutes: 15,
    },
  }),
);
console.log(agent.id);
