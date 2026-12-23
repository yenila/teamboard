import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { seedDatabase } from "../scripts/demo.mts";
import { hashPassword, verifyPassword } from "../src/lib/password.mts";
import { openDatabase } from "../src/lib/sqlite.mts";

test("tables enforce email uniqueness and author foreign keys", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const user = db.prepare("INSERT INTO users(name, email, password_hash) VALUES ('Alex', ?, 'fixture')");
  user.run("alex@example.test");
  assert.throws(() => user.run("Alex@example.test"), /UNIQUE/);
  const post = db.prepare("INSERT INTO announcements(title, content, author_id) VALUES ('A', 'B', ?)");
  assert.throws(() => post.run(99), /FOREIGN KEY/);
  post.run(1);
  assert.throws(() => db.exec("DELETE FROM users"), /FOREIGN KEY/);
});

test("initialization skips new session tables and preserves legacy rows", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "teamboard-legacy-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "legacy.sqlite");
  const db = openDatabase(path);
  try {
    assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'sessions'").get(), undefined);
    db.exec("CREATE TABLE sessions(token_hash TEXT PRIMARY KEY); INSERT INTO sessions VALUES ('fixture')");
  } finally {
    db.close();
  }
  const reopened = openDatabase(path);
  try {
    assert.equal(reopened.prepare("SELECT token_hash FROM sessions").get()?.token_hash, "fixture");
  } finally {
    reopened.close();
  }
});

test("announcement length limits include both upper boundaries", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  db.exec("INSERT INTO users(name, email, password_hash) VALUES ('Alex', 'alex@example.test', 'fixture')");
  const post = db.prepare("INSERT INTO announcements(title, content, author_id) VALUES (?, ?, 1)");
  post.run("a".repeat(120), "b".repeat(2000));
  for (const title of ["", "  ", "a".repeat(121), "a\0b"]) {
    assert.throws(() => post.run(title, "valid"), /CHECK/);
  }
  for (const content of ["", "  ", "a".repeat(2001)]) {
    assert.throws(() => post.run("valid", content), /CHECK/);
  }
});

test("password hashes use independent salts and validate safely", async () => {
  const first = await hashPassword("same password");
  const second = await hashPassword("same password");
  assert.notEqual(first.split("$")[2], second.split("$")[2]);
  assert.equal(await verifyPassword("wrong", first), false);
  assert.equal(await verifyPassword("same password", first.slice(0, -1)), false);
  assert.equal(await verifyPassword("same password", first.replace("131072", "1")), false);
});

test("seed data persists and reseeding preserves edits and new records", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "teamboard-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "nested", "test.sqlite");
  const db = openDatabase(path);
  try {
    await seedDatabase(db);
    assert.equal(db.prepare("SELECT * FROM users").all().length, 3);
    assert.equal(db.prepare("SELECT * FROM announcements").all().length, 6);
    assert.equal(db.prepare("SELECT role FROM users WHERE email='alex@example.test'").get()?.role, "admin");
    assert.equal(db.prepare("SELECT DISTINCT category FROM announcements").all().length, 3);
    db.exec(`
      UPDATE users SET role='employee' WHERE email='alex@example.test';
      UPDATE announcements SET title = 'Edited' WHERE id = -1;
      UPDATE users SET name = 'Updated' WHERE email = 'maya@example.test';
      INSERT INTO announcements(title, content, author_id) SELECT 'New', 'News', id FROM users LIMIT 1;
    `);
  } finally {
    db.close();
  }
  const reopened = openDatabase(path);
  try {
    const posts = reopened.prepare("SELECT * FROM announcements ORDER BY id");
    const users = reopened.prepare("SELECT * FROM users ORDER BY email");
    const before = posts.all();
    const employees = users.all();
    assert.equal(before.length, 7);
    assert.equal(before.find((post) => post.id === -1)?.title, "Edited");
    const maya = employees.find((user) => user.email === "maya@example.test");
    assert.equal(maya?.name, "Updated");
    const hash = maya?.password_hash;
    assert.ok(typeof hash === "string" && hash.startsWith("scrypt$"));
    assert.equal(await verifyPassword("Demo-Maya-24!", hash), true);
    await seedDatabase(reopened);
    assert.deepEqual(posts.all(), before);
    assert.deepEqual(users.all(), employees);
  } finally {
    reopened.close();
  }
});

test("upgrading twice preserves legacy data, defaults and explicitly provisioned roles", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "teamboard-upgrade-"));
  const path = join(dir, "legacy.sqlite");
  const old = new DatabaseSync(path);
  old.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password_hash TEXT, created_at INTEGER) STRICT;
    CREATE TABLE announcements(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, content TEXT,
      author_id INTEGER REFERENCES users(id), created_at INTEGER) STRICT;
    INSERT INTO users VALUES (35,'Taylor','t@work.test','original',100);
    INSERT INTO announcements VALUES (77,'Title','Original text',35,110);
  `);
  old.close();
  const db = openDatabase(path);
  try {
    assert.deepEqual({ ...db.prepare("SELECT * FROM users").get() }, {
      id: 35, name: "Taylor", email: "t@work.test", password_hash: "original", created_at: 100, role: "employee",
    });
    assert.throws(() => db.exec("UPDATE users SET role = 'manager'"), /CHECK/);
    assert.throws(() => db.exec("UPDATE announcements SET category = 'unknown'"), /CHECK/);
    assert.throws(() => db.exec("UPDATE announcements SET last_edited_by = 55"), /FOREIGN KEY/);
    db.exec("UPDATE users SET role = 'admin'");
  } finally {
    db.close();
  }
  const again = openDatabase(path);
  t.after(() => {
    again.close();
    rmSync(dir, { recursive: true, force: true });
  });
  assert.equal(again.prepare("SELECT role FROM users").get()?.role, "admin");
  assert.deepEqual({ ...again.prepare("SELECT * FROM announcements").get() }, {
    id: 77, title: "Title", content: "Original text", author_id: 35, created_at: 110,
    category: "team_update", updated_at: null, last_edited_by: null,
  });
});

test("legacy role constraints migrate in place without changing authors, edits or linked records", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "teamboard-roles-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "roles.sqlite");
  const old = new DatabaseSync(path);
  old.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password_hash TEXT, created_at INTEGER,
      role TEXT NOT NULL DEFAULT 'team_member' CHECK (role IN ('team_member', 'team_lead'))) STRICT;
    CREATE TABLE announcements(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, content TEXT,
      author_id INTEGER REFERENCES users(id), created_at INTEGER, category TEXT, updated_at INTEGER,
      last_edited_by INTEGER REFERENCES users(id)) STRICT;
    CREATE TABLE sessions(user_id INTEGER REFERENCES users(id) ON DELETE CASCADE);
    INSERT INTO users VALUES (7,'Lee','lee@example.test','first-hash',101,'team_member'),
      (23,'Ash','ash@example.test','second-hash',102,'team_lead');
    INSERT INTO announcements VALUES (47,'Event','Meeting',7,200,'event_reminder',210,23);
    INSERT INTO sessions VALUES (23);
  `);
  const users = old.prepare("SELECT * FROM users ORDER BY id").all();
  const posts = old.prepare("SELECT * FROM announcements").all();
  old.close();

  for (let i = 0; i < 2; i++) {
    const db = openDatabase(path);
    try {
      assert.deepEqual(db.prepare("SELECT * FROM users ORDER BY id").all().map(row => ({ ...row })),
        [{ ...users[0], role: "employee" }, { ...users[1], role: "admin" }]);
      assert.deepEqual(db.prepare("SELECT * FROM announcements").all(), posts);
      assert.equal(db.prepare("SELECT user_id FROM sessions").get()?.user_id, 23);
      assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
      assert.equal(db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
      for (const invalid of ["team_member", "team_lead", "manager"]) {
        assert.throws(() => db.prepare("UPDATE users SET role = ?").run(invalid), /CHECK/);
      }
    } finally {
      db.close();
    }
  }
});

test("an unknown legacy role rolls back the entire upgrade", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "teamboard-rollback-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "unsupported.sqlite");
  const old = new DatabaseSync(path);
  old.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, role TEXT DEFAULT 'team_member');
    INSERT INTO users VALUES (1, 'team_member'), (2, 'unknown')`);
  old.close();
  assert.throws(() => openDatabase(path), /initialize/);
  const unchanged = new DatabaseSync(path);
  try {
    assert.deepEqual(unchanged.prepare("SELECT role FROM users ORDER BY id").all().map(row => row.role),
      ["team_member", "unknown"]);
    assert.equal(unchanged.prepare("SELECT name FROM sqlite_schema WHERE name='announcements'").get(), undefined);
  } finally {
    unchanged.close();
  }
});
