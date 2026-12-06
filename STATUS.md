# STATUS

Last updated: 2026-12-06 by owner (M0 nearly complete: 0.1–0.7 done, 0.8 in progress, 0.9 not started)
Current milestone: M0 in progress
Internal target: Sun 6 Dec 18:00 IST · Hard deadline: Sun 21:00 (confirm timezone)

| M | Pri | Window | Status | Exit test passed | Evidence |
|---|---|---|---|---|---|
| Kick-off (ENS commit, faucets, hosting) | 1 | 22:35–22:50 | done (0.1 ENS registered, 0.2 wallets funded, 0.3 RPC and hosting configured) | yes | ENS on app.ens.domains (Sepolia); keys in `.env` (git-ignored) |
| M0 tooling + spike | 1 | 22:35–00:35 | in progress: 0.1–0.7 done; 0.8 in progress (vault-01 deployed at `0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C`; broadcaster authorized per `read-vault.ts`; guard batch already on-chain, whitelist PRESENT per `spike.ts verify`; role batch sent in tx `0x8cff8c8e…bdb4fa`: outer call succeeded, inner batch FAILED, AGENT role not created; failing action not yet identified; allowed and blocked calls not run); 0.9 not started | no | `docs/BLOXCHAIN_NOTES.md`, `docs/ADDRESSES.md`, `scripts/check-pool.ts`, `evidence/LOG.md` (0.7 section and quote addendum) |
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
| 0.8 | Spike: one allowed and one blocked call | in progress | Vault-01 deployed; guard batch reverted with empty revert data at `_validateBroadcaster`; broadcaster authorization check pending (`scripts/read-vault.ts`) |
| 0.9 | Evidence log and FEEDBACK notes | not started | Waits for 0.8 transaction hashes |

## Blockers
- 0.8 **broadcaster mismatch ruled out (2026-12-06):** `read-vault.ts` shows `getBroadcasters()` = `0x0c04…cfb4`, which is the BROADCASTER wallet (MATCH). The 1.5M-gas revert is gas starvation (empty revert data): simulation succeeds at 10M/30M with `estimateGas` ≈ 5,624,264 (guard) / 4,617,803 (role). See `evidence/LOG.md` (0.8) and `scripts/simulate-guard-batch.ts`. No tx sent.
- 0.8: the guard batch reverts at `_validateBroadcaster`. Confirm whether vault-01's broadcaster matches the `BROADCASTER_PRIVATE_KEY` wallet by running `scripts/read-vault.ts`.
- 0.8: if the broadcaster does not match, vault-01 cannot accept batches from this wallet. Changing it or minting a replacement vault costs about 0.08–0.38 ETH in gas per mint, so decide before running anything. Needs a decision recorded in `docs/DECISIONS.md` first.
- `docs/ADDRESSES.md`: rows for SwapRouter02, WETH, USDC, and vault-01 must be confirmed on Etherscan before the table is treated as verified.

## Open decisions
D0–D14 plus D16–D20 in `docs/DECISIONS.md`.
- D19: approved 2026-12-05 by owner.
- D13: option A selected (fee tier 3000), recorded 2026-12-06. Quote data now complete.
- D7: pending owner approval. A one-transaction retire is impossible (A1 NOT FOUND), so the minimum is two transactions, which conflicts with CLAUDE.md §2.7(a).
- D16, D17, D18, D20: recommended options only, not yet approved.