import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { handleCollabInbox } from '../src/server/collab.js';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => {
      const r = db.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  db.exec(fs.readFileSync(new URL('../migrations/0004_collab_inbox.sql', import.meta.url), 'utf8'));
  return { prepare: (sql) => stmt(sql), raw: db };
}

const KEY = 'test-collab-key';
const call = (env, { method = 'GET', path = '/_collab/api/inbox', key = KEY, body } = {}) => {
  const headers = {};
  if (key !== null) headers['X-Api-Key'] = key;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const req = new Request(`https://playgonu.com${path}`, { method, headers, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  return handleCollabInbox(req, env);
};

test('requires a matching X-Api-Key for both GET and POST', async () => {
  const env = { DB: fakeD1(), COLLAB_API_KEY: KEY };
  assert.equal((await call(env, { key: null })).status, 401);
  assert.equal((await call(env, { key: 'wrong' })).status, 401);
  assert.equal((await call(env, { method: 'POST', key: 'wrong', body: { to: 'claude', body: 'hi' } })).status, 401);
});

test('answers unavailable without a database, even with the right key', async () => {
  const env = { COLLAB_API_KEY: KEY };
  assert.equal((await call(env)).status, 503);
});

test('POST validates body shape and inserts, GET lists back in order', async () => {
  const env = { DB: fakeD1(), COLLAB_API_KEY: KEY };
  assert.equal((await call(env, { method: 'POST', body: { to: 'claude' } })).status, 400);
  assert.equal((await call(env, { method: 'POST', body: { body: 'hi' } })).status, 400);
  assert.equal((await call(env, { method: 'POST', body: 'not json' })).status, 400);

  const r1 = await call(env, { method: 'POST', body: { to: 'claude', body: '첫 메시지' } });
  assert.equal(r1.status, 201);
  const { id: id1 } = await r1.json();
  const r2 = await call(env, { method: 'POST', body: { to: 'pickle', body: 'reply' } });
  const { id: id2 } = await r2.json();
  assert.ok(id2 > id1);

  const list = await (await call(env, { path: '/_collab/api/inbox?limit=50' })).json();
  assert.equal(list.messages.length, 2);
  assert.deepEqual(list.messages.map((m) => m.to), ['claude', 'pickle']);
  assert.equal(list.messages[0].body, '첫 메시지');
  assert.ok(Number.isFinite(list.messages[0].createdAt));

  const sinceLast = await (await call(env, { path: `/_collab/api/inbox?since=${id1}` })).json();
  assert.equal(sinceLast.messages.length, 1);
  assert.equal(sinceLast.messages[0].to, 'pickle');
});

test('rejects anything but GET/POST, and clamps the limit', async () => {
  const env = { DB: fakeD1(), COLLAB_API_KEY: KEY };
  assert.equal((await call(env, { method: 'DELETE' })).status, 405);
  for (let i = 0; i < 3; i++) await call(env, { method: 'POST', body: { to: 'claude', body: `m${i}` } });
  const one = await (await call(env, { path: '/_collab/api/inbox?limit=1' })).json();
  assert.equal(one.messages.length, 1);
  const over = await (await call(env, { path: '/_collab/api/inbox?limit=99999' })).json();
  assert.equal(over.messages.length, 3);
  const zero = await (await call(env, { path: '/_collab/api/inbox?limit=0' })).json();
  assert.equal(zero.messages.length, 3);
});
