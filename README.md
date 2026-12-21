# TeamBoard

## Local SQLite setup

Use Node.js 24 and run these commands from the project root.

```sh
npm ci
npm run db:init
npm run db:seed
npm test
```

The default file is `data/teamboard.sqlite`. To override it, set
`DATABASE_PATH=data/other.sqlite` in `.env.local` or the process environment.
Use a private, writable directory outside `public/` and keep the `.sqlite`
extension so Git ignores the database and its sidecars.

Initialization creates missing tables and indexes. Seeding also initializes the
schema and inserts missing demo records. It preserves edits and existing password
hashes. Run it only on a local demo database. Tests use separate temporary databases.

| Fictional employee | Email | Public demo password |
| --- | --- | --- |
| Maya Chen | maya@example.test | `Demo-Maya-24!` |
| Sam Rivera | sam@example.test | `Demo-Sam-24!` |

Use `getDatabase()` from `@/lib/db` in server request handlers. All timestamps
are UTC Unix seconds. The database requires persistent local storage.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
