import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { cleanPlay, handlePlayStat, recordPlay, playSummary, kstDay } from '../src/server/playStats.js';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  db.exec(fs.readFileSync(new URL('../migrations/0003_gomoku_plays.sql', import.meta.url), 'utf8'));
  return { prepare: (sql) => stmt(sql), raw: db };
}

const ORIGIN = 'https://playgonu.com';
const PLAY = { event: 'start', level: 'hard', ruleset: 'freestyle', lang: 'ko', src: 'site' };

const post = (env, body, origin = ORIGIN, method = 'POST') => {
  const req = new Request(`${ORIGIN}/api/stat`, { method, headers: { Origin: origin, 'Content-Type': 'application/json' }, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
  return handlePlayStat(req, env, new URL(req.url));
};

test('cleanPlay accepts only whitelisted values', () => {
  assert.deepEqual(cleanPlay(PLAY), PLAY);
  assert.equal(cleanPlay({ ...PLAY, event: 'cheat' }), null);
  assert.equal(cleanPlay({ ...PLAY, level: 'god' }), null);
  assert.equal(cleanPlay({ ...PLAY, lang: 'xx' }), null);
  assert.equal(cleanPlay(null), null);
  assert.deepEqual(Object.keys(cleanPlay({ ...PLAY, ip: '1.2.3.4', id: 'abc' })).sort(), ['event', 'lang', 'level', 'ruleset', 'src']);
});

test('POST /api/stat: origin, method and body checks', async () => {
  const env = { DB: fakeD1() };
  assert.equal((await post(env, PLAY, 'https://evil.example')).status, 403);
  assert.equal((await post(env, PLAY, ORIGIN, 'GET')).status, 405);
  assert.equal((await post(env, 'not json')).status, 400);
  assert.equal((await post(env, { ...PLAY, level: 'nope' })).status, 400);
  assert.equal((await post(env, { ...PLAY, pad: 'x'.repeat(500) })).status, 400);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS c FROM gomoku_plays').get().c, 0);
  assert.equal((await post(env, PLAY)).status, 204);
  assert.equal((await post(env, PLAY)).status, 204);
  assert.equal(env.DB.raw.prepare('SELECT n FROM gomoku_plays').get().n, 2);
});

test('stat endpoint still answers 204 without a database', async () => {
  assert.equal((await post({}, PLAY)).status, 204);
});

test('recordPlay counts per day (KST) and key; playSummary clamps the range', async () => {
  const env = { DB: fakeD1() };
  const noon = Date.parse('2026-10-20T03:00:00Z');
  const lateUtc = Date.parse('2026-10-20T16:00:00Z');
  assert.equal(kstDay(lateUtc), '2026-10-21');
  await recordPlay(env, PLAY, noon);
  await recordPlay(env, PLAY, noon);
  await recordPlay(env, { ...PLAY, level: 'champion' }, noon);
  await recordPlay(env, PLAY, lateUtc);
  await recordPlay(env, PLAY, Date.parse('2026-09-01T03:00:00Z'));

  const week = await playSummary(env, 7, lateUtc);
  assert.equal(week.since, '2026-10-15');
  assert.equal(week.days, 7);
  assert.equal(week.rows.reduce((a, r) => a + r.n, 0), 4);
  assert.equal(week.rows.find((r) => r.day === '2026-10-20' && r.level === 'hard').n, 2);

  assert.equal((await playSummary(env, 'abc', lateUtc)).days, 30);
  assert.equal((await playSummary(env, 99999, lateUtc)).days, 365);
  assert.equal((await playSummary(env, 0, lateUtc)).days, 30);
  assert.equal((await playSummary(env, 365, lateUtc)).rows.length, 4);
});
