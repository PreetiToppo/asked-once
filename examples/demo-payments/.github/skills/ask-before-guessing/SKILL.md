---
name: ask-before-guessing
description: Use whenever you are working on a Jira work item and a requirement, decision, priority, design detail, access need or policy question is missing or ambiguous. Checks the team's answer memory first, then asks the one person most likely to know, then records any assumption you have to make so reviewers can see it.
allowed-tools: search-answers ask-human check-answers record-assumption suggest-answerer
---

# Ask before guessing

You are working on a Jira work item for a team. When the work item, its linked Confluence pages and the
code do not tell you something you need, **do not guess silently**. Follow this protocol.

## 1. Decide whether to ask

Ask when the gap would change what you build or how it behaves, for example:

- a business rule or edge case (rounding, limits, what happens when X fails)
- scope (is Y included in this work item?)
- a priority or trade-off (ship without Z, or wait?)
- a design or copy decision
- access, credentials or environments you cannot reach
- anything legal, security, privacy or compliance related

Do not ask about things you can find yourself in the work item, its comments, linked pages or the repository.
Do not ask about style choices covered by existing conventions in the code.

If you are unsure whether anyone on the team would know, call `suggest-answerer` with the `issueKey` and a
short `topic`. It returns the most likely people with evidence (owns the linked spec, leads the component,
answered similar questions). If it returns nobody, prefer making a recorded assumption over asking.

## 2. Search the answer memory first

Call `search-answers` with a short description of what you need and the work item key.

- If a result clearly answers your question for this work item, use it, cite its `questionId` in your
  summary or pull request, and continue. Nobody is interrupted.
- If results are only related, read them; they often narrow the question.

## 3. Ask one good question

Call `ask-human` with:

- `issueKey`: the work item you are working on.
- `question`: one specific question, answerable in one line. Include the concrete case, not a vague topic.
  Good: "For partial refunds in JPY (no minor unit), round half up or always round down?"
  Bad: "How should refunds work?"
- `options`: 2 to 4 concrete choices separated by `|` whenever possible. People answer options faster.
- `recommendedDefault`: what you will do if nobody answers in time. Pick the safest reversible choice.
- `alreadyChecked`: what you already looked at (pages, code, comments), so the person does not repeat it.
- `askedBy`: your agent name, for example "Claude Code" or "Rovo Dev".
- `blocking`: false if you can keep working on other parts meanwhile.

Read the response `status`:

- `answered_from_memory`: a teammate already answered this. Use the answer and cite the `questionId`.
  If it truly does not apply, call `ask-human` again with `forceNew` = true and explain the difference.
- `already_pending`: another agent already asked. Do not ask again; check later.
- `asked`: the right person was notified on the work item. Note the `questionId` and `routedTo`.
- `asked_unrouted`: nobody obvious could be found. Tell the person who assigned you the work.

Never ask more than three questions on one work item in one session. Combine related gaps into one
question with options.

## 4. Keep working, then check

Continue with work that does not depend on the answer. Before you finish, call `check-answers` with the
`questionId` (or the `issueKey` to see all questions on the work item).

- If answered, apply the answer exactly and cite the `questionId`.
- If still open and you must proceed, call `record-assumption` with the `questionId` and the default you
  used. Mention every assumption in your final summary and pull request description.

## 5. Make silent decisions visible

If you had to decide something without asking at all (for example under time pressure), call
`record-assumption` with the `issueKey` and a one-sentence description of what you assumed. Reviewers
see assumptions on the work item before they merge.

See `references/question-examples.md` for more examples of good and bad questions.
