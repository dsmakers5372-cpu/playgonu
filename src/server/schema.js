// Creates the admin tables on first use (IF NOT EXISTS), so a freshly made
// D1 database works without a separate migration step. Runs once per Worker
// instance. Keep in sync with migrations/0001_admin_blog_videos.sql,
// migrations/0002_accounts.sql, migrations/0003_gomoku_plays.sql,
// migrations/0004_collab_inbox.sql and migrations/0005_champion.sql.
const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, lang TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', published INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (slug, lang))`,
  `CREATE TABLE IF NOT EXISTS videos (
    game TEXT NOT NULL, lang TEXT NOT NULL, kind TEXT NOT NULL, youtube_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '', upload_date TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, PRIMARY KEY (game, lang, kind))`,
  `CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT PRIMARY KEY, window_start INTEGER NOT NULL, count INTEGER NOT NULL)`,
  // Player accounts — keep in sync with migrations/0002_accounts.sql.
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, username_key TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'en', session_ver INTEGER NOT NULL DEFAULT 1,
    local_imported INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS user_stats (
    user_id INTEGER NOT NULL, game TEXT NOT NULL, wins INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, game))`,
  `CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, count INTEGER NOT NULL)`,
  // Anonymous Gomoku play counters — keep in sync with migrations/0003_gomoku_plays.sql.
  `CREATE TABLE IF NOT EXISTS gomoku_plays (
    day TEXT NOT NULL, event TEXT NOT NULL, level TEXT NOT NULL, ruleset TEXT NOT NULL, lang TEXT NOT NULL, src TEXT NOT NULL,
    n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, event, level, ruleset, lang, src))`,
  // Cross-project mailbox — keep in sync with migrations/0004_collab_inbox.sql.
  `CREATE TABLE IF NOT EXISTS collab_inbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT, to_party TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  // Champion ladder and Pro unlocks — keep in sync with migrations/0005_champion.sql.
  `CREATE TABLE IF NOT EXISTS champion_wins (
    user_id INTEGER NOT NULL, ruleset TEXT NOT NULL, stage INTEGER NOT NULL, move_ms INTEGER NOT NULL, moves INTEGER NOT NULL,
    move_log TEXT NOT NULL, client TEXT NOT NULL DEFAULT 'web', won_at TEXT NOT NULL, PRIMARY KEY (user_id, ruleset))`,
  `CREATE TABLE IF NOT EXISTS user_pro (user_id INTEGER PRIMARY KEY, ruleset TEXT NOT NULL, stage INTEGER NOT NULL, unlocked_at TEXT NOT NULL)`,
];

let ready = null;
export function ensureSchema(env) {
  if (!env.DB) return Promise.resolve(false);
  if (!ready) {
    ready = env.DB.batch(STATEMENTS.map((s) => env.DB.prepare(s))).then(() => true, (err) => { ready = null; throw err; });
  }
  return ready;
}
