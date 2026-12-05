# Submission checklist and write-up

## Shared checks
- [ ] Video 2–4 min, shows an allowed AND a rejected action enforced on-chain — TODO(me) link
- [ ] Live demo link works in a private window — TODO(me)
- [ ] Explorer links in README open
- [ ] Bloxchain Builder Feedback Form (https://forms.gle/DKkTisEkeEeh7nay7) done with repo URL + FEEDBACK.md link
- [ ] Uniswap Developer Feedback Form (https://developers.uniswap.org/hackathon-feedback) done with FEEDBACK.md link
- [ ] AI disclosure: AI_USAGE.md complete and linked
- [ ] README file:line references for Uniswap filled

## Draft write-up (main)
Osiris puts a governed Bloxchain account between an autonomous AI trading agent and Uniswap on Sepolia. The agent never holds custody keys; it can only request `SwapRouter02.exactInputSingle`, and anything else is rejected on-chain. ENS gives the agent a stable identity (`guard.osiris.eth`) that resolves to the active vault and publishes its policy and agent records. When the agent is compromised, the human owner revokes its roles and clears the allowlist (Sealing the Tomb), deploys a fresh vault through the same factory, migrates funds through the guard, repoints the ENS name and inscribes the old vault as RETIRED with the incident hash.

## Per prize
**ParticleCS Bloxchain.** Governed `BasicAccount` via official `BasicFactory` on Sepolia; roles split across human owner, broadcaster bot and agent; allowed swap tx TODO(me); rejected tx TODO(me); review hold TODO(me); retire tx TODO(me). Bloxchain Builder Feedback Form completed: [ ] yes.

**ENS.** The agent resolves `guard.osiris.eth` before every action; the name stays the same across vault rotation; policy and ENSIP-26 agent records are published on the name; the retired subname carries a public tombstone. Live demo: TODO(me).

**Uniswap.** The only allowlisted destination is SwapRouter02 `exactInputSingle` (WETH → USDC). Code: TODO(me) file:line. Uniswap feedback form completed: [ ] yes.

**AI usage.** See AI_USAGE.md.
