# Gustav's Pickle Party 🏓

Americano pickleball tournament app. Next.js + Neon Postgres.

## Setup
1. Vercel: Storage / Marketplace -> add **Neon** to the project (free). It sets `DATABASE_URL`.
2. Neon console -> SQL Editor -> run `db/schema.sql`.
3. Vercel env vars: add `JOIN_CODE` and `ADMIN_PASSWORD` (see `.env.example`).
4. Local dev: `vercel env pull .env.local`, then `npm run dev`. Players at `/`, admin at `/admin`.
