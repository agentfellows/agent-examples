# On-call helper

An agent that takes a bug report and comes back with a fix. It reads the issue, reads the code, finds the cause, writes the fix and a test that would have caught it, and opens a pull request. Pushing the change and opening the pull request each wait for a person, who approves with their passkey.

The code it works on is [`service/`](service/), a small checkout service: the total a customer pays for an order, with discount codes, shipping and tax. Its tests run on every pull request, so a proposed fix shows whether it holds.

## What you set up

In your system's console:

1. **Add GitHub's MCP server.** On the Tools page, add an MCP server at `https://api.githubcopilot.com/mcp/`, signed in with a key in a header: `Authorization`, with `Bearer ` and a fine-grained GitHub token. Limit the token to this repository, with read and write on Contents and Pull requests, and read on Issues. Name it something other than `github`, which the built-in GitHub connector holds, such as `gh`.
2. **Switch on its tools,** only these:

   | Tool | What for | Approval |
   |---|---|---|
   | `gh.issue_read` | Read the bug report | None |
   | `gh.get_file_contents` | Read the code | None |
   | `gh.create_branch` | A branch for the fix | None |
   | `gh.push_files` | Push the fix and its test | A person, with a passkey |
   | `gh.create_pull_request` | Propose the fix | A person, with a passkey |

3. **Make the agent,** in one of two ways. [`agent.md`](agent.md) holds its settings at the top and its instructions below, and both ways use it. Either way, you can change its settings in the console afterwards.

   **With Claude Code** and the AgentFellows plugin, from a copy of this repository:

   ```
   /plugin install agentfellows --marketplace agentfellows/agentfellows
   /agentfellows:new-agent on-call/agent.md
   ```

   Claude checks the five tools are switched on, makes the agent with its settings through the API, and says where to find it in the console. It never asks for your GitHub token or any other key.

   **In the console:** on the Agents page, choose **New agent**, name it On-call, and choose **Make it**. On the settings page that opens:

   - **Instructions:** paste everything in `agent.md` below its second `---` line.
   - **Model:** your provider profile, with a capable model such as `claude-sonnet-5-5`.
   - **Harness:** `claude-code`.
   - **Tools:** untick *Start with its role's tools*, then tick the five tools above.
   - **Daily budget:** $2.

   Then choose **Save as revision 1**.

   `/agentfellows:new-agent` and the console's **New agent** come after AgentFellows 0.4.2. On 0.4.2, make the agent through the API's `POST /v1/members`, then set it up on its settings page as above.

## Running it

Open an issue in this repository describing the bug, then start a run with a task such as:

> Issue #1 in agentfellows/agent-examples reports wrong totals with discount codes. Find the cause and propose a fix.

Watch the run in the console. When the agent wants to push its fix and open the pull request, each step shows on the Approvals page for you to approve or decline.

## The bug

There is one, on purpose. The issue to open for it is in [`issue.md`](issue.md).
