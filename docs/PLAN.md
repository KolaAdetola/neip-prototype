# Seven-day plan, decisions and limitations

## Plan

| Day | Focus | Outcome |
|---|---|---|
| 1 | Brief, dataset profiling, stack decision | Data is clean (37 states, 60 projects, no duplicates); schema designed around it |
| 2 | Database and import path | Migrations, PostGIS geometry, long-format observations, provenance, validation rules |
| 3 | Public API | States, compare, projects, locate, export, OpenAPI |
| 4 | Dashboard, map, charts | Indicator switcher, Leaflet markers, ranking, scatter, table view |
| 5 | Compare, state profile, projects pages | Spatial "what's near here?" tool |
| 6 | Admin | Auth, upload wizard, review, publish, revoke/restore, audit log; tests |
| 7 | Hardening, docs, deployment | Production build, accessibility and mobile checks, Neon + Vercel |

## Key decisions

- **Next.js full-stack instead of a separate Python API.** One language and one deployment, no Docker required to develop, and it satisfies "Node.js for backend". PostGIS does the spatial work either way.
- **Reference points, not polygons.** The supplied dataset has latitude/longitude per state, not boundaries. Inventing or approximating boundaries would imply precision the data does not have, so the map shows markers and says so. Real boundary polygons (for example geoBoundaries ADM1) would be a natural extension: add a `geom_boundary` column and a choropleth layer.
- **Long-format observations plus versioned datasets.** New indicators and years need no migrations, and bad uploads can be rolled back.
- **Validation as pure functions.** The same code runs in the staging preview and again at commit, and is unit-tested.
- **Provenance everywhere.** The sponsor's data is synthetic; the product never lets that be forgotten.

## Known limitations

- Accounts are email + password with two roles (admin, editor); no SSO, multi-factor sign-in or self-service password reset by email (an admin resets passwords).
- Login throttling is in-memory, so it resets per serverless instance. A production system would use a shared store.
- Light theme only; no dark mode.
- Map tiles come from the public OpenStreetMap tile server (key-free, low-traffic use only under its usage policy); production traffic needs a tile plan. CARTO basemaps were dropped because they now require an API key.
- English only.
- The map was verified with tiles blocked in the build sandbox; tiles must be confirmed after deployment (see the checklist).

## Next steps

1. State boundary polygons and a choropleth layer.
2. Time series: trends per state when multi-year data is supplied.
3. SSO and multi-factor sign-in for the per-user accounts (done: accounts with admin/editor roles, see ARCHITECTURE.md).
4. Scheduled imports from official sources (DHS, World Bank, NBS) with source-specific adapters.
5. Local government area (LGA) level data.
