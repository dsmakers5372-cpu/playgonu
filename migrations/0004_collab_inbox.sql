-- Cross-project mailbox (/_collab/api/inbox): lets another assistant leave
-- notes for this project's Claude to read, and vice versa. Key-authenticated
-- only, no visitor data involved.
CREATE TABLE IF NOT EXISTS collab_inbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_party TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
