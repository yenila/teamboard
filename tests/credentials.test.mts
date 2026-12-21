import assert from "node:assert/strict";
import test from "node:test";
import { authorizeCredentials } from "../src/lib/credentials.mts";
import { hashPassword } from "../src/lib/password.mts";
import { openDatabase } from "../src/lib/sqlite.mts";

test("credentials normalize email, preserve password spaces and omit the hash", async (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const email = "alex@company.invalid";
  const password = " test password ";
  db.prepare("INSERT INTO users(name, email, password_hash) VALUES ('Alex', ?, ?)")
    .run(email, await hashPassword(password));
  const user = await authorizeCredentials(db, { email: "  Alex@COMPANY.invalid ", password });
  assert.deepEqual(user, { id: "1", name: "Alex", email });
  assert.equal(await authorizeCredentials(db, { email, password: password.trim() }), null);
  assert.equal(await authorizeCredentials(db, { email: "unknown@company.invalid", password }), null);
});

test("malformed or oversized credentials fail validation", async (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const email = "alex@company.invalid";
  for (const input of [
    {}, { email: 5, password: "test" }, { email: "invalid", password: "test" },
    { email: "x".repeat(255) + "@example.org", password: "test" },
    { email, password: [] }, { email, password: "" }, { email, password: "x".repeat(1025) },
  ]) {
    assert.equal(await authorizeCredentials(db, input), null);
  }
});

test("production rejects a seeded account even with its correct password", async (t) => {
  const original = process.env;
  process.env = { ...original, NODE_ENV: "production" };
  t.after(() => { process.env = original; });
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const email = "maya@example.test";
  const password = "local fixture";
  db.prepare("INSERT INTO users(name, email, password_hash) VALUES ('Maya', ?, ?)")
    .run(email, await hashPassword(password));
  assert.equal(await authorizeCredentials(db, { email, password }), null);
});
