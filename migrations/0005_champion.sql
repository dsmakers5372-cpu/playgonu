-- Champion (RAPFI) stage ladder: each signed-in player's best verified win
-- per ruleset (shown in the Hall of Fame), and the Pro unlock it earns.
-- Both are removed when the account is deleted.
CREATE TABLE IF NOT EXISTS champion_wins (
  user_id INTEGER NOT NULL,
  ruleset TEXT NOT NULL,
  stage INTEGER NOT NULL,
  move_ms INTEGER NOT NULL,
  moves INTEGER NOT NULL,
  move_log TEXT NOT NULL,
  client TEXT NOT NULL DEFAULT 'web',
  won_at TEXT NOT NULL,
  PRIMARY KEY (user_id, ruleset)
);
CREATE TABLE IF NOT EXISTS user_pro (
  user_id INTEGER PRIMARY KEY,
  ruleset TEXT NOT NULL,
  stage INTEGER NOT NULL,
  unlocked_at TEXT NOT NULL
);
