const text = (t, marks) => (marks ? { type: 'text', text: String(t), marks } : { type: 'text', text: String(t) });
const strong = (t) => text(t, [{ type: 'strong' }]);
const em = (t) => text(t, [{ type: 'em' }]);
const code = (t) => text(t, [{ type: 'code' }]);
const mention = (accountId, name) => ({ type: 'mention', attrs: { id: accountId, text: `@${name || 'user'}` } });
const para = (...content) => ({ type: 'paragraph', content: content.filter(Boolean) });
const bullets = (items) => ({
  type: 'bulletList',
  content: items.map((i) => ({ type: 'listItem', content: [para(...(Array.isArray(i) ? i : [text(i)]))] }))
});
const panel = (panelType, ...content) => ({ type: 'panel', attrs: { panelType }, content });
const doc = (...content) => ({ type: 'doc', version: 1, content: content.filter(Boolean) });

const LETTERS = 'ABCDEF';

function truncate(s, max) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

function fmtTime(iso) {
  return new Date(iso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export function questionComment(q) {
  const target = q.routing.chain[q.routing.index];
  const blocks = [
    para(
      text('✋ '),
      strong(`${q.askedBy.name || 'An agent'} has a question`),
      text(' for '),
      mention(target.accountId, target.displayName),
      text('  '),
      code(q.id)
    ),
    panel('info', para(text(q.question)))
  ];
  if (q.options.length) {
    blocks.push(bullets(q.options.map((o, i) => [strong(`${LETTERS[i]}) `), text(o)])));
  }
  if (q.alreadyChecked) blocks.push(para(em('Already checked: '), text(q.alreadyChecked)));
  const why = target.reasons.slice(0, 3).join('; ');
  if (why) blocks.push(para(em('Why you: '), text(why)));
  if (q.recommendedDefault) {
    blocks.push(
      para(
        em('If nobody answers by '),
        em(fmtTime(q.dueAt)),
        em(', the agent will proceed with: '),
        strong(q.recommendedDefault),
        em(' (recorded as an assumption).')
      )
    );
  }
  blocks.push(
    para(
      text('Answer in the Asked Once panel, or reply with a comment that starts with '),
      code(`${q.id}:`),
      text(q.options.length ? ` (for example "${q.id}: B").` : '.')
    )
  );
  return doc(...blocks);
}

export function answerComment(q, { notifyAccountId, notifyName } = {}) {
  const a = q.answer;
  return doc(
    para(
      text('✅ '),
      code(q.id),
      text(' answered by '),
      strong(a.by.displayName || 'a teammate'),
      notifyAccountId ? text(' · ') : null,
      notifyAccountId ? mention(notifyAccountId, notifyName) : null
    ),
    panel('success', para(text(a.option ? `${a.option}: ${a.text}` : a.text))),
    para(em(`Saved to the team's answer memory. Agents asking the same thing will get this answer instead of a new interruption.`))
  );
}

export function assumptionReviewedComment(q) {
  return doc(
    para(
      text('✔️ '),
      strong('Assumption reviewed'),
      text(' for '),
      code(q.id),
      text(` by ${q.assumption.reviewedBy?.displayName || 'a reviewer'}: `),
      em(q.assumption.text)
    )
  );
}

/** One notice per work item when a linked spec changes after answers were given. */
export function staleAnswersComment(qs) {
  const page = qs[0].answer.stale.pageTitle;
  const answerers = [...new Map(qs.map((q) => [q.answer.by?.accountId, q.answer.by])).values()].filter((b) => b?.accountId);
  return doc(
    para(
      text('🔄 '),
      strong(`'${page}' changed`),
      text(` after ${qs.length === 1 ? 'this answer was' : 'these answers were'} given. Please re-confirm `),
      ...answerers.flatMap((b, i) => [i ? text(', ') : null, mention(b.accountId, b.displayName)]).filter(Boolean),
      text(':')
    ),
    bullets(qs.map((q) => [code(q.id), text(` ${truncate(q.question, 120)} → `), strong(q.answer.option ? `${q.answer.option}: ${q.answer.text}` : q.answer.text)])),
    para(em('Until then, agents will not reuse these answers automatically. Use "Still correct" in the Asked Once panel, or answer again.'))
  );
}

/**
 * Reply to an answer given in a role/group-restricted comment. Asked Once shares answers with
 * everyone who can see the work item (and with agents), so it must not take the answer from a
 * narrower audience. This notice deliberately does not repeat the answer.
 */
export function restrictedAnswerNotice(q, author) {
  return doc(
    para(
      text('🔒 '),
      code(q.id),
      text(': an answer from '),
      strong(author || 'a teammate'),
      text(' arrived in a restricted comment, so it was not recorded.')
    ),
    para(
      em(
        'Asked Once shares answers with everyone who can see this work item and with the agents working on it. ' +
          'If the answer can be shared that widely, give it in the Asked Once panel or in an unrestricted comment.'
      )
    )
  );
}

export function escalationComment(q, from, to, { manualBy } = {}) {
  const lead = manualBy
    ? text(` was passed on by ${manualBy} (previously waiting on ${from.displayName}). Asking `)
    : text(` was unanswered for ${q.settings.escalateAfterHours}h by ${from.displayName}. Asking `);
  return doc(
    para(text(manualBy ? '↪️ ' : '⏱️ '), code(q.id), lead, mention(to.accountId, to.displayName), text(' instead.')),
    panel('info', para(text(q.question))),
    para(em('Why you: '), text(to.reasons.slice(0, 3).join('; ') || 'next most likely person to know')),
    para(text('Reply with a comment that starts with '), code(`${q.id}:`), text(' or use the Asked Once panel.'))
  );
}

export function assumptionComment(q, { reason }) {
  return doc(
    para(
      text('⚠️ '),
      strong('Assumption recorded'),
      text(' for '),
      code(q.id),
      text(reason === 'timeout' ? ' (no answer in time)' : '')
    ),
    panel('warning', para(text(q.assumption.text))),
    para(
      em('Question was: '),
      text(q.question)
    ),
    para(em('Reviewers: check this before merging. Anyone can still answer, and the answer will replace the assumption.'))
  );
}
