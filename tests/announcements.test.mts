import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { validateAnnouncement } from "../src/lib/announcement-input.mts";
import { changeAnnouncement, createAnnouncement, listAnnouncements } from "../src/lib/announcements.mts";
import { openDatabase } from "../src/lib/sqlite.mts";

test("validation trims outer whitespace and counts Unicode characters like SQLite", () => {
  const title = "📢".repeat(120);
  const category = "action_required";
  const content = "a".repeat(2000);
  assert.deepEqual(validateAnnouncement({ title: " x ", content: "\ny\t" }), { title: "x", content: "y", category: "team_update" });
  assert.deepEqual(validateAnnouncement({ title, content, category }), { title, content, category });
  assert.equal(validateAnnouncement({ title: title + "a", content }), null);
  assert.equal(validateAnnouncement({ title, content: content + "a" }), null);
});

test("validation rejects invalid fields, malformed strings and unexpected metadata", () => {
  const valid = { title: "Meeting", content: "Join us" };
  for (const body of [null, [], "text", {}, { title: "Only" }, { content: "Only" },
    { ...valid, authorId: "2" }, { ...valid, createdAt: 1 }]) {
    assert.equal(validateAnnouncement(body), null);
  }
  for (const value of ["", "\t \n", "a\0b", "\ud800", null, 1, true, [], {}]) {
    assert.equal(validateAnnouncement({ ...valid, title: value }), null);
    assert.equal(validateAnnouncement({ ...valid, content: value }), null);
  }
});

test("newest timestamps win, with descending IDs breaking ties", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  assert.deepEqual(listAnnouncements(db), []);
  db.exec(`
    INSERT INTO users(name, email, password_hash) VALUES ('Alex', 'alex@company.invalid', 'fixture');
    INSERT INTO announcements(title, content, author_id, created_at) VALUES
      ('First', 'A', 1, 200), ('Second', 'B', 1, 200), ('Third', 'C', 1, 100);
  `);
  assert.deepEqual(listAnnouncements(db).map((post) => post.id), [2, 1, 3]);
});

test("created announcements persist with the database author and literal text", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "teamboard-posts-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "test.sqlite");
  const db = openDatabase(path);
  const input = { category: "event_reminder" as const, title: "What's new?", content: "Q&A: 'budget'\nSecond line" };
  let saved;
  try {
    db.exec("INSERT INTO users(name, email, password_hash, role) VALUES ('Alex', 'alex@company.invalid', 'fixture', 'admin')");
    assert.equal(createAnnouncement(db, "999", input), "unauthenticated");
    saved = createAnnouncement(db, "1", input);
    assert.ok(typeof saved === "object");
    assert.deepEqual(saved, {
      ...input, id: 1, author: { id: "1", name: "Alex" }, createdAt: saved.createdAt, updatedAt: null, lastEditedBy: null,
    });
    assert.equal(new Date(saved.createdAt).toISOString(), saved.createdAt);
  } finally {
    db.close();
  }
  const reopened = openDatabase(path);
  try {
    assert.deepEqual(listAnnouncements(reopened), [saved]);
  } finally {
    reopened.close();
  }
});

test("editing retains the publication order and deleting persists after reopening", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "teamboard-edits-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "posts.sqlite");
  const db = openDatabase(path);
  try {
    db.exec(`
      INSERT INTO users (name,email,password_hash,role) VALUES ('Alex','alex@example.test','fixture','admin');
      INSERT INTO announcements (id,title,content,author_id,created_at) VALUES
        (-3,'Legacy','Earlier',1,10), (1,'Update','Latest',1,20), (2,'Duplicate','Text',1,30);
    `);
    const saved = changeAnnouncement(db, "1", -3, { type: "update", changes: { category: "event_reminder" } });
    assert.equal(typeof saved, "object");
    assert.equal(changeAnnouncement(db, "1", 2, { type: "delete" }), "deleted");
  } finally {
    db.close();
  }
  const reopened = openDatabase(path);
  try {
    const posts = listAnnouncements(reopened);
    assert.deepEqual(posts.map((post) => post.id), [1, -3]);
    assert.equal(posts[1].category, "event_reminder");
    assert.equal(posts[1].lastEditedBy?.name, "Alex");
    assert.equal(posts[1].createdAt, new Date(10000).toISOString());
  } finally {
    reopened.close();
  }
});

test("a database failure rolls back changes and releases the write lock", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  db.exec(`
    INSERT INTO users (name,email,password_hash,role) VALUES ('Alex','alex@example.test','fixture','admin');
    INSERT INTO announcements (title,content,author_id) VALUES ('Original','Message',1);
    CREATE TRIGGER refuse_edit AFTER UPDATE ON announcements
    BEGIN SELECT RAISE(FAIL, 'test failure'); END;
  `);
  assert.throws(() => changeAnnouncement(db, "1", 1, { type: "update", changes: { title: "Changed" } }), /test failure/);
  assert.equal(listAnnouncements(db)[0].title, "Original");
  assert.equal(changeAnnouncement(db, "1", 1, { type: "delete" }), "deleted");
});

test("the database write guard denies an employee even on a previously authored post", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  db.exec(`
    INSERT INTO users (name,email,password_hash) VALUES ('Sam','sam@example.test','fixture');
    INSERT INTO announcements (title,content,author_id) VALUES ('Original','Message',1);
  `);
  const before = listAnnouncements(db);
  assert.equal(createAnnouncement(db, "1", before[0]), "forbidden");
  assert.equal(changeAnnouncement(db, "1", 1, { type: "update", changes: { title: "Edited" } }), "forbidden");
  assert.equal(changeAnnouncement(db, "1", 1, { type: "delete" }), "forbidden");
  assert.deepEqual(listAnnouncements(db), before);
});
