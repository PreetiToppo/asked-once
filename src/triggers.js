import * as service from './service.js';
import { adfToText } from './lib/text.js';
import { getComment, isRestrictedComment } from './lib/jira.js';

// A reply counts as an answer when the comment *starts* with the question id, e.g. "Q-7K3MX: B".
// Anchoring at the start means our own notices (which mention ids mid-sentence) never match.
const ANSWER_RE = /^\s*(Q-[A-HJ-NP-Z2-9]{5})\s*[:\-–]\s*([\s\S]{1,2000})$/i;

/** avi:jira:commented:issue: lets people answer by simply replying on the work item. */
export async function onComment(event) {
  try {
    const issueKey = event?.issue?.key;
    const commentId = event?.comment?.id;
    if (!issueKey || !commentId) return;

    // Always re-read the comment from Jira: the event payload is not trusted for author type
    // or visibility, and those decide whether the answer may be recorded at all.
    const comment = await getComment(issueKey, commentId);
    if (!comment) return;
    if (comment.author?.accountType !== 'atlassian') return; // ignore apps, agents and portal customers

    const body = typeof comment.body === 'string' ? comment.body : adfToText(comment.body);
    const m = body.trim().match(ANSWER_RE);
    if (!m) return;

    await service.answerQuestion({
      id: m[1].toUpperCase(),
      text: m[2].trim(),
      by: { accountId: comment.author.accountId, displayName: comment.author.displayName },
      source: 'comment',
      commentOnIssue: issueKey,
      restricted: isRestrictedComment(comment)
    });
  } catch (e) {
    if (e instanceof service.UserError) console.warn(`Comment answer ignored: ${e.message}`);
    else console.error('onComment failed', e);
  }
}

/**
 * jira:workflowValidator: blocks a transition while blocking questions are unanswered or
 * assumptions are unreviewed. Fails open (allows the transition) if the app itself errors, so an
 * outage never freezes a team's workflow; the error is logged.
 */
export async function validateTransition(args) {
  try {
    const issueKey = args?.issue?.key;
    if (!issueKey) return { result: true };
    const decision = await service.gateDecision(issueKey);
    console.log(`Workflow gate ${issueKey}: ${decision.result ? 'allowed' : 'blocked'}`);
    return decision;
  } catch (e) {
    console.error('Workflow gate failed open', e);
    return { result: true };
  }
}

/** avi:confluence:updated:page: answers given before a linked spec changed need re-confirming. */
export async function onPageUpdated(event) {
  try {
    if (event?.selfGenerated) return; // our own edits (e.g. a future "add answers to the spec")
    const pageId = event?.content?.id;
    if (!pageId) return;
    const result = await service.markAnswersStaleForPage({
      pageId,
      pageTitle: event.content.title,
      editedAt: event.eventCreatedDate,
      editorAccountId: event.atlassianId
    });
    if (result.marked) console.log(`Spec ${pageId} changed: ${result.marked} answer(s) need re-confirmation on ${result.workItems} work item(s)`);
  } catch (e) {
    console.error('onPageUpdated failed', e);
  }
}

/** Hourly: escalate along the routing chain, turn expired questions into visible assumptions. */
export async function sweeper() {
  const result = await service.sweep();
  console.log(`Asked Once sweep: ${JSON.stringify(result)}`);
  return result;
}
