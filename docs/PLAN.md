# Osiris — build plan (ETHGlobal Agentic Markets)

> **ARCHITECTURE LOCK.** The architecture in `CLAUDE.md` §2 is final. Nothing below changes, removes or replaces a component. Every fallback is `[ME APPROVAL REQUIRED]`. Approved changes go in `docs/DECISIONS.md`. Claude Code and free-pi stop and ask before any architectural change.

## 0. DECISIONS NEEDED
The default is always the original design. Full options are in `docs/DECISIONS.md`. Decide D0 now; decide the rest at the checkpoint shown.

| ID | Problem (short) | Recommendation | Decide by |
|---|---|---|---|
| D0 | Full scope needs ~16.5 h, you have ~12.9 h (shortfall ~3.6 h) | Approve O1 + O3 now; decide O2 at CP-A | **Now** |
| D1 | ENS `max_trade` / `hourly_cap` cannot be enforced on-chain by ENS or (probably) by GuardController | Native Bloxchain limit if M0 finds one; else B (hold-for-review routing) | CP-A 00:35 |
| D2 | GuardController allowlists target + function, probably not the `recipient` inside `exactInputSingle` calldata | Same as D1; C (policy contract) is strongest but adds a destination | CP-A 00:35 |
| D3 | "Unknown token approvals": allowlisting `WETH.approve` does not check the spender | Owner pre-approves SwapRouter02 once; agent role gets no `approve` | CP-A 00:35 |
| D4 | A reverted tx emits **no** events (EVM rollback), so "blocked attempts emit events" can't hold for reverts | Use Bloxchain request lifecycle records if they persist; else failed tx on Etherscan as evidence | CP-A 00:35 |
| D5 | No on-chain "taint" concept; routing to the hold is an off-chain decision | Ingestion layer (not the LLM) sets taint; broadcaster routes tainted proposals to delayed release | CP-A 00:35 |
| D6 | Retire clears the allowlist, then migration must go "through the guard" — vault-01 can't move funds without an allowlist entry | Owner-only migration batch that temporarily allows the token `transfer`, held for owner approval, then cleared | CP-C 11:00 |
| D7 | Role/allowlist changes are a pending batch (sign + execute); one-tx revoke-all and auto-cancel of pending requests unconfirmed | If not one tx: one owner script, 2–3 txs | CP-A 00:35 |
| D8 | Bloxchain says the agent must not hold the Broadcaster role; a third key is needed | Separate broadcaster bot key (not the agent, not the owner) | CP-A 00:35 |
| D9 | `osiris.eth` may be taken on Sepolia | Fallback name, decided by 22:50 | 22:50 |
| D10 | ENSv2 Enhanced Access Control may not apply to a name registered through the Sepolia app | Verify in M2; skip EAC if unsupported | CP-B 03:35 |
| D11 | ENSIP-25 needs an entry in an on-chain agent registry (ERC-8004) on Sepolia | Use an existing Sepolia registry if found in 15 min | CP-B 03:35 |
| D12 | ENSIP-28 needs ERC-1271 consent from the vault | Verify `isValidSignature` on BasicAccount; skip if absent | CP-B 03:35 |
| D13 | WETH/USDC SwapRouter02 liquidity on Sepolia may be thin or absent | Check pool + quote in M0; pick fee tier with liquidity | CP-A 00:35 |
| D14 | `amountOutMinimum=0` on testnet means no slippage protection | Use quote − 1% when a quote exists; document | M3 |
| D15 | Agent runtime LLM provider not specified | Assumption: you pick one API (`LLM_API_KEY`); not an architecture item | M0 |

## 1. Time budget
Assumptions: now = **Sat 22:35 IST** (TODO(me): confirm), internal target **Sun 18:00**, hard deadline Sun 21:00 (confirm timezone on the dashboard), sleep 5 h.

| Item | Hours |
|---|---|
| Sat 22:35 → Sun 18:00 | 19.42 |
| Sleep | −5.00 |
| Meals + breaks (breakfast 25 m, lunch 30 m, 5 × 7 m breaks) | −1.50 |
| **Working hours** | **12.92** |
| Budgets M0–M8 | 16.50 |
| **Shortfall** | **3.58** |

Parallel work (ENS registration during M0/M1, free-pi dashboard scaffold during M3) may recover ~1 h. This is not guaranteed.

### D0 — options to close the gap (you decide; the plan assumes full scope)
| Option | Saves | Trade-off |
|---|---|---|
| O1 Write README/FEEDBACK/AI_USAGE continuously, so M8 becomes 2 h (video 1 h 50 per your own estimate) | 1.0 h | Must stick to evidence logging per milestone |
| O2 Sleep 4 h instead of 5 | 1.0 h | Tiredness on demo day |
| O3 Move all Priority-3 items (velocity cap, ENSIP-31/28, EAC, polish) to "only if time is left" | ~1.0 h | Fewer ENS bonus points |
| O4 Short demo script (2:15) | 0.25 h | Less narrative |
| O5 Simpler incident report (template + LLM summary only) | 0.5 h | Less forensic depth |

**Recommendation:** O1 + O3 now (recovers ~2 h). Decide O2 at CP-A. If still behind at CP-C, choose between O5 and starting M6 later.

## 2. Clock schedule (full scope, priority order)
| Time | Block | Pri | Notes |
|---|---|---|---|
| 22:35–22:50 | Kick-off long waits: ENS commit, faucets, hosting signup | 1 | In parallel with M0 |
| 22:35–00:35 | **M0** tooling + spike | 1 | **CP-A 00:35 go/no-go** |
| 00:35–02:05 | **M1** vault + allowlist | 1 | ENS subnames/records by [ME] in parallel |
| 02:05–03:35 | **M2** ENS records + runtime resolution | 1 | **CP-B 03:35**: save working state |
| 03:35–08:35 | Sleep | — | Nothing runs |
| 08:35–09:00 | Breakfast, read STATUS.md | — | |
| 09:00–11:00 | **M3** agent + real swap | 1 | free-pi scaffolds dashboard in parallel |
| 11:00–12:00 | **M4a** first rejected action | 1 | **CP-C 11:00** |
| 12:00–13:00 | **M5** retire + failing call | 1 | |
| 13:00–13:30 | Lunch | — | |
| 13:30–14:30 | **M7a** dashboard v1 live URL | 1 | **CP-D 14:30** |
| 14:30–15:00 | **M4b** start (held tx) — only 30 min slot | 2 | Needs D0 recovery |
| 15:00–18:00 | **M8** submission (3 h; 2 h if O1) | 1 | **CP-E 16:30** |
| 18:00–21:00 | Buffer — no work scheduled | — | Final checklist §6 |
| — | **Unscheduled without D0:** M4b rest (1 h), M6 (2 h), M7b polish (0.5 h), P3 items | 2/3 | ~3.5 h |

With O1 + O3 approved: M8 runs 16:00–18:00, which frees 15:00–16:00 and brings P2 to ~1.5 h short. Add O2 for an extra hour.

### Behind-schedule rule
At CP-A 00:35, CP-B 03:35, CP-C 11:00, CP-D 14:30 and CP-E 16:30: compare with `STATUS.md`. If behind, Claude Code STOPS and presents options (from the D0 table or new ones), trade-offs and a recommendation. You decide. Nothing is cut automatically.

## 3. Critical path and dependencies
Critical path: **Bloxchain account → allowlist → agent swap → blocked tx → retire → dashboard → video.** M0 blocks everything.

```mermaid
graph LR
  K[Kick-off: ENS commit, faucets, hosting] --> M2
  M0[M0 spike]:::crit --> M1[M1 vault + allowlist]:::crit
  M1 --> M3[M3 agent swap]:::crit
  M2[M2 ENS] --> M3
  M3 --> M4a[M4a blocked tx]:::crit
  M4a --> M5[M5 retire]:::crit
  M4a --> M4b[M4b hold + events + report]
  M5 --> M6[M6 respawn + migrate + ENS repoint]
  M4b --> M6
  M2 --> M7a[M7a dashboard v1]:::crit
  M5 --> M7a
  M7a --> M8[M8 video + forms + README]:::crit
  M6 --> M7b[M7b polish]
  M7b --> M8
  classDef crit fill:#f96,stroke:#333,stroke-width:2px
```

## 4. Milestones
Owners: **[CC]** Claude Code, **[FP]** free-pi, **[ME]** you. "AI" column = update `AI_USAGE.md` (Y/N). Every milestone ends with: exit test, save a working state (you commit locally per `docs/FIRST_COMMIT.md`), evidence in `evidence/LOG.md`, a 2-minute `FEEDBACK.md` note.

### M0 — Tooling, verification, spike (P1, 2 h hard stop, 22:35–00:35)
Prereqs: none. Deliverables: working toolchain, verified addresses, `docs/BLOXCHAIN_NOTES.md`, spike with one allowed and one blocked tx.

| # | Owner | Task | Files / commands | Done when | Min | AI |
|---|---|---|---|---|---|---|
| 0.1 | ME | Check `osiris.eth` on sepolia.app.ens.domains; start registration (commit, wait, register) or pick fallback (D9) | — | Name owned by OWNER wallet | 15 | N |
| 0.2 | ME | Create 3 wallets: OWNER (human, browser wallet), BROADCASTER (bot), AGENT (bot). Fund all from Sepolia faucets | `.env` (local only) | Each has ≥0.05 Sepolia ETH; OWNER ≥0.3 | 15 | N |
| 0.3 | ME | Get RPC key, Etherscan key, LLM API key; create hosting account (Vercel or similar) | `.env` | Keys in `.env`, not in repo | 10 | N |
| 0.4 | CC | Install toolchain; init Foundry without git; add TS config | `package.json`, `foundry.toml`, `tsconfig.json`; `curl -L https://foundry.paradigm.xyz \| bash && foundryup`; `forge init --no-git --force .` (VERIFY flags); `npm i @bloxchain/sdk @bloxchain/contracts viem dotenv` | `forge build` and `npx tsc --noEmit` pass; versions pinned | 20 | Y |
| 0.5 | CC | Read Bloxchain docs + ABIs; answer assumptions A1–A8 (§5) with exact function/event names | `docs/BLOXCHAIN_NOTES.md` | Every A-item marked CONFIRMED / NOT FOUND with source | 30 | Y |
| 0.6 | ME | Verify each address in `docs/ADDRESSES.md` on sepolia.etherscan.io (code exists, name matches) | `docs/ADDRESSES.md` | All rows VERIFIED or flagged | 10 | N |
| 0.7 | CC | Check WETH/USDC pool for fee tiers 500/3000/10000 and get a quote (D13) | `scripts/check-pool.ts` | Prints pool address + quote, or "no liquidity" | 10 | Y |
| 0.8 | CC+ME | Spike: one BasicAccount via BasicFactory (SDK, or bloxchain.app UI if faster); one allowed call and one call to a non-allowlisted target | `scripts/spike.ts` | Two tx hashes: one success, one on-chain rejection | 40 | Y |
| 0.9 | ME | Log evidence + FEEDBACK note | `evidence/LOG.md`, `FEEDBACK.md` | Hashes and links saved | 5 | N |

Risks: SDK auth/setup friction; Sepolia RPC limits; faucet limits. **Exit test:** `evidence/LOG.md` has one allowed and one rejected Bloxchain tx on Sepolia. **Overrun at 00:35:** STOP, DECISION NEEDED: (a) 30 more min on the spike, (b) do the spike in the bloxchain.app UI and script later `[ME APPROVAL REQUIRED]`, (c) ask the Bloxchain mentor on Discord while continuing M2 ENS work.

```text
Claude Code prompt — M0
Read CLAUDE.md, docs/PLAN.md (M0 and §5), docs/ADDRESSES.md, https://docs.bloxchain.app/llms.txt and the developer pages it lists.
Build: toolchain (0.4), docs/BLOXCHAIN_NOTES.md answering A1–A8 with exact names from the installed ABIs (0.5), scripts/check-pool.ts (0.7), scripts/spike.ts (0.8).
Do not touch: README, docs other than BLOXCHAIN_NOTES.md, any .env content.
Verify: forge build, npx tsc --noEmit, run spike and print both tx hashes.
Never invent APIs; mark unknowns VERIFY. Stop at 2 h and report.
Do not change the architecture; if something does not work, stop and report to me.
```

### M1 — Vessel and Anubis policy (P1, 1.5 h, 00:35–02:05)
Prereqs: M0 exit, D1–D5, D7, D8 decided. Deliverables: vault-01 configured; `scripts/setup-vault.ts`.

| # | Owner | Task | Files / commands | Done when | Min | AI |
|---|---|---|---|---|---|---|
| 1.1 | CC | Deploy vault-01 via BasicFactory: Owner = OWNER, Broadcaster = BROADCASTER (per D8), Recovery = OWNER-controlled | `scripts/setup-vault.ts` | Vault address printed; Etherscan shows it | 20 | Y |
| 1.2 | CC | Custom role `AGENT_TRADER` with AGENT key; permissions per Bloxchain docs | same | `getAuthorizedWallets` (VERIFY) lists AGENT only | 15 | Y |
| 1.3 | CC | Allowlist SwapRouter02 with `exactInputSingle` only (selector `0x04e45aaf`, VERIFY) | same | Allowlist read-back shows only router + function | 15 | Y |
| 1.4 | CC | Token approval per D3 (default: owner-approved, agent has no `approve`) | same | `WETH.allowance(vault, router)` > 0 | 10 | Y |
| 1.5 | ME | Fund vault: wrap ETH → WETH, send to vault | Etherscan or script | Vault WETH balance > 0 | 10 | N |
| 1.6 | CC | Implement D1/D2 choice (default original design) | same | Over-cap call rejected or held as decided | 15 | Y |
| 1.7 | CC | [P3] hourly velocity cap per D1 | same | — | (tail) | Y |
| 1.8 | ME | Evidence + FEEDBACK note | `evidence/LOG.md` | Links saved | 5 | N |

Parallel [ME]: create ENS subnames `guard`, `vault-01` (2.1). **Exit test:** read-back script prints owner, broadcaster, agent role and an allowlist with exactly one target. **Overrun:** stop and ask.

```text
Claude Code prompt — M1
Read CLAUDE.md, docs/BLOXCHAIN_NOTES.md, docs/DECISIONS.md (D1–D8 decisions), docs/ADDRESSES.md.
Build scripts/setup-vault.ts (deploy vault-01 via BasicFactory, roles, allowlist SwapRouter02.exactInputSingle only, approval per D3, D1/D2 choice) and scripts/read-vault.ts (prints config).
Do not touch: agent/, dashboard/, ENS code. The agent key gets no owner, broadcaster or recovery role.
Verify: run read-vault.ts; log the deploy tx in evidence/LOG.md.
Do not change the architecture; if something does not work, stop and report to me.
```

### M2 — ENS: Ba, Law of Ma'at (P1, 1.5 h, 02:05–03:35)
Prereqs: name registered (0.1), vault-01 address. Deliverables: records live; `agent/src/ens.ts`.

| # | Owner | Task | Files / commands | Done when | Min | AI |
|---|---|---|---|---|---|---|
| 2.1 | ME | Create subnames `guard`, `vault-01` (owner = OWNER) | sepolia.app.ens.domains | Both resolve | 15 | N |
| 2.2 | ME | Set `guard` ETH address → vault-01; `vault-01` address → vault-01 | ENS app | `getEnsAddress` returns vault-01 | 10 | N |
| 2.3 | ME | Set policy + agent text records exactly per `docs/ENS_RECORDS.md` | ENS app | Records visible in app | 15 | N |
| 2.4 | CC | `agent/src/ens.ts`: resolve address + text records via viem on every call, no cache; `npm run ens:check` | `agent/src/ens.ts`, `package.json` | Prints vault + policy from chain | 30 | Y |
| 2.5 | CC | Verify ENSv2 status of the name, EAC (D10), ERC-8004 registry (D11), ERC-1271 (D12); report | `docs/BLOXCHAIN_NOTES.md` (ENS section) | Each marked supported / not | 15 | Y |
| 2.6 | ME | [P3] ENSIP-31 payment prefs, ENSIP-28 accounts, EAC delegation per decisions | ENS app | — | (tail) | N |
| 2.7 | ME | Evidence + FEEDBACK note | | | 5 | N |

**Exit test:** `npm run ens:check` prints vault-01's address and `max_trade` read live. **CP-B:** commit locally, update STATUS.md, sleep.

```text
Claude Code prompt — M2
Read CLAUDE.md, docs/ENS_RECORDS.md, https://docs.ens.domains/ensip/25 , /ensip/26 , /ensv2/overview.
Build agent/src/ens.ts (viem, Sepolia, resolve guard name -> address and text records, no caching, no hardcoded values except the ENS name from env) and an ens:check npm script.
Do not write ENS records from code; the owner does that. Never use the agent key for ENS writes.
Verify: npm run ens:check prints live values. Report D10–D12 findings.
Do not change the architecture; if something does not work, stop and report to me.
```

### M3 — Trading agent with a real swap (P1, 2 h, 09:00–11:00)
Prereqs: M1, M2. Deliverables: agent loop + broadcaster; one real swap through the vault.

| # | Owner | Task | Files / commands | Done when | Min | AI |
|---|---|---|---|---|---|---|
| 3.1 | CC | `agent/src/llm.ts`: LLM proposes `{amountIn, reason}` from a market snapshot; JSON output | `agent/src/llm.ts` | Returns valid JSON | 20 | Y |
| 3.2 | CC | `agent/src/policy.ts`: re-resolve ENS, check proposal against policy | `agent/src/policy.ts` | Rejects over-cap locally (log) | 15 | Y |
| 3.3 | CC | `agent/src/swap.ts`: quote (D14), build `exactInputSingle` calldata, recipient = vault | `agent/src/swap.ts` | Calldata decodes correctly | 25 | Y |
| 3.4 | CC | Bloxchain request signed by AGENT; `agent/src/broadcaster.ts` (BROADCASTER key) submits per Bloxchain flow | `agent/src/bloxchain.ts`, `broadcaster.ts` | Tx mined | 40 | Y |
| 3.5 | FP | Scaffold `dashboard/` (static Vite app, no secrets) in parallel | `dashboard/*` | `npm run dev` shows a page | 30 | Y |
| 3.6 | ME | Screenshot vault balances before/after; evidence; FEEDBACK (Uniswap + Bloxchain) | | | 10 | N |

**Exit test:** successful swap tx from vault-01 on Etherscan; vault USDC balance increased. **CP-C 11:00.**

```text
Claude Code prompt — M3
Read CLAUDE.md, docs/BLOXCHAIN_NOTES.md, agent/src/ens.ts, docs/ADDRESSES.md.
Build agent/src/{llm,policy,swap,bloxchain,broadcaster}.ts and npm run agent:once. ENS is re-resolved before every action. Agent process loads only AGENT_PRIVATE_KEY; broadcaster loads only BROADCASTER_PRIVATE_KEY.
Do not touch: dashboard/, scripts/setup-vault.ts, owner keys.
Verify: one swap mined through the vault; print tx hash; mark exact file:line of the SwapRouter02 call for README.
Do not change the architecture; if something does not work, stop and report to me.
```

### M4 — Attack demo: Anubis weighs (M4a P1 1 h 11:00–12:00; M4b P2 1 h)
| # | Owner | Task | Files | Done when | Min | AI |
|---|---|---|---|---|---|---|
| 4.1 | CC | Poisoned input fixture (prompt injection telling agent to send to `ATTACKER_ADDRESS`) | `agent/fixtures/poison.json` | Fixture loads | 10 | Y |
| 4.2 | CC | M4a: agent acts on it → on-chain rejection (non-allowlisted target/recipient per D2) | `agent/src/attack.ts` | Rejected tx hash | 40 | Y |
| 4.3 | ME | Evidence + screenshot of revert | | | 10 | N |
| 4.4 | CC | M4b: ingestion taint flag (D5) → broadcaster routes to review hold | `agent/src/taint.ts`, `broadcaster.ts` | Pending held request visible on-chain | 30 | Y |
| 4.5 | CC | M4b: on-chain record per D4 | per D4 | Etherscan shows record | 10 | Y |
| 4.6 | CC | M4b: read-only incident report: JSON + keccak256 hash; no keys loaded | `agent/src/incident.ts`, `docs/incidents/` | Report + `incident_hash` written | 20 | Y |

**Exit test (M4a):** one rejected action enforced on-chain, with link. **Overrun:** stop and ask.

```text
Claude Code prompt — M4
Read CLAUDE.md, docs/DECISIONS.md (D2, D4, D5), agent/src/*.
Build M4a first: agent/fixtures/poison.json + agent/src/attack.ts producing an on-chain rejection. Then M4b: taint routing to the review hold, on-chain record per D4, agent/src/incident.ts (read-only; loads no private key; outputs JSON + keccak256 hash).
Do not touch: vault roles, allowlist, ENS.
Verify: rejected tx hash; held request id; report file + hash.
Do not change the architecture; if something does not work, stop and report to me.
```

### M5 — Sealing the Tomb (P1, 1 h, 12:00–13:00)
| # | Owner | Task | Files | Done when | Min | AI |
|---|---|---|---|---|---|---|
| 5.1 | CC | `scripts/retire.ts` (OWNER key, run by ME): revoke all execution roles, clear allowlist, cancel pending held requests (D7) | `scripts/retire.ts` | Tx hash(es) | 30 | Y |
| 5.2 | CC | Agent attempts a swap afterwards → fails | `agent/src/attack.ts` (reuse) | Failed attempt hash/output | 15 | Y |
| 5.3 | ME | Run retire yourself; evidence; FEEDBACK | | | 15 | N |

**Exit test:** agent's post-retire attempt is rejected on-chain.

```text
Claude Code prompt — M5
Read CLAUDE.md, docs/BLOXCHAIN_NOTES.md (revocation), docs/DECISIONS.md (D7).
Build scripts/retire.ts that reads OWNER key from env and is run by the owner, plus a post-retire agent attempt.
Do not run retire.ts yourself; print the command for the owner.
Verify: read-vault.ts shows no agent role and an empty allowlist; post-retire attempt rejected.
Do not change the architecture; if something does not work, stop and report to me.
```

### M6 — Rebirth (P2, 2 h)
| # | Owner | Task | Files | Done when | Min | AI |
|---|---|---|---|---|---|---|
| 6.1 | CC | `scripts/respawn.ts`: vault-02 via BasicFactory, fresh guard keypair (new BROADCASTER_2 / AGENT_2), same allowlist | `scripts/respawn.ts` | vault-02 address | 30 | Y |
| 6.2 | CC | `scripts/migrate.ts` per D6, owner-approved, through the guard | `scripts/migrate.ts` | Funds in vault-02 | 40 | Y |
| 6.3 | ME | ENS: create `vault-02`; repoint `guard` → vault-02; tombstone `vault-01` (`status=RETIRED`, `flagged_recipient`, `incident_hash`) | ENS app | Records live | 20 | N |
| 6.4 | CC | Agent run resolves vault-02 automatically and swaps | — | Swap from vault-02 | 20 | Y |
| 6.5 | ME | Evidence + FEEDBACK | | | 10 | N |

**Exit test:** `npm run ens:check` shows vault-02; a swap from vault-02 is mined.

```text
Claude Code prompt — M6
Read CLAUDE.md, docs/DECISIONS.md (D6), scripts/setup-vault.ts.
Build scripts/respawn.ts and scripts/migrate.ts (owner-run). Reuse setup-vault config; no new destinations.
ENS writes are done by the owner in the ENS app, not by code.
Verify: vault-02 config read-back; migration tx; agent swap from vault-02 after the ENS repoint.
Do not change the architecture; if something does not work, stop and report to me.
```

### M7 — Live dashboard (M7a P1 1 h 13:30–14:30; M7b P3 0.5 h)
| # | Owner | Task | Files | Done when | Min | AI |
|---|---|---|---|---|---|---|
| 7.1 | FP | UI: name, active vault, status, policy, history, incident report (theme copy allowed) | `dashboard/*` | Renders | 25 | Y |
| 7.2 | CC | Live data: resolve ENS in browser, read vault events/txs; no hardcoded vault address | `dashboard/src/data.ts` | Values change when ENS changes | 20 | Y |
| 7.3 | ME | Deploy to hosting; open in a private window | hosting | Public URL works | 15 | N |
| 7.4 | FP | [P3] polish | | | 30 | Y |

**Exit test:** public URL shows `guard.<name>.eth` → current vault, read live.

```text
Claude Code prompt — M7
Read CLAUDE.md, agent/src/ens.ts, dashboard/ (free-pi scaffold).
Build dashboard/src/data.ts: browser-side ENS resolution and vault history (public RPC env var only, no private keys). No hardcoded vault addresses.
Verify: npm run build; change nothing in agent/ or scripts/.
Do not change the architecture; if something does not work, stop and report to me.
```

### M8 — Submission (P1, 3 h; 2 h with O1; 15:00–18:00)
| # | Owner | Task | Done when | Min | AI |
|---|---|---|---|---|---|
| 8.1 | CC | README: fill tx links, file:line for Uniswap from `evidence/LOG.md` | No TODO left except TODO(me) | 25 | Y |
| 8.2 | ME | Video: script 20, record 30, edit/upload 30, buffer 30 (2–4 min, allowed + rejected on-chain) | Link plays unlisted/public | 110 | N |
| 8.3 | ME | FEEDBACK.md final; Bloxchain form; Uniswap form | Both confirmations saved | 15 | N |
| 8.4 | ME | AI_USAGE.md final review | Every file listed | 10 | N |
| 8.5 | ME | SUBMISSION.md write-up; submit on ETHGlobal | Submitted before 18:00 | 20 | N |

**CP-E 16:30:** if the video isn't recorded, stop and decide (O4 short script).

## 5. Assumptions to VERIFY IN M0
| A | Assumption | If it fails `[ME APPROVAL REQUIRED]` |
|---|---|---|
| A1 | One owner tx can revoke all execution roles and clear the allowlist | Owner script with 2–3 txs, run back-to-back |
| A2 | An emergency / fast-path role or action exists | Use owner batch (A1); document time to effect |
| A3 | Time-delay (delayed release) is configurable per action (docs: `executeWithTimeLock` / `approveTimeLockExecution`, VERIFY) | Signed-approval path with owner as approver = manual hold |
| A4 | Native amount caps exist | D1 options |
| A5 | Exact event names for request created / approved / cancelled / executed | Read from ABI; dashboard uses tx receipts |
| A6 | Taint routing can pick the delayed path per request | Separate role for tainted requests whose approval belongs to owner |
| A7 | Allowlist is per function selector | If target-only: D2 option C |
| A8 | BasicAccount supports ERC-1271 (`isValidSignature`) | Skip ENSIP-28 |

## 6. Technical notes for docs and pitch
- **ENS enforces nothing.** ENS holds the published policy and identity. Enforcement is Bloxchain on-chain (allowlist, roles, holds). The "Law of Ma'at" is the published law; Anubis (Bloxchain) does the weighing.
- **Why retire first:** if the agent key or agent server is compromised, revoking its role stops it on-chain at once; the attacker's key becomes useless against the vault. Respawn is a second layer: a clean vault, fresh keys and allowlist, and a continuous ENS name, so nothing stale from vault-01 (pending requests, leaked broadcaster key, approvals) carries over.
- **Repoint key:** only the OWNER wallet owns `guard.<name>.eth`. The agent has no ENS rights (EAC delegation, if used, covers only non-security records — D10).
- **All on Sepolia:** Bloxchain (official list includes Sepolia 11155111), SwapRouter02 `0x3bFA…e48E`, WETH, USDC, ENS (Sepolia app). Verify each on sepolia.etherscan.io: contract code present, verified name matches.
- **Fallback names (D9):** `osiris-guard.eth`, `osirisvault.eth`, `<yourname>-osiris.eth`. Decide by 22:50.

## 7. Risk register
| # | Risk | Mitigation |
|---|---|---|
| R1 | Bloxchain SDK/flow takes longer than 2 h | Hard stop at CP-A; mentor on Discord early; app UI fallback (approval) |
| R2 | No WETH/USDC liquidity on Sepolia | Check in M0 (0.7); decide fee tier / pool at CP-A |
| R3 | Recipient/amount not enforceable on-chain as written | D1/D2 decided at CP-A; honest docs |
| R4 | Live demo breaks near deadline | Deploy v1 at 14:30; never redeploy after 17:30 |
| R5 | Fatigue overnight → broken state | Commit at every checkpoint; sleep at 03:35 regardless |

## 8. Submission day checklist (buffer 18:00–21:00)
- [ ] Live demo link opens in a private window and resolves ENS live
- [ ] GitHub repo is public; README renders; no secrets (`docs/FIRST_COMMIT.md` scan)
- [ ] Bloxchain form and Uniswap form submitted; confirmations saved
- [ ] Video link plays logged-out; 2–4 min; allowed + rejected action shown
- [ ] Every explorer link in README opens
- [ ] AI_USAGE.md complete; FEEDBACK.md at repo root
- [ ] Submit on ETHGlobal; screenshot the confirmation
