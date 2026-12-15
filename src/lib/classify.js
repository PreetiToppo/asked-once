import { tokenize } from './text.js';

export const KINDS = ['requirement', 'technical', 'priority', 'design', 'access', 'policy'];

const LEXICON = {
  requirement: [
    'should', 'expect', 'behavior', 'behaviour', 'acceptance', 'criteria', 'scope', 'include', 'exclude', 'support',
    'edge', 'case', 'requirement', 'spec', 'rule', 'allow', 'happen', 'valid', 'invalid', 'default', 'customer', 'user',
    'flow', 'business', 'calculate', 'rounding', 'round', 'currency', 'limit', 'format', 'meaning', 'mean', 'intend'
  ],
  technical: [
    'api', 'endpoint', 'schema', 'database', 'db', 'table', 'column', 'migration', 'library', 'dependency', 'architecture',
    'service', 'performance', 'latency', 'cache', 'queue', 'config', 'configuration', 'error', 'exception', 'test',
    'deploy', 'build', 'branch', 'repo', 'code', 'function', 'class', 'module', 'version', 'framework', 'sdk', 'webhook',
    'index', 'query', 'backward', 'compatible', 'breaking', 'contract', 'payload', 'json', 'retry', 'timeout'
  ],
  priority: [
    'priority', 'prioritize', 'deadline', 'release', 'urgent', 'tradeoff', 'trade', 'defer', 'mvp', 'later', 'sprint',
    'milestone', 'launch', 'ship', 'cut', 'block', 'blocker', 'first', 'order', 'roadmap', 'goal', 'okr', 'date'
  ],
  design: [
    'ui', 'ux', 'copy', 'wording', 'text', 'label', 'layout', 'design', 'mockup', 'figma', 'color', 'colour', 'icon',
    'button', 'screen', 'page', 'modal', 'style', 'font', 'responsive', 'mobile', 'accessibility', 'a11y', 'tone'
  ],
  access: [
    'access', 'credential', 'password', 'token', 'secret', 'key', 'permission', 'account', 'login', 'vpn', 'env',
    'environment', 'staging', 'production', 'admin', 'grant', 'role', 'license', 'sandbox'
  ],
  policy: [
    'legal', 'compliance', 'gdpr', 'hipaa', 'sox', 'pci', 'pii', 'privacy', 'consent', 'retention', 'security', 'audit',
    'regulation', 'regulatory', 'policy', 'contract', 'terms', 'licence', 'copyright', 'risk'
  ]
};

const STEMMED = Object.fromEntries(
  Object.entries(LEXICON).map(([kind, words]) => [kind, new Set(words.flatMap((w) => tokenize(w)))])
);

/** @returns {{kind:string, matched:string[], scores:Record<string,number>}} */
export function classifyQuestion(text) {
  const tokens = tokenize(text);
  const scores = {};
  const matchedBy = {};
  for (const kind of KINDS) {
    const hits = tokens.filter((t) => STEMMED[kind].has(t));
    scores[kind] = hits.length;
    matchedBy[kind] = [...new Set(hits)];
  }
  // Policy and access questions are rare but high-stakes, so they win ties.
  const order = ['policy', 'access', 'priority', 'design', 'technical', 'requirement'];
  let best = 'requirement';
  let bestScore = 0;
  for (const kind of order) {
    if (scores[kind] > bestScore) {
      best = kind;
      bestScore = scores[kind];
    }
  }
  return { kind: best, matched: matchedBy[best], scores };
}
