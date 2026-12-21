import assert from "node:assert/strict";
import test from "node:test";
import { authorizeApiRequest } from "../src/lib/api-authorization.mts";

test("protected APIs return a private JSON 401 without redirecting guests", async () => {
  const response = authorizeApiRequest({ auth: null });
  assert.ok(response instanceof Response);
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("location"), null);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  assert.deepEqual(await response.json(), { error: "Unauthenticated" });
});

test("protected APIs allow a verified employee", () => {
  const auth = { user: { id: "1", name: "Alex" }, expires: new Date(Date.now() + 60000).toISOString() };
  assert.equal(authorizeApiRequest({ auth }), true);
});
