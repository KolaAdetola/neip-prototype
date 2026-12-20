# NEIP — Nigeria Energy Intelligence Platform (prototype)

A seven-day working prototype of a national energy-access dashboard: an interactive map of the 36 states and the FCT, ranked and comparative charts, a PostGIS-backed database of energy indicators, and an admin area for uploading new datasets with validation and provenance, with per-user accounts and roles.

> **All data in this repository is synthetic.** It comes from the sponsor's developer test dataset and every page says so. Do not use any value for policy decisions, public claims, grant applications, journalism or research.

| | |
|---|---|
| Frontend | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Recharts · Leaflet (react-leaflet) |
| Backend | Next.js route handlers (Node.js) — one language, one deployable |
| Database | PostgreSQL 16 + PostGIS 3.4 (Neon in production) |
| Tests | Vitest — 69 tests, including PostGIS and admin-account integration tests |
| Hosting | Vercel + Neon |

## What it does

| Requirement | Where |
|---|---|
| Dashboard of electricity access across states | `/` — headline figures, indicator switcher, year selector, sortable data table |
| Map of states with energy-access indicators | `/` — Leaflet map, colour-classed markers at state reference points, optional demo-project overlay |
| Charts comparing states | `/` ranking chart and scatter panel; `/compare` grouped bars for up to 5 states; `/states/NG-24` profile |
| Database storing indicators | PostgreSQL + PostGIS, long-format schema ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)) |
| Admin interface for uploading datasets | `/admin` — upload, validate, review, publish, revoke/restore; per-user accounts (admin / editor) at `/admin/users` |
| Responsive public UI | Mobile-first layout, tested at 390 px and 1440 px |
| Documentation and deployment | This file, [docs/](docs/), and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |

Extras that show the spatial database doing real work: a "what's near this point?" tool (PostGIS `ST_Distance` / `ST_DWithin`), nearest-states lists, a CSV export, a documented public JSON API with an OpenAPI spec, and an audit log.

## Quick start (local)

Prerequisites: Node 20+, and a PostgreSQL 14+ database with PostGIS available (a local install, or a free Neon project — no Docker required).

```bash
npm install
cp .env.example .env.local        # then edit the three values
npm run db:setup                  # applies the schema and loads the sponsor workbook
npm run dev                       # http://localhost:3000
```

Admin area: `http://localhost:3000/admin`. The first visit shows a one-time form to create the first admin account, authorised by `ADMIN_PASSWORD` from `.env.local` (the setup password). After that everyone signs in with their own email and password, and admins add accounts under **Users**.

Prefer Docker? `docker compose up -d` starts a PostGIS database on port 5432 matching the default `.env.example` URL. It is optional.

### Scripts

| Script | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` | TypeScript type-check |
| `npm test` | Unit tests. Set `TEST_DATABASE_URL` to also run the PostGIS integration tests (**wipes that database's `public` schema** — use a throwaway database) |
| `npm run db:migrate` | Apply `db/migrations/*.sql` and the indicator catalogue (idempotent) |
| `npm run db:seed` | Load the sponsor workbook through the same validate-and-commit path as an admin upload (idempotent) |
| `npm run db:setup` | `db:migrate` then `db:seed` |
| `npm run db:sql` | Regenerate `db/setup.sql` from a populated local database |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — data model, upload pipeline, design decisions
- [docs/API.md](docs/API.md) — public and admin endpoints
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Neon + Vercel, step by step, with a post-deploy checklist
- [docs/PLAN.md](docs/PLAN.md) — seven-day plan, trade-offs, known limitations and next steps

## Honesty rules built into the product

- A persistent banner reads "Demo data — not official statistics" whenever any active dataset has confidence `synthetic`, and every value carries its `data_status` provenance label.
- Map markers are **approximate reference points, not boundaries**; the UI says so. Nearest-state results use those points only.
- Scatter charts say patterns are illustrative, not findings.
- Uploads must keep a `data_status` label on every row; a file that drops it is rejected.
