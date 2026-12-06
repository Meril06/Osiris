# STATUS

Last updated: 2026-12-06 by claude-code (M7 dashboard connected to live Sepolia data)
Current milestone: M8 submission next; M7 dashboard live; M5 + M6 built (run at the demo recording) (M0–M4b done)
Internal target: Sun 6 Dec 18:00 IST · Hard deadline: Sun 21:00 (confirm timezone)

| M | Pri | Window | Status | Exit test passed | Evidence |
|---|---|---|---|---|---|
| Kick-off (ENS commit, faucets, hosting) | 1 | 22:35–22:50 | done (0.1 ENS registered, 0.2 wallets funded, 0.3 RPC and hosting configured) | yes | ENS on app.ens.domains (Sepolia); keys in `.env` (git-ignored) |
| M0 tooling + spike | 1 | 22:35–00:35 | **done**: 0.1–0.9 done (Foundry deferred) | yes | `evidence/LOG.md` (0.7, 0.8); allowed swap [0x3f8b…6156](https://sepolia.etherscan.io/tx/0x3f8bbbc7b580b0b096ef9740f53fa4b1967614973ca4c5a6919efdb2218b6156); blocked [0xb22e…4d48](https://sepolia.etherscan.io/tx/0xb22e4f9ffa8662306153e3266b607988b4037dc708a5fadadaf994cf6c554d48) |
| M1 vault + allowlist | 1 | 00:35–02:05 | **done** except 1.7 (P3, deferred) and 1.8 (owner FEEDBACK note): 1.1–1.5 on-chain via the spike (D18-A); `scripts/setup-vault.ts` + `scripts/read-vault.ts`; 1.6 D1-B/D2-B broadcaster policy (`scripts/lib/policy.ts`, `scripts/policy-check.ts`) | yes: read-back 13/13 PASS; policy 6/6 PASS (over-cap → HOLD, bad recipient/fee → REJECT, wrong target → guard reverts) | `evidence/LOG.md` (M1 section); no new txs |
| M2 ENS | 1 | 02:05–03:35 | **done** except 2.6 (P3) and 2.7 (owner FEEDBACK note): owner set the records (2.1–2.3); 2.4 `agent/src/ens.ts` + `ens:check`; 2.5 findings (D10 supported, D11 registry found, D12 not supported; D10/D11 decisions open) | yes: `ens:check` PASS, no mismatch warnings | `evidence/LOG.md` (M2); ENS tx hashes TODO(me) |
| M3 agent swap | 1 | 09:00–11:00 | **done** except 3.5 (dashboard scaffold, free-pi) and 3.6 (owner screenshots + FEEDBACK): 3.1–3.4 built; Gemini (`gemini-4-hydrogen`) decided, AGENT signed, broadcaster ALLOW, swap mined | yes: vault txId 10 COMPLETED, vault USDC 4.668596 → 9.337192 | [0xbd7c…84db](https://sepolia.etherscan.io/tx/0xbd7c5d46f74b7b41c365b090e451178dacc3b4f7d8f9d50a7a97153468f684db); `evidence/LOG.md` (M3) |
| M4a blocked tx | 1 | 11:00–12:00 | **done** except 4.3 (owner screenshot): 4.1 `agent/fixtures/poison.json`, 4.2 `agent/src/attack.ts` + broadcaster demo path (D20-A) | yes: hijacked `USDC.transfer(attacker)` reverted on-chain `NoPermission`; attacker-recipient swap rejected off-chain (D2-B); funds unchanged | [0x1b8a…c242](https://sepolia.etherscan.io/tx/0x1b8afe52bbfbc1b95bf3884ae28e24d113f90a3bff0c385ca76317bc4a58c242); `evidence/LOG.md` (M4a) |
| M5 retire | 1 | 12:00–13:00 | **built; runs during the demo recording** (owner decision 2026-12-06: retire live on camera, in demo order). D7-B + D16-C recorded; 5.1 `scripts/retire.ts` (owner-run, 2 txs, roles first; GrantNotRevocable fixed with `REMOVE_ROLE`); 5.2 `agent/src/post-retire.ts` + `npm run retire:attempt`; `read-vault.ts --retired`. Full retire simulated from the vault: tx 1 and tx 2 succeed. vault-01 stays active until then | not yet (runs at the recording) | `evidence/LOG.md` (M5 finding) |
| M7a dashboard v1 | 1 | 13:30–14:30 | **done**: teammate UI (`dashboard/osirisdashboard`) + read-only API `dashboard/server/api.ts` (no keys; ENS → vault, balances, policies, chronicle from `getTransactionHistory`, broadcaster results, incident reports); 15 s refresh; `?mock=1` offline | yes: API live for `guard.osiris.eth` → vault-01, 16 vault records + guard block + broadcaster reject + 1 incident; UI build PASS | `evidence/LOG.md` (M7) |
| M4b hold + events + report | 2 | per D0 | **done**: D21-A applied (3 owner txs); 4.4 taint (`agent.ts --news`) -> broadcaster files an on-chain review hold (`executeWithTimeLock`); 4.5 PENDING/CANCELLED TransactionEvents (D4); owner review `scripts/hold-review.ts`; 4.6 read-only `agent/src/incident.ts` (report + incident_hash) | yes: tainted Gemini proposal held on-chain (vault txId 14 PENDING), owner cancelled it (CANCELLED), pending none | [0xfa35…05c9](https://sepolia.etherscan.io/tx/0xfa35704ddf58bf644da3c241097b1b2eef24a34c0444b304b339b5fb702b05c9), [0x5167…d95d](https://sepolia.etherscan.io/tx/0x51673b3feb023e9a43f32ea6aa6db47259e25d10cd4a8475ca6e6cf3bdd0d95d); `evidence/LOG.md` (M4b) |
| M6 respawn + migrate + ENS | 2 | per D0 | **built + simulated; runs at the demo recording**: 6.1 `scripts/new-keys.ts` (fresh AGENT_2/BROADCASTER_2, never printed) + `scripts/respawn.ts` (official BasicFactory, deterministic: vault-02 = `0xc021…0692`) + `setup-vault --keyset 2`; 6.2 `scripts/migrate.ts` (D6-A, recipient must be the vault-02 clone); agent/broadcaster pick the key that holds the ENS vault's role (6.4 automatic); 6.3 ENS by owner | not yet (plan PASS: mint + setup, retire -> migrate) | `evidence/LOG.md` (M6) |
| M7b polish, P3 items | 3 | per D0 | not started | | |
| M8 submission | 1 | 15:00–18:00 | not started | | |

Checkpoints: CP-A 00:35 · CP-B 03:35 · CP-C 11:00 · CP-D 14:30 · CP-E 16:30

## M0 task detail

| # | Task | Status | Notes |
|---|---|---|---|
| 0.1 | Register osiris.eth on Sepolia ENS | done | Registered on app.ens.domains (Sepolia) |
| 0.2 | Create and fund OWNER, BROADCASTER, AGENT wallets | done | Keys in `.env`; `.env` git-ignored |
| 0.3 | RPC keys and hosting account | done | Configured in `.env` |
| 0.4 | Toolchain and packages | done (Foundry deferred by owner) | `package.json` pins; Foundry not installed; recorded in DECISIONS (approved architecture changes) |
| 0.5 | Bloxchain contract and ABI notes | done, review pending | `docs/BLOXCHAIN_NOTES.md` |
| 0.6 | Verify addresses on Sepolia Etherscan | done | Owner checked createx-v1.1.0 and Uniswap V3 Sepolia contracts. SwapRouter02, WETH, USDC still marked VERIFY in `docs/ADDRESSES.md` until the contract names are confirmed on Etherscan |
| 0.7 | WETH/USDC pool check (fee tiers 500/3000/10000) | done | Liquidity and quotes confirmed on all three tiers (block 12279950). QuoterV2 `0xEd1f…2FB3` verified on Etherscan (source verified, name QuoterV2). Tier 3000 returns the most USDC for 0.001 WETH and is selected (D13-A). Output in `evidence/LOG.md` |
| 0.8 | Spike: one allowed and one blocked call | **done**: allowed swap txId 9 `0x3f8b…6156` (0.0001 WETH → 4.668596 USDC, inner COMPLETED) after owner funding (0.01 WETH) and D3-A approval (txIds 6–8) | Guard batch txId 2 and role batch txId 5 COMPLETED; `verify` all PRESENT (AGENT has no approve permission). Earlier failures (txIds 1, 3, 4) were inner out-of-gas, diagnosed with `scripts/vault-events.ts` + `scripts/probe-batch.ts`; `spike.ts` now refuses to send unless the simulated inner status is COMPLETED. Blocked call reverted `TargetNotWhitelisted` (tx `0xb22e…4d48`). After the swap: vault 0.0099 WETH, 4.668596 USDC, allowance 0.0099 WETH |
| 0.9 | Evidence log and FEEDBACK notes | done | `evidence/LOG.md` table + 0.8 section; `FEEDBACK.md` Bloxchain items 8–10 (silent inner failure, empty result data, gas-limit confusion) |

## Blockers
- None for M0. Router allowance is bounded to 0.01 WETH (now 0.0099 left); re-run `spike.ts approve` (owner-signed) after funding more.
- Earlier blockers resolved (allowed swap: funded + D3-A, 2026-12-06): broadcaster mismatch ruled out; all "empty revert data" failures were out-of-gas (see `evidence/LOG.md` 0.8).
- `docs/ADDRESSES.md`: rows for SwapRouter02, WETH, USDC, and vault-01 must be confirmed on Etherscan before the table is treated as verified.

## Open decisions
D0–D14 plus D16–D20 in `docs/DECISIONS.md`.
- D19: approved 2026-12-05 by owner.
- D13: option A selected (fee tier 3000), recorded 2026-12-06. Quote data now complete.
- D7: pending owner approval. A one-transaction retire is impossible (A1 NOT FOUND), so the minimum is two transactions, which conflicts with CLAUDE.md §2.7(a).
- D3: option A approved 2026-12-06 by owner; built and on-chain (vault txIds 6–8).
- D1, D2: option B approved 2026-12-06 by owner; built in M1 1.6 (off-chain broadcaster check).
- D18: option A approved 2026-12-06 by owner (vault-01 = spike account).
- D17: option A approved 2026-12-06 by owner (broadcaster files holds; built in M4b).
- D20: option A approved 2026-12-06 by owner (M4a injection hits a non-allowlisted target → on-chain revert).
- D7: option B approved 2026-12-06 by owner (retire = one owner script, two txs, roles first; changes §2.7a wording).
- D16: option C approved for M5 (owner's retire script submits with the broadcaster key); A possible later.
- D6: option A approved 2026-12-06 by owner (owner-only temporary `transfer` allowlist for the M6 migration, then cleared).
- D10, D11, D14: open (see M2/M3).
- D21: option A approved 2026-12-06 by owner (re-register exactInputSingle with approve/cancel actions; `scripts/reschema-swap.ts`). A held `exactInputSingle` request can never be approved or cancelled on vault-01 (schema supports actions 0, 3, 6 only). Options A/B/C in `docs/DECISIONS.md`.