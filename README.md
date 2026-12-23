# TeamBoard

TeamBoard distributes official internal announcements. Admins manage publishing
so staff have a single source for company updates. Employee access is intentionally
read-only. Everyone can search titles and messages, filter by purpose and sort by
publication time. List is the default. Board groups the same posts
into **Action required**, **Team updates** and **Events & reminders**. Each
column tells readers why a message matters. There are no task stages, assignees
or drag-and-drop workflow.

The application uses Next.js 16 App Router, React 19, strict TypeScript,
Tailwind CSS 4, Geist, Lucide and selected shadcn/ui components. Route Handlers
serve JSON from Node.js 24's built-in SQLite. Auth.js Credentials and scrypt
handle sign-in. There is no separate API server or external database.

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

Open [TeamBoard](http://localhost:3000). In PowerShell, use `npm.cmd` if
your execution policy blocks `npm.ps1`.

### Local demonstration accounts

| Name | Role | Email | Public demo password |
| --- | --- | --- | --- |
| Maya Chen | Employee | maya@example.test | `Demo-Maya-24!` |
| Sam Rivera | Employee | sam@example.test | `Demo-Sam-24!` |
| Alex Morgan | Admin | alex@example.test | `Demo-Alex-24!` |

1. Sign in as Maya or Sam. Check the **Employee** label, search, filter and
   sort. Switch to Board and reload to check the saved preference. Neither view
   offers publishing or action menus, even on the employee's historical posts.
2. Sign out. Opening `/announcements` should return you to sign-in.
3. Sign in as Alex. Check the **Admin** label. Create a test event, switch to
   Board and change its category. Check that the card moves. Cancel a deletion,
   then confirm it on the test post.
4. In a disposable demo database, edit one of Maya's posts as Alex. Verify that
   Maya stays the author and Alex appears as the editor.

### Database initialization and upgrades

The default file is `data/teamboard.sqlite`. Override `DATABASE_PATH` in
`.env.local` with a private writable location outside `public/`. Back up important
databases before upgrades. Stop local servers, run `npm run db:init`, then
optionally run `npm run db:seed` for a development database.

- Initialization and the first server connection use the same SQLite transaction.
  To upgrade existing data, run `npm run db:init` without reseeding. The upgrade
  replaces the role column and its constraint in place. Former members become
  Employees and former leads become Admins. An unsupported legacy role aborts
  the transaction. Running initialization again preserves the migrated values.
- Accounts without a role column and new accounts default to `employee`.
  Only `employee` and `admin` are valid. Missing post columns default to
  `team_update` and null edit metadata. IDs, credentials, authorship, edits,
  timestamps and content stay intact. Any old `sessions` table stays unused.
- The development seed inserts three accounts and six sample announcements
  on a fresh database. It skips existing emails and reserved negative post IDs,
  preserving edits, hashes and roles. Reseeding restores missing demo rows.
  Historical posts by Employees illustrate the read-only rule. Automatically
  assigned IDs are positive.
- SQLite stores UTC Unix seconds. The feed uses the publication index ordered
  by `created_at DESC, id DESC`. Editing never moves a post up the timeline.

## Permissions

| Action | Employee (`employee`) | Admin (`admin`) |
| --- | --- | --- |
| Read all announcements (GET) | Yes | Yes |
| Search, filter, sort and save List or Board preference | Yes | Yes |
| Publish (POST) | No | Yes |
| Edit any announcement (PATCH) | No | Yes |
| Delete any announcement (DELETE) | No | Yes |

The shared dashboard only renders publishing tools for Admins. Authorship
records who wrote a post and never grants permission to change it. There is
no role-management UI or public registration.

For writes, `apiPublisher()` checks the Auth.js session and request origin
before parsing the body. It denies Employees even if they call the API
directly. The database layer looks up the verified user's role again inside
a SQLite `BEGIN IMMEDIATE` transaction. This prevents a concurrent role change
between the final permission check and the write. Both checks use `canPublish`.
The server derives author and editor IDs from the session. Editing preserves the
original author and publication time. SQLite records only the latest edit time
and editor.

## Workspace

- Server Components check the session before rendering the shell and account
  details. `src/app/announcements/dashboard.tsx` owns one array of server records,
  request state, filters and the open dialog. `feed.mts` derives the visible
  results and category groups. Switching views keeps search, category and sort.
- `announcement-views.tsx` shares cards and action menus between layouts.
  `feed-components.tsx` contains the toolbar, banner, loading and empty states.
  Dates use the browser locale. Only the view preference (`teamboard.view`) goes
  into localStorage. Blocked storage falls back to the current page's memory.
- `announcement-form.tsx` shares the editor and validation for create and edit.
  Escape or Cancel asks before discarding changes. Failed writes retain the
  draft. Feed changes and success messages wait for the server.
  `src/components/ui` contains local adaptations of the
  [shadcn/ui](https://ui.shadcn.com/docs/installation/manual) Sheet, DropdownMenu
  and AlertDialog using their individual Radix primitives. Native selects and
  live regions cover simpler controls and feedback.
- The interactive feed needs JavaScript. Reloading or session expiry clears
  drafts. An API 401 clears protected content and returns to sign-in.
  Reload to see new announcements or changes to your role. The feed is
  unpaginated. Concurrent edits to the same field use the last committed value.

## Authentication

- `src/auth.ts` configures the Auth.js v5 Credentials provider. The Node.js
  route at `/api/auth/[...nextauth]` delegates GET and POST to Auth.js.
  The login and logout forms call Auth.js through Next.js Server Actions
  with fixed local destinations. Next.js checks action origins. Auth.js
  checks CSRF tokens on direct HTTP sign-in and sign-out submissions.
- `src/lib/credentials.mts` trims and lowercases email addresses, preserves
  password whitespace and checks input types and sizes. A parameterized query
  looks up the account. The existing scrypt utility verifies the password.
  Unknown emails incur comparable scrypt work. Failed credentials produce the
  same generic sign-in error. Password hashes never leave the verifier.
- Auth.js stores an encrypted JWT in an HttpOnly, SameSite=Lax cookie.
  Production requires Secure cookies. Auth.js can refresh cookies on session
  reads, so the JWT callback also checks a fixed deadline eight hours after
  sign-in. Activity cannot extend this deadline. The session exposes only
  the string user ID, name, role and expiry. The JWT callback checks
  the current account by ID and email and refreshes the name and role
  on every session read. Valid sessions pick up migrated roles automatically.
  A missing account or an unrecognized database role invalidates the session.
- Server Components call `await auth()` from `@/auth` on each request.
  The root redirects to `/login` for guests and `/announcements` for signed-in
  users. The login page sends signed-in users to announcements.
  The announcements page redirects missing, invalid or expired sessions
  to login before rendering any employee information.
- Protected API handlers call `apiUser()` before processing requests. It uses
  Auth.js `auth()` to verify the session without forwarding refreshed cookies.
  A delayed announcement response therefore cannot restore a signed-out session.
  Guests receive a JSON 401 with `Cache-Control: private, no-store`.
  Auth.js's own `GET /api/auth/session` returns 200 with `null` for signed-out visitors.

Signing out clears the browser cookie. A copied JWT can remain usable until the
fixed deadline while the account still exists. Password changes alone do not
revoke individual sessions. The application stores no separate session tokens.

## Announcements API

All endpoints require the session cookie and return private, non-cacheable
JSON. For writes the browser must send a matching Origin and Host. Configure
`AUTH_URL` for production. Without it, development allows only matching HTTP
loopback origins. Cross-site writes are rejected. SQL values are bound parameters.

| Method | Path | Request | Success |
| --- | --- | --- | --- |
| GET | `/api/announcements` | No body | 200 `{"announcements":[...]}` |
| POST | `/api/announcements` | Title, content and optional category | 201 `{"announcement":{...}}` |
| PATCH | `/api/announcements/[id]` | One or more editable fields | 200 `{"announcement":{...}}` |
| DELETE | `/api/announcements/[id]` | No body | 200 `{"id":7}` |

IDs are nonzero, base-10 safe integers without leading zeros, including negative
demo IDs. POST and PATCH accept up to 32 KiB of UTF-8 `application/json`.
The only writable fields are `title` (1–120 Unicode code points), `content`
(1–2,000) and `category` (`action_required`, `team_update`, `event_reminder`).
POST defaults a missing category to `team_update` for older clients. PATCH
leaves omitted fields unchanged. Text is trimmed, preserves internal line breaks
and rejects malformed Unicode or embedded NULs. Extra fields are rejected.

Example POST body

```json
{"title":"Town hall","content":"Join us on Friday.","category":"event_reminder"}
```

Example response after Alex updates the message with PATCH

```json
{
  "announcement": {
    "id": 7,
    "title": "Town hall",
    "content": "Join us on Friday at noon.",
    "category": "event_reminder",
    "author": { "id": "3", "name": "Alex Morgan" },
    "createdAt": "2026-12-21T10:00:00.000Z",
    "updatedAt": "2026-12-22T11:00:00.000Z",
    "lastEditedBy": { "id": "3", "name": "Alex Morgan" }
  }
}
```

Before the first edit, both `updatedAt` and `lastEditedBy` are null. Names come
from the current user records. Errors use `{"error":"Unauthenticated"}` or
another short message.

| Status | Meaning |
| --- | --- |
| 400 | Invalid ID, body or fields |
| 401 | Missing or invalid session |
| 403 | Untrusted write origin or Employee attempting a write |
| 404 | Announcement missing |
| 413 | Body exceeds 32 KiB |
| 415 | Expected JSON content type |
| 500 | Internal error without database details |

## Deployment

Set a separate high-entropy `AUTH_SECRET` in the deployment's secret store,
shared by instances of that environment. Replacing it invalidates existing
sessions. Set `AUTH_URL` to the canonical public HTTPS origin and configure
trusted proxy headers. Use a private persistent SQLite file and separately
provisioned accounts. Never seed or copy a demo database into production.
Production rejects the reserved `@example.test` domain at login and during
session checks. Before public exposure, add login throttling, body size
limits and concurrency limits for memory-intensive scrypt work.

## Verification

Run `npm test` for feed, validation, authentication, migration and database tests.
Stop the local dev server, then run `npm run test:auth` and `npm run test:announcements` in sequence.
Each HTTP suite starts Next.js on loopback with its own temporary SQLite
file and secret. The suites exercise authentication, protected pages and
announcement requests, including permission changes. Expected rejection cases print Auth.js error names.

Run `npm run lint`, `npm run typecheck` and `npm run build` for the other
checks. The layout fetches Geist from Google Fonts during an uncached build.
