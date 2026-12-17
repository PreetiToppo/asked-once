# Asked Once

[![Tests](https://github.com/PreetiToppo/asked-once/actions/workflows/test.yml/badge.svg)](https://github.com/PreetiToppo/asked-once/actions/workflows/test.yml)

Agents ask. The right person answers once. Every agent remembers.

- **Install it:** [installation link](https://developer.atlassian.com/console/install/3adeb683-100e-4c1d-a9c2-497f306253bc?signature=AYABeIrMysmDwdjSe4fbEEgE8ZYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBHqU5zREIqRJ1uhYbaME%2FLAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMmmsXt9UCXEiUCYBgIBEIA73tBYmkneQ0dGyIEtPo6mBoRqYw6%2FrnjRZ2KFSD9cKRXajnJc%2Fk1kQ6%2FC3NhjOYtGctWenDvuah%2Fv7WYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgE6M8lSeUtbSb05pM%2FKe5BkAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM6VVMhLOQI0o%2B7tAaAgEQgDv%2BYGhAnrGO3uf%2BeovHFyaH5F%2FboO9H9RRa8qRFMIUM4B4ety8k8axBOMDndxfs9%2BoadCPHhbWdT73%2BPAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZgwKT7eugnhOY85rNEGefEAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwBbnmgOFx1hlxam1ECARCAO6U4byBaE%2BBda1xWHmXBD6Lult22NGImicJ5G2uqW7cvFecqrYogvZFnAkosDDxKhO71pX2zmNubrYteAgAAAAAMAAAQAAAAAAAAAAAAAAAAAC3XPVMlqniRhpraOe7ehCr%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI%2BPC3zil0EojTCQ46XKDX%2Bl%2BjeGV7z2ED5DSAWGYLsQDqZcWka2QhkLYnXSRYvDRHV%2BrcTBEEQFi%2BPHrZTTF%2Bscz4%3D&product=jira&product=confluence) (Jira, with Confluence connected)
- **Demo video:** [YouTube](https://youtu.be/ss4iWTAyd-w)
- Built for Codegeist 2026, category Apps for Software Teams.

![The loop: what happens when an agent hits a gap in the spec](docs/images/flow.png)

## Try it in two minutes

You need a site with Jira and Confluence, and you need to be a project admin.

1. Install Asked Once from the installation link above. Accept the permissions and connect Confluence.
2. Open any Jira software project and its **Asked Once** tab (in the row of tabs, or under **More**).
3. Click **Load demo data**. Optionally type the key of a Confluence space first; otherwise the first space you
   can write to is used. In about half a minute you get:
   - a spec page, "PRD: Partial refunds for split shipments", owned by you
   - three work items that link to it
   - a question that's already answered, so it's in the team's memory
   - a question nobody answered, recorded as an unreviewed ⚠ assumption
   - a question that's waiting on you, picked because you own the spec and reported the work item
4. Follow the checklist the page shows: answer the waiting question, ask the remembered one again on another
   work item (it's answered from memory), review the assumption, edit the spec page to see answers flagged,
   and publish the decisions back into the page.

The demo questions are asked by a "Demo coding agent", so routing can pick you even on a site with one person.
To try the workflow gate, add the "Asked Once" validator to the project's Done transition first. To try it from
an external agent, see [Using it from an agent](#using-it-from-an-agent).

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

| The question goes to the person who knows, with the reasons | Done waits while a decision is open |
|---|---|
| ![Question routed to the spec owner, with reasons](docs/images/routed-with-reasons.png) | ![Transition to Done blocked by Asked Once](docs/images/done-is-blocked.png) |

![An unanswered question recorded as an assumption](docs/images/assumption.png)

## How it's different

Several apps record decisions, and some let agents post questions on a work item. Asked Once is about what
happens after the question is asked:

- **It goes to one person who knows, with the reason shown**, not to everyone watching the work item. People
  who can't open the work item are never asked.
- **The answer is reused.** The next agent with the same question, on any work item in the project, gets the
  answer without interrupting anyone.
- **Silence has a result.** An unanswered question moves to the next person, then becomes a visible assumption
  that blocks Done until someone reviews it.
- **Answers expire** when the spec they were based on changes.

## Architecture

Everything runs inside Forge. There's no outside server, no database of my own and no LLM call. Agents and
people come in through different doors, but they all end up in the same service layer, and all state lives in
Forge storage.

![How Asked Once is built](docs/images/architecture.png)

**Layers**

| Layer | Files | What it does |
|---|---|---|
| Entry points | `actions.js`, `resolvers.js`, `triggers.js` | One thin file per kind of caller: agent tools, the UI, and events. Issue and project keys come from the Forge context, never from the client. |
| Service | `service.js` | The question loop. Every entry point calls the same functions, so an agent and a person get the same rules. |
| Pure logic | `lib/similarity.js`, `lib/classify.js`, `lib/router.js` | No network calls, so they're easy to test. Similarity and routing return their evidence along with the result. |
| Evidence | `lib/signals.js`, `lib/twg.js`, `lib/jira.js`, `lib/confluence.js` | Gathers who owns, leads, reported or answered what. Each Teamwork Graph query is isolated, so one failure doesn't stop routing. |
| Output | `lib/adf.js`, `lib/decisions.js` | Builds the Jira comments and the Confluence Decisions section. All text is escaped. |
| Storage | `lib/store.js` | Question records and indexes in Forge KVS. Also does the rate limits. |

**What happens when an agent asks**

```mermaid
sequenceDiagram
    participant A as Agent
    participant S as Asked Once
    participant K as Forge KVS
    participant G as Teamwork Graph + Confluence
    participant J as Jira
    participant P as Person who knows

    A->>S: search-answers("JPY rounding")
    S->>K: earlier answers in this project
    S-->>A: strong match, Q-FN7W9 "Always round down"
    A->>S: ask-human(question, options, default)
    S->>K: similar answered question? (no)
    S->>G: who owns the linked spec, team, goals
    S->>J: component lead, reporter, who can see the item
    S->>S: score people, keep the reasons
    S->>K: save question, routing chain, deadline
    S->>J: comment that @mentions the top person
    S-->>A: question id, who and why
    P->>J: clicks an option, or replies "Q-XXXXX: B"
    J->>S: comment trigger
    S->>K: save verified answer
    A->>S: check-answers
    S-->>A: the answer, as data
```

**A question's life**

![A question's life](docs/images/lifecycle.png)

Open questions and unreviewed assumptions block the Done transition. Stale answers aren't reused until someone
re-confirms them. The defaults are 4 hours before passing a question on and 24 hours before recording the
default, and each project can change them.

**Storage layout (Forge KVS)**

| Key | Holds |
|---|---|
| `q:<id>` | One question: text, options, default, routing chain with reasons, answer or assumption, timestamps |
| `ix:issue:<ISSUE-KEY>` | Question ids on a work item |
| `ix:open:<accountId>` | Open questions waiting on a person (their inbox) |
| `ix:proj:<PROJECTKEY>` | Every question in a project, used for memory search and insights |
| `ix:open-all` | Every open question, for the hourly sweeper |
| `cfg:proj:<PROJECTKEY>` | Project settings |

There's also a page index from Confluence page to questions, so a page edit can find the answers it affects. A
summary is copied to a Jira issue property on each work item, which is what makes the `askedOnce*` JQL aliases
work.

**Design choices**

- **No LLM in the app.** The agent already has a model. Keeping Asked Once deterministic makes it free to run,
  and every decision can be explained.
- **Reasons, not scores.** Every routing signal carries a sentence a person can check.
- **Fail open on the workflow gate.** If the app errors, the transition goes through, so it can never freeze a
  team's workflow.
- **One install.** Jira is required and Confluence is optional, so both share the same storage and memory.

## Forge modules

- `action` (8), `rovo:mcp`, `rovo:skill`, `rovo:agent`
- `jira:issuePanel`, `jira:globalPage` (your inbox), `jira:projectPage` (insights and settings)
- `jira:workflowValidator`, `jira:entityProperty`
- `trigger` (Jira comments, Confluence page edits), `scheduledTrigger` (hourly escalation)

"Load demo data" lives on the project page. It's for project admins only, and it creates its work items and
spec page as the signed-in user, so it can only write where that person already can.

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

npm test              # 40 unit and integration tests, no Atlassian account needed
```

## Using it from an agent

1. In Atlassian Administration, open your site's Connected apps page, select Asked Once and turn on its tools.
2. Add the MCP server `https://mcp.atlassian.com/forge/3adeb683-100e-4c1d-a9c2-497f306253bc` to your client.
   - VS Code with GitHub Copilot: see [`examples/demo-payments/.vscode/mcp.json`](examples/demo-payments/.vscode/mcp.json).
     This is the setup used in the demo video.
   - Claude Code: `claude mcp add --transport http asked-once https://mcp.atlassian.com/forge/3adeb683-100e-4c1d-a9c2-497f306253bc`
3. Sign in when the client asks, and pick your site.
4. Copy `skills/ask-before-guessing` into your agent's skills folder (for Copilot, `.github/skills/`).

5. Try a prompt like: "For Jira work item KEY-1, call search-answers for 'refund rounding', then use ask-human
   to ask one question with options and a recommendedDefault. Tell me the question id." After answering in Jira,
   ask the agent to run check-answers.

## Trying it without the demo data

1. Open a work item whose description links to a Confluence page, open **Apps → Asked Once** and ask a question.
   You'll see who it picked and why, and a comment mentioning them. Asked Once never sends a question back to
   the person who asked it, so on a one-person site it's posted as "unrouted" and anyone can answer it.
2. As the person it was sent to, click an answer, or reply `Q-XXXXX: B` in a comment.
3. Ask the same thing on another work item in the same project. It gets answered from memory.
4. In Rovo chat, pick the Asked Once agent and ask "What questions are waiting on me?"
5. In the project's Asked Once tab (in the row of tabs, or under **More**) you'll find the insights, the settings (set both timers to 1 hour to see
   escalation and assumptions within the hour) and "Add decisions to page".
