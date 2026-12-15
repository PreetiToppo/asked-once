import {
  getIssue, getRecentComments, getRemoteLinks, getComponent, getProject, getPeopleOnIssues, getUsers
} from './jira.js';
import { pageOwners, pageContributors, teamsForJiraSpace, teamMembers, goalsForIssue, tracked } from './twg.js';
import { getPageSummary } from './confluence.js';
import { extractUrls, confluencePageIdsFromUrls, adfToText, truncate } from './text.js';

const MAX_PAGES = 4;

function pageTitleFromUrl(url) {
  const m = url.match(/\/pages\/\d+\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
}

/**
 * @param {object} args
 * @param {string} args.issueKey
 * @param {string} [args.cloudId]   needed for Teamwork Graph ARIs; graph reads are skipped without it
 * @param {{accountId:string, questionId:string, score:number}[]} [args.priorAnswers]
 * @param {boolean} [args.useGraph] defaults to true; false in scheduled jobs (graph reads need a user)
 */
export async function gatherEvidence({ issueKey, cloudId, priorAnswers = [], useGraph = true }) {
  const notes = [];
  const candidates = new Map();
  const add = (user, type, detail) => {
    if (!user?.accountId) return;
    const c = candidates.get(user.accountId) || {
      accountId: user.accountId,
      displayName: user.displayName,
      active: user.active,
      accountType: user.accountType,
      signals: []
    };
    c.displayName = c.displayName || user.displayName;
    if (user.accountType) c.accountType = user.accountType;
    if (user.active !== undefined) c.active = user.active;
    c.signals.push({ type, detail });
    candidates.set(user.accountId, c);
  };

  // Read as the user: if they can't see the work item, nothing else runs.
  const issue = await getIssue(issueKey, { asUser: true });
  const f = issue.fields || {};
  const key = issue.key;

  add(f.reporter, 'reporter', `Reported ${key}`);
  if (f.assignee && f.assignee.accountType === 'atlassian') add(f.assignee, 'assigneeHuman', `Assigned to ${key}`);

  const pagesFound = new Map(); // pageId -> {id, title, url}
  const remember = (url, title) => {
    for (const id of confluencePageIdsFromUrls([url])) {
      if (!pagesFound.has(id)) pagesFound.set(id, { id, url, title: title || pageTitleFromUrl(url) || `page ${id}` });
    }
  };
  for (const url of extractUrls(f.description)) remember(url);

  const tasks = [];

  if (f.parent?.key) {
    tasks.push(
      getIssue(f.parent.key, { asUser: true })
        .then((p) => {
          const label = `${p.key} '${truncate(p.fields?.summary, 60)}'`;
          add(p.fields?.reporter, 'parentOwner', `Reported parent ${label}`);
          if (p.fields?.assignee?.accountType === 'atlassian') add(p.fields.assignee, 'parentOwner', `Owns parent ${label}`);
          for (const url of extractUrls(p.fields?.description)) remember(url);
        })
        .catch(() => notes.push({ source: 'jira', label: 'parent', ok: false }))
    );
  }

  for (const comp of (f.components || []).slice(0, 5)) {
    tasks.push(
      getComponent(comp.id)
        .then((c) => c?.lead && add(c.lead, 'componentLead', `Leads component '${c.name}'`))
        .catch(() => notes.push({ source: 'jira', label: `component ${comp.name}`, ok: false }))
    );
  }

  if (f.project?.key) {
    tasks.push(
      getProject(f.project.key, { asUser: true })
        .then((p) => p?.lead && add(p.lead, 'projectLead', `Leads project ${p.name}`))
        .catch(() => notes.push({ source: 'jira', label: 'project', ok: false }))
    );
  }

  tasks.push(
    getRecentComments(key, { asUser: true })
      .then((comments) => {
        for (const c of comments) {
          if (c.author?.accountType !== 'atlassian') continue;
          if (adfToText(c.body).includes('Asked Once')) continue; // our own notices
          add(c.author, 'recentCommenter', `Commented on ${key}`);
          for (const url of extractUrls(c.body)) remember(url);
        }
      })
      .catch(() => notes.push({ source: 'jira', label: 'comments', ok: false }))
  );

  tasks.push(
    getRemoteLinks(key, { asUser: true })
      .then((links) => {
        for (const l of links) if (l.object?.url) remember(l.object.url, l.object.title);
      })
      .catch(() => notes.push({ source: 'jira', label: 'remote links', ok: false }))
  );

  const linkedKeys = (f.issuelinks || []).map((l) => (l.outwardIssue || l.inwardIssue)?.key).filter(Boolean);
  if (linkedKeys.length) {
    tasks.push(
      getPeopleOnIssues(linkedKeys, { asUser: true })
        .then((issues) => {
          for (const li of issues) {
            if (li.fields?.assignee?.accountType === 'atlassian') {
              add(li.fields.assignee, 'linkedIssueAssignee', `Assigned to linked ${li.key} '${truncate(li.fields.summary, 50)}'`);
            }
          }
        })
        .catch(() => notes.push({ source: 'jira', label: 'linked issues', ok: false }))
    );
  }

  await Promise.all(tasks);

  // Teamwork Graph: who owns and edits the Confluence pages this work depends on,
  // which team owns the space, and which goals the work ladders up to.
  const context = { pages: [...pagesFound.values()].slice(0, MAX_PAGES), team: null, goalCount: 0 };

  // Confluence page API: authoritative owner/author/last editor of each linked spec.
  await Promise.all(
    context.pages.map(async (page) => {
      try {
        const s = await getPageSummary(page.id);
        page.title = s.title || page.title;
        if (s.ownerId) add({ accountId: s.ownerId }, 'pageOwner', `Owns linked page '${page.title}'`);
        if (s.authorId && s.authorId !== s.ownerId) add({ accountId: s.authorId }, 'pageOwner', `Wrote linked page '${page.title}'`);
        if (s.lastEditorId && s.lastEditorId !== s.ownerId && s.lastEditorId !== s.authorId) {
          add({ accountId: s.lastEditorId }, 'pageContributor', `Last edited linked page '${page.title}'`);
        }
        notes.push({ source: 'confluence', label: `page '${page.title}'`, ok: true, count: 1 });
      } catch (e) {
        notes.push({ source: 'confluence', label: `page ${page.id}`, ok: false, error: String(e.message || e).slice(0, 200) });
      }
    })
  );

  if (useGraph && cloudId) {
    const graphTasks = context.pages.map(async (page) => {
      const owners = await tracked(notes, `owners of '${page.title}'`, () => pageOwners(cloudId, page.id), []);
      for (const id of owners) add({ accountId: id }, 'pageOwner', `Owns linked page '${page.title}'`);
      const contributors = await tracked(notes, `contributors to '${page.title}'`, () => pageContributors(cloudId, page.id), []);
      for (const id of contributors) {
        if (!owners.includes(id)) add({ accountId: id }, 'pageContributor', `Edited linked page '${page.title}'`);
      }
    });

    if (f.project?.id) {
      graphTasks.push(
        (async () => {
          const teams = await tracked(notes, 'teams linked to the space', () => teamsForJiraSpace(cloudId, f.project.id), []);
          const team = teams[0];
          if (!team) return;
          context.team = team.displayName;
          const members = await tracked(notes, `members of ${team.displayName}`, () => teamMembers(team.id), []);
          for (const id of members) add({ accountId: id }, 'spaceTeamMember', `Member of team '${team.displayName}'`);
        })()
      );
    }

    graphTasks.push(
      tracked(notes, 'goals linked to the work item', () => goalsForIssue(cloudId, issue.id), []).then((g) => {
        context.goalCount = g.length;
      })
    );
    await Promise.all(graphTasks);
  }

  for (const p of priorAnswers) {
    add({ accountId: p.accountId }, 'priorAnswerer', `Answered similar question ${p.questionId}`);
  }

  // Graph and history only return account ids; fill in names, active state and account type.
  const missing = [...candidates.values()].filter((c) => !c.displayName || !c.accountType).map((c) => c.accountId);
  if (missing.length) {
    const users = await getUsers(missing).catch(() => ({}));
    for (const id of missing) {
      const u = users[id];
      const c = candidates.get(id);
      if (u) Object.assign(c, { displayName: c.displayName || u.displayName, active: u.active, accountType: u.accountType });
      else if (!c.accountType) c.accountType = 'unknown';
    }
  }

  return {
    issue: {
      id: issue.id,
      key,
      summary: f.summary,
      projectKey: f.project?.key,
      projectId: f.project?.id,
      assignee: f.assignee ? { accountId: f.assignee.accountId, displayName: f.assignee.displayName, accountType: f.assignee.accountType } : null
    },
    candidates: [...candidates.values()].filter((c) => c.accountType !== 'unknown'),
    notes,
    context
  };
}
