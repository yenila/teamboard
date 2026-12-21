# TeamBoard

TeamBoard uses Next.js App Router, Auth.js Credentials and Node.js 24's
built-in SQLite support. Signed-in employees can list and create announcements
through the API. The protected page currently shows the employee name and
sign-out button. The feed and creation form are pending.

## Local setup

Use Node.js 24 and npm. From the project root, run `npm ci`. On a fresh
checkout, create a private `.env.local` with a new 32-byte secret. This
command writes directly to the file and refuses to overwrite an existing one.

```sh
node -e "require('node:fs').writeFileSync('.env.local', 'AUTH_SECRET=' + require('node:crypto').randomBytes(32).toString('base64url') + '\n', { flag: 'wx', mode: 0o600 })"
```

If you already have a local environment file, keep it and set `AUTH_SECRET`
there using a securely generated random value. See `.env.example` for the
available settings. Restart Next.js after changing environment variables.

```sh
npm run db:init
npm run db:seed
npm run dev
```

The default file is `data/teamboard.sqlite`. Override `DATABASE_PATH` in
`.env.local` or the process environment to use another private, writable
location outside `public/`. The seed command creates missing tables and demo
records while preserving existing edits and password hashes.

Open [TeamBoard](http://localhost:3000) and sign in with a fictional employee
below. Confirm your name appears on the announcements page. Select **Sign out**
to return to the login form. Opening `/announcements` after signing out should
redirect to `/login`.

| Local demo account | Email | Public demo password |
| --- | --- | --- |
| Maya Chen | maya@example.test | `Demo-Maya-24!` |
| Sam Rivera | sam@example.test | `Demo-Sam-24!` |

## Authentication

- `src/auth.ts` configures the Auth.js v5 Credentials provider. The Node.js
  route at `/api/auth/[...nextauth]` delegates GET and POST to Auth.js.
  The login and logout forms call Auth.js through Next.js Server Actions
  with fixed local destinations. Next.js checks action origins. Auth.js
  checks CSRF tokens on direct HTTP sign-in and sign-out submissions.
- `src/lib/credentials.mts` trims and lowercases email addresses, preserves
  password whitespace and checks input types and sizes. A parameterized query
  looks up the employee. The existing scrypt utility verifies the password.
  Unknown emails incur comparable scrypt work. Failed credentials produce the
  same generic sign-in error. Password hashes never leave the verifier.
- Auth.js stores an encrypted JWT in an HttpOnly, SameSite=Lax cookie.
  Production requires Secure cookies. Auth.js can refresh cookies on session
  reads, so the JWT callback also checks a fixed deadline eight hours after
  sign-in. Activity cannot extend this deadline. The session exposes only
  the string employee ID, name and expiry.
- Server Components call `await auth()` from `@/auth` on each request.
  The root redirects to `/login` for guests and `/announcements` for signed-in
  employees. The login page sends signed-in employees to announcements.
  The announcements page redirects missing, invalid or expired sessions
  to login before rendering any employee information.
- Protected API handlers use `auth(handler)`. Auth.js runs
  `authorizeApiRequest` before the handler. Guests receive a JSON 401 with
  `Cache-Control: private, no-store`. Signed-in requests carry `request.auth`.
  Apply resource-specific permissions inside the handler. Auth.js's own
  `GET /api/auth/session` returns 200 with `null` for signed-out visitors.

JWT sessions keep the Credentials setup small and require no database adapter.
New databases contain only the application tables `users` and `announcements`.
If an earlier database has a `sessions` table, initialization preserves it
and its rows. Auth.js ignores it. No migration is required.

Signing out clears the browser cookie. A copied JWT can remain usable until
the original deadline. Account edits, password changes and deletion do not
automatically invalidate existing JWTs. Immediate per-session revocation
would require additional server-side state.

## Announcements API

Both operations require an Auth.js session and return private, non-cacheable
JSON. The server verifies the session before reading or writing announcements.

### POST /api/announcements

Send `Content-Type: application/json` from the same origin as TeamBoard.
The browser supplies the session cookie and Origin header. For example, after
signing in locally, run this in the browser console on the TeamBoard page.

```js
const response = await fetch("/api/announcements", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "Town hall", content: "Join us on Friday." }),
})
console.log(await response.json())
```

Example response (201 Created)

```json
{
  "announcement": {
    "id": 1,
    "title": "Town hall",
    "content": "Join us on Friday.",
    "author": { "id": "2", "name": "Sam Rivera" },
    "createdAt": "2026-12-21T10:00:00.000Z"
  }
}
```

- Supply exactly two strings, `title` and `content`. After trimming outer
  whitespace, titles must contain 1–120 Unicode code points and content
  1–2,000. Internal line breaks are preserved. NULs and malformed Unicode
  are rejected. The UTF-8 JSON body is limited to 32 KiB, including whitespace.
- SQLite assigns the ID and UTC timestamp. The server takes the author ID
  from the verified session and checks that the user exists during insertion.
  Extra fields, including client-supplied author IDs, are rejected.
- Writes require an exact Origin match. In production set `AUTH_URL` to
  the public HTTPS origin and preserve its Host header at the reverse proxy.
  Without `AUTH_URL`, local development accepts matching HTTP loopback origins.

### GET /api/announcements

Send `GET /api/announcements` without a body. The response (200 OK) lists
all announcements, or `{"announcements":[]}` when empty.

```json
{
  "announcements": [
    {
      "id": 1,
      "title": "Town hall",
      "content": "Join us on Friday.",
      "author": { "id": "2", "name": "Sam Rivera" },
      "createdAt": "2026-12-21T10:00:00.000Z"
    }
  ]
}
```

Both operations use the same projection and join the author's current name
from `users`. Author IDs match Auth.js string IDs. SQLite stores Unix seconds,
returned as ISO 8601 UTC strings. The existing index orders by creation time
descending, then numeric ID descending for posts created in the same second.
The small internal feed is unpaginated.

Errors use `{"error":"Unauthenticated"}` or another short message.

| Status | Meaning |
| --- | --- |
| 400 | Invalid JSON or announcement fields |
| 401 | Missing or invalid session, or missing author on creation |
| 403 | Missing or untrusted write origin |
| 413 | Request exceeds 32 KiB |
| 415 | Expected JSON content type |
| 500 | Internal error without database details |

## Deployment

Set a separate high-entropy `AUTH_SECRET` in the deployment's secret store,
shared by instances of that environment. Replacing it invalidates existing
sessions. Set `AUTH_URL` to the canonical public HTTPS origin and configure
trusted proxy headers. Use a private persistent SQLite file and separately
provisioned employees. Never seed or copy a demo database into production.
Production rejects the reserved `@example.test` domain at login and during
session checks. Before public exposure, add login throttling, body size
limits and concurrency limits for memory-intensive scrypt work.

## Verification

Run `npm test` for the unit and database tests. Stop the local dev server,
then run `npm run test:auth` and `npm run test:announcements` in sequence.
Each HTTP suite starts Next.js on loopback with its own temporary SQLite
file and secret. The suites exercise authentication, protected pages and
announcement requests. Expected rejection cases print Auth.js error names.

Run `npm run lint`, `npm run typecheck` and `npm run build` for the other
checks. The starter layout fetches Google Fonts during an uncached build.
