import test from 'node:test';
import assert from 'node:assert/strict';
import { nameProblem, nameAllowed, displayName, NAME_MAX } from '../src/shared/nameFilter.js';
import { VIRTUAL_PLAYERS } from '../src/durable/virtualPlayers.js';
import { GameRoom } from '../src/durable/GameRoom.js';

test('ordinary names pass, including ones that hide a bad word inside', () => {
  const fine = [
    '고누왕', 'Kim_Min', 'Mr. Kim', 'Toshi Tanaka', 'Ishitani', 'Dickens', 'Peacock', 'therapist', 'Essex', 'grape',
    'cucumber', 'Fukuoka', 'Scott', 'Bass', 'Player1234', '김민수', '바둑 좋아', 'ゆうき', '小明', 'Ana María', 'NightOwl7',
  ];
  for (const n of fine) assert.equal(nameProblem(n), null, n);
});

test('every virtual opponent name passes', () => {
  for (const vp of VIRTUAL_PLAYERS) assert.equal(nameProblem(vp.name), null, vp.name);
});

test('swearing and sexual words are blocked, also spaced out or with look-alikes', () => {
  const bad = ['fuck', 'FuCk you', 'f u c k', 'sh1t', 'BigDick', 'sexy girl', 'p0rn star', 'xXx', 'b!tch', '씨발', '시 발', 'ㅅㅂ', '병신123', '개새끼야', '존나잘함', '섹스'];
  for (const n of bad) assert.equal(nameProblem(n), 'banned', n);
});

test('links, handles and contact details are blocked', () => {
  assert.equal(nameProblem('www.mysite'), 'link');
  assert.equal(nameProblem('mysite.com'), 'link');
  assert.equal(nameProblem('abc . com'), 'link');
  assert.equal(nameProblem('visit http'), null);
  assert.equal(nameProblem('https://x'), 'link');
  assert.equal(nameProblem('@insta_id'), 'contact');
  assert.equal(nameProblem('me@mail'), 'contact');
  assert.equal(nameProblem('010-1234-5678'), 'contact');
  assert.equal(nameProblem('+82 10 1234 5678'), 'contact');
});

test('empty, symbols-only and too-long names are blocked', () => {
  assert.equal(nameProblem('   '), 'empty');
  assert.equal(nameProblem('!!!'), 'no-letters');
  assert.equal(nameProblem('a'.repeat(NAME_MAX)), null);
  assert.equal(nameProblem('a'.repeat(NAME_MAX + 1)), 'too-long');
  assert.equal(nameProblem('가'.repeat(NAME_MAX + 1)), 'too-long');
});

test('a blocked name is shown as Player####, a good one as typed', () => {
  assert.match(displayName('fuck'), /^Player\d{4}$/);
  assert.equal(displayName('  고누왕 '), '고누왕');
  assert.equal(nameAllowed('고누왕'), true);
});

test('a room seats a blocked name as Player#### and tells that player', async () => {
  const room = new GameRoom({ storage: { setAlarm: async () => {} } }, {});
  const sent = [];
  const ws = { send: (s) => sent.push(JSON.parse(s)), close() {} };
  await room.handleJoin(ws, 'c1', { type: 'join', roomId: 'NAMETEST', name: 'www.spam.com', gameType: 'gomoku' });
  const joined = sent.find((m) => m.type === 'joined');
  assert.match(joined.yourName, /^Player\d{4}$/);
  assert.equal(room.room.hostName, joined.yourName);
  assert.equal(room.room.players[0].name, joined.yourName);
});
