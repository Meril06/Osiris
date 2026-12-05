# CLAUDE.md — rules for Claude Code on Osiris

Read this whole file before every session. Then read `STATUS.md` and the current milestone in `docs/PLAN.md`.

## 1. ARCHITECTURE LOCK (highest priority)
The architecture in §2 is FINAL and approved by the owner (Sridharan).
- Do NOT change, replace, simplify, remove, reorder or substitute any component, mechanism or flow in §2, for any reason, including time pressure.
- If something is wrong, risky or impossible: STOP. Report it as a `DECISION NEEDED` (problem, 2–3 options with time cost, recommendation) and wait for explicit approval. Never silently work around it.
- Any fallback is an option marked `[ME APPROVAL REQUIRED]`, never pre-approved.
- Allowed without asking: build order, and a minimal first version of a component that is polished later.
- Every approved change is recorded in `docs/DECISIONS.md` (date, what changed, why, who approved) before code changes.
- If a milestone hits its time budget: stop and report status. Do not polish or redesign.

## 2. Architecture (LOCKED)
Everything runs on Ethereum Sepolia (chain id 11155111).
1. Treasury in a governed ParticleCS Bloxchain `BasicAccount` (`vault-01`) minted via the official `BasicFactory` (`docs/ADDRESSES.md`).
2. The agent resolves `guard.osiris.eth` on every action (no caching) to find the active vault and reads policy text records (`max_trade`, `hourly_cap`, `allowed_router`). ENS records are read by the agent; they do not enforce anything on-chain.
3. The only permitted destination is Uniswap `SwapRouter02`, `exactInputSingle`, WETH -> USDC.
4. The AI agent never holds owner or admin keys. The owner key is human-held.
5. GuardController reverts unapproved destinations/recipients, unknown token approvals and over-cap amounts. Trades proposed right after untrusted input carry an input-taint flag and go to an EngineBlox review hold. Blocked/held attempts are recorded on-chain (see `docs/DECISIONS.md` D4).
6. A read-only AI assistant writes a structured forensic incident report. It cannot approve payouts, edit allowlists or trigger migration.
7. Retire then respawn (no SELFDESTRUCT, EIP-6780): (a) human owner revokes all RuntimeRBAC execution roles and clears the GuardController allowlist on vault-01 in one transaction; (b) owner deploys vault-02 via the same BasicFactory path with a fresh guard keypair and Uniswap allowlist; (c) a human-approved Bloxchain migration moves funds through the guard; (d) `vault-01.osiris.eth` gets `status=RETIRED`, `flagged_recipient`, `incident_hash`; `guard.osiris.eth` is repointed to vault-02 by the human owner only.

Open questions on this design are listed in `docs/DECISIONS.md`. Until the owner decides, build the original design.

## 3. Hard rules
- Never invent Bloxchain, ENS or Uniswap function names, ABIs, events or signatures. Read the ABI in `node_modules/@bloxchain/contracts` and https://docs.bloxchain.app/developers first. If unknown, write `// VERIFY IN M0` and ask.
- No private keys, API keys, mnemonics or `.env` contents in code, logs, commits, docs or prompts. Load from `.env` only.
- The agent process only ever has `AGENT_PRIVATE_KEY`. Never give it `OWNER_*` keys. ENS writes that repoint `guard.osiris.eth` or change policy are signed by the owner only.
- Use the latest public `@bloxchain/contracts` and `@bloxchain/sdk` and the official deployment addresses.
- Theme rule: contracts, functions, files and variables use plain technical names (`vault`, `guard`, `retire`). The Egyptian theme appears only in docs, UI copy and narration.
- Never run `git commit`, `git push`, `git init` or create remotes unless the owner explicitly asks in that message.
- Do not run free-pi. Do not paste secrets into any AI session.

## 4. Definition of done (every task)
1. The milestone's exit test passes and the result is shown (tx hash / output).
2. Tx hashes and explorer links appended to `evidence/LOG.md`.
3. `STATUS.md` updated.
4. A row appended to the table in `AI_USAGE.md` (path, tool `claude-code`, generated/assisted, human review pending).
5. Suggested commit message with trailer `AI-Assisted: claude-code` printed for the owner to run.
6. If an integration was touched: remind the owner to add a 2-minute note to `FEEDBACK.md`.
