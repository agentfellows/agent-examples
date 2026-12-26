# For coding agents

This repository holds examples of agents built on [AgentFellows](https://agentfellows.dev). Each example's folder has an `agent.md`: the agent's settings between `---` lines at the top, its instructions below. The exception is `planner/`, whose agent is made by a script its README describes, because `fella agents add` does not set `canvas` yet.

## Making an example's agent

When someone asks you to make, add or set up an example's agent on their AgentFellows system, run one command:

```sh
fella agents add EXAMPLE/agent.md -c SYSTEM/fella.toml
```

- `EXAMPLE` is the example's folder, such as `on-call`.
- `SYSTEM` is the folder of their system, where `fella init` wrote `fella.toml` and `app.env`. Ask for it if they did not say.
- `fella` reads the server's address and key from that folder. Do not open `app.env` or the key file, and never ask for a key.

Then read what it prints:

- **Made:** tell them the agent's console page, and that they give it a task there with **Start a run**.
- **A tool not in the catalog:** a person switches it on in the console, on the Tools page. Say which tools, point them to the example's README, and stop.
- **An agent of that name exists:** ask whether to give it these settings as a new revision, then run the command again with `--update`.

`fella agents help` lists every setting an agent file may have.

## Changing the examples

Keep each example small and working on its own. A change to `agent.md` changes what the agent does, so say what changed and why.
