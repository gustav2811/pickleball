# Gustav's Pickle Party 🏓

Americano pickleball tournament app. Next.js + Supabase.

## Setup
1. Supabase: new project -> SQL Editor -> run `supabase/schema.sql`.
2. Copy `.env.example` to `.env.local` and fill in (Supabase -> Project Settings -> API -> URL + `service_role` key).
3. `npm run dev`, open http://localhost:3000 (players) and /admin.

## Deploy
Vercel: import the project, add the 4 env vars from `.env.example`, deploy.
