import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import * as service from './service.js';
import * as store from './lib/store.js';
import { getUsers } from './lib/jira.js';

const resolver = new Resolver();

async function me(req) {
  const accountId = req.context.accountId;
  const users = await getUsers([accountId]).catch(() => ({}));
  return { accountId, displayName: users[accountId]?.displayName || 'A teammate' };
}

function issueKeyFrom(req) {
  return req.context.extension?.issue?.key;
}

function projectKeyFrom(req) {
  return req.context.extension?.project?.key || issueKeyFrom(req)?.split('-')[0];
}

/** Project admins and Jira admins may change a project's Asked Once settings. */
async function canAdministerProject(projectKey) {
  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=ADMINISTER_PROJECTS,ADMINISTER`, {
      headers: { Accept: 'application/json' }
    });
  if (!res.ok) {
    console.warn(`mypermissions for ${projectKey} failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    return false;
  }
  const p = (await res.json())?.permissions || {};
  const allowed = !!(p.ADMINISTER_PROJECTS?.havePermission || p.ADMINISTER?.havePermission);
  if (!allowed) console.log(`settings hidden for ${projectKey}: ADMINISTER_PROJECTS=${p.ADMINISTER_PROJECTS?.havePermission} ADMINISTER=${p.ADMINISTER?.havePermission}`);
  return allowed;
}

function wrap(fn) {
  return async (req) => {
    try {
      return { ok: true, data: await fn(req) };
    } catch (e) {
      if (e instanceof service.UserError) return { ok: false, error: e.message };
      console.error('Asked Once resolver failed', e);
      return { ok: false, error: 'Something went wrong. Check the app logs for details.' };
    }
  };
}

const uiView = (q) => ({
  ...q,
  history: undefined,
  current: q.routing?.chain?.[q.routing.index] || null
});

resolver.define(
  'getIssueView',
  wrap(async (req) => {
    const issueKey = issueKeyFrom(req);
    const { questions } = await service.checkAnswers({ issueKey });
    const full = await service.fillAnswerNames(await store.questionsForIssue(issueKey));
    const byId = new Map(full.map((q) => [q.id, q]));
    return {
      issueKey,
      me: req.context.accountId,
      questions: questions.map((v) => uiView(byId.get(v.questionId))).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    };
  })
);

resolver.define(
  'answer',
  wrap(async (req) => {
    const q = await service.answerQuestion({
      id: req.payload.id,
      text: req.payload.text,
      option: req.payload.option,
      by: await me(req),
      source: 'panel'
    });
    return uiView(q);
  })
);

resolver.define(
  'reroute',
  wrap(async (req) => uiView(await service.rerouteQuestion({ id: req.payload.id, toAccountId: req.payload.toAccountId, by: await me(req) })))
);

resolver.define(
  'promote',
  wrap(async (req) => uiView(await service.setPromoted({ id: req.payload.id, promoted: req.payload.promoted, by: await me(req) })))
);

resolver.define(
  'reviewAssumption',
  wrap(async (req) => uiView(await service.reviewAssumption({ id: req.payload.id, by: await me(req) })))
);

resolver.define(
  'reconfirm',
  wrap(async (req) => uiView(await service.reconfirmAnswer({ id: req.payload.id, by: await me(req) })))
);

resolver.define(
  'withdraw',
  wrap(async (req) => uiView(await service.withdrawQuestion({ id: req.payload.id, by: await me(req), reason: 'withdrawn in panel' })))
);

// People can use the same routing: "who should I ask about this?" from the panel.
resolver.define(
  'ask',
  wrap(async (req) => {
    const who = await me(req);
    return service.askHuman({
      issueKey: issueKeyFrom(req),
      question: req.payload.question,
      options: req.payload.options,
      recommendedDefault: req.payload.recommendedDefault,
      // The person asking decides whether the work item may move to Done before it's answered.
      blocking: req.payload.blocking !== false,
      askedBy: who.displayName,
      askedByKind: 'human',
      notifyAccountId: who.accountId,
      callerAccountId: who.accountId,
      cloudId: req.context.cloudId
    });
  })
);

resolver.define(
  'getInbox',
  wrap(async (req) => {
    const accountId = req.context.accountId;
    const open = await service.filterVisibleQuestions(await store.openQuestionsFor(accountId));
    return {
      open: open.map(uiView).sort((a, b) => (a.dueAt || '').localeCompare(b.dueAt || ''))
    };
  })
);

resolver.define(
  'getProjectView',
  wrap(async (req) => {
    const projectKey = projectKeyFrom(req);
    // Reading the project as the user is the permission check for its statistics.
    const res = await api.asUser().requestJira(route`/rest/api/3/project/${projectKey}`);
    if (!res.ok) throw new service.UserError(`You don't have permission to see project ${projectKey}.`);
    // Stats and lists only include work items this viewer can open (issue-level security).
    const questions = await service.filterVisibleQuestions(await store.projectQuestions(projectKey));
    return {
      projectKey,
      stats: service.computeStats(questions),
      settings: await store.getSettings(projectKey),
      canConfigure: await canAdministerProject(projectKey),
      demo: await service.getDemo(projectKey),
      recent: questions
        .slice(-15)
        .reverse()
        .map((q) => ({ id: q.id, issueKey: q.issueKey, question: q.question, status: q.status, kind: q.kind, reused: q.reuse?.count || 0 }))
    };
  })
);

resolver.define(
  'previewDecisions',
  wrap(async (req) => service.previewDecisions({ pageId: req.payload.pageId }))
);

// Confluence itself checks that the user may edit the page (the write runs as them).
resolver.define(
  'publishDecisions',
  wrap(async (req) => service.publishDecisions({ pageId: req.payload.pageId, by: await me(req) }))
);

// Demo data for judges and trials: project admins only, because it creates work items and a page.
resolver.define(
  'runDemoStep',
  wrap(async (req) => {
    const projectKey = projectKeyFrom(req);
    if (!(await canAdministerProject(projectKey))) throw new service.UserError('Only project admins can load demo data.');
    const spaceKey = String(req.payload.spaceKey || '').trim();
    if (spaceKey && !/^[A-Za-z0-9~_-]{1,255}$/.test(spaceKey)) throw new service.UserError('That is not a valid Confluence space key.');
    return service.runDemoStep({ projectKey, step: req.payload.step, spaceKey: spaceKey || null, by: await me(req), cloudId: req.context.cloudId });
  })
);

resolver.define(
  'saveSettings',
  wrap(async (req) => {
    const projectKey = projectKeyFrom(req);
    if (!(await canAdministerProject(projectKey))) throw new service.UserError('Only project admins can change these settings.');
    return store.saveSettings(projectKey, req.payload.settings || {});
  })
);

export const handler = resolver.getDefinitions();
