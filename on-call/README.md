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

3. **Make the agent.** On the Agents page, make an agent named On-call, give it the instructions in [`agent.md`](agent.md), and give it the five tools above. It works best on a capable model, such as Claude Sonnet.

## Running it

Open an issue in this repository describing the bug, then start a run with a task such as:

> Issue #1 in agentfellows/agent-examples reports wrong totals with discount codes. Find the cause and propose a fix.

Watch the run in the console. When the agent wants to push its fix and open the pull request, each step shows on the Approvals page for you to approve or decline.

## The bug

There is one, on purpose. The issue to open for it is in [`issue.md`](issue.md).
