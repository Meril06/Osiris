# Architecture

Theme mapping: see [README](../README.md#theme-mapping). Open design questions: [DECISIONS.md](DECISIONS.md).

## Components
| Component | Technical | Holds keys? |
|---|---|---|
| Vault (vault-01, vault-02) | Bloxchain `BasicAccount` via `BasicFactory` | Contract |
| Guard | Bloxchain GuardController allowlist + EngineBlox request lifecycle + RuntimeRBAC roles | — |
| Agent | TS process + LLM; signs requests with AGENT key | AGENT only |
| Broadcaster | TS process; submits requests (D8); routes tainted ones to the hold (D5) | BROADCASTER only |
| Incident reporter | TS + LLM, read-only | None |
| ENS | `guard.<name>.eth`, `vault-0N.<name>.eth`, text records | Owned by OWNER |
| Dashboard | Static web app, reads ENS + chain | None |
| Owner | Human, browser wallet + owner scripts | OWNER |

## Data flow (trade)
1. Ingestion tags each input as trusted or untrusted.
2. Agent resolves `guard` → vault address and policy (every action).
3. LLM proposes a trade; agent checks it against policy; builds `exactInputSingle` with recipient = vault.
4. Agent signs a Bloxchain request; broadcaster submits it (or routes it to the hold if tainted).
5. GuardController allows only SwapRouter02 `exactInputSingle`; everything else is rejected on-chain.

## Trust boundaries
- On-chain, enforced: roles, allowlisted target + function, review hold once a request is routed there.
- Off-chain, not enforced: ENS policy values, taint tagging, recipient/amount checks unless D1/D2 resolve them on-chain.

## Retire and respawn
```mermaid
sequenceDiagram
  participant O as Owner (human)
  participant V1 as vault-01
  participant F as BasicFactory
  participant V2 as vault-02
  participant E as ENS
  participant A as Agent
  O->>V1: revoke execution roles + clear allowlist (+ cancel pending)
  A->>V1: swap attempt
  V1-->>A: rejected on-chain
  O->>F: deploy vault-02 (fresh guard keys, SwapRouter02 allowlist)
  F-->>V2: created
  O->>V1: migration request (per D6), owner-approved
  V1->>V2: WETH/USDC transfer through the guard
  O->>E: guard -> vault-02; vault-01 status=RETIRED, flagged_recipient, incident_hash
  A->>E: resolve guard
  E-->>A: vault-02
  A->>V2: next swap
```
