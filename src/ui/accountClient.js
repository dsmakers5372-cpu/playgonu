// Small client for the optional player accounts (/api/account/*), shared by
// the account page, the online lobby and the in-game record table.
import { apiUrl, authInit, isAppClient, setAuthToken } from '../net/serverConfig.js';

let mePromise = null;

// The signed-in player ({ email, nickname, stats, ... }) or null. Cached for
// the page; pass `fresh` after signing in or out.
export function fetchMe(fresh = false) {
  if (!mePromise || fresh) {
    mePromise = fetch(apiUrl('/api/account/me'), { ...authInit(), cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d) => d.user || null)
      .catch(() => null);
  }
  return mePromise;
}

// In the app, sign-in answers carry a token (kept through setAuthToken)
// instead of setting a cookie, and signing out just forgets it.
export async function accountPost(path, body = {}) {
  try {
    const init = authInit();
    const res = await fetch(apiUrl(`/api/account${path}`), {
      method: 'POST',
      credentials: init.credentials,
      headers: { 'Content-Type': 'application/json', ...init.headers },
      body: JSON.stringify(isAppClient() ? { ...body, client: 'app' } : body),
    });
    const data = await res.json().catch(() => ({}));
    if (isAppClient()) {
      if (data.token) setAuthToken(data.token);
      if (res.ok && (path === '/logout' || path === '/delete')) setAuthToken(null);
    }
    if (data.user !== undefined) mePromise = Promise.resolve(data.user);
    return res.ok ? data : { error: data.error || 'network' };
  } catch {
    return { error: 'network' };
  }
}

export const accountUrl = (lang) => `/account/?lang=${encodeURIComponent(lang || 'en')}`;

// The win/draw/loss counts this browser kept for a guest (onlineMatchPanel).
export function readLocalStats(game) {
  try {
    const raw = JSON.parse(localStorage.getItem(`playgonu:stats:${game}`));
    if (raw && typeof raw === 'object') return { wins: raw.wins | 0, draws: raw.draws | 0, losses: raw.losses | 0 };
  } catch { /* ignore */ }
  return { wins: 0, draws: 0, losses: 0 };
}
