-- Anonymous Gomoku play counters (see src/server/playStats.js). Counts only —
-- no IP, ID or cookie is stored. Day is the Korea (KST) calendar date.

CREATE TABLE IF NOT EXISTS gomoku_plays (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  level TEXT NOT NULL,
  ruleset TEXT NOT NULL,
  lang TEXT NOT NULL,
  src TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event, level, ruleset, lang, src)
);
