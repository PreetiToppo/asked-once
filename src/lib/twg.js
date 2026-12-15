import api from '@forge/api';

export const issueAri = (cloudId, issueId) => `ari:cloud:jira:${cloudId}:issue/${issueId}`;
export const pageAri = (cloudId, pageId) => `ari:cloud:confluence:${cloudId}:page/${pageId}`;
export const jiraSpaceAri = (cloudId, projectId) => `ari:cloud:jira:${cloudId}:project/${projectId}`;

export function accountIdFromAri(ari) {
  const m = typeof ari === 'string' && ari.match(/user\/([^/]+)$/);
  return m ? m[1] : null;
}

async function run(query, variables) {
  const res = await api.asUser().requestTeamworkGraph(query, variables);
  const json = await res.json();
  if (json?.errors?.length) {
    const msg = json.errors.map((e) => e.message).join('; ');
    throw new Error(`Teamwork Graph: ${msg.slice(0, 300)}`);
  }
  return json?.data || {};
}

function nodes(data, field) {
  return (data?.[field]?.edges || []).map((e) => e?.node).filter(Boolean);
}

const USERS_QUERY = (field, argName) => `
  query askedOnce_${field}($id: ID!) {
    ${field}(${argName}: $id, first: 25) {
      edges { node { __typename ... on AtlassianUser { id } } }
    }
  }`;

async function usersFrom(field, argName, id) {
  const data = await run(USERS_QUERY(field, argName), { id });
  return nodes(data, field)
    .map((n) => accountIdFromAri(n.id))
    .filter(Boolean);
}

export const pageOwners = (cloudId, pageId) => usersFrom('confluencePageOwners', 'id', pageAri(cloudId, pageId));
export const pageContributors = (cloudId, pageId) =>
  usersFrom('confluencePageContributors', 'id', pageAri(cloudId, pageId));
export const teamMembers = (teamAri) => usersFrom('atlassianTeamMembers', 'teamAri', teamAri);

export async function teamsForJiraSpace(cloudId, projectId) {
  const data = await run(
    `query askedOnce_teamsBySpace($id: ID!) {
      atlassianTeamsBySpace(spaceAri: $id, first: 5) {
        edges { node { __typename ... on AtlassianTeam { id displayName } } }
      }
    }`,
    { id: jiraSpaceAri(cloudId, projectId) }
  );
  return nodes(data, 'atlassianTeamsBySpace').map((n) => ({ id: n.id, displayName: n.displayName }));
}

/** Confluence pages linked from a Confluence page: used to follow a spec to its parent decisions. */
export async function linkedPages(cloudId, pageId) {
  const data = await run(
    `query askedOnce_linkedPages($id: ID!) {
      confluencePageLinkedConfluencePages(id: $id, first: 10) {
        edges { node { __typename ... on ConfluencePage { id title } } }
      }
    }`,
    { id: pageAri(cloudId, pageId) }
  );
  return nodes(data, 'confluencePageLinkedConfluencePages').map((n) => ({ id: n.id, title: n.title }));
}

export async function goalsForIssue(cloudId, issueId) {
  const data = await run(
    `query askedOnce_goals($id: ID!) {
      jiraWorkItemGoals(id: $id, first: 5) { edges { node { __typename ... on AtlassianGoal { id } } } }
    }`,
    { id: issueAri(cloudId, issueId) }
  );
  return nodes(data, 'jiraWorkItemGoals').map((n) => n.id);
}

/**
 * Runs a graph read and records what happened, so the caller can show
 * "Teamwork Graph: found 2 page owners" or "Teamwork Graph: not available (scope not granted?)".
 */
export async function tracked(notes, label, fn, fallback) {
  try {
    const result = await fn();
    const count = Array.isArray(result) ? result.length : result ? 1 : 0;
    notes.push({ source: 'teamwork-graph', label, ok: true, count });
    return result;
  } catch (e) {
    notes.push({ source: 'teamwork-graph', label, ok: false, error: String(e.message || e).slice(0, 200) });
    return fallback;
  }
}
