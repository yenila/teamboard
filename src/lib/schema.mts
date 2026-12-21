export const schema = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    email TEXT NOT NULL COLLATE NOCASE UNIQUE
      CHECK (email = trim(email) AND length(email) > 0),
    password_hash TEXT NOT NULL CHECK (length(trim(password_hash)) > 0),
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  ) STRICT;

  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL CHECK (
      length(title) BETWEEN 1 AND 120 AND length(trim(title)) > 0 AND instr(title, char(0)) = 0
    ),
    content TEXT NOT NULL CHECK (
      length(content) BETWEEN 1 AND 2000 AND length(trim(content)) > 0 AND instr(content, char(0)) = 0
    ),
    author_id INTEGER NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  ) STRICT;

  CREATE INDEX IF NOT EXISTS announcements_newest
    ON announcements(created_at DESC, id DESC);

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY NOT NULL CHECK (length(trim(token_hash)) > 0),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    CHECK (expires_at > created_at)
  ) STRICT;

  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
`;
