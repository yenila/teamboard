# TeamBoard

TeamBoard uses Next.js App Router, Auth.js Credentials and Node.js 24's
built-in SQLite support. The portal pages and custom sign-in UI are pending.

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

Open [Auth.js sign-in](http://localhost:3000/api/auth/signin) and use a
fictional employee below. After signing in, open the
[session endpoint](http://localhost:3000/api/auth/session) in the same browser.
Use [Auth.js sign-out](http://localhost:3000/api/auth/signout) to confirm
logout. Reload the session endpoint and expect `null`.

| Local demo account | Email | Public demo password |
| --- | --- | --- |
| Maya Chen | maya@example.test | `Demo-Maya-24!` |
| Sam Rivera | sam@example.test | `Demo-Sam-24!` |

## Authentication

- `src/auth.ts` configures the Auth.js v5 Credentials provider. The Node.js
  route at `/api/auth/[...nextauth]` delegates GET and POST to Auth.js.
  The built-in forms handle CSRF tokens for sign-in and sign-out.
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
- Server Components and route handlers can import `auth` from `@/auth` and
  call `await auth()`. Check `session?.user` before accessing private data.
  Future protected APIs should return 401 when absent. Auth.js's own
  `GET /api/auth/session` returns 200 with `null` for signed-out visitors.
  Server Actions can use the exported `signIn` and `signOut` helpers.

JWT sessions keep the Credentials setup small and require no database adapter.
The existing SQLite `sessions` table and its schema tests remain intact for
compatibility. Auth.js never reads or writes session rows. Removing the table
would require a separate migration.

Signing out clears the browser cookie. A copied JWT can remain usable until
the original deadline. Account edits, password changes and deletion do not
automatically invalidate existing JWTs. Immediate per-session revocation
would require additional server-side state.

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

Run `npm test` for database and credential tests. Stop the local dev server
before running `npm run test:auth`. It starts Next.js on a loopback port
with a temporary SQLite file and an independent secret. It checks sign-in,
CSRF, session data, expiry, cookie handling and logout. Expected rejection
cases print Auth.js error names.

Run `npm run lint`, `npm run typecheck` and `npm run build` for the other
checks. The starter layout fetches Google Fonts during an uncached build.
