# STATUS

Last updated: 2026-12-06 by claude-code (0.8: setup done + blocked call on-chain; allowed swap blocked on WETH funding + D3. 0.9 done for what exists)
Current milestone: M0 in progress
Internal target: Sun 6 Dec 18:00 IST · Hard deadline: Sun 21:00 (confirm timezone)

| M | Pri | Window | Status | Exit test passed | Evidence |
|---|---|---|---|---|---|
| Kick-off (ENS commit, faucets, hosting) | 1 | 22:35–22:50 | done (0.1 ENS registered, 0.2 wallets funded, 0.3 RPC and hosting configured) | yes | ENS on app.ens.domains (Sepolia); keys in `.env` (git-ignored) |
| M0 tooling + spike | 1 | 22:35–00:35 | in progress: 0.1–0.7 done; 0.8 half done (guard + role setup COMPLETED, blocked call reverted on-chain; **allowed swap not sent**: vault has 0 WETH and 0 allowance, allowance depends on D3); 0.9 done for the txs that exist | no (needs the allowed tx) | `evidence/LOG.md` (0.7, 0.8 diagnosis + result), blocked tx [0xb22e…4d48](https://sepolia.etherscan.io/tx/0xb22e4f9ffa8662306153e3266b607988b4037dc708a5fadadaf994cf6c554d48) |
| M1 vault + allowlist | 1 | 00:35–02:05 | not started | | |
| M2 ENS | 1 | 02:05–03:35 | not started | | |
| M3 agent swap | 1 | 09:00–11:00 | not started | | |
| M4a blocked tx | 1 | 11:00–12:00 | not started | | |
| M5 retire | 1 | 12:00–13:00 | not started | | |
| M7a dashboard v1 | 1 | 13:30–14:30 | not started | | |
| M4b hold + events + report | 2 | per D0 | not started | | |
| M6 respawn + migrate + ENS | 2 | per D0 | not started | | |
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
| 0.8 | Spike: one allowed and one blocked call | half done | Guard batch txId 2 and role batch txId 5 COMPLETED; `verify` all PRESENT. Earlier failures (txIds 1, 3, 4) were inner out-of-gas, diagnosed with `scripts/vault-events.ts` + `scripts/probe-batch.ts`; `spike.ts` now refuses to send unless the simulated inner status is COMPLETED. Blocked call reverted `TargetNotWhitelisted` (tx `0xb22e…4d48`). **Allowed swap not sent:** needs WETH in vault-01 and a vault→SwapRouter02 WETH allowance (D3) |
| 0.9 | Evidence log and FEEDBACK notes | done (allowed tx pending) | `evidence/LOG.md` table + 0.8 section; `FEEDBACK.md` Bloxchain items 8–10 (silent inner failure, empty result data, gas-limit confusion) |

## Blockers
- **0.8 allowed swap (closes M0):** (1) owner wraps ETH and sends ≥ 0.0001 WETH to vault-01 `0xc87A…468C` (plan task 1.5, pulled forward); (2) **D3 decision**: the vault's WETH allowance for SwapRouter02 must be set by the vault itself through the guard (D3-A: register `approve(address,uint256)`, whitelist WETH under it, give OWNER the sign permission, owner signs once). Not built until D3 is decided. Then: `npx tsx scripts/spike.ts allowed`, then `--send`.
- Earlier blockers resolved: broadcaster mismatch ruled out; all "empty revert data" failures were out-of-gas (see `evidence/LOG.md` 0.8).
- `docs/ADDRESSES.md`: rows for SwapRouter02, WETH, USDC, and vault-01 must be confirmed on Etherscan before the table is treated as verified.

## Open decisions
D0–D14 plus D16–D20 in `docs/DECISIONS.md`.
- D19: approved 2026-12-05 by owner.
- D13: option A selected (fee tier 3000), recorded 2026-12-06. Quote data now complete.
- D7: pending owner approval. A one-transaction retire is impossible (A1 NOT FOUND), so the minimum is two transactions, which conflicts with CLAUDE.md §2.7(a).
- D16, D17, D18, D20: recommended options only, not yet approved.