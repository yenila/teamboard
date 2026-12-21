import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { seedDatabase } from "../scripts/demo.mts";
import { openDatabase } from "../src/lib/sqlite.mts";

test("Auth.js handles CSRF, credentials, JWT sessions and sign-out over HTTP", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "teamboard-auth-"));
  const path = join(dir, "test.sqlite");
  const db = openDatabase(path);
  const server = fork(new URL("./fixtures/auth-server.mts", import.meta.url), {
    env: {
      ...process.env, NODE_ENV: "development", DATABASE_PATH: path,
      AUTH_SECRET: randomBytes(32).toString("base64url"),
    },
  });
  t.after(async () => {
    if (server.kill()) await once(server, "exit");
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const [origin] = await once(server, "message", { signal: AbortSignal.timeout(60000) });
  await seedDatabase(db);

  // Apply Set-Cookie on every response, including JWT rotation and sign-out.
  const cookies = new Map<string, string>();
  async function request(action: string, form?: Record<string, string>) {
    const response = await fetch(`${origin}/api/auth/${action}`, {
      method: form ? "POST" : "GET",
      body: form && new URLSearchParams(form),
      headers: { cookie: [...cookies.values()].join("; ") },
      redirect: "manual",
      signal: AbortSignal.timeout(60000),
    });
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(";")[0];
      const key = pair.split("=")[0];
      if (pair === key + "=") cookies.delete(key);
      else cookies.set(key, pair);
    }
    return response;
  }

  const session = async () => {
    const response = await request("session");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    return response.json();
  };
  const signIn = await request("signin");
  assert.equal(signIn.status, 200);
  assert.ok((await signIn.text()).includes("/api/auth/callback/credentials"));
  assert.equal(await session(), null);
  const { csrfToken } = await (await request("csrf")).json();
  assert.ok(csrfToken);
  const demo = { email: "maya@example.test", password: "Demo-Maya-24!" };
  const login = "callback/credentials";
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
  const key = "authjs.session-token";
  const header = success.headers.getSetCookie().find((value) => value.startsWith(key + "="));
  assert.ok(header?.includes("HttpOnly") && /SameSite=Lax/i.test(header));
  const current = await session();
  assert.deepEqual(current, { user: { id: "1", name: "Maya Chen" }, expires: current.expires });
  const expires = Date.parse(current.expires);
  const lifetime = 8 * 60 * 60 * 1000;
  assert.ok(expires >= start + lifetime && expires <= Date.now() + lifetime);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sessions").get()?.n, 0);

  await request("signout", {});
  assert.deepEqual(await session(), current);
  await request("signout", { csrfToken });
  assert.equal(cookies.has(key), false);
  assert.equal(await session(), null);
  cookies.set(key, key + "=invalid");
  assert.equal(await session(), null);
});
