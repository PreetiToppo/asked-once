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

## Architecture

Everything runs inside Forge. There's no outside server, no database of my own and no LLM call. Agents and
people come in through different doors, but they all end up in the same service layer, and all state lives in
Forge storage.

```mermaid
flowchart LR
    subgraph Agents
        EXT["External agents<br/>(Copilot, Claude Code, Cursor)"]
        ROVO["Rovo agents"]
    end
    subgraph People["People, in Jira and Confluence"]
        PANEL["Work item panel"]
        INBOX["Inbox page"]
        PROJ["Project page"]
        CMT["Jira comments"]
        PAGE["Confluence page edits"]
        DONE["Move to Done"]
    end

    EXT -->|"Atlassian MCP server"| ACT
    ROVO --> ACT
    PANEL --> RES
    INBOX --> RES
    PROJ --> RES
    CMT -->|"comment trigger"| TRG
    PAGE -->|"page-updated trigger"| TRG
    DONE -->|"workflow validator"| TRG
    CRON["Hourly sweeper"] --> TRG

    subgraph Forge["Asked Once on Forge"]
        ACT["actions.js<br/>6 MCP tools, 8 Rovo actions"]
        RES["resolvers.js<br/>UI backend"]
        TRG["triggers.js"]
        SVC["service.js<br/>ask, answer, reuse, escalate,<br/>assume, gate, publish"]
        LIB["lib/<br/>similarity, classify, router, signals"]
        KVS[("Forge KVS<br/>questions + indexes")]
        ACT --> SVC
        RES --> SVC
        TRG --> SVC
        SVC --> LIB
        SVC --> KVS
    end

    LIB -->|"read as the user"| TWG["Teamwork Graph"]
    LIB --> JIRA["Jira REST"]
    LIB --> CONF["Confluence REST"]
    SVC -->|"@mention comments,<br/>JQL issue property"| JIRA
    SVC -->|"Decisions section"| CONF
```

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

```mermaid
stateDiagram-v2
    [*] --> open: ask-human
    open --> open: no answer after escalateAfterHours,<br/>passed to the next person
    open --> answered: someone answers
    open --> assumed: no answer after answerWithinHours,<br/>default recorded
    open --> withdrawn: asker withdraws
    assumed --> reviewed: "Assumption is OK" or a real answer
    answered --> stale: linked spec page edited
    stale --> answered: owner clicks "Still correct"
    answered --> [*]
    reviewed --> [*]
```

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
