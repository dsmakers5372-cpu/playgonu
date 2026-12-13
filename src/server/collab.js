// /_collab/api/inbox — a small cross-project mailbox so another assistant
// (not a site visitor) can leave notes for this project's Claude, and vice
// versa. Same shape across projects: GET lists messages after a cursor,
// POST appends one. Key-authenticated only — never reachable without the
// X-Api-Key header matching the COLLAB_API_KEY secret.
import { secretsEqual } from './auth.js';

const MAX_BODY = 20000;
const MAX_TO = 100;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

async function authorized(request, env) {
  const key = request.headers.get('X-Api-Key') || '';
  if (!env.COLLAB_API_KEY || !key) return false;
  return secretsEqual(key, env.COLLAB_API_KEY);
}

export async function handleCollabInbox(request, env) {
  if (!(await authorized(request, env))) return json({ error: 'unauthorized' }, 401);
  if (!env.DB) return json({ error: 'unavailable' }, 503);

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const since = Math.max(0, Math.floor(Number(url.searchParams.get('since')) || 0));
    const limit = Math.min(Math.max(Math.floor(Number(url.searchParams.get('limit'))) || DEFAULT_LIMIT, 1), MAX_LIMIT);
    const { results } = await env.DB.prepare(
      'SELECT id, to_party AS "to", body, created_at AS createdAt FROM collab_inbox WHERE id > ? ORDER BY id ASC LIMIT ?',
    ).bind(since, limit).all();
    return json({ messages: results });
  }

  if (request.method === 'POST') {
    let input;
    try { input = JSON.parse(await request.text()); } catch { return json({ error: 'bad request' }, 400); }
    const to = String((input && input.to) || '').trim().slice(0, MAX_TO);
    const body = String((input && input.body) || '').slice(0, MAX_BODY);
    if (!to || !body) return json({ error: 'bad request' }, 400);
    const { meta } = await env.DB.prepare(
      'INSERT INTO collab_inbox (to_party, body, created_at) VALUES (?, ?, ?)',
    ).bind(to, body, Date.now()).run();
    return json({ id: meta.last_row_id }, 201);
  }

  return new Response('method not allowed', { status: 405 });
}
