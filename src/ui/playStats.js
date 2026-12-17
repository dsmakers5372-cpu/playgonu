// Sends one anonymous count (no ID, no cookie) to /api/stat — see
// src/server/playStats.js. Never throws and never blocks the game.
import { apiUrl, isAppClient } from '../net/serverConfig.js';

export function reportPlay(event, { level, ruleset, lang }) {
  try {
    const src = isAppClient() ? 'app' : location.pathname.includes('/embed/') ? 'embed' : 'site';
    fetch(apiUrl('/api/stat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, level, ruleset, lang, src }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* counting must never break the game */ }
}
