# Asked Once

Agents ask. The right person answers once. Every agent remembers.

- **Install it:** [installation link](https://developer.atlassian.com/console/install/3adeb683-100e-4c1d-a9c2-497f306253bc?signature=AYABeIrMysmDwdjSe4fbEEgE8ZYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBHqU5zREIqRJ1uhYbaME%2FLAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMmmsXt9UCXEiUCYBgIBEIA73tBYmkneQ0dGyIEtPo6mBoRqYw6%2FrnjRZ2KFSD9cKRXajnJc%2Fk1kQ6%2FC3NhjOYtGctWenDvuah%2Fv7WYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgE6M8lSeUtbSb05pM%2FKe5BkAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM6VVMhLOQI0o%2B7tAaAgEQgDv%2BYGhAnrGO3uf%2BeovHFyaH5F%2FboO9H9RRa8qRFMIUM4B4ety8k8axBOMDndxfs9%2BoadCPHhbWdT73%2BPAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZgwKT7eugnhOY85rNEGefEAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwBbnmgOFx1hlxam1ECARCAO6U4byBaE%2BBda1xWHmXBD6Lult22NGImicJ5G2uqW7cvFecqrYogvZFnAkosDDxKhO71pX2zmNubrYteAgAAAAAMAAAQAAAAAAAAAAAAAAAAAC3XPVMlqniRhpraOe7ehCr%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI%2BPC3zil0EojTCQ46XKDX%2Bl%2BjeGV7z2ED5DSAWGYLsQDqZcWka2QhkLYnXSRYvDRHV%2BrcTBEEQFi%2BPHrZTTF%2Bscz4%3D&product=jira&product=confluence) (Jira, with Confluence connected)
- **Demo video:** [YouTube](https://youtu.be/ss4iWTAyd-w)
- Built for Codegeist 2026, category Apps for Software Teams.

## Why I built this

More and more Jira work gets handed to AI coding agents. The trouble is that specs are never complete, and
when an agent hits a gap it does one of two things: it guesses quietly, or it pings whoever assigned the work.
That person usually doesn't know either. The PM who wrote the spec does, but nobody asks them.

Asked Once is a Forge app that gives agents (and people) a proper way to ask. The question goes to the person
who actually knows, the answer is remembered for every agent after that, and anything nobody answered shows up
as an assumption instead of disappearing into the code.

## How it works

An agent working on a work item calls `ask-human` with one specific question, a few options and a safe default.

1. Asked Once first looks through the team's earlier answers. If someone already settled this on another work
   item, the agent gets that answer and nobody is bothered.
2. Otherwise it works out who is most likely to know: the owner of the linked Confluence spec (found through the
   Teamwork Graph and Confluence), the component lead, the reporter, the epic owner, people who answered similar
   questions before. It shows its reasons, so you can see why it picked someone.
3. That person gets a normal Jira @mention. They answer with one click in the Asked Once panel, or by replying
   `Q-7K3MX: B` in a comment.
4. If nobody answers, the question moves to the next person. When time runs out, the agent's default is recorded
   as an assumption that a reviewer has to look at.

There's more around that core loop:

- **Workflow gate.** A workflow validator stops a work item from moving to Done while a question is still open
  or an assumption hasn't been reviewed.
- **Answer freshness.** When someone edits a linked spec page, answers given before the edit are marked as
  needing re-confirmation, and agents stop reusing them until the owner clicks "Still correct".
- **Decisions back in the spec.** From the project page you can publish the answered questions into the
  Confluence page as a Decisions table, so the next reader doesn't have to ask at all.
- **Project insights.** Which specs cause the most questions, where agents get stuck, who ends up answering,
  and how many interruptions were avoided.
- **JQL.** `askedOnceOpen`, `askedOnceBlocking`, `askedOnceUnreviewed` and `askedOnceStale` are searchable,
  so you can filter a board for work that still depends on assumptions.

The app makes no LLM calls of its own. The agent that calls it already has a model; Asked Once supplies the
memory, the routing and the evidence. Everything runs on Forge with Forge storage, and nothing leaves Atlassian.

## Forge modules

- `action` (8), `rovo:mcp`, `rovo:skill`, `rovo:agent`
- `jira:issuePanel`, `jira:globalPage` (your inbox), `jira:projectPage` (insights and settings)
- `jira:workflowValidator`, `jira:entityProperty`
- `trigger` (Jira comments, Confluence page edits), `scheduledTrigger` (hourly escalation)

Six of the eight actions are exposed over MCP. Answering and withdrawing are left out on purpose, because those
are human decisions and should be made in Jira.

`skills/ask-before-guessing/SKILL.md` is the playbook agents follow: search first, ask one good question, keep
working, record assumptions. It's plain markdown, so you can drop it into Claude Code, Copilot or Cursor as well.

## Security

I wanted this to be safe to use with agents, not just useful:

- Everything runs with the caller's own permissions. Graph and Confluence reads run as the user.
- A question is only sent to someone after checking they can open the work item.
- An agent can't answer a question it asked for its own user, and MCP clients can't answer at all.
- Only answers from the routed person or an editor are reused automatically. Others are marked unverified.
  Answers are handed to agents as data, with a note not to follow instructions inside them.
- Answers in restricted comments are refused and never repeated. App comments are internal, so in Jira
  Service Management nothing reaches the customer portal.
- Lists and stats only show work items the viewer can open.
- Publishing decisions writes as the signed-in user, escapes all text, and skips work items with issue security.
- At most 5 open questions per work item and 20 new questions per person per hour, so a looping agent can't
  flood anyone.

## Running it

```bash
forge login
forge register        # first time only, sets the app id
forge deploy
forge install         # one install on Jira; Confluence is connected to the same install

npm test              # unit and integration tests
```

To use it from an external agent:

1. In Atlassian Administration, open Connected apps → Asked Once and turn on the tools.
2. Add the MCP server `https://mcp.atlassian.com/forge/3adeb683-100e-4c1d-a9c2-497f306253bc` to your client.
   - VS Code with GitHub Copilot: see [`examples/demo-payments/.vscode/mcp.json`](examples/demo-payments/.vscode/mcp.json).
     This is the setup used in the demo video.
   - Claude Code: `claude mcp add --transport http asked-once https://mcp.atlassian.com/forge/3adeb683-100e-4c1d-a9c2-497f306253bc`
3. Sign in when the client asks, and pick your site.
4. Copy `skills/ask-before-guessing` into your agent's skills folder (for Copilot, `.github/skills/`).

## Trying it out

1. Install it from the installation link and accept the permissions (the Teamwork Graph ones are read-only).
2. Open a work item that links to a Confluence page, open the Asked Once panel and ask a question. You'll see
   who it picked and why, and a comment mentioning them.
3. As that person, click an answer, or reply `Q-XXXXX: B` in a comment.
4. Ask the same thing on another work item in the same project. It gets answered from memory.
5. In Rovo chat, pick the Asked Once agent and ask "What questions are waiting on me?"
6. The project's Asked Once tab has the insights, settings and "Add decisions to page".
7. For the workflow gate, add the "Asked Once" validator to your Done transition.
