import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { validateAnnouncement } from "../src/lib/announcement-input.mts";
import { createAnnouncement, listAnnouncements } from "../src/lib/announcements.mts";
import { openDatabase } from "../src/lib/sqlite.mts";

test("validation trims outer whitespace and counts Unicode characters like SQLite", () => {
  const title = "📢".repeat(120);
  const content = "a".repeat(2000);
  assert.deepEqual(validateAnnouncement({ title: " x ", content: "\ny\t" }), { title: "x", content: "y" });
  assert.deepEqual(validateAnnouncement({ title, content }), { title, content });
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
  const input = { title: "What's new?", content: "Q&A: 'budget'\nSecond line" };
  let saved;
  try {
    db.exec("INSERT INTO users(name, email, password_hash) VALUES ('Alex', 'alex@company.invalid', 'fixture')");
    assert.equal(createAnnouncement(db, "999", input), null);
    saved = createAnnouncement(db, "1", input);
    assert.ok(saved);
    assert.deepEqual(saved, {
      ...input, id: 1, author: { id: "1", name: "Alex" }, createdAt: saved.createdAt,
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
