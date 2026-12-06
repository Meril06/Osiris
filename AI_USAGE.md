# AI usage disclosure

This project was built with AI assistance, as ETHGlobal Agentic Markets requires us to disclose. Every AI output was reviewed by a human before commit.

## Tools
| Tool | Model / version | Used for |
|---|---|---|
| Claude chat (claude.ai) | Claude Opus 5.5 | Planning, architecture review, repo documentation and setup files |
| Claude Code | TODO(me): model shown in the CLI | Contracts, Bloxchain SDK integration, agent logic, scripts, tests, debugging |
| free-pi (`free-pi-cli`) | TODO(me): version / model | Boilerplate, Foundry test scaffolding, dashboard UI, docs, refactors |

The agent's runtime LLM (the model the trading agent calls) is part of the product, not a development tool: TODO(me) provider/model.

## Policy
- No secrets (private keys, mnemonics, API keys, `.env`) are ever pasted into an AI session. free-pi may train on session data, so it never sees secrets.
- A human reviews every AI change before commit.
- After every task, the person or agent that did it adds a row below.

## Conventions
- Commit trailer: `AI-Assisted: claude-code`, `AI-Assisted: free-pi` or `AI-Assisted: claude-chat`. Hand-written commits have no trailer.
- Optional header in AI-generated source files: `// AI-generated with <tool>, reviewed by <name> on <date>`.

## File attribution
| Path | AI tool | Generated / assisted / reviewed | Human review done | Date |
|---|---|---|---|---|
| CLAUDE.md, AGENTS.md | Claude chat | Generated | TODO(me) | 2026-12-05 |
| docs/PLAN.md, docs/DECISIONS.md, docs/ADDRESSES.md | Claude chat | Generated | TODO(me) | 2026-12-05 |
| README.md, AI_USAGE.md, FEEDBACK.md, SUBMISSION.md, STATUS.md | Claude chat | Generated | TODO(me) | 2026-12-05 |
| docs/DEMO_SCRIPT.md, docs/SETUP.md, docs/ARCHITECTURE.md, docs/THREAT_MODEL.md, docs/ENS_RECORDS.md, docs/FIRST_COMMIT.md | Claude chat | Generated | TODO(me) | 2026-12-05 |
| CONTRIBUTING.md, SECURITY.md, LICENSE (standard MIT text) | Claude chat | Generated | TODO(me) | 2026-12-05 |
| .env.example, .gitignore, .gitattributes, .editorconfig, package.json, foundry.toml, evidence/LOG.md | Claude chat | Generated | TODO(me) | 2026-12-05 |
| package.json (deps + scripts), package-lock.json, tsconfig.json | claude-code | Generated | pending | 2026-12-05 |
| scripts/check-pool.ts | claude-code | Generated | pending | 2026-12-05 |
| docs/BLOXCHAIN_NOTES.md | claude-code | Generated | pending | 2026-12-05 |
| docs/DECISIONS.md (D16–D20, M0 findings), STATUS.md (M0 row) | claude-code | Assisted | pending | 2026-12-05 |
| docs/ADDRESSES.md (six Bloxchain rows → `createx-v1.1.0`), docs/DECISIONS.md (D19 marked approved) | free-pi | Assisted | pending | 2026-12-05 |
| FEEDBACK.md (Bloxchain section: 7 friction items) | free-pi | Assisted | pending | 2026-12-05 |
| scripts/read-vault.ts (read-only vault role check) | free-pi | Generated | pending | 2026-12-06 |
| scripts/simulate-guard-batch.ts (read-only guard/role batch gas simulation) | free-pi | Generated | pending | 2026-12-06 |
| scripts/spike.ts (M0 spike: guard/role/verify/allowed/blocked, dry-run by default, --send to submit) | free-pi | Generated | pending | 2026-12-06 |
| evidence/LOG.md (0.8 vault-01 role check), STATUS.md + docs/DECISIONS.md (broadcaster mismatch ruled out) | free-pi | Assisted | pending | 2026-12-06 |
| scripts/vault-events.ts, scripts/probe-batch.ts, scripts/trace-tx.ts (read-only diagnosis tools) | claude-code | Generated | pending | 2026-12-06 |
| scripts/spike.ts (role batch gas 15M; inner-status pre-send check via eth_simulateV1) | claude-code | Assisted | pending | 2026-12-06 |
| scripts/spike.ts (D3-A stages approve-guard / approve-role / approve; verify checks for approve), docs/DECISIONS.md (D3 approved), evidence/LOG.md + STATUS.md (M0 closed) | claude-code | Assisted | pending | 2026-12-06 |
| evidence/LOG.md (0.8 diagnosis + result), FEEDBACK.md (Bloxchain items 8–10), STATUS.md (0.8/0.9) | claude-code | Assisted | pending | 2026-12-06 |
| FEEDBACK.md (Bloxchain item 11 + M0 close row; Uniswap section + M0 row) | claude-code | Assisted | pending | 2026-12-06 |
| scripts/lib/vault.ts, scripts/setup-vault.ts (M1 shared helpers + idempotent vault config) | claude-code | Generated | pending | 2026-12-06 |
| scripts/read-vault.ts (extended to the M1 exit test; first version free-pi), package.json scripts, evidence/LOG.md + STATUS.md (M1) | claude-code | Assisted | pending | 2026-12-06 |
| scripts/lib/policy.ts, scripts/policy-check.ts (M1 1.6: D1-B/D2-B broadcaster policy + exit test) | claude-code | Generated | pending | 2026-12-06 |
| docs/DECISIONS.md (D1-B, D2-B, D18-A recorded), .env.example (POLICY_*), .gitignore (scripts/lib), STATUS.md (M1 done) | claude-code | Assisted | pending | 2026-12-06 |
| FEEDBACK.md (Bloxchain items 12–13 + M1 row) | claude-code | Assisted | pending | 2026-12-06 |
| agent/src/ens.ts, agent/src/ens-check.ts (M2 2.4: live ENS policy read, `ens:check`) | claude-code | Generated | pending | 2026-12-06 |
| docs/BLOXCHAIN_NOTES.md (ENS 2.5 section), docs/DECISIONS.md (M2 findings D10–D12), evidence/LOG.md + STATUS.md (M2), package.json | claude-code | Assisted | pending | 2026-12-06 |
| agent/src/env.ts, llm.ts, policy.ts, swap.ts, bloxchain.ts, agent.ts, broadcaster.ts (M3 agent + broadcaster) | claude-code | Generated | pending | 2026-12-06 |
| agent/src/ens-check.ts (filtered env), docs/DECISIONS.md (D14 status, D15 Gemini), .env.example, .gitignore (runtime/), package.json, evidence/LOG.md + STATUS.md (M2 pass, M3) | claude-code | Assisted | pending | 2026-12-06 |
| evidence/LOG.md + STATUS.md (M3 exit test: swap tx 0xbd7c…84db) | claude-code | Assisted | pending | 2026-12-06 |
| FEEDBACK.md (Bloxchain M3 row, Uniswap M3 row, ENS section + M2 row), docs/DECISIONS.md (D17-A, D20-A recorded) | claude-code | Assisted | pending | 2026-12-06 |
| agent/fixtures/poison.json, agent/src/attack.ts (M4a attack demo) | claude-code | Generated | pending | 2026-12-06 |
| agent/src/broadcaster.ts (D20-A guard-reject demo path), agent/src/env.ts (attack role), agent/src/bloxchain.ts (proposal kind), package.json, FEEDBACK.md (M4a row), evidence/LOG.md + STATUS.md (M4a) | claude-code | Assisted | pending | 2026-12-06 |
| scripts/retire.ts, agent/src/post-retire.ts (M5 retire + post-retire attempt) | claude-code | Generated | pending | 2026-12-06 |
| scripts/read-vault.ts (--retired), agent/src/broadcaster.ts (revoked-signer demo path), agent/src/env.ts (owner role), package.json, docs/DECISIONS.md (D7-B, D16-C), STATUS.md (M5) | claude-code | Assisted | pending | 2026-12-06 |
| scripts/retire.ts + scripts/lib/vault.ts (GrantNotRevocable fix: REMOVE_ROLE), post-retire/broadcaster/read-vault (deleted-role handling), DECISIONS/LOG/FEEDBACK (M5 finding) | claude-code | Assisted | pending | 2026-12-06 |
| docs/DECISIONS.md (M4b finding D21), STATUS.md (M5 deferred, M4b blocked on D21) | claude-code | Assisted | pending | 2026-12-06 |
| scripts/reschema-swap.ts (D21-A, owner-run) | claude-code | Generated | pending | 2026-12-06 |
| scripts/hold-review.ts, agent/src/incident.ts, agent/fixtures/news-untrusted.json (M4b 4.4-4.6) | claude-code | Generated | pending | 2026-12-06 |
| agent/src/broadcaster.ts (review-hold filing), agent.ts (--news taint), llm.ts, env.ts (incident role), bloxchain.ts, scripts/lib/vault.ts (existing-tx meta signing), package.json, LOG + STATUS (M4b), docs/incidents/2026-12-06-c87aa4.json | claude-code | Assisted | pending | 2026-12-06 |
| scripts/lib/vault.ts (hold selectors, SWAP_ACTIONS/SWAP_GRANTS), setup-vault.ts, read-vault.ts, retire.ts (D21-A), package.json, DECISIONS (D21-A approved), LOG + STATUS | claude-code | Assisted | pending | 2026-12-06 |
| agent/src/llm.ts + incident.ts (Gemini 503/429 retry), evidence/LOG.md + STATUS.md (M4b exit test) | claude-code | Assisted | pending | 2026-12-06 |
| scripts/new-keys.ts, scripts/respawn.ts, scripts/migrate.ts (M6 6.1/6.2) | claude-code | Generated | pending | 2026-12-06 |
| scripts/lib/vault.ts (key generations, broadcasterKeyFor/agentKeyFor), agent.ts + broadcaster.ts (key by vault role), env.ts, setup-vault/read-vault (--keyset 2), retire/reschema/hold-review/incident (reader, key per vault), package.json, .env.example, docs/ADDRESSES.md, LOG + STATUS (M6) | claude-code | Assisted | pending | 2026-12-06 |
| FEEDBACK.md (Bloxchain items 14–16, M4b + M6 rows, ENS M6 note) | claude-code | Assisted | pending | 2026-12-06 |
| dashboard/server/api.ts (M7 read-only live data API, no keys) | claude-code | Generated | pending | 2026-12-06 |
| dashboard/osirisdashboard (UI by teammate in AI Studio): live fetch in src/data.ts, Vite /api proxy, status types/badges, incident hash, 15 s refresh, esbuild ^0.28 | claude-code | Assisted | pending | 2026-12-06 |
| docs/DEMO_RUNBOOK.md, scripts/export-attempts.ts + evidence/attempts (stripped broadcaster results), api.ts reads them, broadcaster --latest-batch (attack:once/dry) | claude-code | Generated | pending | 2026-12-06 |
| Vercel deploy: vercel.json, dashboard/server/vercel.ts, api/dashboard.mjs (esbuild bundle), api.ts handle() export, env.ts (no .env on Vercel, check role only), docs/DEPLOY_VERCEL.md | claude-code | Generated | pending | 2026-12-06 |

## AI-generated assets
| Asset | Tool | Notes |
|---|---|---|
| Demo video script (docs/DEMO_SCRIPT.md) | Claude chat | Narration recorded by a human |
| Mermaid diagrams (README, docs) | Claude chat | |
| Dashboard copy | TODO(me) | |

## Written by hand
| Path / item | Notes |
|---|---|
| ENS registration and records (on-chain, via ENS app) | Done manually by the owner |
| Owner transactions (retire, respawn, migration approval) | Signed by the human owner |
| TODO(me) | |
