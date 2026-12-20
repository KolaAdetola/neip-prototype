# Deployment: Neon + Vercel

Total time: about 15 minutes. You will handle three secrets; **never paste them into chat, commits or screenshots.**

## 1. Database (Neon)

1. Create a free project at neon.tech (any region near your users; Frankfurt or London are closest to Nigeria).
2. In the project, open **SQL Editor**, paste the entire contents of `db/setup.sql`, and run it. It enables PostGIS, creates the schema and loads the 37 states, 7 indicators, 259 observations and 60 demo projects. Run it once, on an empty database.
3. Open **Connect** and copy the **pooled** connection string (the host contains `-pooler`). Keep it for step 3.

## 2. Code

Push this folder to a new GitHub repository (the supplied `.gitignore` excludes `.env.local` and `node_modules`). Never commit `.env.local`.

## 3. Vercel

1. **Add New → Project**, import the repository. Framework preset: Next.js (auto-detected). Root directory: the folder containing `package.json`.
2. Before deploying, add **Environment Variables** (Production and Preview):

| Name | Value |
|---|---|
| `DATABASE_URL` | the pooled Neon string from step 1 |
| `ADMIN_PASSWORD` | the **setup password**: a long unique passphrase. It is used once, to create the first admin account, and refused after that |
| `SESSION_SECRET` | 64 random hex characters: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

3. Deploy.

## 4. Post-deploy checklist

- [ ] `/api/health` returns `"status":"ok"` and `"states":37`
- [ ] Home page shows the map **with tiles** and markers, the ranking chart, and the demo-data banner
- [ ] `/states/NG-24` shows Lagos with nearby states and distances in km
- [ ] `/projects`: click the map; a radius search returns results
- [ ] `/admin` (first visit): the "Create the first admin account" form appears; a wrong setup password is rejected; the right one creates your account and signs you in
- [ ] `/admin/users`: add an editor; in a private window the editor signs in, sees no **Users** tab, and can upload; disabling the editor signs them out at once
- [ ] Sign out; a wrong email/password is rejected; yours signs in
- [ ] Upload `public/templates/neip-sample-dataset.xlsx` (the link on the admin page). It is rejected as a duplicate (409), which proves the guard works
- [ ] Open the site on a phone

## Upgrading an existing deployment to per-user accounts

1. Apply the new migration to the database: `npm run db:migrate` with `DATABASE_URL` pointing at it (adds the `admin_users` table; nothing else changes).
2. Deploy the code. Until the first account exists, `/admin` shows the setup form; the old shared-password sign-in no longer works.
3. Create your account with the setup password (`ADMIN_PASSWORD`), then add colleagues under **Users**.

## Updating data later

Use the admin page: upload, review the validation report and the "will supersede N values" note, publish. If something is wrong, **Revoke** that dataset and the previous values return immediately.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `/api/health` fails | `DATABASE_URL` missing or not the pooled string; `setup.sql` not yet run |
| "extension postgis is not available" during setup | Use Neon (or another host with PostGIS), not a plain Postgres |
| Admin login loops | `SESSION_SECRET` missing or shorter than 32 characters; or the site is being opened over `http` (the cookie is `Secure` in production) |
| Grey map with no tiles | Network blocking tile.openstreetmap.org; markers still work |
