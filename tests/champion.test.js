import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { blackWon, handleChampion, STAGE_MS, PRO_UNLOCK_STAGE } from '../src/server/champion.js';
import { handleAccount } from '../src/server/account.js';

const SITE = 'https://playgonu.com';
const APP = 'https://localhost';

// Black (the player) makes five across the middle; White's stones are scattered.
const BLACK_FIVE = [112, 0, 113, 2, 114, 4, 115, 6, 116];
const WHITE_FIVE = [112, 0, 200, 1, 201, 2, 202, 3, 220, 4];
// Black's last stone joins 110..115 — six in a row: a win in Freestyle, a foul in Renju.
const BLACK_SIX = [112, 0, 110, 2, 111, 4, 114, 6, 115, 8, 113];

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  for (const m of ['0002_accounts.sql', '0005_champion.sql']) db.exec(fs.readFileSync(new URL(`../migrations/${m}`, import.meta.url), 'utf8'));
  return { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); } };
}

function setup() {
  const env = { DB: fakeD1(), SESSION_SECRET: 'test-secret' };
  const account = async (path, body, headers = {}, method = 'POST') => {
    const req = new Request(`${SITE}/api/account${path}`, { method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4', Origin: APP, ...headers }, body: method === 'POST' ? JSON.stringify(body) : undefined });
    return (await handleAccount(req, env, new URL(req.url))).json();
  };
  const champion = async (path, { body, token, method = 'POST', origin = APP } = {}) => {
    const headers = { 'Content-Type': 'application/json', Origin: origin };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = new Request(`${SITE}/api/champion${path}`, { method, headers, body: method === 'POST' ? JSON.stringify(body) : undefined });
    const res = await handleChampion(req, env, new URL(req.url));
    return { status: res.status, data: await res.json() };
  };
  const signUp = async (username) => (await account('/signup', { username, password: 'long enough', client: 'app' })).token;
  const win = (token, stage, ruleset = 'freestyle', moveLog = BLACK_FIVE) => champion('/win', { token, body: { ruleset, stage, moveMs: STAGE_MS[stage - 1], moveLog, client: 'app', v: '1.0.0' } });
  return { env, account, champion, signUp, win };
}

test('replay check: only a legal game Black won on its last move counts', () => {
  assert.equal(blackWon(BLACK_FIVE, 'freestyle'), true);
  assert.equal(blackWon(BLACK_FIVE, 'renju'), true);
  assert.equal(blackWon(WHITE_FIVE, 'freestyle'), false, 'the champion won');
  assert.equal(blackWon(BLACK_FIVE.slice(0, 8), 'freestyle'), false, 'not finished');
  assert.equal(blackWon([...BLACK_FIVE, 30], 'freestyle'), false, 'moves after the game ended');
  assert.equal(blackWon([112, 112, 113], 'freestyle'), false, 'same point twice');
  assert.equal(blackWon('112,0', 'freestyle'), false);
  assert.equal(blackWon(BLACK_SIX, 'freestyle'), true, 'six wins in Freestyle');
  assert.equal(blackWon(BLACK_SIX, 'renju'), false, 'six is a foul for Black in Renju');
  assert.equal(blackWon([0, 112, 1, 2, 3, 4, 5, 6, 7], 'renju'), false, 'Renju opens on the center');
});

test('a win needs a signed-in player, a real stage and its think time', async () => {
  const { champion, signUp, win } = setup();
  assert.equal((await win(null, 1)).status, 401);
  const token = await signUp('ladder1');
  assert.equal((await champion('/win', { token, body: { ruleset: 'freestyle', stage: 2, moveMs: 2000, moveLog: BLACK_FIVE } })).status, 400, 'stage 2 is 5 s');
  assert.equal((await champion('/win', { token, body: { ruleset: 'swap2', stage: 1, moveMs: 2000, moveLog: BLACK_FIVE } })).status, 400);
  assert.equal((await win(token, 1, 'freestyle', WHITE_FIVE)).data.error, 'not-a-win');
  assert.equal((await champion('/win', { token, origin: 'https://evil.example', body: { ruleset: 'freestyle', stage: 1, moveMs: 2000, moveLog: BLACK_FIVE } })).status, 403);
  const ok = await win(token, 1);
  assert.equal(ok.status, 200);
  assert.equal(ok.data.champion.freestyle.stage, 1);
  assert.equal(ok.data.pro, null);
});

test('only the best stage per ruleset is kept; stage 3 unlocks Pro for good', async () => {
  const { account, signUp, win } = setup();
  const token = await signUp('ladder2');
  await win(token, 2);
  const s3 = await win(token, PRO_UNLOCK_STAGE, 'renju');
  assert.equal(s3.data.pro.unlockedBy.stage, 3);
  assert.equal(s3.data.pro.unlockedBy.ruleset, 'renju');
  const lower = await win(token, 1);
  assert.equal(lower.data.improved, false);
  assert.equal(lower.data.champion.freestyle.stage, 2);
  const s5 = await win(token, 5);
  assert.equal(s5.data.champion.freestyle.stage, 5);
  assert.equal(s5.data.pro.unlockedBy.ruleset, 'renju', 'the first unlock stays');

  const me = (await account('/me', null, { Authorization: `Bearer ${token}` }, 'GET')).user;
  assert.equal(me.champion.freestyle.stage, 5);
  assert.equal(me.champion.renju.stage, 3);
  assert.ok(me.pro.unlockedBy.at);
});

test('the Hall of Fame: highest stage first, then who won first; counts per stage', async () => {
  const { champion, signUp, win } = setup();
  const a = await signUp('alpha');
  const b = await signUp('bravo');
  const c = await signUp('charlie');
  await win(a, 2);
  await win(b, 4);
  await new Promise((r) => setTimeout(r, 5));
  await win(c, 2);
  const hall = await champion('/hall?ruleset=freestyle', { method: 'GET' });
  assert.deepEqual(hall.data.entries.map((e) => [e.rank, e.name, e.stage]), [[1, 'bravo', 4], [2, 'alpha', 2], [3, 'charlie', 2]]);
  assert.deepEqual(hall.data.passed, { 1: 3, 2: 3, 3: 1, 4: 1, 5: 0 });
  assert.equal((await champion('/hall?ruleset=renju', { method: 'GET' })).data.entries.length, 0);
});

test('a name that is no longer allowed shows as a steady Player#### in the hall', async () => {
  const { env, champion, signUp, win } = setup();
  const token = await signUp('cleanname');
  await win(token, 1);
  await env.DB.prepare('UPDATE users SET username = ? WHERE username = ?').bind('fuck_off', 'cleanname').run();
  const first = (await champion('/hall?ruleset=freestyle', { method: 'GET' })).data.entries[0].name;
  const again = (await champion('/hall?ruleset=freestyle', { method: 'GET' })).data.entries[0].name;
  assert.match(first, /^Player\d{4}$/);
  assert.equal(first, again);
});

test('deleting the account removes its hall entry and Pro', async () => {
  const { env, account, champion, signUp, win } = setup();
  const token = await signUp('leaver');
  await win(token, 3);
  await account('/delete', { password: 'long enough' }, { Authorization: `Bearer ${token}` });
  assert.equal((await champion('/hall?ruleset=freestyle', { method: 'GET' })).data.entries.length, 0);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM user_pro').first()).n, 0);
});
