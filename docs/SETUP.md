# Setup

## Prerequisites
- Node 22.15+ (`node -v`), npm
- Foundry: `curl -L https://foundry.paradigm.xyz | bash && foundryup`, then `forge --version`
- git
- A browser wallet for the OWNER key (human-held)

## AI tools
- **Claude Code:** install and sign in per https://docs.claude.com/en/docs/claude-code . Start it in the repo root; it reads `CLAUDE.md`.
- **free-pi:** `npx -y free-pi-cli@latest` (Node 22.15+). It reads `AGENTS.md`. It may train on session data: never show it `.env` or keys.

## Wallets and faucets
1. Create three separate wallets: OWNER (browser wallet), BROADCASTER, AGENT. Later: BROADCASTER_2, AGENT_2 for vault-02, and an ATTACKER address for the demo.
2. Fund them with Sepolia ETH from a faucet (OWNER ≥ 0.3, others ≥ 0.05).
3. OWNER wraps some ETH into WETH (`deposit()` on the WETH contract in `docs/ADDRESSES.md`).

## ENS (Sepolia)
1. Open https://sepolia.app.ens.domains with the OWNER wallet.
2. Search `osiris.eth`. If taken, use a fallback from `docs/DECISIONS.md` D9 and update `.env`.
3. Register: commit tx → wait for the timer → register tx.
4. Create subnames `guard` and `vault-01` (owner = OWNER).
5. Set address and text records per `docs/ENS_RECORDS.md` after vault-01 exists.

## Environment
```bash
cp .env.example .env   # fill every value; never commit .env
```
Variables are described in `.env.example`.

## Run
```bash
npm install
forge build
npm run ens:check        # live ENS resolution          (added in M2)
npm run agent:once       # one decision + swap          (added in M3)
npm run attack           # poisoned input demo          (added in M4)
npx tsx scripts/retire.ts    # OWNER runs this himself  (added in M5)
npx tsx scripts/respawn.ts   # OWNER                    (added in M6)
npx tsx scripts/migrate.ts   # OWNER                    (added in M6)
cd dashboard && npm install && npm run dev               (added in M7)
```
Script names are finalised as milestones land; `README.md` quick start is the source of truth at submission.
