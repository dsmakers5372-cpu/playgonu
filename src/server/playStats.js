// Anonymous Gomoku play counters: how many games were started / finished, per
// day, difficulty, ruleset, language and where it was played (site or embed).
// Only counts are stored — no IP, no ID, no cookie, nothing per player.
import { isAppOrigin } from './appAccess.js';
export const PLAY_EVENTS = ['start', 'win', 'loss', 'draw', 'intro', 'play'];
export const PLAY_LEVELS = ['easy', 'normal', 'hard', 'master', 'pro', 'champion', 'local'];
const RULESETS = ['freestyle', 'renju'];
const LANGS = ['en', 'ko', 'es', 'ja', 'zh'];
const SOURCES = ['site', 'embed', 'app'];

export const kstDay = (ms = Date.now()) => new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);

export function cleanPlay(input) {
  if (!input || typeof input !== 'object') return null;
  const { event, level, ruleset, lang, src } = input;
  if (!PLAY_EVENTS.includes(event) || !PLAY_LEVELS.includes(level) || !RULESETS.includes(ruleset) || !LANGS.includes(lang) || !SOURCES.includes(src)) return null;
  return { event, level, ruleset, lang, src };
}

export async function handlePlayStat(request, env, url) {
  if (request.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const origin = request.headers.get('Origin');
  if (origin !== url.origin && !isAppOrigin(origin)) return new Response('forbidden', { status: 403 });
  const text = await request.text();
  const play = text.length <= 400 ? cleanPlay((() => { try { return JSON.parse(text); } catch { return null; } })()) : null;
  if (!play) return new Response('bad request', { status: 400 });
  if (env.DB) await recordPlay(env, play);
  return new Response(null, { status: 204 });
}

export async function recordPlay(env, play, now = Date.now()) {
  await env.DB.prepare(
    `INSERT INTO gomoku_plays (day, event, level, ruleset, lang, src, n) VALUES (?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT(day, event, level, ruleset, lang, src) DO UPDATE SET n = n + 1`,
  ).bind(kstDay(now), play.event, play.level, play.ruleset, play.lang, play.src).run();
}

export async function playSummary(env, days, now = Date.now()) {
  const span = Math.min(Math.max(Math.floor(Number(days)) || 30, 1), 365);
  const since = kstDay(now - (span - 1) * 24 * 3600 * 1000);
  const { results } = await env.DB.prepare(
    'SELECT day, event, level, ruleset, lang, src, n FROM gomoku_plays WHERE day >= ? ORDER BY day',
  ).bind(since).all();
  return { since, days: span, rows: results };
}
