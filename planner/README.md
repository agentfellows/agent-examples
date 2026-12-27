# Planner

A small web app where a person asks for a plan and receives it as a canvas: milestones to read at a glance, and, when a choice is theirs to make, a question with the agent's recommendation marked. The person chooses on the page, the agent hears the choice, and its next canvas builds on it. A person can leave with a question still open and answer it the next day.

It is built on [AgentFellows](https://agentfellows.dev) with its [TypeScript SDK](https://agentfellows.dev/docs/sdk) alone, as a Node process with no build step and one page. The pictures are drawn by [agent-canvas](https://github.com/agentfellows/agent-canvas), a small open-source library for the page. The guide page [Show answers on a canvas](https://agentfellows.dev/docs/canvas) explains each part in more depth.

## What it shows

- **A plan as milestones.** The agent shows its plan with the `show` tool, and your page draws it in your own look.
- **A question as a decision.** One question at a time, two or three options, the recommended one marked and already selected, and a quiet "None of these" that the canvas adds itself, with room for a note.
- **A choice that wakes the agent.** The page tells this app's backend, the backend puts the choice to AgentFellows, and the agent is woken with what the person chose. Its next canvas builds on it.
- **A question that can wait.** A question has no expiry. The agent holds nothing while the person thinks, and the answer can come days later.
- **No key on the page.** The page calls only this app's own routes. Its network panel shows no AgentFellows address and no key, and its content policy forbids any other.
- **A page that works with text alone.** Every canvas also comes as Markdown text. If the drawing library cannot load, or the canvas is one the page does not know, the page shows the text and a plain form for the question.
- **A mark for outside words.** A canvas made after the agent read content from outside, such as a web page, is marked `outside` on the page, because a stranger may have written some of its words.

## How it fits together

```mermaid
sequenceDiagram
    participant P as The page
    participant B as This app's backend
    participant S as AgentFellows
    participant A as The planner agent
    P->>B: POST /api/plans
    B->>S: start a run (a thread label for this visitor)
    S->>A: the task
    A->>S: show (a canvas with a question)
    P->>B: GET /api/plans/{run}/events
    B->>S: follow the run's AG-UI events
    B-->>P: canvas events only
    P->>B: POST /api/plans/{run}/choice
    B->>S: PUT the answer (a key that only answers)
    S->>A: woken with the choice
```

The backend, [`src/app.js`](src/app.js), has these routes:

| Route | What it does |
|---|---|
| `POST /api/plans` | Starts a run of the planner agent with a `thread:` label that holds this visitor's id, and answers the run's id |
| `GET /api/plans/{run}/events` | Follows the run's AG-UI events, asking with `known` and `wait`, and passes only `canvas`, `canvas_answer` and `RUN_FINISHED` to the page as server-sent events |
| `POST /api/plans/{run}/choice` | Takes the page's `canvas-action` detail, checks that the run is one this visitor started, and puts it to the answer endpoint |
| `GET /api/plans/{run}/next` | Answers the run the agent was woken into after a choice, once it exists |

The fourth route is one more than a minimal app needs. When a person chooses, the agent is woken into a new run of the same thread, and the page needs its id to show its canvas.

Who started a run is not something AgentFellows can know, because the visitors are this app's own people. So the backend gives each browser a random visitor id in a cookie and puts it in the run's `thread:` label. Before it follows, answers or looks past a run, it reads the run's labels and checks for the visitor's own. A run that is not theirs is answered as not found. The `thread:` label also gives the agent the earlier exchanges when it is woken, as [Give agents memory](https://agentfellows.dev/docs/memory) explains.

## The two keys

The backend holds the keys, and can hold two:

- **`FELLA_KEY`** starts runs and reads them. It needs the scopes `runs:start` and `runs:read`.
- **`PLANNER_ANSWER_KEY`** answers canvases and does nothing else. It has only the scope `runs:answer`, which is separate from every other scope, so a leak of this key could answer canvases and nothing more.

When you give only `FELLA_KEY`, the backend uses it for answers too, and it then needs `runs:answer` as well. Two keys make the example a little longer and show the safer setup, so it is the one this README recommends. Make the second key on the console's API keys page, or with the SDK:

```ts
await orThrow(fella.POST("/v1/keys", { body: { name: "Planner answers", scopes: ["runs:answer"] } }));
```

## The agent's settings

The planner is one agent with `canvas` set to `on`, which gives its runs the `show` tool and short instructions on when to use each block. Its own instructions are in [`instructions.md`](instructions.md). They ask for the plan as milestones, one question at a time with a recommendation, an end to the turn after a question, and a next canvas built on the person's choice. It has no built-in tools of its harness (`builtins` set to `none`): a planner only needs to show canvases, so it has no shell and never waits on a command for someone's approval.

[`scripts/setup.js`](scripts/setup.js) makes the agent for you:

```sh
FELLA_URL=http://127.0.0.1:7080 FELLA_KEY_FILE=~/my-desk/key \
PLANNER_PROFILE="My profile" PLANNER_MODEL=claude-sonnet-5-5 node scripts/setup.js
```

It prints the agent's id, which is `PLANNER_AGENT` below. `PLANNER_HARNESS` picks the harness (`claude-code` by default). In the console, the same agent is made on the Agents page with **New agent**: paste `instructions.md` as the instructions, and switch on **Answers on a canvas** in its settings. `fella agents add` does not set `canvas` yet, so this example makes its agent with the SDK.

## Running it

You need an AgentFellows system ([Quickstart](https://agentfellows.dev/docs/quickstart)) and Node 24 or later.

```sh
cd planner
pnpm install        # or npm install
FELLA_URL=http://127.0.0.1:7080 \
FELLA_KEY_FILE=~/my-desk/key \
PLANNER_ANSWER_KEY_FILE=~/my-desk/answer-key \
PLANNER_AGENT=<the agent's id> \
node src/server.js
```

Open <http://localhost:7100> and ask for a plan, for example "We are moving from Lisbon to Berlin in March with two children. Plan it, and ask me what kind of home to look for before you plan the rest." The plan arrives, then the question, with the recommended option selected. Choose, and the next canvas arrives under it. Close the page before you choose, come back later, and the question is still there. Open <http://localhost:7100/?text> to see every canvas as its text form, with no drawing library.

### Settings

- `FELLA_URL`: where AgentFellows answers, `http://127.0.0.1:7080` by default.
- `FELLA_KEY` or `FELLA_KEY_FILE`: the key that starts runs and reads them.
- `PLANNER_ANSWER_KEY` or `PLANNER_ANSWER_KEY_FILE`: the key that only answers. The main key answers when it is not set.
- `PLANNER_AGENT`: the planner agent's id.
- `PLANNER_PORT`: the app's port, `7100` by default.

## Versions

- **AgentFellows** with canvases, which is the release after 0.4.5, or a build of its main branch until then.
- **The SDK** is the published `@agentfellows/sdk` 0.4.5. Its types do not know the canvas routes yet, since they were added after that release. At run time the client calls any route of the server, so the example works as it is, and it is written without types for that reason. At the next AgentFellows release the canvas routes arrive in the SDK's types, and the example moves to that version.
- **agent-canvas** is not on npm yet, so `package.json` installs it from GitHub at one exact commit, `c4e9470`. The backend serves its renderer files from the installed package, so nothing of it is copied here.

## Developing

```sh
pnpm test
```

The tests need no model. They run the backend against a stand-in for AgentFellows and check what a stranger might try:

- a run started for one visitor cannot be followed, answered or looked past by another;
- the events route passes only canvases, answers and the end of the run;
- a browser that reconnects goes on from the last event it had;
- a choice goes to the server with the key that only answers, and the server's refusals reach the page;
- the page holds no key and names no address but this app's own, and the renderer is served from its package and nothing else is.
