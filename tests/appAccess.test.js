import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { preflight, withCors, wsOriginAllowed, compareVersions, appVersionOk, handleAppConfig, APP_MIN_VERSION } from '../src/server/appAccess.js';
import { handleAccount } from '../src/server/account.js';
import { handlePlayStat, cleanPlay } from '../src/server/playStats.js';
import { botChatReply, botGameOverLine } from '../src/durable/botChat.js';
import { CHAT_PHRASES, isPhraseId, phraseText } from '../src/i18n/chatPhrases.js';
import { GameRoom } from '../src/durable/GameRoom.js';

const SITE = 'https://playgonu.com';
const APP = 'https://localhost';

function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  db.exec(fs.readFileSync(new URL('../migrations/0002_accounts.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../migrations/0005_champion.sql', import.meta.url), 'utf8'));
  return { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); } };
}

test('CORS: only the app origin gets a preflight answer and CORS headers', async () => {
  const ok = preflight(new Request(`${SITE}/api/lobby`, { method: 'OPTIONS', headers: { Origin: APP } }));
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), APP);
  assert.match(ok.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  assert.equal(ok.headers.get('Access-Control-Allow-Credentials'), null, 'never cookies cross-site');

  assert.equal(preflight(new Request(`${SITE}/api/lobby`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })).status, 403);

  const fromApp = withCors(new Request(`${SITE}/api/lobby`, { headers: { Origin: APP } }), new Response('[]'));
  assert.equal(fromApp.headers.get('Access-Control-Allow-Origin'), APP);
  const fromElsewhere = withCors(new Request(`${SITE}/api/lobby`, { headers: { Origin: 'https://evil.example' } }), new Response('[]'));
  assert.equal(fromElsewhere.headers.get('Access-Control-Allow-Origin'), null);
});

test('WebSocket Origin: the site itself and the app, nothing else', () => {
  const url = new URL(`${SITE}/ws/room/ABC`);
  const req = (origin) => new Request(url, { headers: origin ? { Origin: origin } : {} });
  assert.equal(wsOriginAllowed(req(SITE), url), true);
  assert.equal(wsOriginAllowed(req(APP), url), true);
  assert.equal(wsOriginAllowed(req(null), url), true);
  assert.equal(wsOriginAllowed(req('https://evil.example'), url), false);
  assert.equal(wsOriginAllowed(req('http://localhost'), url), false);
});

test('app versions compare numerically', () => {
  assert.equal(compareVersions('1.2.10', '1.2.9'), 1);
  assert.equal(compareVersions('1.0', '1.0.0'), 0);
  assert.equal(compareVersions('0.9.9', '1.0.0'), -1);
  assert.equal(appVersionOk(APP_MIN_VERSION), true);
  assert.equal(appVersionOk('0.0.1'), false);
  assert.equal(appVersionOk(null), false);
});

test('/api/app-config tells the minimum version and the phrases', async () => {
  const res = handleAppConfig(new Request(`${SITE}/api/app-config`));
  const data = await res.json();
  assert.equal(data.minVersion, APP_MIN_VERSION);
  assert.ok(data.latestVersion);
  assert.deepEqual(data.phrases.map((p) => p.id), ['hi', 'good_luck', 'nice_move', 'gg', 'rematch', 'thanks']);
});

test('accounts: the app signs in with a token instead of a cookie', async () => {
  const env = { DB: fakeD1(), SESSION_SECRET: 'test-secret' };
  const call = async (path, body, headers = {}, method = 'POST') => {
    const req = new Request(`${SITE}/api/account${path}`, { method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4', ...headers }, body: method === 'POST' ? JSON.stringify(body) : undefined });
    const res = await handleAccount(req, env, new URL(req.url));
    return { status: res.status, cookie: res.headers.get('Set-Cookie'), data: await res.json() };
  };

  const signup = await call('/signup', { username: 'appuser', password: 'long enough', client: 'app' }, { Origin: APP });
  assert.equal(signup.status, 200);
  assert.equal(signup.cookie, null);
  assert.match(signup.data.token, /^\d+\.\d+\.\d+\./);

  const me = await call('/me', null, { Authorization: `Bearer ${signup.data.token}` }, 'GET');
  assert.equal(me.data.user.username, 'appuser');
  const bad = await call('/me', null, { Authorization: 'Bearer 1.1.9999999999.forged' }, 'GET');
  assert.equal(bad.data.user, null);

  const login = await call('/login', { username: 'appuser', password: 'long enough', client: 'app' }, { Origin: APP });
  assert.ok(login.data.token);

  // The website keeps its cookie and never sees a token.
  const web = await call('/login', { username: 'appuser', password: 'long enough' }, { Origin: SITE });
  assert.match(web.cookie, /^pg_user=/);
  assert.equal(web.data.token, undefined);

  // Changing the password ends the old token.
  const changed = await call('/password', { current: 'long enough', password: 'another one', client: 'app' }, { Origin: APP, Authorization: `Bearer ${login.data.token}` });
  assert.ok(changed.data.token);
  assert.equal((await call('/me', null, { Authorization: `Bearer ${login.data.token}` }, 'GET')).data.user, null);
  assert.equal((await call('/me', null, { Authorization: `Bearer ${changed.data.token}` }, 'GET')).data.user.username, 'appuser');

  assert.equal((await call('/login', { username: 'appuser', password: 'another one' }, { Origin: 'https://evil.example' })).status, 403);
});

test('play counts accept the app as a source', async () => {
  assert.ok(cleanPlay({ event: 'start', level: 'easy', ruleset: 'freestyle', lang: 'en', src: 'app' }));
  const res = await handlePlayStat(new Request(`${SITE}/api/stat`, { method: 'POST', headers: { Origin: APP }, body: JSON.stringify({ event: 'start', level: 'easy', ruleset: 'freestyle', lang: 'en', src: 'app' }) }), {}, new URL(`${SITE}/api/stat`));
  assert.equal(res.status, 204);
});

test('phrases: ids, languages, unknown ids', () => {
  assert.equal(CHAT_PHRASES.length, 6);
  assert.equal(isPhraseId('gg'), true);
  assert.equal(isPhraseId('toString'), false);
  assert.equal(isPhraseId('<b>hi</b>'), false);
  assert.equal(phraseText('rematch', 'ko'), '한 판 더?');
  assert.equal(phraseText('rematch', 'ja'), 'Rematch?');
});

test('a virtual opponent in a phrases-only room answers with phrase ids', () => {
  const always = () => 0;
  assert.equal(botChatReply('Hi!', {}, { rand: always, phrases: true }), 'hi');
  assert.equal(botChatReply('Good luck', {}, { rand: always, phrases: true }), 'hi');
  assert.equal(botChatReply('gg', {}, { rand: always, phrases: true }), 'gg');
  assert.equal(botChatReply('Nice move', {}, { rand: always, phrases: true }), 'thanks');
  assert.equal(botChatReply('Thanks', {}, { rand: always, phrases: true }), null);
  for (const won of [true, false]) assert.ok(isPhraseId(botGameOverLine(won, 'en', always, { phrases: true })));
});

// A room with fake sockets, enough to see what each one is sent.
function roomWith(players) {
  const room = new GameRoom({ storage: { setAlarm: async () => {} } }, {});
  room.room = { roomId: 'R1', gameType: 'gomoku', ruleset: 'freestyle', isPublic: false, players: [], spectatorCount: 0, status: 'playing', lang: 'en' };
  const inbox = {};
  for (const { id, app } of players) {
    inbox[id] = [];
    const ws = { send: (s) => inbox[id].push(JSON.parse(s)) };
    if (app) (room.appConns ??= new Set()).add(id);
    room.noteAppJoin(id);
    room.room.players.push({ id, name: id, color: 'x' });
    room.sockets.set(ws, { id, role: 'player', name: id });
  }
  const conn = (id) => [...room.sockets.values()].find((c) => c.id === id);
  return { room, inbox, conn };
}

test('a room without app players keeps typed chat', () => {
  const { room, inbox, conn } = roomWith([{ id: 'web1' }, { id: 'web2' }]);
  room.handleChat(conn('web1'), { text: 'hello there' });
  assert.equal(inbox.web2.at(-1).text, 'hello there');
  assert.equal(room.publicRoomView().chatMode, 'free');
});

test('an app player switches the whole room to phrases: typed text is dropped', () => {
  const { room, inbox, conn } = roomWith([{ id: 'web' }, { id: 'app', app: true }]);
  assert.deepEqual(inbox.web.at(-1), { type: 'chat-mode', mode: 'phrases' });
  assert.equal(room.publicRoomView().chatMode, 'phrases');

  room.handleChat(conn('web'), { text: 'typed text the app must never show' });
  assert.equal(inbox.app.filter((m) => m.type === 'chat').length, 0);

  room.handleChat(conn('web'), { phraseId: 'nice_move' });
  const got = inbox.app.at(-1);
  assert.equal(got.phraseId, 'nice_move');
  assert.equal(got.text, 'Nice move');

  room.handleChat(conn('app'), { phraseId: 'not-a-phrase' });
  assert.equal(inbox.web.at(-1).phraseId, 'nice_move', 'unknown phrase ids are dropped');
});
