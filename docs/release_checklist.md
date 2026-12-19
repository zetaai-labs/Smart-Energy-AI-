# Release checklist: v1.0 (22 Dec 2026)

Owner: Kuheli (backend + tag) with Shivanshu (frontend). Only Kuheli or Shivanshu merge `develop` → `main`.

## 10:00 AM: production release

1. **Freeze `develop`.** Tell the team in chat: no more merges until the release is done.
2. **Check `develop` is green:** GitHub → Actions shows the latest CI run passing (backend tests + frontend build).
3. **Run the checks locally** on an up-to-date `develop`:

   ```bash
   git checkout develop && git pull
   cd backend && python -m pytest -q          # all tests pass
   cd ../frontend && npm ci && npm run lint && npm run build
   cd .. && docker compose up --build         # http://localhost:8080 works, then Ctrl+C
   ```

4. **Merge to `main`:** open a PR `develop` → `main`, get one approval, merge. Render redeploys the backend from `main`; Shivanshu promotes the Vercel deployment to production.
5. **Wait for the deploys:** Render → Events shows "Deploy live"; Vercel shows the production deployment ready.

## Final checks (plan's final checklist)

- [ ] Production frontend and backend URLs open; `https://<backend>/health` → `"status":"ok"`, `"database":"connected"`, `"environment":"production"`.
- [ ] Signed in on the dashboard, the Copilot answers a question without "AI model unavailable".
- [ ] Live data moving on the Command Center for at least 30 minutes before the demo.
- [ ] All 6 faults tested once in production (leak, blockage, overheating, bearing wear, stuck sensor, energy spike), then **Reset all to normal**.
- [ ] Email alert received: Alerts Center → **Send test email** (manager), then one Demo Mode leak.
- [ ] Copilot answers the 5 demo questions correctly. Then save them on the server: Render → Shell → `python -m copilot.demo_cache --warm`, and check with `--show`.
- [ ] Report download works on Analytics & Reports.
- [ ] Backup video ready (Shivanshu) and local `docker compose up` running on a second laptop.
- [ ] Every member knows their part and timing (`docs/demo_script.md`).

## Tag v1.0

After the final checks pass on production:

```bash
git checkout main && git pull
git tag -a v1.0 -m "PetroSense AI v1.0: production release for the client demo (22 Dec 2026)"
git push origin v1.0
```

Then GitHub → Releases → **Draft a new release** → choose tag `v1.0` → title "PetroSense AI v1.0" → list the main features and the production URLs → Publish.

## If the release goes wrong

| Problem | Action |
|---|---|
| Backend deploy fails or `/health` is not OK | Render → Events → **Rollback** to the last good deploy. Fix on a `fix/` branch, PR to `develop`, then `main` again. |
| Frontend broken | Vercel → Deployments → promote the previous production deployment. |
| Database problem | Check the Neon console (Neon keeps point-in-time history for restores). |
| Not fixable before the demo | Run the demo from the local `docker compose up` backup. |
