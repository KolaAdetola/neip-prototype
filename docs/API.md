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

## Admin (signed cookie required; otherwise 401)

| Endpoint | Description |
|---|---|
| `POST /api/admin/login` | `{ "password": "…" }` sets the session cookie |
| `POST /api/admin/logout` | Clears it |
| `POST /api/admin/uploads` | Multipart `file` (.xlsx/.csv). Returns validation result and, if valid, an `uploadId` |
| `POST /api/admin/uploads/{id}/commit` | JSON metadata (name, source, methodology, geographic level, confidence, collected date). Publishes the staged upload. 409 on a duplicate file |
| `GET /api/admin/datasets` | Upload history |
| `PATCH /api/admin/datasets/{id}` | `{ "action": "revoke" \| "restore" }` |

State-changing admin requests must come from the same origin.

## Example

```bash
curl "$BASE/api/states?indicator=electricity_access_pct&year=2025" | jq '.summary'
curl "$BASE/api/locate?lat=6.45&lng=3.4&radiusKm=80" | jq '.nearestStates[0]'
```
