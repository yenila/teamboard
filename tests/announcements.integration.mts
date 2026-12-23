import assert from "node:assert/strict";
import test from "node:test";
import type { Role } from "../src/lib/announcement-types.mts";
import { createClient, startTestServer } from "./fixtures/http.mts";

const endpoint = "/api/announcements";
const post = { title: "Town hall", content: "Join us on Friday." };

async function check(response: Response, status: number) {
  assert.equal(response.status, status);
  // Any of these responses might arrive after a logout in another tab.
  assert.deepEqual(response.headers.getSetCookie(), [], "Announcement requests must not refresh cookies");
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
  // Give the six seeded posts identical timestamps to exercise the ID tie-breaker.
  db.exec("UPDATE announcements SET created_at = 100 WHERE id < 0");
  const headers = { origin, "content-type": "application/json" };
  const write = { method: "POST", headers, body: JSON.stringify(post) };

  async function signedInClient(role: Role) {
    const client = createClient(origin);
    const login = await client.submit("/login", role === "admin" ? {
      email: "alex@example.test", password: "Demo-Alex-24!",
    } : {
      email: "sam@example.test", password: "Demo-Sam-24!",
    });
    assert.equal(login.status, 303);
    const { user } = await client.session();
    assert.equal(user.role, role);
    assert.equal(user.id, role === "admin" ? "3" : "2");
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

  await t.test("creation uses the signed-in admin and retrieval preserves stable ordering", async (t) => {
    const { send } = await signedInClient("admin");
    const response = await send(endpoint, {
      ...write, body: JSON.stringify({ title: " Town hall ", content: "\nJoin us on Friday. " }),
    });
    const { announcement } = await check(response, 201);
    t.after(() => { db.prepare("DELETE FROM announcements WHERE id = ?").run(announcement.id); });
    assert.ok(Number.isInteger(announcement.id) && announcement.id > 0);
    assert.deepEqual(announcement, {
      ...post, id: announcement.id, category: "team_update", updatedAt: null, lastEditedBy: null,
      author: { id: "3", name: "Alex Morgan" },
      createdAt: new Date(announcement.createdAt).toISOString(),
    });
    const { announcements } = await check(await send(endpoint), 200);
    assert.deepEqual(announcements[0], announcement);
    assert.deepEqual(announcements.map((item: { id: number }) => item.id), [announcement.id, -1, -2, -3, -4, -5, -6]);
  });

  await t.test("missing, foreign and cross-site origins cannot write", async () => {
    const { send } = await signedInClient("admin");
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
    const { send } = await signedInClient("admin");
    const before = await check(await send(endpoint), 200);
    for (const body of [
      "", "{", "null", "[]", "{}", JSON.stringify({ title: "Only" }),
      JSON.stringify({ ...post, content: " \n" }), JSON.stringify({ ...post, title: 3 }),
      JSON.stringify({ ...post, title: "a".repeat(121) }),
      JSON.stringify({ ...post, content: "a".repeat(2001) }),
      JSON.stringify({ ...post, category: "other" }), JSON.stringify({ ...post, role: "admin" }),
      JSON.stringify({ ...post, authorId: 1 }), JSON.stringify({ ...post, author_id: 1 }),
    ]) {
      await check(await send(endpoint, { ...write, body }), 400);
    }
    await check(await send(endpoint, { ...write, headers: { origin, "content-type": "text/plain" } }), 415);
    assert.deepEqual(await check(await send(endpoint), 200), before);
  });

  await t.test("rejects oversized fixed-length and streamed bodies", async () => {
    const { send } = await signedInClient("admin");
    const body = " ".repeat(32 * 1024) + write.body;
    await check(await send(endpoint, { ...write, body }), 413);
    const streamed = { ...write, body: new Blob([body]).stream(), duplex: "half" };
    await check(await send(endpoint, streamed), 413);
  });

  const edit = { method: "PATCH", headers, body: JSON.stringify({ title: "Updated" }) };
  const remove = { method: "DELETE", headers: { origin } };

  await t.test("changes require a valid session and same-origin requests", async () => {
    const guest = createClient(origin);
    const admin = await signedInClient("admin");
    for (const request of [edit, remove]) {
      await check(await guest.send(endpoint + "/-2", request), 401);
      for (const origin of ["", "https://other.invalid"]) {
        await check(await admin.send(endpoint + "/-2", { ...request, headers: { ...headers, origin } }), 403);
      }
    }
  });

  await t.test("rejects invalid IDs, missing records and unexpected DELETE bodies", async () => {
    const { send } = await signedInClient("admin");
    for (const request of [edit, remove]) {
      for (const id of ["0", "01", "-0", "abc", "1e2", "1.2", "9007199254740992"]) {
        await check(await send(endpoint + "/" + id, request), 400);
      }
      await check(await send(endpoint + "/999999", request), 404);
    }
    await check(await send(endpoint + "/-2", { ...remove, body: '{"role":"admin"}' }), 400);
  });

  await t.test("PATCH rejects invalid content, category, oversized input and forged metadata", async () => {
    const { send } = await signedInClient("admin");
    const before = await check(await send(endpoint), 200);
    for (const body of ["", "{", "[]", "{}", "null", ...[
      { title: " " }, { content: 1 }, { title: "z".repeat(121) }, { content: "a".repeat(2001) },
      { category: "task" }, { category: null }, { category: true }, { role: "admin" },
      { authorId: "2" }, { author_id: 2 }, { userId: "2" }, { updated_at: 100 }, { lastEditedBy: 2 },
    ].map((fields) => JSON.stringify({ ...post, ...fields }))]) {
      await check(await send(endpoint + "/-2", { ...edit, body }), 400);
    }
    const oversized = "a".repeat(33000);
    await check(await send(endpoint + "/-2", { ...edit, body: oversized }), 413);
    const streamed = { ...edit, body: new Blob([oversized]).stream(), duplex: "half" };
    await check(await send(endpoint + "/-2", streamed), 413);
    await check(await send(endpoint + "/-2", { ...edit, headers: { origin } }), 415);
    assert.deepEqual(await check(await send(endpoint), 200), before);
  });

  await t.test("admins can create, edit and delete their own announcement", async (t) => {
    const { send } = await signedInClient("admin");
    const input = { ...post, category: "event_reminder" };
    const { announcement } = await check(await send(endpoint, { ...write, body: JSON.stringify(input) }), 201);
    const path = endpoint + "/" + announcement.id;
    t.after(() => { db.prepare("DELETE FROM announcements WHERE id = ?").run(announcement.id); });
    assert.equal(announcement.category, input.category);
    const { announcement: saved } = await check(await send(path, edit), 200);
    assert.deepEqual(saved, { ...announcement, title: "Updated", lastEditedBy: announcement.author,
      updatedAt: new Date(saved.updatedAt).toISOString() });
    assert.deepEqual((await check(await send(endpoint), 200)).announcements[0], saved);
    assert.deepEqual(await check(await send(path, remove), 200), { id: announcement.id });
    await check(await send(path, edit), 404);
  });

  await t.test("employees can read but cannot publish or change any posts, including their own", async () => {
    const { send } = await signedInClient("employee");
    const before = await check(await send(endpoint), 200);
    assert.equal(before.announcements.length, 6);
    assert.equal(before.announcements.find((item: { id: number }) => item.id === -2).author.id, "2");
    await check(await send(endpoint, write), 403);
    await check(await send(endpoint, { ...write, body: JSON.stringify({ ...post, role: "admin", authorId: "3" }) }), 403);
    for (const id of [-2, -1, 999999]) {
      for (const request of [edit, remove]) {
        await check(await send(endpoint + "/" + id, request), 403);
        await check(await send(endpoint + "/" + id, {
          ...request, headers: { ...headers, "x-role": "admin", "x-user-id": "3" },
        }), 403);
      }
    }
    assert.deepEqual(await check(await send(endpoint), 200), before);
  });

  await t.test("admin can edit and delete an employee post without taking authorship", async (t) => {
    const admin = await signedInClient("admin");
    const employee = await signedInClient("employee");
    const { lastInsertRowid: id } = db.prepare(
      "INSERT INTO announcements (title, content, author_id) VALUES (?, ?, ?)"
    ).run(post.title, post.content, 2);
    const path = endpoint + "/" + id;
    t.after(() => { db.prepare("DELETE FROM announcements WHERE id = ?").run(id); });
    const original = (await check(await employee.send(endpoint), 200)).announcements[0];
    assert.equal(original.id, id);
    const changes = { content: " Revised details ", category: "action_required" };
    const result = await check(await admin.send(path, { ...edit, body: JSON.stringify(changes) }), 200);
    assert.deepEqual(result.announcement, { ...original, content: "Revised details", category: changes.category,
      lastEditedBy: { id: "3", name: "Alex Morgan" }, updatedAt: new Date(result.announcement.updatedAt).toISOString() });
    assert.deepEqual((await check(await employee.send(endpoint), 200)).announcements[0], result.announcement);
    await check(await admin.send(path, remove), 200);
    await check(await admin.send(path, edit), 404);
  });

  await t.test("demotion updates a live session and blocks all writes immediately", async (t) => {
    const admin = await signedInClient("admin");
    db.exec("UPDATE users SET role = 'employee' WHERE id = 3");
    t.after(() => { db.exec("UPDATE users SET role = 'admin' WHERE id = 3"); });
    assert.equal((await admin.session()).user.role, "employee");
    await check(await admin.send(endpoint), 200);
    await check(await admin.send(endpoint, write), 403);
    for (const request of [edit, remove]) await check(await admin.send(endpoint + "/-4", request), 403);
  });

  await t.test("a session loses access when its original account no longer matches", async (t) => {
    const { send } = await signedInClient("employee");
    db.exec("UPDATE users SET email='changed@example.test' WHERE id=2");
    t.after(() => { db.exec("UPDATE users SET email='sam@example.test' WHERE id=2"); });
    await check(await send(endpoint + "/-2", edit), 401);
    await check(await send(endpoint), 401);
  });

  await t.test("database errors return generic messages", async (t) => {
    const { send } = await signedInClient("admin");
    db.exec("ALTER TABLE announcements RENAME TO unavailable");
    t.after(() => db.exec("ALTER TABLE unavailable RENAME TO announcements"));
    assert.deepEqual(await check(await send(endpoint), 500), { error: "Unable to load announcements" });
    assert.deepEqual(await check(await send(endpoint, write), 500), { error: "Unable to create announcement" });
  });
});
