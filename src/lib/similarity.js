import { tokenize } from './text.js';

export const REUSE_THRESHOLD = 0.72; // reuse the stored answer without bothering a human
export const SUGGEST_THRESHOLD = 0.4; // show to the calling agent as a possible prior answer

// Document frequency is counted over stored questions only (never the query), with smoothing,
// so a term shared by the query and a single stored question is not mistaken for a common word.
// That mistake made short searches against a small answer memory score near zero.
function idfTable(docTokenSets) {
  const n = docTokenSets.length;
  const df = new Map();
  for (const set of docTokenSets) for (const t of set) df.set(t, (df.get(t) || 0) + 1);
  return (t) => Math.log(1 + (n + 1) / ((df.get(t) || 0) + 0.5));
}

/**
 * @param {string} query
 * @param {{id:string, text:string}[]} docs
 * @param {{mode?: 'match'|'search'}} [opts]
 *   match  (default): both texts must be about the same thing; used to auto-reuse an answer.
 *   search: a short query only needs to be covered by the stored question (recall-weighted F2).
 * @returns {{id:string, score:number, matchedTerms:string[]}[]} sorted, best first
 */
export function rankSimilar(query, docs, { mode = 'match' } = {}) {
  const q = [...new Set(tokenize(query))];
  if (!q.length || !docs.length) return [];
  const docSets = docs.map((d) => new Set(tokenize(d.text)));
  const weight = idfTable(docSets);
  const beta2 = mode === 'search' ? 4 : 1;
  const qTotal = q.reduce((s, t) => s + weight(t), 0);

  // In search mode, query words that appear in no stored question ("split", "shipment", …) carry no
  // information about which answer fits, so they only lightly reduce recall. Otherwise a detailed
  // search phrase hides the very answer it describes.
  const known = new Set(docSets.flatMap((s) => [...s]));
  const knownTotal = q.filter((t) => known.has(t)).reduce((s, t) => s + weight(t), 0);

  const results = docs.map((doc, i) => {
    const set = docSets[i];
    const matched = q.filter((t) => set.has(t));
    if (!matched.length) return { id: doc.id, score: 0, matchedTerms: [] };
    const matchedWeight = matched.reduce((s, t) => s + weight(t), 0);
    const dTotal = [...set].reduce((s, t) => s + weight(t), 0);
    const recallAll = matchedWeight / qTotal;
    const recall = mode === 'search' && knownTotal > 0 ? 0.75 * (matchedWeight / knownTotal) + 0.25 * recallAll : recallAll;
    const precision = matchedWeight / dTotal;
    let score = ((1 + beta2) * recall * precision) / (beta2 * precision + recall);
    if (mode === 'search' && matched.length < 2) score *= 0.5; // one shared word is not a match
    return { id: doc.id, score: Math.round(score * 1000) / 1000, matchedTerms: matched };
  });
  return results.filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
}

export function similarityBand(score) {
  if (score >= REUSE_THRESHOLD) return 'strong';
  if (score >= SUGGEST_THRESHOLD) return 'possible';
  return 'weak';
}
