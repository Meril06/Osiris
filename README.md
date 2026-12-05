# Osiris — a governed vault between an AI trading agent and the market

Osiris protects an autonomous AI trading agent's treasury on Ethereum Sepolia. It places a governed ParticleCS Bloxchain account between the bot and Uniswap, and publishes the agent's identity, active vault and policy through ENS. The agent can trade, but it never holds custody keys. When it is compromised, a human seals it off on-chain and a fresh vault takes over under the same ENS name.

**Live demo:** TODO(me) · **Video:** TODO(me) · **ENS:** `guard.osiris.eth` (Sepolia) TODO(me): confirm name

## Problem
Trading agents usually hold their own keys. One prompt injection or one compromised server and the agent can send funds anywhere, and a kill switch on the same server is only as safe as that server.

## How it works
1. The treasury (WETH/USDC) sits in a Bloxchain `BasicAccount` minted by the official `BasicFactory`. A human holds the owner key.
2. Before every action the agent resolves `guard.osiris.eth` to find the active vault and reads the published policy text records.
3. The agent can only request one call: Uniswap `SwapRouter02.exactInputSingle`. Bloxchain's GuardController rejects anything else on-chain.
4. Proposals made right after untrusted input are tagged and routed to a review hold.
5. A read-only assistant writes a forensic incident report.
6. Retire: the owner revokes the agent's roles and clears the allowlist. Respawn: a new vault, a migration through the guard, ENS repointed, and the old name inscribed as RETIRED.

ENS publishes identity and policy; it does not enforce anything. Enforcement happens in Bloxchain on-chain. See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Theme mapping
| Component | Egyptian term | Role |
|---|---|---|
| ENS pointer `guard.osiris.eth` | The Ba | Resolves the active vault; stays continuous through rotation |
| ENS policy text records | The Law of Ma'at | Published boundaries the agent reads; enforced by Bloxchain, not ENS |
| ENS forensic records on `vault-01.osiris.eth` | The Stele | Public RETIRED inscription with `flagged_recipient`, `incident_hash` |
| Bloxchain BasicAccount (vault-01/02) | The Vessel (Khat) | Holds the treasury; the AI has no custody keys |
| Bloxchain GuardController + EngineBlox | Anubis | Allows valid swaps, rejects others, holds tainted proposals |
| Bloxchain RuntimeRBAC revocation | Sealing the Tomb | Revokes roles and clears the allowlist on vault-01 |
| BasicFactory respawn + migration | Rebirth (Khepri) | Clean vault-02, funds moved through a human-approved migration |
| Uniswap SwapRouter02 | The Marketplace | The only allowed venue, WETH → USDC |

## Architecture
```mermaid
graph TD
  U[Untrusted inputs] -->|tagged| A[AI agent<br/>AGENT key only]
  A -->|resolve every action| E[ENS Sepolia<br/>guard.osiris.eth + policy records]
  A -->|signed request| B[Broadcaster bot]
  B -->|submit| V[Bloxchain BasicAccount vault-01<br/>GuardController + RuntimeRBAC + EngineBlox]
  V -->|exactInputSingle only| R[Uniswap SwapRouter02]
  H[Human owner key] -->|retire / respawn / approve holds| V
  H -->|repoint + tombstone| E
  I[Read-only incident reporter] --> D[Dashboard]
  E --> D
  V --> D
```
More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tech stack
Solidity + Foundry, TypeScript (Node 22.15+), `@bloxchain/sdk`, `@bloxchain/contracts`, viem, Uniswap v3 SwapRouter02, ENS on Sepolia, static dashboard (Vite). Versions are pinned in `package.json`.

## Prize qualification
**ParticleCS Bloxchain**
- [ ] Latest `@bloxchain/contracts` + `@bloxchain/sdk`, official addresses ([docs/ADDRESSES.md](docs/ADDRESSES.md))
- [ ] Governed account on Sepolia: vault-01 TODO(me)
- [ ] Allowed action tx TODO(me) · rejected action tx TODO(me)
- [ ] 2–4 min video · root `FEEDBACK.md` · Bloxchain Builder Feedback Form completed

**ENS — Best Integration of AI Agents with ENSv2**
- [ ] Names registered on Sepolia and resolving; agent resolves at runtime, nothing hardcoded
- [ ] Agent records (ENSIP-26; ENSIP-25 if available) — [docs/ENS_RECORDS.md](docs/ENS_RECORDS.md)
- [ ] Live demo: TODO(me)

**Uniswap — Build with Uniswap**
- [ ] Open-source repo · `FEEDBACK.md` · Uniswap Developer Feedback Form completed with FEEDBACK.md link
- [ ] Integration lines listed below

## Where Uniswap is integrated
| What | File:line |
|---|---|
| Build `exactInputSingle` params (recipient = vault) | TODO(me): `agent/src/swap.ts:L?` |
| Quote before swap | TODO(me): `agent/src/swap.ts:L?` |
| SwapRouter02 allowlisted in the vault | TODO(me): `scripts/setup-vault.ts:L?` |
| Router address config | [docs/ADDRESSES.md](docs/ADDRESSES.md) |

## Quick start
Full steps: [docs/SETUP.md](docs/SETUP.md).
```bash
cp .env.example .env      # fill locally
npm install
forge build
npm run ens:check         # resolves guard name live
npm run agent:once        # one agent decision + swap through the vault
```

## Project structure
```
contracts/   Solidity (only if needed; Bloxchain contracts come from npm)
agent/       AI agent, policy check, swap builder, broadcaster, incident reporter
dashboard/   Public live dashboard
scripts/     Owner and setup scripts (setup-vault, retire, respawn, migrate)
test/        Foundry tests
docs/        Plan, decisions, architecture, threat model, ENS records
evidence/    Tx log and screenshots
```

## On-chain evidence (Sepolia)
| Step | Link |
|---|---|
| vault-01 deployed | TODO(me) |
| Allowed swap | TODO(me) |
| Rejected action | TODO(me) |
| Tainted proposal held | TODO(me) |
| Retire (revoke + clear) | TODO(me) |
| Post-retire rejected attempt | TODO(me) |
| vault-02 deployed | TODO(me) |
| Migration | TODO(me) |
| ENS repoint + tombstone | TODO(me) |

## AI usage
AI tools helped build this project. Full file-level disclosure: [AI_USAGE.md](AI_USAGE.md).

## Feedback
Partner feedback: [FEEDBACK.md](FEEDBACK.md).

## License
MIT — see [LICENSE](LICENSE). Unaudited hackathon code; see [SECURITY.md](SECURITY.md).
