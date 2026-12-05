# Decision log

Default = original design until a decision is filled in. Fallbacks are `[ME APPROVAL REQUIRED]`. Time costs are on top of the milestone budget.

## Open decisions
| ID | Problem | Options (time cost) | Recommendation | Decision (date, by) |
|---|---|---|---|---|
| D0 | Scope needs 16.5 h vs 12.9 h available | O1 continuous docs, M8 → 2 h (+1 h) · O2 sleep 4 h (+1 h) · O3 Priority-3 items only if time left (+~1 h) · O4 short video script (+0.25 h) · O5 simpler incident report (+0.5 h) | O1 + O3 now; O2 at CP-A | |
| D1 | ENS `max_trade`/`hourly_cap` are not enforced on-chain by ENS; GuardController probably has no amount cap (A4) | A. Native Bloxchain limit if found (0) · B. Broadcaster routes over-cap/over-velocity proposals to the delayed-release hold; hold is on-chain, threshold check off-chain (+20 m) · C. Small policy contract that checks amount/recipient then calls SwapRouter02, allowlisted as the target (+60 m; **changes the "only destination"**) | A, else B. Owner sets ENS record and on-chain/broadcaster value together; dashboard flags mismatch | |
| D2 | Recipient inside `exactInputSingle` calldata likely not checked by GuardController | A. Native calldata/param rule if found (0) · B. Broadcaster decodes calldata; non-vault recipient → reject/hold (+15 m, off-chain) · C. Policy contract as D1-C | A, else B with honest docs; C only if you accept a new destination | |
| D3 | Allowlisting `WETH.approve` doesn't check the spender | A. Owner pre-approves SwapRouter02 for WETH once; agent role gets no `approve` (0) · B. Allow `approve` + broadcaster spender check (+10 m) | A | |
| D4 | Reverted txs emit no events, so "blocked attempts emit events" can't hold for reverts | A. Bloxchain request lifecycle events persist for rejected/cancelled requests (0, VERIFY A5) · B. Failed tx on Etherscan is the evidence; held requests carry events (0) · C. Tiny IncidentLog contract written after a revert (+30 m; **new component**) | A, else B | |
| D5 | No on-chain taint; routing to the hold is decided off-chain | A. Ingestion layer tags untrusted inputs before the LLM; broadcaster routes tainted proposals to delayed release (+0, as planned) · B. All agent trades held by default; only untainted ones get owner fast approval (+15 m) | A | |
| D6 | After retire clears the allowlist, vault-01 can't move funds "through the guard" | A. Owner-only migration batch: allow WETH/USDC `transfer`, request held for owner approval, execute to vault-02, clear again (+20 m) · B. Keep a `transfer` entry for the owner's migration role during retire (+0; retire no longer "clears" fully) · C. Recovery-role path, if Bloxchain has one (VERIFY) | A | |
| D7 | Revoke-all + clear-allowlist in one tx unconfirmed; pending requests aren't auto-cancelled | A. One batch if supported (0) · B. One owner script, 2–3 txs + cancel pending (+10 m) | A, else B | |
| D8 | Agent must not be Broadcaster (Bloxchain guidance) | A. Separate broadcaster bot key (+0) · B. Owner as broadcaster (human signs every trade; not autonomous) · C. Agent as broadcaster (docs advise against) | A | |
| D9 | `osiris.eth` unavailable on Sepolia | `osiris-guard.eth` · `osirisvault.eth` · `<yourname>-osiris.eth` (0) | First available, by 22:50 | |
| D10 | ENSv2 Enhanced Access Control may not apply to the Sepolia-registered name | A. Use EAC for non-security records only (e.g. `agent-context`) (+15 m) · B. Skip EAC (0) | Verify in M2; A if supported | |
| D11 | ENSIP-25 needs an ERC-8004 registry entry on Sepolia | A. Existing Sepolia registry (+20 m) · B. Skip ENSIP-25, keep ENSIP-26 (0) | A if found in 15 min | |
| D12 | ENSIP-28 needs ERC-1271 consent from the vault | A. Use if BasicAccount supports it (+20 m) · B. Skip (0) | Verify A8 | |
| D13 | WETH/USDC liquidity on Sepolia | A. Use the fee tier with liquidity (0) · B. Seed a small pool yourself (+30 m) | A | |
| D14 | `amountOutMinimum=0` gives no slippage protection | A. Quote − 1% (+10 m) · B. 0 on testnet, documented (0) | A | |

## Approved architecture changes
| Date | What changed | Why | Approved by |
|---|---|---|---|
| — | none yet | | |
