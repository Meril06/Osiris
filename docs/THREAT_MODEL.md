# Threat model

## Attacker capabilities assumed
- Injects text into the agent's inputs (web pages, messages, market data).
- Fully controls the agent process and the AGENT key.
- Does NOT control the OWNER wallet or the ENS name.

## Enforcement
| Control | Where | Enforced on-chain? |
|---|---|---|
| Only SwapRouter02 `exactInputSingle` callable | Bloxchain GuardController | Yes |
| Agent cannot change roles/allowlist or migrate | Bloxchain RuntimeRBAC | Yes |
| Held requests wait for owner approval | Bloxchain EngineBlox / GuardController hold | Yes, once routed |
| Deciding a request is tainted | Ingestion + broadcaster | No (D5) |
| `max_trade`, `hourly_cap` | ENS (published) + enforcement per D1 | Only if D1 = native limit or policy contract |
| Swap recipient = vault | Agent/broadcaster check, or per D2 | Only if D2 = native rule or policy contract |
| Active vault pointer | ENS, owner-only writes | Yes (ENS ownership) |

## Not protected
- A compromised broadcaster key can submit any request the agent role is allowed to make, within the allowlist (D8).
- Value lost within allowed trades (bad prices, slippage) before retirement.
- Owner key compromise.
- Testnet only; unaudited.

## Retired, not erased
Nothing on a public chain is deleted. vault-01 still exists after retirement; it simply has no execution roles and no allowlist, and its ENS name says RETIRED. Its history stays public, which is the point of the Stele.
