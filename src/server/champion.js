// /api/champion/* — the champion (RAPFI) stage ladder and its Hall of Fame.
// A signed-in player who beats the champion sends the game; the server plays
// the moves again and only records it if they are all legal and Black (the
// player — the champion always plays White) made five in a row with the last
// move. Each player keeps their best stage per ruleset; beating stage 3 or
// higher unlocks Pro on the account for good. This can't stop someone who
// rewrites the app, but every recorded game is a real, legal win.
import { createInitialState, move, PLAYERS, RULESETS, BOARD_SIZE } from '../engine/gomoku.js';
import { sessionUser, overLimit, bump } from './users.js';
import { isAppOrigin } from './appAccess.js';
import { displayName } from '../shared/nameFilter.js';

export const STAGE_MS = [2000, 5000, 10000, 20000, 30000];
export const PRO_UNLOCK_STAGE = 3;
const CHAMPION_RULESETS = [RULESETS.FREESTYLE, RULESETS.RENJU];
const SUBMITS_PER_HOUR = 20;
const HALL_SIZE = 100;

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

// True when `moveLog` is a complete, legal game that Black won on its last move.
export function blackWon(moveLog, ruleset) {
  const cells = BOARD_SIZE * BOARD_SIZE;
  if (!Array.isArray(moveLog) || moveLog.length < 9 || moveLog.length > cells) return false;
  let state = createInitialState({ ruleset });
  for (const to of moveLog) {
    if (!Number.isInteger(to) || to < 0 || to >= cells || state.winner) return false;
    try {
      state = move(state, null, to);
    } catch {
      return false;
    }
  }
  return state.winner === PLAYERS.A;
}

// A blocked ID is shown as a "Player####" name that stays the same for that player.
const hallName = (username, uid) => displayName(username, () => ((uid * 2654435761) % 9000) / 9000);

// What /api/account/me adds for a player: best stage per ruleset and Pro.
export async function championFor(env, uid) {
  const { results } = await env.DB.prepare('SELECT ruleset, stage, won_at FROM champion_wins WHERE user_id = ?').bind(uid).all();
  const best = Object.fromEntries(CHAMPION_RULESETS.map((r) => [r, null]));
  for (const row of results) if (row.ruleset in best) best[row.ruleset] = { stage: row.stage, wonAt: row.won_at };
  const pro = await env.DB.prepare('SELECT ruleset, stage, unlocked_at FROM user_pro WHERE user_id = ?').bind(uid).first();
  return { champion: best, pro: pro ? { unlockedBy: { ruleset: pro.ruleset, stage: pro.stage, at: pro.unlocked_at } } : null };
}

async function recordWin(request, env, url) {
  const origin = request.headers.get('Origin');
  if (origin !== url.origin && !isAppOrigin(origin)) return json({ error: 'forbidden' }, 403);
  const user = await sessionUser(request, env);
  if (!user) return json({ error: 'signed-out' }, 401);
  const body = await request.json().catch(() => ({}));
  const ruleset = CHAMPION_RULESETS.includes(body.ruleset) ? body.ruleset : null;
  const stage = Number.isInteger(body.stage) && body.stage >= 1 && body.stage <= STAGE_MS.length ? body.stage : null;
  if (!ruleset || !stage || body.moveMs !== STAGE_MS[stage - 1]) return json({ error: 'bad-request' }, 400);
  const key = `champion:${user.id}`;
  if (await overLimit(env, key, SUBMITS_PER_HOUR, 3600)) return json({ error: 'too-many' }, 429);
  await bump(env, key, 3600);
  if (!blackWon(body.moveLog, ruleset)) return json({ error: 'not-a-win' }, 400);

  const now = new Date().toISOString();
  const prev = await env.DB.prepare('SELECT stage FROM champion_wins WHERE user_id = ? AND ruleset = ?').bind(user.id, ruleset).first();
  const improved = !prev || stage > prev.stage;
  const stmts = [];
  if (improved) {
    stmts.push(env.DB.prepare(
      `INSERT INTO champion_wins (user_id, ruleset, stage, move_ms, moves, move_log, client, won_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       ON CONFLICT(user_id, ruleset) DO UPDATE SET stage = ?3, move_ms = ?4, moves = ?5, move_log = ?6, client = ?7, won_at = ?8`,
    ).bind(user.id, ruleset, stage, body.moveMs, body.moveLog.length, JSON.stringify(body.moveLog), body.client === 'app' ? 'app' : 'web', now));
  }
  if (stage >= PRO_UNLOCK_STAGE) {
    stmts.push(env.DB.prepare('INSERT INTO user_pro (user_id, ruleset, stage, unlocked_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING')
      .bind(user.id, ruleset, stage, now));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return json({ ok: true, improved, ...(await championFor(env, user.id)) });
}

async function hall(env, url) {
  const ruleset = CHAMPION_RULESETS.includes(url.searchParams.get('ruleset')) ? url.searchParams.get('ruleset') : RULESETS.FREESTYLE;
  const { results } = await env.DB.prepare(
    `SELECT c.user_id, u.username, c.stage, c.moves, c.won_at FROM champion_wins c JOIN users u ON u.id = c.user_id
     WHERE c.ruleset = ? ORDER BY c.stage DESC, c.won_at ASC LIMIT ?`,
  ).bind(ruleset, HALL_SIZE).all();
  const counts = (await env.DB.prepare('SELECT stage, COUNT(*) AS n FROM champion_wins WHERE ruleset = ? GROUP BY stage').bind(ruleset).all()).results;
  // passed[k] = how many players have beaten stage k (their best is k or higher).
  const passed = Object.fromEntries(STAGE_MS.map((_, i) => [i + 1, counts.filter((c) => c.stage >= i + 1).reduce((a, c) => a + c.n, 0)]));
  const entries = results.map((r, i) => ({ rank: i + 1, name: hallName(r.username, r.user_id), stage: r.stage, moves: r.moves, wonAt: r.won_at }));
  return json({ ruleset, entries, passed }, 200, { 'Cache-Control': 'public, max-age=60' });
}

export async function handleChampion(request, env, url) {
  if (!env.DB || !env.SESSION_SECRET) return json({ error: 'not-configured' }, 503);
  const path = url.pathname.slice('/api/champion'.length);
  if (path === '/win' && request.method === 'POST') return recordWin(request, env, url);
  if (path === '/hall' && request.method === 'GET') return hall(env, url);
  return json({ error: 'not-found' }, 404);
}
