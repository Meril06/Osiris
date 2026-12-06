# Deploy the Osiris dashboard to Vercel

Do this **last**, after the demo recording and after the evidence from the recording is committed and pushed (`docs/DEMO_RUNBOOK.md` Part C). About 10 minutes.

## What gets deployed
| Part | Where it comes from | Runs on Vercel as |
|---|---|---|
| Dashboard UI (React) | `dashboard/osirisdashboard` | static site (built by Vercel) |
| Read-only data API | `api/dashboard.mjs` (a self-contained bundle of `dashboard/server/api.ts`, already in the repo) | serverless function at `/api/dashboard` |
| Past attempts, incident reports, tx links | `evidence/`, `docs/incidents/` (committed) | files bundled into the function |

The API is **read-only**: no wallet, no signing, no writes. It needs **one** secret, the Sepolia RPC URL. It **refuses to start if any private key is in its environment**, so a key added to Vercel by mistake breaks the deploy rather than leaking.

## Steps

### 1. Make sure GitHub has everything
On the laptop that recorded the demo:
```
npm run evidence:attempts
git add evidence docs/incidents
git commit -m "evidence: demo recording attempts and incident report"
git pull --no-rebase
git push
```
(Sridharan can run this commit if he prefers.)

### 2. Import the repo in Vercel
1. Go to https://vercel.com, log in with GitHub.
2. **Add New… → Project**. Pick the `Osiris` repo (if it is not listed: **Adjust GitHub App Permissions** and give Vercel access to it).
3. On the configure screen:
   - **Root Directory**: leave it as the repo root (`./`). Do **not** pick `dashboard/osirisdashboard`.
   - **Framework Preset**: `Other`.
   - **Build and Output Settings**: leave them alone. `vercel.json` in the repo sets the install command, build command, output folder and the function.

### 3. Add the environment variable (same screen, "Environment Variables")
| Name | Value |
|---|---|
| `SEPOLIA_RPC_URL` | the Sepolia RPC URL from `.env` (type it in Vercel's form only) |

Optional, only if different from the defaults: `ENS_GUARD_NAME`, `ENS_PARENT_NAME`.

**Never add** `OWNER_PRIVATE_KEY`, `BROADCASTER_*`, `AGENT_*`, `LLM_API_KEY`, or any `VITE_*` variable. The site needs none of them. (`VITE_*` values would be baked into the public JavaScript.)

### 4. Deploy
Click **Deploy**. Wait for "Congratulations". Open the production URL (`https://<project>.vercel.app`).

### 5. Check it
1. Open `https://<project>.vercel.app/api/dashboard?guard=guard.osiris.eth`. You should get JSON with `"activeVaultEns"` (`vault-02.osiris.eth` after the demo). The first call takes about 7–10 s.
2. Open `https://<project>.vercel.app/?view=dashboard`. Balances, policies, the chronicle with Etherscan links, and the incident report should appear.
3. Open the same URL in a **private window** to confirm it is public (PLAN task 7.3).

Put the URL in the README and the submission form.

## If something goes wrong
| Symptom | Fix |
|---|---|
| Page says "Osiris API unreachable" or `/api/dashboard` is 404 | Root Directory must be the repo root, not `dashboard/osirisdashboard`. Project → Settings → General → Root Directory → empty, then Redeploy |
| `/api/dashboard` returns `chain read failed` | `SEPOLIA_RPC_URL` missing or wrong: Settings → Environment Variables, fix, then Deployments → ⋯ → Redeploy |
| Function log says `… is set in the environment … refusing to run` | A private key was added to Vercel. Delete that variable, redeploy |
| Function timeout | Settings → Functions: max duration 60 s is set in `vercel.json`; just reload once (the first call is the slowest) |
| Preview URL asks for a Vercel login | Normal for preview deployments. Use the **production** URL |

## Updating later
- New evidence (txs, attempts, incident): commit and push, Vercel redeploys by itself.
- If `dashboard/server/api.ts` or the libraries it uses change: run `npm run build:vercel-api` and commit `api/dashboard.mjs` too, otherwise Vercel keeps the old API code.
