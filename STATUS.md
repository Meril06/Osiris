# STATUS

Last updated: 2026-12-05 by claude-code (M0 partial: 0.4 TS part, 0.5, 0.7 written)
Current milestone: M0 in progress
Internal target: Sun 6 Dec 18:00 IST · Hard deadline: Sun 21:00 (confirm timezone)

| M | Pri | Window | Status | Exit test passed | Evidence |
|---|---|---|---|---|---|
| Kick-off (ENS commit, faucets, hosting) | 1 | 22:35–22:50 | not started | | |
| M0 tooling + spike | 1 | 22:35–00:35 | in progress: 0.4 TS done (Foundry deferred), 0.5 done, 0.7 written (not run); 0.8 spike not started | no | |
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

## Blockers
- 0.7 run: needs `SEPOLIA_RPC_URL` in `.env` (owner).
- 0.8 spike: needs funded OWNER/BROADCASTER/AGENT wallets (0.2) plus decisions D16–D18; mint uses ~76.7M gas on Sepolia.
- `docs/ADDRESSES.md` Bloxchain rows are from the archived catalog (D19).

## Open decisions
D0–D14 plus new D16–D20 in `docs/DECISIONS.md`. M0 findings on D1–D8 and D12 are listed there. D7 needs approval because a one-transaction retire is impossible.
