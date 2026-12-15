# Working on Jira work items in this repo

This repo is the Northwind Outfitters checkout service. Work is tracked in Jira project **CHK** on
one-atlas-jlny.atlassian.net. The product spec is the Confluence page "PRD: Partial refunds for split shipments".

When you work on a Jira work item and a requirement, business rule, scope, priority, design detail,
access need or policy is missing or ambiguous, **do not guess silently**. Use the `asked-once` MCP tools:

1. `search-answers` first, with a short description of what you need and the work item key.
   If a result clearly applies, use it and cite its question id (for example Q-VRLT4) in a code comment.
2. Otherwise `ask-human` with the `issueKey`, one specific `question`, 2 to 4 `options` separated by `|`,
   a safe reversible `recommendedDefault`, `alreadyChecked`, and `askedBy` = "GitHub Copilot".
3. Keep working on anything that does not depend on the answer, then `check-answers` before finishing.
4. If it is still unanswered when you must proceed, call `record-assumption` with the question id and
   your default, and mention it in your summary.

The full protocol is in `.github/skills/ask-before-guessing/SKILL.md`.

## Never ask the user in chat

- Do not use the built-in "Ask User" / askQuestions tool, and do not ask the user for confirmation.
- Every question about requirements goes through the `asked-once` MCP tool `ask-human`. That is how the
  question reaches the person who knows, in Jira.
- If `ask-human` returns `already_pending`, report the existing question id and stop. Do not ask again.

## Defaults (do not ask the user about these)

- Call the asked-once tools directly. Do not ask the user for confirmation or for missing keys first.
- If no work item key is given, use `projectKey` = `CHK`. `search-answers` accepts a project key alone.
- If several prior answers match, use the one with the highest similarity and cite its question id.
- Ask at most one new question per work item per session; combine related gaps into one question with options.
- Ask the user only when the asked-once tools return an error.
