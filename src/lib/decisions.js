import { createHash } from 'crypto';

export const START_ANCHOR = 'askedonce-decisions-start';
export const END_ANCHOR = 'askedonce-decisions-end';
export const MAX_ROWS = 100;

const anchorMacro = (name) =>
  `<ac:structured-macro ac:name="anchor"><ac:parameter ac:name="">${name}</ac:parameter></ac:structured-macro>`;

// Tolerates attributes Confluence adds when it re-saves (ac:schema-version, ac:macro-id, local-id …).
const anchorPattern = (name) =>
  `<ac:structured-macro\\b[^>]*\\bac:name="anchor"[^>]*>\\s*<ac:parameter ac:name="">${name}</ac:parameter>\\s*</ac:structured-macro>`;
const SECTION_RE = new RegExp(`${anchorPattern(START_ANCHOR)}[\\s\\S]*?${anchorPattern(END_ANCHOR)}`);

/** Escapes text for Confluence storage format (XHTML). Every value from Jira or a person goes through this. */
export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    // Drop control characters that are invalid in XML.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

const day = (iso) => (iso ? new Date(iso).toISOString().slice(0, 10) : '');

/**
 * @param {{id:string, issueKey:string, question:string, decision:string, decidedBy:string, date:string, kind:'answer'|'assumption'}[]} rows
 * @param {{jiraBaseUrl:string, publishedBy:string, publishedAt:string}} meta
 */
export function buildDecisionsSection(rows, { jiraBaseUrl, publishedBy, publishedAt }) {
  const base = String(jiraBaseUrl || '').replace(/\/+$/, '');
  const link = (key) => (base ? `<a href="${escapeXml(`${base}/browse/${key}`)}">${escapeXml(key)}</a>` : escapeXml(key));
  const body = rows
    .slice(0, MAX_ROWS)
    .map(
      (r) =>
        '<tr>' +
        `<td><code>${escapeXml(r.id)}</code></td>` +
        `<td>${escapeXml(r.question)}</td>` +
        `<td>${r.kind === 'assumption' ? '<em>Assumption (reviewed):</em> ' : ''}<strong>${escapeXml(r.decision)}</strong></td>` +
        `<td>${escapeXml(r.decidedBy)}</td>` +
        `<td>${escapeXml(day(r.date))}</td>` +
        `<td>${link(r.issueKey)}</td>` +
        '</tr>'
    )
    .join('');
  return (
    anchorMacro(START_ANCHOR) +
    '<h2>Decisions (from Asked Once)</h2>' +
    `<p><em>Questions that people answered while this spec was being built, kept in sync by Asked Once. ` +
    `Last updated ${escapeXml(publishedAt.replace('T', ' ').slice(0, 16))} UTC by ${escapeXml(publishedBy)}. ` +
    'Edits inside this section are replaced on the next update; change a decision by answering again in Jira.</em></p>' +
    '<table><tbody>' +
    '<tr><th>ID</th><th>Question</th><th>Decision</th><th>Decided by</th><th>Date</th><th>Work item</th></tr>' +
    body +
    '</tbody></table>' +
    anchorMacro(END_ANCHOR)
  );
}

export function hasManagedSection(storage) {
  return SECTION_RE.test(String(storage || ''));
}

/** Replaces the existing Decisions section, or appends one at the end of the page. */
export function upsertManagedSection(storage, section) {
  const s = String(storage || '');
  return hasManagedSection(s) ? s.replace(SECTION_RE, () => section) : `${s}${section}`;
}

/** The page without the Decisions section, normalised so harmless re-save noise doesn't count as an edit. */
export function specContent(storage) {
  return String(storage || '')
    .replace(SECTION_RE, '')
    .replace(/\s(?:ac:macro-id|ac:local-id|local-id|data-local-id|ac:schema-version)="[^"]*"/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Fingerprint of the spec text outside the Decisions section. */
export function specFingerprint(storage) {
  return createHash('sha256').update(specContent(storage)).digest('hex');
}
