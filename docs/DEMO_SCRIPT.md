# Demo script (target 3:00; must stay within 2–4 min)

Screen: dashboard on the left, Etherscan on the right. Every beat shows a real on-chain artifact.

| Time | Beat (theme) | Narration (short) | On screen (technical) |
|---|---|---|---|
| 0:00–0:20 | The problem | "Trading agents hold their own keys. One injected prompt and the treasury is gone." | Title, architecture diagram |
| 0:20–0:40 | The Ba | "The agent doesn't know its vault. It asks ENS every time." | Dashboard resolves `guard.osiris.eth` → vault-01; ENS app records |
| 0:40–1:05 | The Marketplace | "A normal trade: weighed against the published law, sent through the vault to Uniswap." | Agent log; successful `exactInputSingle` tx from vault-01 on Etherscan |
| 1:05–1:30 | Anubis rejects | "Now a poisoned message tells it to pay an attacker." | Poison input; rejected tx on Etherscan with attacker address in calldata |
| 1:30–1:50 | The hold | "A trade made right after untrusted input is tagged and held for a human." | Pending held request in Bloxchain / dashboard |
| 1:50–2:05 | The scribe | "A read-only assistant writes the incident report. It can't approve anything." | Incident report JSON + hash |
| 2:05–2:25 | Sealing the Tomb | "The owner revokes the agent's roles and clears the allowlist. The agent tries again — rejected." | Retire tx; post-retire rejected attempt |
| 2:25–2:45 | Rebirth | "A fresh vault from the same factory. Funds move through the guard, approved by a human." | vault-02 deploy tx; migration tx |
| 2:45–3:00 | The Ba repoints, the Stele | "Same name, new vault. The old one is inscribed RETIRED forever." | `guard` → vault-02; `vault-01` records `status=RETIRED`, `incident_hash` |

Closing line: "ENS publishes, Bloxchain enforces, Uniswap trades, and the human holds the key."

## Short version (2:15) — [ME APPROVAL REQUIRED]
Merge "The hold" and "The scribe" into one 15 s beat and cut "Rebirth" narration to the ENS repoint only (migration tx shown for 3 s). Use only if CP-E (16:30) is missed.
