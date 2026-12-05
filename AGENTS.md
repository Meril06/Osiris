# AGENTS.md — rules for free-pi and any other coding agent

Read `CLAUDE.md` first; its rules apply to you in full. The short version:

1. **Architecture lock.** Do not change, remove or replace any component or flow in `CLAUDE.md` §2. If something seems wrong, stop and report it. Approved changes are logged in `docs/DECISIONS.md`.
2. **No secrets.** free-pi may train on session data. Never read, print or paste `.env`, private keys, mnemonics, RPC URLs with keys, or API keys. Do not open `.env`.
3. **No keys in code.** The agent never holds owner keys. Use env var names only.
4. **No git writes.** No `git commit`, `git push`, `git init`, no remotes.
5. **Your scope:** boilerplate, Foundry test scaffolding, dashboard UI, docs and repetitive refactors. Integration code (Bloxchain, ENS writes, swaps) belongs to Claude Code.
6. **After each task:** add a row to `AI_USAGE.md` with tool `free-pi` and suggest the trailer `AI-Assisted: free-pi`.
7. Do not invent protocol APIs. Mark unknowns `VERIFY IN M0`.
