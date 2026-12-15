import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDecisionsSection, upsertManagedSection, hasManagedSection, specFingerprint, escapeXml, START_ANCHOR
} from '../src/lib/decisions.js';

const meta = { jiraBaseUrl: 'https://acme.atlassian.net/', publishedBy: 'Lukas', publishedAt: '2026-12-11T09:30:00.000Z' };
const row = {
  id: 'Q-VRLT4', issueKey: 'PAY-1', kind: 'answer', date: '2026-12-08T19:07:27.492Z', decidedBy: 'Lukas',
  question: 'JPY rounding: half up or down?', decision: 'B: Always round down'
};

test('escapes everything that comes from people or Jira', () => {
  assert.equal(escapeXml('<script>&"\''), '&lt;script&gt;&amp;&quot;&#39;');
  const section = buildDecisionsSection([{ ...row, decision: '</td><ac:structured-macro ac:name="html">x' }], meta);
  assert.ok(!section.includes('</td><ac:structured-macro ac:name="html">'), 'no markup injection');
  assert.ok(section.includes('&lt;/td&gt;&lt;ac:structured-macro'));
});

test('builds a table with links to the work items', () => {
  const s = buildDecisionsSection([row], meta);
  assert.ok(s.includes('<h2>Decisions (from Asked Once)</h2>'));
  assert.ok(s.includes('<a href="https://acme.atlassian.net/browse/PAY-1">PAY-1</a>'));
  assert.ok(s.includes('<strong>B: Always round down</strong>'));
  assert.ok(s.includes('2026-12-08'));
});

test('upsert appends once, then replaces in place without touching the rest of the page', () => {
  const spec = '<p>Customers can request a partial refund within 30 days.</p>';
  const first = upsertManagedSection(spec, buildDecisionsSection([row], meta));
  assert.ok(first.startsWith(spec));
  assert.ok(hasManagedSection(first));

  // Confluence adds attributes when it re-saves; the markers must still be found.
  const resaved = first.replaceAll('<ac:structured-macro ac:name="anchor">', '<ac:structured-macro ac:name="anchor" ac:schema-version="1" ac:macro-id="abc-123">');
  const second = upsertManagedSection(resaved + '<p>Added later by a person.</p>', buildDecisionsSection([row, { ...row, id: 'Q-N2VPQ' }], meta));
  assert.equal(second.split(START_ANCHOR).length - 1, 1, 'exactly one section');
  assert.ok(second.includes('Q-N2VPQ'));
  assert.ok(second.startsWith(spec));
  assert.ok(second.endsWith('<p>Added later by a person.</p>'), 'text after the section is kept');
});

test('fingerprint ignores the Decisions section and re-save noise, but not real spec edits', () => {
  const spec = '<p local-id="a1">Refunds within 30 days.</p>';
  const withSection = upsertManagedSection(spec, buildDecisionsSection([row], meta));
  assert.equal(specFingerprint(withSection), specFingerprint(spec));
  assert.equal(specFingerprint(withSection.replace('local-id="a1"', 'local-id="zz"')), specFingerprint(spec));
  assert.notEqual(specFingerprint(withSection.replace('30 days', '14 days')), specFingerprint(spec));
});
