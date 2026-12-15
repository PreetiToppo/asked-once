import api, { route, assumeTrustedRoute } from '@forge/api';

const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]{0,19}-\d{1,9}$/;

export function isIssueKey(value) {
  return typeof value === 'string' && ISSUE_KEY_RE.test(value.trim().toUpperCase());
}

export function normalizeIssueKey(value) {
  return isIssueKey(value) ? value.trim().toUpperCase() : null;
}

function client(asUser) {
  return asUser ? api.asUser() : api.asApp();
}

async function readJson(res, what) {
  if (res.status === 204) return null;
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`${what} failed: HTTP ${res.status}`);
    err.status = res.status;
    err.body = text.slice(0, 500);
    throw err;
  }
  return text ? JSON.parse(text) : null;
}

const ISSUE_FIELDS = [
  'summary', 'description', 'reporter', 'assignee', 'creator', 'parent', 'components', 'issuelinks', 'project',
  'labels', 'issuetype', 'status'
].join(',');

export async function getIssue(issueKey, { asUser = false } = {}) {
  const res = await client(asUser).requestJira(route`/rest/api/3/issue/${issueKey}?fields=${ISSUE_FIELDS}`);
  return readJson(res, `Read ${issueKey}`);
}

/** True when the user can browse the work item. Used to authorise every UI and tool call. */
export async function userCanSeeIssue(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary`);
  return res.ok;
}

export async function getRecentComments(issueKey, { max = 20, asUser = false } = {}) {
  const res = await client(asUser).requestJira(
    route`/rest/api/3/issue/${issueKey}/comment?orderBy=-created&maxResults=${max}`
  );
  const data = await readJson(res, `Read comments on ${issueKey}`);
  return data?.comments || [];
}

export async function getRemoteLinks(issueKey, { asUser = false } = {}) {
  const res = await client(asUser).requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
  return (await readJson(res, `Read remote links on ${issueKey}`)) || [];
}

export async function getComponent(id) {
  const res = await api.asApp().requestJira(route`/rest/api/3/component/${id}`);
  return readJson(res, `Read component ${id}`);
}

export async function getProject(projectKey, { asUser = false } = {}) {
  const res = await client(asUser).requestJira(route`/rest/api/3/project/${projectKey}`);
  return readJson(res, `Read project ${projectKey}`);
}

/** Fetches assignee/reporter for many issues in one call using the enhanced JQL search endpoint. */
export async function getPeopleOnIssues(issueKeys, { asUser = false } = {}) {
  const keys = [...new Set(issueKeys)].filter(isIssueKey).slice(0, 50);
  if (!keys.length) return [];
  const res = await client(asUser).requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql: `key in (${keys.join(',')})`, fields: ['assignee', 'reporter', 'summary'], maxResults: 50 })
  });
  const data = await readJson(res, 'Search linked issues');
  return data?.issues || [];
}

/** Bulk user lookup: display name, active flag and account type (atlassian | app | customer). */
export async function getUsers(accountIds) {
  const ids = [...new Set(accountIds)].filter(Boolean);
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    // Every value is URL-encoded here, so the assembled path is safe to mark as trusted.
    const qs = chunk.map((id) => `accountId=${encodeURIComponent(id)}`).join('&');
    const res = await api.asApp().requestJira(assumeTrustedRoute(`/rest/api/3/user/bulk?maxResults=50&${qs}`));
    if (!res.ok) continue;
    const data = await res.json();
    for (const u of data.values || []) {
      out[u.accountId] = { accountId: u.accountId, displayName: u.displayName, active: u.active, accountType: u.accountType };
    }
  }
  return out;
}

/**
 * Posts an app comment. Every app comment is marked internal for Jira Service Management
 * (`sd.public.comment`), so agent questions and team answers never appear on the customer portal.
 * The property is inert in software and business projects.
 */
/** The site's Jira base URL, e.g. https://acme.atlassian.net (for links written into Confluence). */
export async function getJiraBaseUrl() {
  const res = await api.asApp().requestJira(route`/rest/api/3/serverInfo`, { headers: { Accept: 'application/json' } });
  const data = await readJson(res, 'Server info');
  return data?.baseUrl || '';
}

/**
 * True when a work item has an issue security level. Its decisions are never copied to a
 * Confluence page, whose readers may not be allowed to see the work item.
 */
export async function hasIssueSecurity(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=security`);
  const data = await readJson(res, `Read ${issueKey}`);
  return !!data?.fields?.security;
}

export async function addComment(issueKey, adfBody) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ body: adfBody, properties: [{ key: 'sd.public.comment', value: { internal: true } }] })
  });
  return readJson(res, `Comment on ${issueKey}`);
}

/** Loads a comment with its visibility and properties (used to detect restricted answers). */
export async function getComment(issueKey, commentId) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment/${commentId}?expand=properties`);
  return res.ok ? res.json() : null;
}

/**
 * True when a comment is restricted to a role or group. JSM internal notes are not "restricted"
 * here: they are visible to everyone who can browse the work item, which is the same audience as
 * the Asked Once panel, and every Asked Once comment is itself internal.
 */
export function isRestrictedComment(comment) {
  return !!comment?.visibility?.value;
}

// Bulk permission check for the *current user* (no accountId): needs no admin rights.
function bulkPermissionBody(permissions, issueIds) {
  return { projectPermissions: [{ permissions, issues: issueIds.map((id) => Number(id)).filter(Number.isFinite) }] };
}

function grantedIssues(data, permission) {
  const entry = (data?.projectPermissions || []).find((p) => p.permission === permission);
  return new Set((entry?.issues || []).map(String));
}

async function listContains(res, accountId, what) {
  const data = await readJson(res, what);
  return Array.isArray(data) && data.some((u) => u.accountId === accountId);
}

/**
 * Can another person browse this work item? Uses "find users with browse permission", which (unlike
 * the bulk permission check) does not need Jira admin rights. It needs the caller to have the
 * "Browse users and groups" permission; the app is tried first, then the current user.
 * Used before routing a question to someone. Throws on API errors so callers can fail closed.
 */
export async function canAccountBrowseIssue(accountId, issueKey, { asUserFallback = true } = {}) {
  const path = route`/rest/api/3/user/viewissue/search?accountId=${accountId}&issueKey=${issueKey}&maxResults=10`;
  if (await listContains(await api.asApp().requestJira(path, { headers: { Accept: 'application/json' } }), accountId, 'Browse check')) {
    return true;
  }
  // An empty result can also mean the app may not list users; confirm as the signed-in user.
  if (!asUserFallback) return false;
  return listContains(await api.asUser().requestJira(path, { headers: { Accept: 'application/json' } }), accountId, 'Browse check');
}

/**
 * Can another person edit this work item? Used only to verify answers that arrive as comments
 * (no user context). The API needs project-admin rights, so a failure means "not verified".
 */
export async function canAccountEditIssue(accountId, issueKey) {
  try {
    const path = route`/rest/api/3/user/permission/search?accountId=${accountId}&issueKey=${issueKey}&permissions=EDIT_ISSUES&maxResults=10`;
    return await listContains(await api.asApp().requestJira(path, { headers: { Accept: 'application/json' } }), accountId, 'Edit check');
  } catch (e) {
    console.warn(`Edit permission check unavailable, answer left unverified: ${e.message}`);
    return false;
  }
}

/** Issue ids (strings) the *current user* can browse, out of the given ids. Up to 1000 per call. */
export async function browsableIssueIdsForUser(issueIds) {
  const ids = [...new Set(issueIds.map(String))];
  const visible = new Set();
  for (let i = 0; i < ids.length; i += 1000) {
    const res = await api.asUser().requestJira(route`/rest/api/3/permissions/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(bulkPermissionBody(['BROWSE_PROJECTS'], ids.slice(i, i + 1000)))
    });
    const data = await readJson(res, 'Permission check');
    for (const id of grantedIssues(data, 'BROWSE_PROJECTS')) visible.add(id);
  }
  return visible;
}

/** Project permissions the current user holds on a work item (by key). */
export async function myPermissionsOnIssue(issueKey, permissions) {
  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/mypermissions?issueKey=${issueKey}&permissions=${permissions.join(',')}`, {
      headers: { Accept: 'application/json' }
    });
  if (!res.ok) return new Set();
  const p = (await res.json())?.permissions || {};
  return new Set(permissions.filter((k) => p[k]?.havePermission));
}

/** Stores open/answered/assumed counts on the issue so JQL and boards can filter on them. */
export async function setIssueSummaryProperty(issueKey, value) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/askedonce`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value)
  });
  if (!res.ok && res.status !== 201) {
    console.warn(`Could not set askedonce property on ${issueKey}: HTTP ${res.status}`);
  }
}
