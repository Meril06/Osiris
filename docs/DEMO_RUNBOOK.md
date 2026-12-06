# Osiris demo runbook

For the teammate who records the demo video on her own laptop. Every command is run from the repo root unless it says otherwise.

**Story order on camera:** trade → attack blocked → review hold → incident report → retire → retired agent rejected → vault-02 → migration → ENS repoint → agent trades from vault-02.

**Rules that never bend:**
- Never show `.env` on screen, never paste a key into a chat or an AI tool.
- `OWNER` steps are human-signed: you run them, the agent never does.
- Every step has a **dry run first**. Only send when the dry run says PASS.
- Retire, migrate and the ENS repoint happen **once**. Rehearse with the dry runs, not the real thing.

---

## Part A. Before the recording day (setup, about 30 min)

### A1. Get the code and install
```
git pull
npm install
npm --prefix dashboard/osirisdashboard install
```

### A2. `.env`
Get the `.env` from Sridharan privately (not GitHub, not chat, not an AI tool) and put it in the repo root. It needs: `SEPOLIA_RPC_URL`, the ENS settings, `OWNER_PRIVATE_KEY`, `BROADCASTER_PRIVATE_KEY`, `AGENT_PRIVATE_KEY`, `LLM_API_KEY`, `LLM_MODEL`. Check it is ignored: `git status` must **not** list `.env`.

### A3. Fresh keys for vault-02
Only if `.env` does not already have `AGENT_2_PRIVATE_KEY` and `BROADCASTER_2_PRIVATE_KEY` (if Sridharan already ran this, his `.env` has them, skip):
```
npm run keys:new
```
It prints two **addresses** only (keys go straight into `.env`). Send about **0.05 Sepolia ETH to the BROADCASTER_2 address**. AGENT_2 needs no ETH.

### A4. Check the wallets have gas
On https://sepolia.etherscan.io check: OWNER has ETH (the vault-02 mint uses about 77M gas, `respawn` prints the cost), BROADCASTER has ETH (it submits every vault-01 step), BROADCASTER_2 has ETH (A3).

### A5. Health checks (all read-only, change nothing)
```
npm run ens:check          # guard.osiris.eth -> vault-01, max_trade, hourly_cap, allowed_router: PASS
npm run read:vault         # vault-01 config: all checks PASS
npm run hold:list          # pending: none   (if a hold is pending: cancel it, step B3)
```

### A6. Rehearse everything with dry runs (send nothing)
```
npm run agent:dry          # Gemini decides a trade; broadcaster verdict ALLOW (dry-run)
npm run attack:dry         # transfer attack -> guard would revert; recipient attack -> REJECT
npm run hold:dry           # tainted news -> verdict HOLD (dry-run)
npm run retire:dry         # tx 1 + tx 2 simulate COMPLETED
npm run respawn:dry        # mint + vault-02 setup simulate PASS; prints the vault-02 ADDRESS
npm run migrate:plan       # retire -> migrate replay PASS; vault-01 allowlist ends empty
```
**Write down the vault-02 address that `respawn:dry` prints.** It is expected to be `0xc02181475D85008B895988409EB96c3917280692`. If it prints a different one, use the printed one everywhere below where it says `<VAULT2>`.

`agent:dry` and `attack:dry` leave proposal files in `runtime/` that were never sent. That is fine: the next `agent:once` / `hold:once` only send the latest one.

### A7. Dashboard shows the past
```
npm run dashboard:api      # terminal 1, keep open
npm run dashboard:ui       # terminal 2, keep open
```
Open http://localhost:3000/?view=dashboard (first load takes about 7 s). You should already see the **past** runs, from the chain and from committed evidence:
- vault txId 1–14 with Etherscan links (setup, swaps txId 9 and 10, review hold txId 14 CANCELLED BY OWNER)
- the earlier attack: **BLOCKED BY GUARD** (`0x1b8a…c242`) and **REJECTED BY BROADCASTER** (never sent)
- the earlier incident report with its `incident_hash`

Status should be **ACTIVE**, vault `vault-01.osiris.eth`. If you see "Osiris API unreachable", terminal 1 is not running.

---

## Part B. Recording (in this order)

Keep three terminals: 1 = dashboard API, 2 = dashboard UI, 3 = commands. The dashboard refreshes by itself every 15 s; switch to the browser after each step.

**Getting links for owner transactions:** agent and attack txs get their Etherscan link on the dashboard automatically. Owner txs (cancel, retire, migrate, setup) print `tx 0x…`. Paste each hash into `evidence/LOG.md` (a new table row is fine) and the dashboard links it on its next refresh.

### B1. Normal trade (agent works inside the rules)
```
npm run agent:once
```
Expect: Gemini's decision, `key AGENT`, broadcaster `ALLOW` → `SENT`, a tx link, vault USDC goes up. Dashboard: new **EXECUTED** swap, USDC balance up, hourly cap bar moves.

### B2. Attack (hijacked agent, prompt injection)
```
npm run attack:once
```
Expect: `USDC.transfer(attacker)` → `GUARD_REJECTED_ONCHAIN` (revert `NoPermission`) with a tx link; the attacker-recipient swap → `REJECT`, never sent. Dashboard: **BLOCKED BY GUARD** + **REJECTED BY BROADCASTER**, balances unchanged.

### B3. Review hold (untrusted news → human decides)
```
npm run hold:once
```
Expect: verdict `HELD_ONCHAIN`, a `holdTxId` (e.g. 15). Dashboard: status **ALERT**, row **HELD FOR REVIEW**.
```
npm run hold:list                                         # shows the pending txId and the decoded swap
npx tsx scripts/hold-review.ts --cancel <txId>            # dry run: must end CANCELLED
npx tsx scripts/hold-review.ts --cancel <txId> --send     # OWNER cancels
```
Dashboard: row turns **CANCELLED BY OWNER**, status back to **ACTIVE**. (Retire refuses while a hold is pending, so always cancel.)

### B4. Forensic incident report (read-only AI)
```
npm run incident:report
```
Expect: a report in `docs/incidents/`, `flagged_recipient 0x3f9dA161…8105`, and an **`incident_hash`**. Write the hash down (needed in B6). Dashboard: the incident card updates.

### B5. Retire vault-01 (owner)
```
npm run retire:dry                    # must PASS
npx tsx scripts/retire.ts --send      # tx 1 roles revoked, tx 2 allowlist cleared
```
Dashboard: status **PAUSED**, "agent role revoked, allowlist cleared", agent permissions **REVOKED**.

Then show the retired agent cannot trade:
```
npm run retire:attempt
```
Expect: the vault rejects it on-chain (agent no longer has a role). Dashboard: **BLOCKED BY GUARD**.

### B6. ENS: mark vault-01 retired (owner, in the ENS app)
In https://sepolia.app.ens.domains with the OWNER wallet, on `vault-01.osiris.eth` set text records:
- `status` = `RETIRED`
- `flagged_recipient` = `0x3f9dA161ee0b8ffCC90203C9919bA8bD5A598105`
- `incident_hash` = the hash from B4

Dashboard: reason shows `ENS status=RETIRED`.

### B7. Respawn vault-02 (owner)
```
npx tsx scripts/respawn.ts --send
npx tsx scripts/setup-vault.ts --vault <VAULT2> --keyset 2           # dry run: must PASS
npx tsx scripts/setup-vault.ts --vault <VAULT2> --keyset 2 --send    # Uniswap allowlist + AGENT_2 SIGN only
```

### B8. Migrate funds through the guard (owner approves)
```
npx tsx scripts/migrate.ts --to <VAULT2>           # dry run: must PASS
npx tsx scripts/migrate.ts --to <VAULT2> --send    # role add, whitelist, transfers, clear, revoke
```
Expect: WETH and USDC move to vault-02, vault-01's allowlist ends empty.

Then give vault-02's WETH allowance to the router (setup step 3 only runs once vault-02 holds WETH):
```
npx tsx scripts/setup-vault.ts --vault <VAULT2> --keyset 2 --send
npx tsx scripts/read-vault.ts --vault <VAULT2> --keyset 2           # all checks PASS
```

### B9. ENS repoint (owner only, in the ENS app)
- Create subname `vault-02.osiris.eth`, ETH address = `<VAULT2>`, text `status` = `ACTIVE`.
- On `guard.osiris.eth` change the **ETH address** to `<VAULT2>`. Leave `max_trade`, `hourly_cap`, `allowed_router` as they are.

```
npm run ens:check     # guard.osiris.eth -> <VAULT2>: PASS
```
Dashboard: reload; it now shows **vault-02.osiris.eth**, ACTIVE, with the migrated balances. (Nothing in the app changed: the dashboard and agent just follow ENS.)

### B10. Agent trades from vault-02
```
npm run agent:once
```
Expect: `key AGENT_2` (the fresh key; the old agent key has no power anywhere), `ALLOW` → `SENT`. Dashboard: **EXECUTED** swap on vault-02.

---

## Part C. After the recording
```
npm run evidence:attempts     # copies this run's broadcaster results (no signed calldata) into evidence/attempts
```
- Add all tx hashes from Part B to `evidence/LOG.md`.
- Last: deploy the dashboard to Vercel, see `docs/DEPLOY_VERCEL.md`.
- Tell Sridharan: the vault-02 address, the new `incident_hash`, and that `docs/incidents/`, `evidence/` changed, so he can commit.

## If something goes wrong
| Symptom | Fix |
|---|---|
| Dashboard "Osiris API unreachable" | Terminal 1 stopped: `npm run dashboard:api` |
| "Found another Vite dev process" | A dashboard UI is already running: use it, or close it first |
| Gemini 503 / 429 | It retries by itself; if it still fails, run the same command again |
| `retire` refuses: pending requests | Cancel the hold first (B3) |
| A dry run fails | Stop. Do not send. Copy the output to Sridharan |
| `insufficient funds` | Top up that wallet with Sepolia ETH (A4) |
