import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, parseOptions, confluencePageIdsFromUrls, adfToText, extractUrls } from '../src/lib/text.js';
import { rankSimilar, similarityBand, REUSE_THRESHOLD } from '../src/lib/similarity.js';
import { classifyQuestion } from '../src/lib/classify.js';
import { rankAnswerers } from '../src/lib/router.js';

test('tokenize stems and drops stopwords', () => {
  assert.deepEqual(tokenize('Should refunds be rounded when rounding currencies?'), ['refund', 'round', 'round', 'currency']);
  assert.deepEqual(tokenize('currency'), tokenize('currencies'));
});

test('parseOptions accepts pipes, semicolons and lettered lists', () => {
  assert.deepEqual(parseOptions('A) Round half up | B) Bankers rounding | C) Truncate'), [
    'Round half up', 'Bankers rounding', 'Truncate'
  ]);
  assert.deepEqual(parseOptions('yes; no'), ['yes', 'no']);
  assert.deepEqual(parseOptions(''), []);
});

test('confluence page ids are found in both URL styles', () => {
  const ids = confluencePageIdsFromUrls([
    'https://acme.atlassian.net/wiki/spaces/PAY/pages/98304/Refund+rules',
    'https://acme.atlassian.net/wiki/pages/viewpage.action?pageId=12345',
    'https://github.com/acme/pages/777'
  ]);
  assert.deepEqual(ids.sort(), ['12345', '98304']);
});

test('adfToText and extractUrls read smart links and link marks', () => {
  const adf = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'See spec' }] },
      { type: 'paragraph', content: [{ type: 'inlineCard', attrs: { url: 'https://x.atlassian.net/wiki/spaces/A/pages/42/Spec' } }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'here', marks: [{ type: 'link', attrs: { href: 'https://example.com/a' } }] }] }
    ]
  };
  assert.match(adfToText(adf), /See spec/);
  assert.deepEqual(extractUrls(adf).sort(), ['https://example.com/a', 'https://x.atlassian.net/wiki/spaces/A/pages/42/Spec']);
});

test('similar questions score high, unrelated ones low', () => {
  const docs = [
    { id: 'Q1', text: 'How should partial refunds be rounded for currencies with no minor unit like JPY?' },
    { id: 'Q2', text: 'Which database index should the audit log table use?' }
  ];
  const ranked = rankSimilar('Rounding rule for partial refunds in JPY (no minor currency unit)?', docs);
  assert.equal(ranked[0].id, 'Q1');
  assert.ok(ranked[0].score > 0.5, `expected > 0.5, got ${ranked[0].score}`);
  assert.ok(!ranked.find((r) => r.id === 'Q2') || ranked.find((r) => r.id === 'Q2').score < 0.2);
  assert.ok(ranked[0].matchedTerms.includes('refund'));
});

test('a short search finds the real stored question even when it is the only one (regression)', () => {
  const stored = [{
    id: 'Q-VRLT4',
    text: 'For partial refunds in JPY (no minor currency unit), round half up or always round down? Round half up Always round down'
  }];
  const [hit] = rankSimilar('rounding for partial refunds in JPY', stored, { mode: 'search' });
  assert.ok(hit && hit.score >= 0.72, `expected a strong search hit, got ${hit?.score}`);
  const [weak] = rankSimilar('which database index for audit logs', stored, { mode: 'search' });
  assert.ok(!weak || weak.score < 0.4, `unrelated search should be weak, got ${weak?.score}`);
});

test('a detailed search phrase still finds the answer it describes (regression from the demo site)', () => {
  const stored = [
    { id: 'Q-FN7W9', text: 'For partial refunds in zero-decimal currencies like JPY, do we round each line half up or always round down? Round half up Always round down' },
    { id: 'Q-JT8M2', text: "Should the partial-refund email show the customer's remaining refundable balance for the order? Yes, show the balance No, only the refunded amount" }
  ];
  const ranked = rankSimilar('JPY partial refund rounding for split shipment no minor unit', stored, { mode: 'search' });
  assert.equal(ranked[0].id, 'Q-FN7W9');
  assert.ok(ranked[0].score >= 0.4, `expected at least a possible match, got ${ranked[0].score}`);
  assert.ok(!ranked[1] || ranked[1].score < 0.4, `the email question should stay weak, got ${ranked[1]?.score}`);
  const [weak] = rankSimilar('which database index for the audit log table', stored, { mode: 'search' });
  assert.ok(!weak || weak.score < 0.4, `unrelated search should stay weak, got ${weak?.score}`);
});

test('identical question is a strong match', () => {
  const text = 'Do we show prices including VAT for EU customers on the checkout page?';
  const [best] = rankSimilar(text, [{ id: 'Q9', text }]);
  assert.ok(best.score >= REUSE_THRESHOLD);
  assert.equal(similarityBand(best.score), 'strong');
});

test('classifier picks sensible kinds', () => {
  assert.equal(classifyQuestion('Which API endpoint version should the webhook payload use?').kind, 'technical');
  assert.equal(classifyQuestion('Can we defer this to after the release deadline?').kind, 'priority');
  assert.equal(classifyQuestion('Is storing the email address allowed under GDPR retention policy?').kind, 'policy');
  assert.equal(classifyQuestion('What should happen when the refund amount exceeds the original charge?').kind, 'requirement');
});

test('router prefers spec owner for requirement questions and explains why', () => {
  const { ranked, confidence } = rankAnswerers({
    kind: 'requirement',
    candidates: [
      { accountId: 'pm', displayName: 'Priya (PM)', accountType: 'atlassian', signals: [
        { type: 'pageOwner', detail: "Owns linked page 'Refund rules v2'" },
        { type: 'reporter', detail: 'Reported PAY-142' }
      ] },
      { accountId: 'dev', displayName: 'Dan (Dev)', accountType: 'atlassian', signals: [
        { type: 'recentCommenter', detail: 'Commented on PAY-142' }
      ] },
      { accountId: 'bot', displayName: 'Coding Agent', accountType: 'app', signals: [
        { type: 'reporter', detail: 'Reported PAY-142' }
      ] }
    ]
  });
  assert.equal(ranked[0].accountId, 'pm');
  assert.ok(ranked[0].reasons[0].includes('Refund rules v2'));
  assert.ok(!ranked.find((r) => r.accountId === 'bot'), 'apps and agents are never routed to');
  assert.equal(confidence, 'high');
});

test('router applies load and ignored penalties and respects exclusions', () => {
  const candidates = [
    { accountId: 'a', displayName: 'A', signals: [{ type: 'componentLead', detail: 'Leads component Payments' }] },
    { accountId: 'b', displayName: 'B', signals: [{ type: 'componentLead', detail: 'Leads component Ledger' }] },
    { accountId: 'c', displayName: 'C', signals: [{ type: 'reporter', detail: 'Reported X' }] }
  ];
  const { ranked } = rankAnswerers({ kind: 'technical', candidates, openLoad: { a: 5 }, exclude: ['c'] });
  assert.equal(ranked[0].accountId, 'b');
  assert.ok(ranked.find((r) => r.accountId === 'a').penalties[0].includes('5 open'));
  assert.ok(!ranked.find((r) => r.accountId === 'c'));
});

test('router returns low confidence with no evidence', () => {
  const { ranked, confidence } = rankAnswerers({ kind: 'requirement', candidates: [] });
  assert.equal(ranked.length, 0);
  assert.equal(confidence, 'low');
});
