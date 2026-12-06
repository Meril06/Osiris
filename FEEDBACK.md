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

**Friction found in the M0 spike (source: `evidence/LOG.md`, 0.8 diagnosis)**

8. **Silent inner failure.** When the guarded call fails, the outer transaction still succeeds: the receipt says `success` and Etherscan shows a green tick, while the EngineBlox record ends `FAILED`. Three of our first five vault transactions (one guard batch, two role batches) failed this way, and we only noticed because a later read-back showed the AGENT role missing. `eth_call` and `estimateGas` cannot catch it either, because they only see the outer call. The SDK's `waitForTransactionAndAssertInner` helps after the fact, but nothing warns *before* sending. *Suggestion:* an SDK pre-send check that simulates with logs (`eth_simulateV1`) and refuses to send unless the inner status is `COMPLETED`; and a prominent note in the getting-started docs that "mined" does not mean "executed".

9. **Empty result data.** Every failed record had an empty `TxExecutionResult.result`, so the SDK's revert decoder had nothing to decode. With custom errors everywhere else, empty data means out of gas, but you only learn that by elimination. We had to write a replay tool (call the inner batch from the vault's own address, then re-simulate the whole signed tx at the pre-tx block) to tell an out-of-gas from a logic error. *Suggestion:* record an explicit marker when the inner call runs out of gas (e.g. compare `gasleft()` before/after the call), or document "empty result = inner out-of-gas" next to `TxExecutionResult`.

10. **Gas-limit confusion.** There are two gas limits and both bit us. (a) The *signed* record `gasLimit` caps the inner call: 2M was too low for a 4-action guard batch (needed ~4M). (b) The *outer* tx gas limit must also cover the whole path: a role batch that needs ~3.3M when called directly needed ~9.7M end-to-end, so a 10M outer limit with an 8M record limit still failed inside. `estimateGas` returns the minimum gas at which the *outer* call doesn't revert, which can be a value at which the inner call fails, so "estimate × margin" is not safe. *Suggestion:* an SDK helper that returns a gas limit at which the inner status is `COMPLETED`, plus per-operation gas guidance (guard batch, role batch, swap) in the docs.

11. **One token approval costs three owner transactions.** Before a guarded vault can swap, it has to approve the router itself. `approve(address,uint256)` is not a built-in function schema, so we had to register it and whitelist WETH under it (guard batch, txId 6), give the sign and execute permissions to roles (role batch, txId 7, which needs a 15M outer gas limit), and then send the owner-signed approval itself (txId 8). The guard still can't limit the approval's spender or amount (see item 5): any whitelisted token could be approved to any address. *Suggestion:* a built-in "ERC-20 approve" schema with an optional spender allowlist and amount cap, or a documented recipe for "let the vault approve a router".

**Friction found in M1 (source: `scripts/read-vault.ts`, `scripts/lib/policy.ts`)**

12. **Config reads are role-gated.** `getSupportedRoles`, `getSupportedFunctions`, `getFunctionWhitelistTargets`, `getActiveRolePermissions`, `getAuthorizedWallets`, `getTransactionHistory` and `getPendingTransactions` all call `_validateAnyRole` (`BaseStateMachine.sol`), while `owner`, `getBroadcasters`, `getRecovery`, `getRole` and `hasRole` are public. A read-only auditor or dashboard has to make its `eth_call` "from" a role holder's address to see the allowlist. That works because `eth_call` needs no signature, so the gate only hides the data from naive clients and protects nothing. *Suggestion:* make the config views public (the data is on-chain anyway), or document the "call from a role holder" pattern.

13. **No timestamp on execution records.** To enforce an hourly cap we needed the time of each past swap. `TxRecord` has no request or execution time, so we compute it as `releaseTime - timeLockPeriodSec` (`EngineBlox.sol:811`). That breaks if the timelock is ever changed. *Suggestion:* store `requestedAt` (and `executedAt`) in `TxRecord`, or add a per-function rolling-volume view.

| Date / time | Milestone | Note |
|---|---|---|
| 2026-12-0_ __:__ | M0 | Filled from `docs/BLOXCHAIN_NOTES.md` / `docs/DECISIONS.md` (7 items above): stale address catalog, mint gas, two-tx retire, broadcaster dependency, no calldata/amount checks, silent reverts, 1-day timelock. |
| 2026-12-06 | M0 spike | Items 8–10: three vault txs "succeeded" with inner FAILED and empty result data; root cause was gas at two levels (signed record limit, outer tx limit); fixed by checking inner status with `eth_simulateV1` before sending. |
| 2026-12-06 | M0 close | Item 11: D3-A vault approval took three owner txs (register approve + whitelist WETH, role grants, approve). The allowed swap then completed first time (txId 9). |
| 2026-12-06 | M1 | Items 12–13. The vault's config can be listed in full (`getSupportedRoles` / `getSupportedFunctions` / `getFunctionWhitelistTargets` / `getActiveRolePermissions`), which made a 13-check read-back easy. But most of those views are role-gated, and swap records carry no timestamp. Option B (no on-chain amount/recipient rule, item 5) cost us an off-chain policy module in the broadcaster. |
| 2026-12-06 | M3 | The agent signs and the broadcaster submits: this split worked cleanly for an LLM agent (the agent never needs ETH or a submit key). `TxExecutionResult` returned the router's `amountOut` (`0x473cb4` = 4.668596 USDC), so the result is provable from vault events alone. We still had to simulate with `eth_simulateV1` before sending (item 8). Swap: vault txId 10, tx `0xbd7c…84db`. |
| 2026-12-06 | M4a | The injected `USDC.transfer(attacker)` was stopped by RBAC (`NoPermission`: the AGENT role has no `transfer` permission) before the allowlist was even consulted. Defence in depth worked, and the revert decoded cleanly with the SDK's `ALL_ERROR_ABI`. But the only on-chain record is a reverted tx with no event (item 6): the dashboard has to find blocked attempts by scanning reverted txs to the vault. The router-recipient variant passes the guard (item 5), so our broadcaster rejects it off-chain. Tx `0x1b8a…c242`. |
| 2026-12-0_ __:__ | M5 | TODO(me) |
| 2026-12-0_ __:__ | M6 | TODO(me) |

## Uniswap (SwapRouter02 on Sepolia)
- **What worked:** The Sepolia WETH/USDC pools had liquidity on all three fee tiers (500/3000/10000), and QuoterV2 gave usable quotes for choosing a tier (3000 gave the most USDC, D13-A). `exactInputSingle` through SwapRouter02 worked first time once the vault had WETH and an allowance: 0.0001 WETH → 4.668596 USDC (vault txId 9).
- **What didn't:** Calling the router from a smart-contract vault means the vault must approve the router itself; an EOA can't do that for it. This depends on the vault's guard more than on Uniswap, but it isn't obvious from the router docs.
- **Doc gaps:** The Sepolia addresses (SwapRouter02, QuoterV2, WETH, USDC) are hard to find in one place, and some are still marked VERIFY in `docs/ADDRESSES.md`. Testnet pool prices are far from mainnet, so quotes can't be sanity-checked against real prices. TODO(me): add anything you noticed.
- **Suggestions:** One per-network page listing the periphery addresses and the canonical test tokens, and a short "swapping from a smart-contract wallet" note covering the approval step.

| Date / time | Milestone | Note |
|---|---|---|
| 2026-12-06 | M0 | Pool check on all three tiers with QuoterV2; tier 3000 selected; allowed swap via vault completed (0.0001 WETH → 4.668596 USDC, tx `0x3f8b…6156`). The vault had to approve the router through its own guard first (Bloxchain item 11). |
| 2026-12-06 | M3 | Gemini-driven swap via the vault: QuoterV2 quoted 4.668596 USDC for 0.0001 WETH and the swap returned exactly that (`amountOutMinimum` = quote − 1%, D14-A). The price was unchanged since the M0 swap, so the testnet pool is quiet. `exactInputSingle` used about 2.1M gas including the vault's guard overhead. Tx `0xbd7c…84db`. |

### M3 (2026-12-06): agent swap through the vault

- Swap ran through SwapRouter02 (`0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E`) for 0.0001 WETH, from vault-01.
- Vault balances changed as expected: USDC from 4.668596 to 9.337192, WETH down by 0.0001.
- The amount was checked against the QuoterV2 quote (`0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3`) before the send. Tier 3000 was chosen.
- Tx: `0xbd7c5d46f74b7b41c365b090e451178dacc3b4f7d8f9d50a7a97153468f684db` (Success, block 12282122).


## ENS (Sepolia, ENSv2, ENSIP-25/26)
- **What worked:** viem's default Universal Resolver (`0xeEeE…EeEe`) resolves ENSv2 names on Sepolia with no changes, including subname records that fall back to the parent's PermissionedResolver. Reading `addr` and text records live on every action (no cache) took a few RPC calls per resolution. ENSIP-26 `agent-context` was easy to publish.
- **What didn't:** At first, empty results were ambiguous: the legacy ENSv1 registry shows nothing for an ENSv2 name, so "not set" and "wrong lookup path" look the same until you compare with an unregistered name. For ENSIP-25 on Sepolia, two live `AgentIdentity` (ERC-8004) contracts exist; only the repo README says which one is official (`0x8004A818…BD9e`).
- **Doc gaps:** The deployments page lists Sepolia ENSv2 contracts but never says plainly that ENSv2 is live there, or that names from sepolia.app.ens.domains are ENSv2 names. The same Universal Resolver address is listed under both "legacy" and ENSv2. The EAC caveat "no per-name scoping" (a text-key grant covers every name on the resolver) is easy to miss and matters for security records.
- **Suggestions:** A one-line "Sepolia = ENSv2" statement with the app link. A note on how to tell "record not set" from "name not found" via the Universal Resolver. Per-name scoping for EAC text-key grants, or a prominent warning.

| Date / time | Milestone | Note |
|---|---|---|
| 2026-12-06 | M2 | Owner set `guard.` and `vault-01.osiris.eth` records in the ENS app; `npm run ens:check` PASS (vault + `max_trade` read live, no cache, block 12282042). 2.5 findings: `osiris.eth` is ENSv2 (PermissionedResolver proxy, impl `0x115e…2b2C`); EAC per-key roles supported; ERC-8004 registry found; ENSIP-28 not possible (no ERC-1271 on the vault). |
| 2026-12-0_ __:__ | M6 | TODO(me) |
