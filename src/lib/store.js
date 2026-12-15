import { kvs, WhereConditions } from '@forge/kvs';

const PROJECT_INDEX_CAP = 3000;
const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to keep ids readable aloud

export const DEFAULT_SETTINGS = {
  answerWithinHours: 24, // after this, a question with a default becomes a recorded assumption
  escalateAfterHours: 4, // after this, an unanswered question moves to the next person in the chain
  doNotRoute: [], // accountIds that should never receive questions (e.g. on leave)
  autoReuse: true // reuse a strong prior answer without asking anyone
};

const qKey = (id) => `q:${id}`;

async function addToIndex(key, id, cap) {
  const list = (await kvs.get(key)) || [];
  if (!list.includes(id)) list.push(id);
  const trimmed = cap && list.length > cap ? list.slice(list.length - cap) : list;
  await kvs.set(key, trimmed);
}

async function removeFromIndex(key, id) {
  const list = (await kvs.get(key)) || [];
  const next = list.filter((x) => x !== id);
  if (next.length) await kvs.set(key, next);
  else await kvs.delete(key);
}

export async function newQuestionId() {
  for (let attempt = 0; attempt < 8; attempt++) {
    let id = 'Q-';
    for (let i = 0; i < 5; i++) id += ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)];
    if (!(await kvs.get(qKey(id)))) return id;
  }
  throw new Error('Could not allocate a question id');
}

export async function getQuestion(id) {
  if (!id) return null;
  return (await kvs.get(qKey(String(id).toUpperCase()))) || null;
}

export async function getQuestions(ids) {
  const out = await Promise.all((ids || []).map((id) => getQuestion(id)));
  return out.filter(Boolean);
}

export async function createQuestion(q) {
  await kvs.set(qKey(q.id), q);
  await addToIndex(`ix:issue:${q.issueKey}`, q.id);
  await addToIndex(`ix:proj:${q.projectKey}`, q.id, PROJECT_INDEX_CAP);
  await indexPages(q);
  if (q.status === 'open') {
    await addToIndex('ix:open-all', q.id);
    if (q.routing?.currentAccountId) await addToIndex(`ix:open:${q.routing.currentAccountId}`, q.id);
  }
  return q;
}

/**
 * Saves a question and keeps the open-question indexes in step with its status and current owner.
 * @param {object} before  the record as it was loaded
 * @param {object} after   the updated record
 */
export async function saveQuestion(before, after) {
  await kvs.set(qKey(after.id), after);
  const wasOpen = before.status === 'open';
  const isOpen = after.status === 'open';
  const prevOwner = before.routing?.currentAccountId;
  const nextOwner = after.routing?.currentAccountId;

  if (wasOpen && (!isOpen || prevOwner !== nextOwner) && prevOwner) await removeFromIndex(`ix:open:${prevOwner}`, after.id);
  if (isOpen && nextOwner && (!wasOpen || prevOwner !== nextOwner)) await addToIndex(`ix:open:${nextOwner}`, after.id);
  if (wasOpen && !isOpen) await removeFromIndex('ix:open-all', after.id);
  if (!wasOpen && isOpen) await addToIndex('ix:open-all', after.id);
  return after;
}

// Spec pages → questions, so a Confluence edit can find the answers that may now be stale.
//   ix:page:<pageId>   [ids]
const PAGE_INDEX_CAP = 500;

async function indexPages(q) {
  for (const p of q.context?.pages || []) {
    if (/^\d+$/.test(String(p.id))) await addToIndex(`ix:page:${p.id}`, q.id, PAGE_INDEX_CAP);
  }
}

// Write-back record per spec page: fingerprint of the spec text outside the Decisions section,
// so a publish (which only changes that section) is never mistaken for a spec change.
//   wb:page:<pageId>   { fingerprint, version, at, by }
export async function getWriteBack(pageId) {
  return (await kvs.get(`wb:page:${pageId}`)) || null;
}

export async function saveWriteBack(pageId, record) {
  await kvs.set(`wb:page:${pageId}`, record);
}

export async function questionsForPage(pageId) {
  return getQuestions((await kvs.get(`ix:page:${pageId}`)) || []);
}

/** One-time backfill for questions stored before the page index existed. */
export async function ensurePageIndex() {
  if (await kvs.get('migr:page-index:v1')) return 0;
  let cursor;
  let n = 0;
  do {
    let query = kvs.query().where('key', WhereConditions.beginsWith('q:')).limit(50);
    if (cursor) query = query.cursor(cursor);
    const page = await query.getMany();
    for (const r of page.results || []) {
      await indexPages(r.value);
      n++;
    }
    cursor = page.nextCursor;
  } while (cursor);
  await kvs.set('migr:page-index:v1', { at: new Date().toISOString(), questions: n });
  return n;
}

export async function questionsForIssue(issueKey) {
  return getQuestions((await kvs.get(`ix:issue:${issueKey}`)) || []);
}

export async function openQuestionsFor(accountId) {
  return getQuestions((await kvs.get(`ix:open:${accountId}`)) || []);
}

export async function openQuestionIds() {
  return (await kvs.get('ix:open-all')) || [];
}

export async function projectQuestionIds(projectKey) {
  return (await kvs.get(`ix:proj:${projectKey}`)) || [];
}

export async function projectQuestions(projectKey, { limit = 500 } = {}) {
  const ids = await projectQuestionIds(projectKey);
  return getQuestions(ids.slice(-limit));
}

/** Open-question load per person, used by the router to spread interruptions fairly. */
export async function openLoadFor(accountIds) {
  const entries = await Promise.all(
    [...new Set(accountIds)].map(async (id) => [id, ((await kvs.get(`ix:open:${id}`)) || []).length])
  );
  return Object.fromEntries(entries);
}

// Rate limiting: one counter per caller per clock hour, expiring automatically.
const hourBucket = () => new Date().toISOString().slice(0, 13).replace(/[-T:]/g, '');
const askCounterKey = (caller) => `rl:ask:${caller || 'anonymous'}:${hourBucket()}`;

export async function asksThisHour(caller) {
  return (await kvs.get(askCounterKey(caller))) || 0;
}

export async function countAsk(caller) {
  const key = askCounterKey(caller);
  const n = ((await kvs.get(key)) || 0) + 1;
  await kvs.set(key, n, { ttl: { value: 2, unit: 'HOURS' } });
  return n;
}

export async function getSettings(projectKey) {
  const stored = projectKey ? await kvs.get(`cfg:proj:${projectKey}`) : null;
  return { ...DEFAULT_SETTINGS, ...(stored || {}) };
}

export async function saveSettings(projectKey, settings) {
  const clean = {
    answerWithinHours: clampNumber(settings.answerWithinHours, 1, 24 * 14, DEFAULT_SETTINGS.answerWithinHours),
    escalateAfterHours: clampNumber(settings.escalateAfterHours, 1, 24 * 7, DEFAULT_SETTINGS.escalateAfterHours),
    doNotRoute: Array.isArray(settings.doNotRoute) ? settings.doNotRoute.filter((x) => typeof x === 'string').slice(0, 200) : [],
    autoReuse: settings.autoReuse !== false
  };
  await kvs.set(`cfg:proj:${projectKey}`, clean);
  return clean;
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
