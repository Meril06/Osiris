# Builder feedback

Notes written during the build (2 minutes after each integration). Submitted to the Bloxchain Builder Feedback Form and the Uniswap Developer Feedback Form.

## ParticleCS Bloxchain (`@bloxchain/contracts`, `@bloxchain/sdk`)
- **What worked:** `@bloxchain/contracts` 2.0.0 and `@bloxchain/sdk` 2.0.2 are self-contained: Solidity source, ABIs, artifacts and `official-deployed-addresses.json` ship in the packages, and the SDK adds meta-tx encoders, batch encoders, revert decoding and official-address helpers. Reading the source instead of the web docs answered every question below.
- **What didn't:** Addresses change with the deployment catalog without any prominent notice (ours were a month-stale); a vault mint is ~76.7M gas; "revoke everything" is at least two transactions and always needs a second, live broadcaster wallet; the allowlist never inspects calldata and there is no amount cap; a guard rejection leaves no on-chain record; one timelock serves the whole vault with a 1-day floor.
- **Doc gaps:** No upgrade/archive notice for the deployed-address catalogs; no note that role and guard config use separate entry points (so revoke + clear is not one tx); no warning that the guard is target+selector only; no per-action timelock and no mention that the 1-day minimum applies to holds; no statement that a broadcaster must submit every owner config change.
- **Suggestions:** See the numbered items below.

**Friction found in M0 (source: `docs/BLOXCHAIN_NOTES.md`, `docs/DECISIONS.md`)**
1. **Stale addresses.** The addresses we started from belonged to catalog `createx-v1`, archived 2026-12-01; the official Sepolia catalog is now `createx-v1.1.0` with six different addresses in `official-deployed-addresses.json`. Integration work would have targeted dead contracts, so we resolved addresses from the SDK helper rather than hardcoding them. *Suggestion:* keep the archive record inside the packages and have `@bloxchain/sdk` warn when an address from an archived catalog is used.
2. **Gas-heavy mint.** One mint uses about 76.7M gas and must be sent with a 100M limit (~0.077 ETH at 1 gwei, ~0.38 ETH at 5 gwei); our plan needs two or three mints and the owner may need more than the planned 0.3 ETH. It dominates the cost of a demo that only needs a treasury. *Suggestion:* publish per-network gas estimates with the addresses, or offer a lighter/testnet mint path.
3. **Revoke + clear is not one transaction.** Role revocation and allowlist clearing are two different entry points, both callable only by the account itself and not routable through each other, so the minimum is two transactions (plus cancelling pending requests). Our retire step was specified as one transaction and had to be re-approved. *Suggestion:* ship one batch action (or an emergency-reset function) that revokes roles and clears the allowlist and pending requests atomically.
4. **Every owner action needs a broadcaster.** Owner config changes are owner-signed meta-transactions that a wallet with the broadcaster role must submit, so a down or compromised broadcaster blocks the owner from retiring the vault alone. That dependency landed on our incident-response path as its own decision. *Suggestion:* support submitting owner meta-txs directly, or document allowing a second, human-held broadcaster as the standard safety pattern.
5. **Allowlist ignores parameters, no amount cap.** The guard checks only target address per function selector and never inspects calldata, and no execution-parameter cap exists; an `exactInputSingle` with `recipient = attacker` passes and executes. For a treasury whose whole point is limiting damage, this leaves the real limits off-chain. *Suggestion:* optional per-selector rules for arguments (recipient, token spender, max amount) or a max-value check.
6. **Rejections leave no record.** A guard rejection reverts the entire transaction with no event, whereas held, cancelled and inner-failed requests do leave records (and an inner failure is not a revert). A "blocked attempt" therefore has no on-chain proof unless the target or function is missing from the allowlist. *Suggestion:* emit a rejection event, or expose an append-only rejection log.
7. **One timelock per vault, 1-day minimum.** The delay is a single `timeLockPeriodSec` per account (1–90 days on `BasicAccount`, so 24 h minimum) applied to every held request. That is too coarse for a small treasury: we want a 60-second hold for a tainted trade, not a day. *Suggestion:* allow a per-request or per-function delay bounded separately from the account-wide value.

| Date / time | Milestone | Note |
|---|---|---|
| 2026-12-0_ __:__ | M0 | Filled from `docs/BLOXCHAIN_NOTES.md` / `docs/DECISIONS.md` (7 items above): stale address catalog, mint gas, two-tx retire, broadcaster dependency, no calldata/amount checks, silent reverts, 1-day timelock. |
| 2026-12-0_ __:__ | M1 | TODO(me) |
| 2026-12-0_ __:__ | M5 | TODO(me) |
| 2026-12-0_ __:__ | M6 | TODO(me) |

## Uniswap (SwapRouter02 on Sepolia)
- **What worked:** TODO(me)
- **What didn't:** TODO(me) — e.g. testnet liquidity, finding Sepolia addresses
- **Doc gaps:** TODO(me)
- **Suggestions:** TODO(me)

| Date / time | Milestone | Note |
|---|---|---|
| 2026-12-0_ __:__ | M0 | TODO(me) |
| 2026-12-0_ __:__ | M3 | TODO(me) |

## ENS (Sepolia, ENSv2, ENSIP-25/26)
- **What worked:** TODO(me)
- **What didn't:** TODO(me)
- **Doc gaps:** TODO(me)
- **Suggestions:** TODO(me)

| Date / time | Milestone | Note |
|---|---|---|
| 2026-12-0_ __:__ | M2 | TODO(me) |
| 2026-12-0_ __:__ | M6 | TODO(me) |
