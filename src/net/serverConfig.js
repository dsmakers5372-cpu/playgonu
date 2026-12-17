// Where the online features (lobby, rooms, accounts, play counts) talk to.
// On the website everything is same-origin and nothing needs setting. The
// Android app (page origin https://localhost) calls configureServer() once
// at startup:
//   configureServer({ origin: 'https://playgonu.com', client: 'app', version: '1.0.0',
//                     token: savedToken, onToken: (t) => saveToken(t) });
const config = { origin: '', client: null, version: null, token: null, onToken: null };

export function configureServer(options) {
  Object.assign(config, options);
}

export const isAppClient = () => config.client === 'app';

export const apiUrl = (path) => `${config.origin}${path}`;

export function wsUrl(path) {
  const base = new URL(config.origin || location.origin);
  base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  base.pathname = path;
  if (isAppClient()) {
    base.searchParams.set('client', 'app');
    base.searchParams.set('v', config.version || '0.0.0');
  }
  return base.toString();
}

// The site sends its sign-in cookie; the app sends its token instead.
export function authInit() {
  if (!config.origin) return { credentials: 'same-origin' };
  return { credentials: 'omit', headers: config.token ? { Authorization: `Bearer ${config.token}` } : {} };
}

export const authToken = () => config.token;

export function setAuthToken(token) {
  config.token = token || null;
  config.onToken?.(config.token);
}

// A link that opens a room on the website (the app's own address is local).
export function siteUrl(path) {
  return `${config.origin || location.origin}${path}`;
}
