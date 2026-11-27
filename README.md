# Gustav's Pickle Party 🏓

Americano pickleball tournament app. Next.js on Vercel (fra1) + Neon Postgres.

## Setup
1. `neon deploy` provisions the Neon services in `neon.ts` and writes `DATABASE_URL` etc. to `.env.local`.
2. `npm run db:schema` applies `db/schema.sql` (uses the direct connection).
3. Add `JOIN_CODE` and `ADMIN_PASSWORD` to `.env.local` and to Vercel.
4. `npm run dev`. Players at `/`, admin at `/admin`.

The database layer is `lib/db.ts`: node-postgres on the pooled `DATABASE_URL`, with `attachDatabasePool` for Vercel Fluid compute.
