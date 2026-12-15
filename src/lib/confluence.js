import api, { route } from '@forge/api';

function client(asApp) {
  return asApp ? api.asApp() : api.asUser();
}

async function readJson(res, what) {
  if (!res.ok) {
    const err = new Error(`${what}: HTTP ${res.status}`);
    err.status = res.status;
    err.body = (await res.text().catch(() => '')).slice(0, 300);
    throw err;
  }
  return res.json();
}

/** Owner, author and last editor of a page. Runs as the user, so only visible pages contribute. */
export async function getPageSummary(pageId) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}`, {
    headers: { Accept: 'application/json' }
  });
  const p = await readJson(res, `Confluence page ${pageId}`);
  return {
    id: String(p.id),
    title: p.title,
    ownerId: p.ownerId || null,
    authorId: p.authorId || null,
    lastEditorId: p.version?.authorId || null
  };
}

/** Page with its storage-format body and current version number. */
export async function getPageStorage(pageId, { asApp = false } = {}) {
  const res = await client(asApp).requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, {
    headers: { Accept: 'application/json' }
  });
  const p = await readJson(res, `Confluence page ${pageId}`);
  return {
    id: String(p.id),
    title: p.title,
    status: p.status,
    version: p.version?.number || 1,
    storage: p.body?.storage?.value || '',
    webui: p._links?.webui || null,
    base: p._links?.base || null
  };
}

/**
 * Saves a new version of a page as the signed-in user: Confluence checks they may edit it, and the
 * page history shows who published the decisions.
 */
export async function updatePageStorage(page, storage, message) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${page.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      id: page.id,
      status: 'current',
      title: page.title,
      body: { representation: 'storage', value: storage },
      version: { number: page.version + 1, message }
    })
  });
  const p = await readJson(res, `Update of Confluence page ${page.id}`);
  return { version: p.version?.number || page.version + 1, webui: p._links?.webui || page.webui, base: p._links?.base || page.base };
}
