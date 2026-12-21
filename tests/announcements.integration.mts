import assert from "node:assert/strict";
import test from "node:test";
import { createClient, startTestServer } from "./fixtures/http.mts";

const endpoint = "/api/announcements";
const post = { title: "Town hall", content: "Join us on Friday." };

async function check(response: Response, status: number) {
  assert.equal(response.status, status);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  const body = await response.json();
  if (status >= 400) {
    assert.deepEqual(Object.keys(body), ["error"]);
    assert.equal(typeof body.error, "string");
  }
  return body;
}

test("announcements over HTTP", async (t) => {
  const { db, origin } = await startTestServer(t);
  // Give the three seeded posts identical timestamps to exercise the ID tie-breaker.
  db.exec("UPDATE announcements SET created_at = 100 WHERE id < 0");
  const headers = { origin, "content-type": "application/json" };
  const write = { method: "POST", headers, body: JSON.stringify(post) };

  async function signedInClient() {
    const client = createClient(origin);
    const login = await client.submit("/login", {
      email: "sam@example.test", password: "Demo-Sam-24!",
    });
    assert.equal(login.status, 303);
    assert.equal((await client.session()).user.id, "2");
    return client;
  }

  await t.test("both endpoints return 401 for guests and invalid sessions", async () => {
    const { send, cookies } = createClient(origin);
    await check(await send(endpoint), 401);
    await check(await send(endpoint, write), 401);
    cookies.set("authjs.session-token", "authjs.session-token=invalid");
    await check(await send(endpoint), 401);
    await check(await send(endpoint, write), 401);
  });

  await t.test("creation and retrieval use the signed-in employee and stable ordering", async (t) => {
    const { send } = await signedInClient();
    const response = await send(endpoint, {
      ...write, body: JSON.stringify({ title: " Town hall ", content: "\nJoin us on Friday. " }),
    });
    const { announcement } = await check(response, 201);
    t.after(() => { db.prepare("DELETE FROM announcements WHERE id = ?").run(announcement.id); });
    assert.ok(Number.isInteger(announcement.id) && announcement.id > 0);
    assert.deepEqual(announcement, {
      ...post, id: announcement.id, author: { id: "2", name: "Sam Rivera" },
      createdAt: new Date(announcement.createdAt).toISOString(),
    });
    const { announcements } = await check(await send(endpoint), 200);
    assert.deepEqual(announcements[0], announcement);
    assert.deepEqual(announcements.map((item: { id: number }) => item.id), [announcement.id, -1, -2, -3]);
  });

  await t.test("missing, foreign and cross-site origins cannot write", async () => {
    const { send } = await signedInClient();
    for (const invalid of [
      { "content-type": "application/json" },
      { ...headers, origin: "null" },
      { ...headers, origin: "https://other.invalid" },
      { ...headers, "sec-fetch-site": "cross-site" },
    ]) {
      await check(await send(endpoint, { ...write, headers: invalid }), 403);
    }
  });

  await t.test("rejects invalid JSON, fields, forged authors and unsupported content types", async () => {
    const { send } = await signedInClient();
    const before = await check(await send(endpoint), 200);
    for (const body of [
      "", "{", "null", "[]", "{}", JSON.stringify({ title: "Only" }),
      JSON.stringify({ ...post, content: " \n" }), JSON.stringify({ ...post, title: 3 }),
      JSON.stringify({ ...post, title: "a".repeat(121) }),
      JSON.stringify({ ...post, content: "a".repeat(2001) }),
      JSON.stringify({ ...post, authorId: 1 }), JSON.stringify({ ...post, author_id: 1 }),
    ]) {
      await check(await send(endpoint, { ...write, body }), 400);
    }
    await check(await send(endpoint, { ...write, headers: { origin, "content-type": "text/plain" } }), 415);
    assert.deepEqual(await check(await send(endpoint), 200), before);
  });

  await t.test("rejects oversized fixed-length and streamed bodies", async () => {
    const { send } = await signedInClient();
    const body = " ".repeat(32 * 1024) + write.body;
    await check(await send(endpoint, { ...write, body }), 413);
    const streamed = { ...write, body: new Blob([body]).stream(), duplex: "half" };
    await check(await send(endpoint, streamed), 413);
  });

  await t.test("database errors return generic messages", async (t) => {
    const { send } = await signedInClient();
    db.exec("ALTER TABLE announcements RENAME TO unavailable");
    t.after(() => db.exec("ALTER TABLE unavailable RENAME TO announcements"));
    assert.deepEqual(await check(await send(endpoint), 500), { error: "Unable to load announcements" });
    assert.deepEqual(await check(await send(endpoint, write), 500), { error: "Unable to create announcement" });
  });
});
