import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { getJiraBaseUrl } from './jira.js';

// A small, realistic project that shows every part of Asked Once in a judge's or trial site:
// a spec page, three work items, one remembered answer, one unreviewed assumption and one open question.

export const DEMO_STEPS = ['setup', 'memory', 'assumption', 'open'];

const stateKey = (projectKey) => `demo:proj:${projectKey}`;

export async function getDemoState(projectKey) {
  return (await kvs.get(stateKey(projectKey))) || null;
}

export async function saveDemoState(projectKey, state) {
  await kvs.set(stateKey(projectKey), state);
  return state;
}

export const DEMO_QUESTIONS = {
  memory: {
    item: 'console',
    question: 'For partial refunds in zero-decimal currencies like JPY, do we round each line half up or always round down?',
    options: 'Round half up | Always round down',
    recommendedDefault: 'Always round down',
    answerOption: 'B'
  },
  assumption: {
    item: 'email',
    question: "Should the partial-refund email show the customer's remaining refundable balance for the order?",
    options: 'Show the remaining balance | Leave it out',
    recommendedDefault: 'Show the remaining balance'
  },
  open: {
    item: 'api',
    question:
      'What should happen when a requested refund is larger than the amount still refundable on the order after earlier partial refunds?',
    options: 'Reject the refund | Cap it at the remaining amount',
    recommendedDefault: 'Reject the refund'
  }
};

const ITEMS = {
  api: {
    summary: 'Partial refund API for split shipments',
    text: 'Add POST /orders/{id}/refunds that refunds selected line items or quantities, as described in the spec:'
  },
  email: {
    summary: 'Partial refund confirmation email',
    text: 'Send the customer an email after a partial refund, as described in the spec:'
  },
  console: {
    summary: 'Support console: refund selected items',
    text: 'Let support agents pick line items and quantities to refund from the order page, as described in the spec:'
  }
};

const PRD_STORAGE = [
  '<p><strong>Owner:</strong> the person who created this page. <strong>Status:</strong> Approved for build.</p>',
  '<p><em>Created by Asked Once as demo data. Edit it to see answers flagged for re-confirmation.</em></p>',
  '<h2>Background</h2>',
  '<p>Customers often receive one order in several shipments. When one parcel arrives damaged, support can only refund the whole order today.</p>',
  '<h2>In scope</h2>',
  '<ul>',
  '<li>Refund selected line items, or part of a line item\'s quantity.</li>',
  '<li>Refunds go back to the original payment method.</li>',
  '<li>A customer can request a partial refund up to 30 days after the shipment containing the item was delivered.</li>',
  '<li>Amounts are calculated per line item, including the tax charged on that line.</li>',
  '<li>Shipping is refunded only when every item in that shipment is refunded.</li>',
  '<li>Markets: USD, EUR and JPY.</li>',
  '</ul>',
  '<h2>Out of scope</h2>',
  '<ul><li>Exchanges and replacements.</li><li>Refunds for marketplace (third-party seller) items.</li></ul>'
].join('');

async function readJson(res, what) {
  const body = await res.text();
  if (!res.ok) {
    const err = new Error(`${what}: HTTP ${res.status} ${body.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return body ? JSON.parse(body) : null;
}

/** First Confluence space the user can create a page in: the one asked for, or any global space. */
async function findSpaces(spaceKey) {
  const path = spaceKey
    ? route`/wiki/api/v2/spaces?keys=${spaceKey}&limit=1`
    : route`/wiki/api/v2/spaces?type=global&status=current&limit=10`;
  const res = await api.asUser().requestConfluence(path, { headers: { Accept: 'application/json' } });
  const data = await readJson(res, 'List Confluence spaces');
  return (data?.results || []).map((s) => ({ id: String(s.id), key: s.key, name: s.name }));
}

/** Creates the spec page as the user, so they are its owner (a routing signal Asked Once reads). */
export async function createSpecPage({ projectKey, spaceKey }) {
  const spaces = await findSpaces(spaceKey);
  if (!spaces.length) throw new Error(spaceKey ? `Confluence space ${spaceKey} was not found.` : 'No Confluence space found.');
  const title = `PRD: Partial refunds for split shipments (${projectKey} demo ${new Date().toISOString().slice(0, 10)})`;
  let lastError = null;
  for (const space of spaces) {
    const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ spaceId: space.id, status: 'current', title, body: { representation: 'storage', value: PRD_STORAGE } })
    });
    if (!res.ok) {
      lastError = `space ${space.key}: HTTP ${res.status}`;
      continue; // no permission in this space; try the next one
    }
    const p = await res.json();
    const base = p._links?.base || `${await getJiraBaseUrl()}/wiki`;
    return { id: String(p.id), title: p.title, url: `${base}${p._links?.webui || `/pages/${p.id}`}`, spaceKey: space.key };
  }
  throw new Error(`Could not create the spec page (${lastError}).`);
}

/** The project's work item type to use: Story, then Task, then any standard type. */
export async function pickIssueType(projectKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes?maxResults=50`, {
    headers: { Accept: 'application/json' }
  });
  const data = await readJson(res, `Work item types for ${projectKey}`);
  const types = (data?.issueTypes || data?.values || []).filter((t) => !t.subtask && !/epic/i.test(t.name || ''));
  const byName = (n) => types.find((t) => (t.name || '').toLowerCase() === n);
  const chosen = byName('story') || byName('task') || types[0];
  if (!chosen) throw new Error(`No work item type can be created in ${projectKey}.`);
  return { id: String(chosen.id), name: chosen.name };
}

function descriptionAdf(text, pageUrl) {
  const content = [{ type: 'paragraph', content: [{ type: 'text', text }] }];
  if (pageUrl) {
    content.push({ type: 'paragraph', content: [{ type: 'text', text: pageUrl, marks: [{ type: 'link', attrs: { href: pageUrl } }] }] });
  }
  content.push({
    type: 'paragraph',
    content: [{ type: 'text', text: 'Demo data created by Asked Once.', marks: [{ type: 'em' }] }]
  });
  return { type: 'doc', version: 1, content };
}

/** Creates the three demo work items as the user (so they are the reporter). */
export async function createDemoIssues({ projectKey, issueTypeId, pageUrl }) {
  const keys = {};
  const post = (fields) =>
    api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ fields })
    });
  for (const [slot, item] of Object.entries(ITEMS)) {
    const fields = {
      project: { key: projectKey },
      issuetype: { id: issueTypeId },
      summary: item.summary,
      description: descriptionAdf(item.text, pageUrl),
      labels: ['asked-once-demo']
    };
    let res = await post(fields);
    if (res.status === 400) {
      // Some projects don't have Labels on the create screen; the label is only a convenience.
      delete fields.labels;
      res = await post(fields);
    }
    const created = await readJson(res, `Create work item '${item.summary}'`);
    keys[slot] = created.key;
  }
  return keys;
}
