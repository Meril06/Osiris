# ENS record schema (Sepolia)

Replace `osiris.eth` with your D9 name. All names are owned by the OWNER wallet. The agent never writes ENS records. ENS records are published data; they enforce nothing.

## `guard.osiris.eth` — the active vault pointer
| Record | Type | Value | Writer |
|---|---|---|---|
| ETH address (coin 60) | addr | active vault address | OWNER |
| `max_trade` | text | max WETH per swap, base units (wei), e.g. `10000000000000000` | OWNER |
| `hourly_cap` | text | max WETH per rolling hour, base units | OWNER |
| `allowed_router` | text | SwapRouter02 address | OWNER |
| `agent-context` | text (ENSIP-26) | short description: what the agent does, which vault, how to verify | OWNER (EAC delegation only if D10 = A) |
| `agent-endpoint[web]` | text (ENSIP-26) | live dashboard URL | OWNER |
| ENSIP-25 registry link | text, key per https://docs.ens.domains/ensip/25 — VERIFY | registry + agent id (D11) | OWNER |
| ENSIP-31 payment prefs | per https://docs.ens.domains/ensip/31 — VERIFY (P3) | | OWNER |
| ENSIP-28 `accounts[11155111]` + proof | per https://docs.ens.domains/ensip/28 (P3, D12) | vault address + ERC-1271 consent | OWNER |

## `vault-0N.osiris.eth` — one per vault
| Record | Value | Writer |
|---|---|---|
| ETH address | that vault's address | OWNER |
| `status` | `ACTIVE` or `RETIRED` | OWNER |
| `flagged_recipient` | attacker address (retired vault only) | OWNER |
| `incident_hash` | keccak256 of the incident report JSON (retired vault only) | OWNER |
| `url` | link to the report in the repo or dashboard | OWNER |

## Rules
- Only OWNER can repoint `guard` (D10 never delegates `addr`, policy or tombstone keys).
- Clients (agent, dashboard) re-resolve on every read; no caching.
