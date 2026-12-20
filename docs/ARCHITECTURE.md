# Architecture

```
Browser ── Next.js (Vercel) ── pg pool ── Neon PostgreSQL + PostGIS
              │
              ├─ Server components: pages query the database directly (no client-side fetch waterfall)
              ├─ Route handlers: /api/* public JSON, /api/admin/* behind a signed cookie
              └─ Client components: Leaflet map, Recharts, filters, upload wizard
```

One codebase, one language (TypeScript), one deployment. A separate Python service would add a second runtime, a second host and a network hop without adding capability here: spatial work happens in PostGIS regardless of the backend language.

## Data model (`db/migrations/001_init.sql`)

Indicators are stored **long-format** (one row per state × indicator × year) so a new indicator is a row in `indicators`, not a schema change.

| Table | Purpose |
|---|---|
| `indicators` | Catalogue: code, label, unit, kind (percent/count/currency), higher-is-better flag |
| `states` | 36 states + FCT with `geom geometry(Point, 4326)` reference points and a GiST index |
| `datasets` | One row per upload: source, methodology, geographic level, confidence, collection date, file SHA-256, status `active`/`revoked` |
| `observations` | state × indicator × year × value, with the row's `data_status` provenance label and its dataset |
| `projects` | Demo project records with Point geometry, status, type, capacity, beneficiaries |
| `upload_staging` | Validated uploads awaiting admin confirmation (JSONB, expire after 1 hour) |
| `admin_users` | Accounts: email (unique, case-insensitive), name, role `admin`/`editor`, scrypt password hash, `session_version`, last sign-in, disabled flag |
| `audit_log` | Who did what, by account email: publish, revoke, restore, account changes (never passwords) |

Views `current_observations` and `current_projects` use `DISTINCT ON` to expose the **newest active dataset's value** for each key. This makes uploads non-destructive: publishing a correction supersedes older values, and revoking it restores them. Nothing is ever overwritten.

PostGIS is used for real work: `ST_Distance(a::geography, b::geography)` for true ellipsoidal distances, `ST_DWithin` for radius search, `ST_SRID`/`ST_IsValid` checks in tests.

## Upload pipeline

```
file ─▶ parse ─▶ validate ─▶ stage ─▶ admin reviews ─▶ commit (re-validate, one transaction)
```

1. **Parse** (`src/lib/parse.ts`): `.xlsx` or `.csv`, max 5 MB, file type sniffed from magic bytes (not the extension), file name sanitised, sheet/CSV kind auto-detected.
2. **Validate** (`src/lib/validation.ts`, pure functions): required columns; percentages 0–100; counts whole and ≥ 0; latitude −90..90, longitude −180..180; year range; mandatory provenance label; duplicate state/year and project IDs; state name must match the stored name for that code; warnings for coordinates far from the stored point or outside Nigeria, and unknown project status/type. Errors block publishing; warnings do not. Row-level messages tell the admin the sheet, row and column.
3. **Stage**: only fully valid files are stored (JSONB) and shown for review, including how many existing values the upload would supersede.
4. **Commit**: validation is run again inside a transaction, so a stale or tampered staging row cannot publish bad data. Duplicate file hashes are refused with HTTP 409.

The sponsor workbook is loaded by `npm run db:seed` through this identical code path.

## Admin security

Per-user accounts with two roles: **editors** upload, publish, revoke and restore datasets; **admins** can also manage accounts. Every action in the audit log carries the account's email.

- **Passwords**: scrypt from `node:crypto` (OWASP parameters N=2^17, r=8, p=1, parameters stored with each hash so they can be raised later), 12–200 characters, never logged. Unknown emails are checked against a dummy hash so a failed sign-in takes the same time either way.
- **Sessions**: HS256 JWT in an `httpOnly`, `SameSite=Strict`, `Secure` (production) cookie valid 8 hours, carrying only the account id and its `session_version`. Each request re-reads the account, so disabling it, changing its role or resetting its password (all of which bump the version) ends its sessions immediately, not after 8 hours.
- **Guards**: nobody changes their own role or access (that needs another admin), and the last active admin can't be demoted or disabled, both checked inside a transaction under a table lock.
- **First admin**: while `admin_users` is empty, `/admin` offers a one-time setup form authorised by `ADMIN_PASSWORD`. Once an account exists that password is refused, so no shared credential remains.
- Also: in-memory login throttling per IP and per email, same-origin check on every state-changing request, parameterised SQL throughout, CSV export neutralises spreadsheet formula injection, security headers set in `next.config.ts`.

Not included (deliberately, for a prototype): SSO, multi-factor sign-in, self-service password reset by email (an admin resets it instead).

## Visual design

Calm green on off-white, serif display headings, with only a thin green-white-green rule as a nod to the flag. The sequential ramp (light to dark green) was checked for contrast and colour-blind separation; project status uses colour **plus** a distinct marker shape (circle, triangle, square, diamond) so colour is never the only signal. Every chart has an exact-values table view.
