# First commit checklist (run these yourself; AI tools must not)

## 1. Pre-push secret scan
```bash
ls -a | grep -E '^\.env$' && git check-ignore .env      # .env must be ignored
grep -rInE '(PRIVATE_KEY|mnemonic|sk-[A-Za-z0-9]{20,}|0x[a-fA-F0-9]{64})' \
  --exclude-dir=node_modules --exclude-dir=lib --exclude=.env --exclude=.env.example .
# Optional, stronger:
gitleaks detect --source . --no-banner
```
Expected: no real keys. Env var names like `AGENT_PRIVATE_KEY` in docs are fine, and a 64-hex match may be a tx hash; check each one.

## 2. Create the repo
1. On github.com: New repository → `osiris` → Public → no README/license (they exist locally).
2. Locally:
```bash
git init -b main
git add .
git status                      # confirm .env, node_modules, out/, broadcast/ are NOT listed
git commit -m "docs: initial plan, architecture lock and repo setup" -m "AI-Assisted: claude-chat"
git remote add origin https://github.com/<your-user>/osiris.git
git push -u origin main
git tag -a v0-plan -m "Plan and docs before build"   # optional
git push origin v0-plan                               # optional
```

## 3. Verify after pushing
- Repo is public and README renders (Mermaid diagrams show).
- `.env` is not on GitHub; `LICENSE` is detected as MIT.

## At every checkpoint (save a working state)
```bash
git add -A && git status
git commit -m "M<n>: <exit test passed>" -m "AI-Assisted: claude-code"
git push
```
