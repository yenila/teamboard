import type { DatabaseSync } from "node:sqlite";

const schema = `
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
`;

const addRole = `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'employee'
  CHECK (role IN ('employee', 'admin'))`;

function initializeRoles(db: DatabaseSync) {
  const role = db.prepare("SELECT dflt_value FROM pragma_table_info('users') WHERE name = 'role'").get();
  if (!role) {
    db.exec(addRole);
    return;
  }
  if (role.dflt_value === "'employee'") return;

  // The old CHECK belongs to the column. Keep users (and all referencing rows)
  // in place while replacing it. Unmapped values fail NOT NULL and roll back.
  db.exec(`
    ALTER TABLE users RENAME COLUMN role TO previous_role;
    ${addRole};
    UPDATE users SET role = CASE previous_role
      WHEN 'team_member' THEN 'employee'
      WHEN 'team_lead' THEN 'admin'
    END;
    ALTER TABLE users DROP COLUMN previous_role;
  `);
  if (db.prepare("PRAGMA foreign_key_check").get()) throw new Error("Role migration broke a foreign key");
}

export function initializeSchema(db: DatabaseSync) {
  db.exec(schema);
  const columns = db.prepare("SELECT name FROM pragma_table_info(?)");
  initializeRoles(db);
  const posts = columns.all("announcements").map((row) => row.name);

  if (!posts.includes("category")) {
    db.exec(`ALTER TABLE announcements ADD COLUMN category TEXT NOT NULL DEFAULT 'team_update'
      CHECK (category IN ('action_required', 'team_update', 'event_reminder'))`);
  }
  if (!posts.includes("updated_at")) {
    db.exec("ALTER TABLE announcements ADD COLUMN updated_at INTEGER");
  }
  if (!posts.includes("last_edited_by")) {
    db.exec("ALTER TABLE announcements ADD COLUMN last_edited_by INTEGER REFERENCES users(id)");
  }
}
