# On-call helper

An agent that takes a bug report and comes back with a fix. It reads the issue, reads the code, finds the cause, writes the fix and a test that would have caught it, and opens a pull request. Making its branch, pushing the change and opening the pull request each wait for a person, who approves with their passkey.

The code it works on is [`service/`](service/), a small checkout service: the total a customer pays for an order, with discount codes, shipping and tax. Its tests run on every pull request, so a proposed fix shows whether it holds.

## What you set up

In your system's console:

1. **Add GitHub's MCP server.** On the Tools page, add an MCP server at `https://api.githubcopilot.com/mcp/`, signed in with a key in a header: `Authorization`, with `Bearer ` and a fine-grained GitHub token. Limit the token to this repository, with read and write on Contents and Pull requests, and read on Issues. Name it something other than `github`, which the built-in GitHub connector holds, such as `gh`. Then, on the server's page, add `github.com` under **Addresses agents may hear after an approval**. GitHub's server answers with addresses on `github.com`, so this lets the agent hear its pull request's address once you approve it.
2. **Switch on its tools,** only these:

   | Tool | What for | Approval |
   |---|---|---|
   | `gh.issue_read` | Read the bug report | None |
   | `gh.get_file_contents` | Read the code | None |
   | `gh.create_branch` | A branch for the fix | A person, with a passkey |
   | `gh.push_files` | Push the fix and its test | A person, with a passkey |
   | `gh.create_pull_request` | Propose the fix | A person, with a passkey |

3. **Make the agent.** [`agent.md`](agent.md) holds its settings at the top and its instructions below. It uses your system's model, so pick a capable one when you make the system, such as `claude-sonnet-5-5` or `deepseek-v4-pro`. Make it in any of these ways, and change its settings in the console afterwards:

   - **With one command,** from a copy of this repository:

     ```sh
     fella agents add on-call/agent.md -c ~/my-desk/fella.toml
     ```

   - **With a coding agent,** such as OpenCode, Codex or Claude Code, in a copy of this repository: ask it to make the on-call agent on your system. [`AGENTS.md`](../AGENTS.md) tells it to run the command above. With Claude Code, the AgentFellows plugin's `/agentfellows:new-agent on-call/agent.md` does the same.

   - **In the console:** on the Agents page, choose **New agent**, name it On-call, and choose **Make it**. On the settings page that opens, paste everything in `agent.md` below its second `---` line as the **Instructions**, choose your provider profile and model, `claude-code` as the **Harness**, untick *Start with its role's tools* and tick the five tools above, and set the **Daily budget** to $2. Then choose **Save as revision 1**.

   `fella agents add`, the plugin's command and the console's **New agent** come with AgentFellows 0.4.3, and the addresses an agent may hear with AgentFellows 0.4.5.

## Running it

Open an issue in this repository describing the bug, then start a run with a task such as:

> Issue #1 in agentfellows/agent-examples reports wrong totals with discount codes. Find the cause and propose a fix.

Watch the run in the console. When the agent wants to make its branch, push its fix and open the pull request, each step shows on the Approvals page for you to approve or decline. After each approval the agent picks up where it left off.

## The bug

There is one, on purpose. The issue to open for it is in [`issue.md`](issue.md).
