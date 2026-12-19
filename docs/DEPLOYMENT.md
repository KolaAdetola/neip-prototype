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
| `ADMIN_PASSWORD` | a long unique password (a passphrase of 4+ random words works) |
| `SESSION_SECRET` | 64 random hex characters: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

3. Deploy.

## 4. Post-deploy checklist

- [ ] `/api/health` returns `"status":"ok"` and `"states":37`
- [ ] Home page shows the map **with tiles** and markers, the ranking chart, and the demo-data banner
- [ ] `/states/NG-24` shows Lagos with nearby states and distances in km
- [ ] `/projects`: click the map; a radius search returns results
- [ ] `/admin`: wrong password is rejected; the right one signs in
- [ ] Upload `public/templates/neip-sample-dataset.xlsx` (the link on the admin page). It is rejected as a duplicate (409), which proves the guard works
- [ ] Open the site on a phone

## Updating data later

Use the admin page: upload, review the validation report and the "will supersede N values" note, publish. If something is wrong, **Revoke** that dataset and the previous values return immediately.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `/api/health` fails | `DATABASE_URL` missing or not the pooled string; `setup.sql` not yet run |
| "extension postgis is not available" during setup | Use Neon (or another host with PostGIS), not a plain Postgres |
| Admin login loops | `SESSION_SECRET` missing or shorter than 32 characters; or the site is being opened over `http` (the cookie is `Secure` in production) |
| Grey map with no tiles | Network blocking tile.openstreetmap.org; markers still work |
