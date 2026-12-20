# API

Base URL: your deployment origin. Machine-readable spec: **`GET /api/openapi.json`** (rendered at `/api-docs`). Every response that contains data includes a `provenance` object with the dataset, confidence and a demo-data flag.

## Public (read-only, no authentication)

| Endpoint | Description |
|---|---|
| `GET /api/health` | Database, PostGIS version and state count |
| `GET /api/indicators` | Indicator catalogue |
| `GET /api/states?indicator=&year=` | All states for one indicator/year, with summary (mean, population-weighted mean, median, min, max) |
| `GET /api/states/{code}?year=` | One state: all indicators, ranks, nearby states (PostGIS distances), its projects. `code` like `NG-24` |
| `GET /api/compare?states=NG-24,NG-19&indicators=&year=` | 2–5 states side by side |
| `GET /api/projects?status=&type=&state=` | Demo projects with totals |
| `GET /api/locate?lat=&lng=&radiusKm=` | Nearest state reference points and projects within a radius |
| `GET /api/export?type=states\|projects&year=` | CSV download (states by default), with `data_status` column |
| `GET /api/openapi.json` | OpenAPI 3 document |

Errors are JSON: `{ "error": "message" }` with 400 (bad input), 401, 404, 409, 429 (login throttling) or 500.

## Admin (signed session cookie for an active account required; otherwise 401)

| Endpoint | Description |
|---|---|
| `POST /api/admin/setup` | `{ "setupPassword", "email", "name", "password" }` creates the first admin and signs in. Only while no account exists (409 afterwards); `setupPassword` is the `ADMIN_PASSWORD` env var |
| `POST /api/admin/login` | `{ "email": "…", "password": "…" }` sets the session cookie. 401 on a wrong email/password or a disabled account; 429 after repeated failures |
| `POST /api/admin/logout` | Clears it |
| `POST /api/admin/uploads` | Multipart `file` (.xlsx/.csv). Returns validation result and, if valid, an `uploadId` |
| `POST /api/admin/uploads/{id}/commit` | JSON metadata (name, source, methodology, geographic level, confidence, collected date). Publishes the staged upload. 409 on a duplicate file |
| `GET /api/admin/datasets` | Upload history |
| `PATCH /api/admin/datasets/{id}` | `{ "action": "revoke" \| "restore" }` |
| `POST /api/admin/account/password` | `{ "current", "next" }` changes your own password; your other sessions end |
| `GET /api/admin/users` | **Admin role.** All accounts (never password hashes) |
| `POST /api/admin/users` | **Admin role.** `{ "email", "name", "role": "admin" \| "editor", "password" }`; 409 on a duplicate email |
| `PATCH /api/admin/users/{id}` | **Admin role.** Any of `{ "name", "role", "disabled", "password" }` for another account. Role, disable and password changes end that account's sessions. 400 for your own account; 409 if it would leave no active admin |

Dataset endpoints need the **editor** role or higher; account endpoints need **admin** (403 otherwise). Passwords: 12–200 characters.

State-changing admin requests must come from the same origin.

## Example

```bash
curl "$BASE/api/states?indicator=electricity_access_pct&year=2025" | jq '.summary'
curl "$BASE/api/locate?lat=6.45&lng=3.4&radiusKm=80" | jq '.nearestStates[0]'
```
