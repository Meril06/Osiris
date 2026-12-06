<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/fa20b8b3-12a9-4b05-9f2c-782c69c27c6d

## Run Locally

**Prerequisites:**  Node.js


Live Osiris data (M7). The UI holds no keys and no RPC URL; it reads the read-only API through the Vite proxy.

1. Repo root: `npm run dashboard:api` (read-only, uses `.env` RPC/ENS settings, port 8787)
2. This folder, once: `npm install`
3. This folder: `npm run dev` (or `npm run dashboard:ui` from the repo root), then open http://localhost:3000/?view=dashboard
4. No `GEMINI_API_KEY` is needed; all data is live from the backend.
