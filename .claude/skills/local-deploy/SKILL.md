---
name: local-deploy
description: Start, stop, reset, debug, or add migrations to the local WeddingSite dev stack (Docker: Postgres + PostgREST + nginx). Use when asked to run the site locally, test DB changes, or reset the local database.
---

# Local deployment (WeddingSite)

Static site + Supabase-compatible local DB. Site: http://localhost:8080
Requires Docker only (no Node, no Supabase CLI).
First time on a Mac? See `macos-setup.md` in this folder (installing Docker, gotchas).

## Stack (`docker-compose.yml`)
- `db`   – Postgres 15, host port **54322**, user/pass `postgres`/`postgres`
- `rest` – PostgREST (same REST layer as Supabase), internal only
- `adminer` – DB web UI on **8081** (System PostgreSQL, Server `db`, user/pass/db `postgres`)
- `web`  – nginx on **8080**: serves repo files, proxies `/rest/v1/*` -> `rest`

`config.js` points `supabase-js` at `window.location.origin` with a local
anon JWT (signed with the dev secret in docker-compose.yml). Not a real secret.

## Commands (run from the repo root)
```bash
docker compose up -d                       # start
docker compose ps                          # status
docker compose logs -f rest                # API errors (or db / web)
docker compose down                        # stop, keep data
docker compose down -v && docker compose up -d   # wipe DB, rerun migrations
docker compose exec db psql -U postgres    # SQL console
```
Static file edits (html/css/js) show on browser refresh. No restart needed.

## Add a migration
1. Create `supabase/migrations/YYYYMMDDHHMMSS_name.sql`.
2. Add a volume line in `docker-compose.yml` under `db`:
   `- ./supabase/migrations/<file>.sql:/docker-entrypoint-initdb.d/NN-<name>.sql:ro`
   (initdb ignores subfolders, so each file is mounted individually; NN orders them.)
3. Wipe and restart: `docker compose down -v && docker compose up -d`.
   Migrations only run when the DB volume is created, so step 3 is required.

Every table needs `enable row level security` plus explicit policies, because
PostgREST roles `anon`/`authenticated` get default grants in `local/00-roles.sql`
and RLS is the only protection (same as on Supabase).

## Verify the API without a browser
```bash
K=$(grep -o 'eyJ[^"]*' config.js)
curl -s localhost:8080/rest/v1/test_rows -H "apikey: $K" -H "Authorization: Bearer $K"
```

## Troubleshooting
- `relation ... does not exist` -> migration not mounted or DB not wiped (see above).
- `PGRST301/JWT` errors -> anon key in `config.js` doesn't match `PGRST_JWT_SECRET`.
- Port in use -> change the left side of `ports:` in docker-compose.yml.
- New table not visible after `psql` changes -> `docker compose restart rest`
  (PostgREST caches the schema).
- Browser shows old JS -> hard refresh; nginx sends `no-store`, so check the console.

## Going live (not part of local deploy)
Replace `SUPABASE_URL` / `SUPABASE_ANON_KEY` in `config.js` with the real
project's values, run the migrations in the Supabase SQL editor, and remove the
temporary `test anon read/insert` policies and `debug.html`, `debug.js` and the link to it in `index.html`.
