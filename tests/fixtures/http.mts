import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { seedDatabase } from "../../scripts/demo.mts";
import { openDatabase } from "../../src/lib/sqlite.mts";

export async function startTestServer(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "teamboard-auth-"));
  const path = join(dir, "test.sqlite");
  const db = openDatabase(path);
  const server = fork(new URL("./auth-server.mts", import.meta.url), {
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
  assert.ok(typeof origin === "string");
  await seedDatabase(db);
  return { db, server, origin };
}

export function createClient(origin: string) {
  const cookies = new Map<string, string>();
  async function send(path: string, options: RequestInit = {}) {
    const headers = new Headers(options.headers);
    headers.set("cookie", [...cookies.values()].join("; "));
    const response = await fetch(origin + path, {
      ...options,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(60000),
    });
    // Apply Set-Cookie on every response, including JWT rotation and sign-out.
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(";")[0];
      const key = pair.split("=")[0];
      if (pair === key + "=") cookies.delete(key);
      else cookies.set(key, pair);
    }
    return response;
  }

  function request(path: string, form?: Record<string, string> | FormData) {
    return send(path, {
      method: form ? "POST" : "GET",
      body: form instanceof FormData ? form : form && new URLSearchParams(form),
      headers: { origin },
    });
  }

  const session = async () => {
    const response = await request("/api/auth/session");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    return response.json();
  };

  // Submit the rendered form as a browser without JavaScript would.
  async function submit(path: string, fields: Record<string, string> = {}) {
    const page = await request(path);
    assert.equal(page.status, 200);
    const html = await page.text();
    const action = html.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
    assert.ok(action, "Expected a server action form at " + path);
    const form = new FormData();
    form.set(action, "");
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    return request(path, form);
  }

  return { cookies, send, request, session, submit };
}
