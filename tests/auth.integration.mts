import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createClient, startTestServer } from "./fixtures/http.mts";

const demo = { email: "maya@example.test", password: "Demo-Maya-24!" };
const key = "authjs.session-token";

test("TeamBoard authentication and protected routes over HTTP", async (t) => {
  const { db, server, origin } = await startTestServer(t);

  async function expectRedirect(response: Response, destination: string, status = 307) {
    assert.equal(response.status, status, response.url);
    assert.equal(new URL(response.headers.get("location") ?? "", origin).href, origin + destination);
    await response.text();
  }

  await t.test("guests reach login directly and cannot open announcements", async () => {
    const { cookies, request } = createClient(origin);
    await expectRedirect(await request("/"), "/login");
    await expectRedirect(await request("/announcements"), "/login");
    const page = await request("/login");
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes('name="email"') && html.includes('type="password"'));
    cookies.set(key, key + "=invalid");
    await expectRedirect(await request("/announcements"), "/login");
  });

  await t.test("login errors are generic and do not echo inputs", async () => {
    const { request, session, submit } = createClient(origin);
    const failure = await submit("/login", { ...demo, password: "incorrect" });
    await expectRedirect(failure, "/login?error=CredentialsSignin", 303);
    const html = await (await request("/login?error=CredentialsSignin")).text();
    assert.ok(html.includes("Email or password is incorrect."));
    assert.ok(!html.includes(demo.email));
    assert.equal(await session(), null);
  });

  await t.test("logout clears the cookie and returns to login", async () => {
    const { request, session, submit } = createClient(origin);
    await expectRedirect(await submit("/login", demo), "/announcements", 303);
    await expectRedirect(await submit("/announcements"), "/login", 303);
    assert.equal(await session(), null);
    await expectRedirect(await request("/announcements"), "/login");
    assert.equal((await request("/login")).status, 200);
  });

  await t.test("expired sessions lose access even with the cookie present", async (t) => {
    const { cookies, request, session, submit } = createClient(origin);
    await expectRedirect(await submit("/login", demo), "/announcements", 303);
    assert.ok(cookies.has(key));
    async function setClock(mode: "expire" | "reset") {
      const reply = once(server, "message", { signal: AbortSignal.timeout(5000) });
      server.send(mode);
      const [acknowledged] = await reply;
      assert.equal(acknowledged, mode);
    }
    t.after(() => setClock("reset"));
    await setClock("expire");
    await expectRedirect(await request("/announcements"), "/login");
    assert.equal(await session(), null);
  });

  await t.test("Auth.js validates CSRF, credentials, JWT lifetime and sign-out", async () => {
    const { cookies, request, session } = createClient(origin);
    const signIn = await request("/api/auth/signin");
    assert.equal(signIn.status, 302);
    assert.equal(new URL(signIn.headers.get("location") ?? "", origin).pathname, "/login");
    assert.equal(await session(), null);
    const { csrfToken } = await (await request("/api/auth/csrf")).json();
    assert.ok(csrfToken);
    const login = "/api/auth/callback/credentials";
    await request(login, demo);
    assert.equal(await session(), null);
    for (const invalid of [{ password: "incorrect" }, { email: "unknown@example.test" }]) {
      const failed = await request(login, { ...demo, ...invalid, csrfToken });
      assert.match(failed.headers.get("location") ?? "", /error=CredentialsSignin/);
      assert.equal(await session(), null);
    }

    const start = Date.now();
    const success = await request(login, { ...demo, csrfToken });
    assert.equal(success.status, 302);
    const header = success.headers.getSetCookie().find((value) => value.startsWith(key + "="));
    assert.ok(header?.includes("HttpOnly") && /SameSite=Lax/i.test(header));
    const current = await session();
    assert.deepEqual(current, { user: { id: "1", name: "Maya Chen", role: "employee" }, expires: current.expires });
    const expires = Date.parse(current.expires);
    const lifetime = 8 * 60 * 60 * 1000;
    assert.ok(expires >= start + lifetime && expires <= Date.now() + lifetime);
    assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'sessions'").get(), undefined);

    await request("/api/auth/signout", {});
    assert.deepEqual(await session(), current);
    await request("/api/auth/signout", { csrfToken });
    assert.equal(cookies.has(key), false);
    assert.equal(await session(), null);
    cookies.set(key, key + "=invalid");
    assert.equal(await session(), null);
  });

  await t.test("login fixes the destination and authenticated pages stay private", async () => {
    const { cookies, request, submit } = createClient(origin);
    const external = "https://other.invalid";
    const success = await submit("/login?callbackUrl=" + external, {
      ...demo, callbackUrl: external, redirectTo: external,
    });
    await expectRedirect(success, "/announcements", 303);
    await expectRedirect(await request("/"), "/announcements");
    await expectRedirect(await request("/login"), "/announcements");
    const page = await request("/announcements");
    assert.equal(page.status, 200);
    assert.match(page.headers.get("cache-control") ?? "", /private|no-store/);
    const html = await page.text();
    assert.ok(html.includes("Maya Chen") && !html.includes(demo.email));
    const token = cookies.get(key)?.split("=")[1];
    assert.ok(token && !html.includes(token));
  });
});
