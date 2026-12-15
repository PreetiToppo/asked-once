const STOPWORDS = new Set(
  (
    'a an and are as at be been but by can could did do does doing for from had has have how i if in into is it its ' +
    'just me my no not of on or our should so some such than that the their them then there these they this those to ' +
    'too us was we were what when where which while who whom why will with would you your yours also any each other ' +
    'about above after again against all am because before being below between both down during few further here ' +
    'more most once only out over own same she he her him his up very off under until s t don now please need needs ' +
    'want wants like question ask asking know let get got make use used using'
  ).split(/\s+/)
);

/** Light, predictable suffix stripping so "rounding", "rounded" and "rounds" share a token. */
export function stem(word) {
  let w = word;
  if (w.length > 5 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  for (const suffix of ['ingly', 'edly', 'ing', 'ed', 'es', 'ly', 's']) {
    if (w.length - suffix.length >= 3 && w.endsWith(suffix)) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  return w;
}

export function tokenize(text) {
  if (!text) return [];
  return String(text)
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t) && !/^\d+$/.test(t))
    .map(stem);
}

/** Extracts plain text from an Atlassian Document Format node (or returns strings unchanged). */
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  let out = '';
  if (node.type === 'text' && node.text) out += node.text;
  if (node.type === 'mention' && node.attrs) out += node.attrs.text || '@user';
  if ((node.type === 'inlineCard' || node.type === 'blockCard') && node.attrs?.url) out += ` ${node.attrs.url} `;
  if (node.marks) {
    for (const mark of node.marks) {
      if (mark.type === 'link' && mark.attrs?.href) out += ` ${mark.attrs.href} `;
    }
  }
  if (node.content) out += node.content.map(adfToText).join('');
  if (['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote', 'hardBreak'].includes(node.type)) out += '\n';
  return out;
}

/** Collects every URL in an ADF document (links, smart links) or plain string. */
export function extractUrls(nodeOrText) {
  const text = typeof nodeOrText === 'string' ? nodeOrText : adfToText(nodeOrText);
  return [...new Set(text.match(/https?:\/\/[^\s)\]>"']+/g) || [])];
}

/** Confluence page ids from URLs such as /wiki/spaces/ENG/pages/123456/Title or ?pageId=123456 */
export function confluencePageIdsFromUrls(urls) {
  const ids = new Set();
  for (const url of urls) {
    if (!/\/wiki\//.test(url)) continue;
    const m = url.match(/\/pages\/(\d+)/) || url.match(/[?&]pageId=(\d+)/);
    if (m) ids.add(m[1]);
  }
  return [...ids];
}

export function truncate(text, max = 280) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/** Parses "A | B | C", "A; B", or newline-separated options into a clean list (max 6). */
export function parseOptions(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((o) => String(o).trim()).filter(Boolean).slice(0, 6);
  return String(raw)
    .split(/\s*(?:\||;|\n)\s*/)
    .map((o) => o.replace(/^\s*(?:[A-Fa-f]|\d)[).:-]\s+/, '').trim())
    .filter(Boolean)
    .slice(0, 6);
}
