# Agent examples

Agents built on [AgentFellows](https://agentfellows.dev), each in its own folder, with what it needs to run: its instructions, the tools it is given, and anything it works on.

These examples are also where the agents do their work. An agent may read this repository, open a branch and propose a pull request here, so you can see a whole run from start to finish. Anything that changes the repository waits for a person to approve it first.

| Example | What the agent does |
|---|---|
| [`on-call/`](on-call/) | Reads a bug report, finds the cause in a small checkout service, and proposes a fix with a test, as a pull request. |
| [`planner/`](planner/) | Plans a piece of work as milestones on a canvas, asks one question at a time with a recommendation, and builds the next canvas on the person's choice. |

## Trying one

Each example's README says what to set up. You need an AgentFellows system ([Quickstart](https://agentfellows.dev/docs/quickstart)) and, for most, a few tools added in its console.

## License

Apache 2.0, as AgentFellows.
