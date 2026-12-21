import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { seedDatabase } from "../scripts/demo.mts";
import { hashPassword, verifyPassword } from "../src/lib/password.mts";
import { openDatabase } from "../src/lib/sqlite.mts";

test("tables enforce email uniqueness, ownership and session expiry", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const user = db.prepare("INSERT INTO users(name, email, password_hash) VALUES ('Alex', ?, 'fixture')");
  user.run("alex@example.test");
  assert.throws(() => user.run("Alex@example.test"), /UNIQUE/);
  const post = db.prepare("INSERT INTO announcements(title, content, author_id) VALUES ('A', 'B', ?)");
  assert.throws(() => post.run(99), /FOREIGN KEY/);
  const session = db.prepare(`
    INSERT INTO sessions(token_hash, user_id, expires_at) VALUES ('fixture', ?, unixepoch() + ?)
  `);
  assert.throws(() => session.run(99, 60), /FOREIGN KEY/);
  assert.throws(() => session.run(1, -1), /CHECK/);
  session.run(1, 60);
  assert.throws(() => session.run(1, 60), /UNIQUE/);
  db.exec("DELETE FROM users");
  assert.equal(db.prepare("SELECT * FROM sessions").get(), undefined);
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
    assert.equal(db.prepare("SELECT * FROM users").all().length, 2);
    assert.equal(db.prepare("SELECT * FROM announcements").all().length, 3);
    db.exec(`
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
    assert.equal(before.length, 4);
    assert.equal(before[2].title, "Edited");
    assert.equal(employees[0].name, "Updated");
    const hash = employees[0].password_hash;
    assert.ok(typeof hash === "string" && hash.startsWith("scrypt$"));
    assert.equal(await verifyPassword("Demo-Maya-24!", hash), true);
    await seedDatabase(reopened);
    assert.deepEqual(posts.all(), before);
    assert.deepEqual(users.all(), employees);
  } finally {
    reopened.close();
  }
});
