# Gustav's Pickle Party 🏓

Americano pickleball tournament app. Next.js on Vercel (fra1) + Neon Postgres.

## Setup
1. `neon deploy` provisions the Neon services in `neon.ts` and writes `DATABASE_URL` etc. to `.env.local`.
2. `npm run db:schema` applies `db/schema.sql` (uses the direct connection).
3. Add `JOIN_CODE` and `ADMIN_PASSWORD` to `.env.local` and to Vercel.
4. `npm run dev`. Players at `/`, admin at `/admin`.

The database layer is `lib/db.ts`: node-postgres on the pooled `DATABASE_URL`, with `attachDatabasePool` for Vercel Fluid compute.

## Formats
The admin picks a format in the lobby; it is stored on the tournament row (`format`, added by `db/schema.sql`, so re-run `npm run db:schema` after pulling). Everything format-specific lives in `lib/format.ts`.

| | `pickleball` (default) | `padel` |
|---|---|---|
| Round length | 9 min play + 1 min score, timer | until the points are played, no timer |
| Score entry | free (two steppers) | tap-to-count, both scores must add up to 24 |
| Serving | not tracked | 6 rallies each, in the order A1, B1, A2, B2 |
| Schedule | next round drawn from the standings | whole schedule drawn at start (`lib/padel.ts`) |
| Leaderboard | wins, then point difference | total points scored, wins break ties |

Padel schedule: with 8 players and 7 rounds everyone partners everyone once and faces everyone twice. Other player counts fall back to a greedy draw that minimises repeats (extra players sit out in turn). After adding or removing a player, use "Re-draw this + later rounds" in the admin page.
