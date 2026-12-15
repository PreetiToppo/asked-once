export const SIGNAL_WEIGHTS = {
  priorAnswerer: 30, // answered similar questions before
  pageOwner: 30, // owns a Confluence page linked to the work item
  reporter: 25, // reported the work item
  componentLead: 20, // leads a component on the work item
  parentOwner: 18, // reported or owns the parent/epic
  pageContributor: 15, // edited a linked Confluence page
  linkedIssueAssignee: 12, // assigned to a linked work item
  assigneeHuman: 12, // human assignee of the work item (when an agent is doing the work)
  projectLead: 10, // project/space lead
  recentCommenter: 8, // commented on the work item recently
  spaceTeamMember: 5, // member of a team linked to the space (Teamwork Graph)
  watcher: 4
};

// Multipliers by question kind. A technical question should reach the component lead,
// a priority question the epic owner or project lead, a requirement question the author of the spec.
export const KIND_BOOST = {
  requirement: { reporter: 1.4, pageOwner: 1.3, parentOwner: 1.2, pageContributor: 1.1 },
  technical: {
    componentLead: 1.5, linkedIssueAssignee: 1.4, assigneeHuman: 1.3, pageContributor: 1.2, recentCommenter: 1.2,
    reporter: 0.7
  },
  priority: { parentOwner: 1.5, projectLead: 1.5, reporter: 1.1, pageOwner: 0.9 },
  design: { pageOwner: 1.2, reporter: 1.2, recentCommenter: 1.1 },
  access: { projectLead: 1.8, componentLead: 1.3, reporter: 0.6 },
  policy: { projectLead: 1.4, pageOwner: 1.2 }
};

const LOAD_PENALTY_PER_OPEN = 6;
const LOAD_PENALTY_MAX = 30;
const IGNORED_PENALTY_PER = 8;
const IGNORED_PENALTY_MAX = 24;

/**
 * @typedef {{type:keyof SIGNAL_WEIGHTS, detail:string, strength?:number}} Signal
 * @typedef {{accountId:string, displayName?:string, active?:boolean, accountType?:string, signals:Signal[]}} Candidate
 *
 * @param {object} input
 * @param {Candidate[]} input.candidates
 * @param {string} input.kind              question kind from classifyQuestion
 * @param {Record<string,number>} [input.openLoad]      open questions currently waiting on each person
 * @param {Record<string,number>} [input.recentIgnored] questions that expired unanswered on each person (30d)
 * @param {string[]} [input.exclude]       accountIds that must not be routed to (asker, do-not-route list)
 * @returns {{ranked: {accountId:string, displayName:string, score:number, reasons:string[], penalties:string[]}[], confidence:'high'|'medium'|'low'}}
 */
export function rankAnswerers({ candidates, kind, openLoad = {}, recentIgnored = {}, exclude = [] }) {
  const excluded = new Set(exclude.filter(Boolean));
  const merged = new Map();

  for (const c of candidates) {
    if (!c?.accountId || excluded.has(c.accountId)) continue;
    if (c.active === false) continue;
    if (c.accountType && c.accountType !== 'atlassian') continue; // skip apps, agents and customers
    const existing = merged.get(c.accountId) || { accountId: c.accountId, displayName: c.displayName, signals: [] };
    existing.displayName = existing.displayName || c.displayName;
    existing.signals.push(...(c.signals || []));
    merged.set(c.accountId, existing);
  }

  const boost = KIND_BOOST[kind] || {};
  const ranked = [];
  for (const person of merged.values()) {
    const byType = new Map();
    for (const s of person.signals) {
      if (!(s.type in SIGNAL_WEIGHTS)) continue;
      const list = byType.get(s.type) || [];
      if (!list.some((x) => x.detail === s.detail)) list.push(s);
      byType.set(s.type, list);
    }

    let score = 0;
    const reasons = [];
    const contributions = [];
    for (const [type, list] of byType) {
      // Repeated evidence of the same kind counts, with diminishing returns. A signal can carry a
      // strength (e.g. how similar a previously answered question was); the strongest one applies.
      const strength = Math.max(...list.map((s) => (typeof s.strength === 'number' ? s.strength : 1)));
      const points = SIGNAL_WEIGHTS[type] * (boost[type] || 1) * (1 + 0.5 * Math.log2(list.length)) * strength;
      score += points;
      contributions.push({ points, text: list.map((s) => s.detail).slice(0, 2).join('; ') });
    }
    contributions.sort((a, b) => b.points - a.points);
    for (const c of contributions) reasons.push(c.text);

    const penalties = [];
    const open = openLoad[person.accountId] || 0;
    if (open > 1) {
      const p = Math.min(LOAD_PENALTY_MAX, (open - 1) * LOAD_PENALTY_PER_OPEN);
      score -= p;
      penalties.push(`already has ${open} open questions`);
    }
    const ignored = recentIgnored[person.accountId] || 0;
    if (ignored > 0) {
      const p = Math.min(IGNORED_PENALTY_MAX, ignored * IGNORED_PENALTY_PER);
      score -= p;
      penalties.push(`${ignored} recent question${ignored > 1 ? 's' : ''} expired unanswered`);
    }

    if (score > 0) {
      ranked.push({
        accountId: person.accountId,
        displayName: person.displayName || 'Unknown user',
        score: Math.round(score),
        reasons,
        penalties
      });
    }
  }

  ranked.sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));
  const top = ranked[0];
  const gap = top ? top.score - (ranked[1]?.score || 0) : 0;
  const confidence = !top ? 'low' : top.score >= 40 && gap >= 10 ? 'high' : top.score >= 20 ? 'medium' : 'low';
  return { ranked, confidence };
}
