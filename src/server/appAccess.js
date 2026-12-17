// What the Android app (Capacitor, page origin https://localhost) may call on
// this server: CORS for the API routes, the WebSocket Origin allow-list, and
// the minimum app version still accepted.
import { CHAT_PHRASES } from '../i18n/chatPhrases.js';

export const APP_ORIGINS = ['https://localhost'];
export const APP_MIN_VERSION = '1.0.0';
export const APP_LATEST_VERSION = '1.0.0';

export const isAppOrigin = (origin) => APP_ORIGINS.includes(origin);

// Browsers always send Origin on a WebSocket handshake; a missing one is a
// non-browser client, which an Origin check can't stop anyway.
export function wsOriginAllowed(request, url) {
  const origin = request.headers.get('Origin');
  return !origin || origin === url.origin || isAppOrigin(origin);
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function preflight(request) {
  const origin = request.headers.get('Origin');
  if (!isAppOrigin(origin)) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

export function withCors(request, response) {
  const origin = request.headers.get('Origin');
  if (!isAppOrigin(origin)) return response;
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(corsHeaders(origin))) res.headers.set(k, v);
  return res;
}

// "1.2.10" vs "1.2.9" → 1; anything unparsable counts as 0.0.0.
export function compareVersions(a, b) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

export const appVersionOk = (v) => compareVersions(v, APP_MIN_VERSION) >= 0;

export function handleAppConfig(request) {
  if (request.method !== 'GET') return new Response('method not allowed', { status: 405 });
  return new Response(JSON.stringify({ minVersion: APP_MIN_VERSION, latestVersion: APP_LATEST_VERSION, phrases: CHAT_PHRASES }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}
