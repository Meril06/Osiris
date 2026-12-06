# Evidence log

Append after every milestone. Screenshots go in `evidence/` as `M<n>-<short-name>.png`.

| Time (IST) | Milestone | What | Tx hash / link | Screenshot |
|---|---|---|---|---|
| | | | | |

## 0.7: WETH/USDC pool check (2026-12-06)

### Run 1: liquidity only (block 12279935)

Command: `npx tsx scripts/check-pool.ts` (no `--quoter`)
Result: liquidity confirmed on fee tiers 500, 3000, and 10000. Quotes skipped because QuoterV2 was not yet verified.

```
Chain: Sepolia (11155111), block 12279935

Contract code check:
  factory       0x0227628f3F023bb0B980b67D528571c95c6DaC1c  code present
  swapRouter02  0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E  code present
  weth          0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14  code present
  usdc          0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238  code present

SwapRouter02 wiring:
  factory() = 0x0227628f3F023bb0B980b67D528571c95c6DaC1c  matches
  WETH9()   = 0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14  matches

Tokens: WETH (18 dec) / USDC (6 dec)

Pools (quote: 0.001 WETH -> USDC):
  fee 500: pool 0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1
    in-range liquidity: 13261326260023294
    reserves: 101.089026728539328273 WETH, 54201127.58107 USDC
    spot price: ~46735.4 USDC per WETH (tick 168796)
    quote: skipped (pass --quoter <QuoterV2 address> once verified)
  fee 3000: pool 0x6Ce0896eAE6D4BD668fDe41BB784548fb8F59b50
    in-range liquidity: 8807856205547672
    reserves: 54.785928823938695627 WETH, 3856023.234408 USDC
    spot price: ~46901.1 USDC per WETH (tick 168760)
    quote: skipped (pass --quoter <QuoterV2 address> once verified)
  fee 10000: pool 0x6418EEC70f50913ff0d756B48d32Ce7C02b47C47
    in-range liquidity: 438501240155333006
    reserves: 1061.073526947771437079 WETH, 37819273.279447 USDC
    spot price: ~47162.9 USDC per WETH (tick 168705)
    quote: skipped (pass --quoter <QuoterV2 address> once verified)

RESULT: 3 fee tier(s) with in-range liquidity. Pick the tier with the best quote/reserves (D13).
```

### Run 2: with quotes (block 12279950)

Command: `npx tsx scripts/check-pool.ts --quoter 0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3`
QuoterV2 name on Etherscan: QuoterV2 (Contract tab, verified source; quote method "Quote Exact Input" seen in transaction history)
Result: all three tiers returned a quote for 0.001 WETH.
Selected fee tier: 3000 (D13-A). Reason: returns the most USDC of the three tiers (46.759314), with reserves of 54.79 WETH, which is enough depth for the demo trade sizes. Tier 10000 has deeper reserves but returns less USDC (46.691221).

```
Chain: Sepolia (11155111), block 12279950

Contract code check:
  factory       0x0227628f3F023bb0B980b67D528571c95c6DaC1c  code present
  swapRouter02  0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E  code present
  weth          0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14  code present
  usdc          0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238  code present
  quoterV2      0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3  code present

SwapRouter02 wiring:
  factory() = 0x0227628f3F023bb0B980b67D528571c95c6DaC1c  matches
  WETH9()   = 0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14  matches

Tokens: WETH (18 dec) / USDC (6 dec)

Pools (quote: 0.001 WETH -> USDC):
  fee 500: pool 0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1
    in-range liquidity: 13261326260023294
    reserves: 101.089062728539328273 WETH, 54201125.899438 USDC
    spot price: ~46735.4 USDC per WETH (tick 168796)
    quote: 0.001 WETH -> 46.711231 USDC (ticks crossed 1, gas ~98354)
  fee 3000: pool 0x6Ce0896eAE6D4BD668fDe41BB784548fb8F59b50
    in-range liquidity: 8807856205547672
    reserves: 54.78591922653563193 WETH, 3856023.691529 USDC
    spot price: ~46901.2 USDC per WETH (tick 168760)
    quote: 0.001 WETH -> 46.759314 USDC (ticks crossed 1, gas ~114163)
  fee 10000: pool 0x6418EEC70f50913ff0d756B48d32Ce7C02b47C47
    in-range liquidity: 438501240155333006
    reserves: 1061.073526947771437079 WETH, 37819273.279447 USDC
    spot price: ~47162.9 USDC per WETH (tick 168705)
    quote: 0.001 WETH -> 46.691221 USDC (ticks crossed 0, gas ~98236)

RESULT: 3 fee tier(s) with in-range liquidity. Pick the tier with the best quote/reserves (D13).
```
## 0.8: vault-01 role check (2026-12-06)

Read-only role check on vault-01 to test the "broadcaster mismatch" hypothesis for the
guard-batch revert (`0xfc19b794…a3a0b9b`, Fail, empty data, 1,455,230 / 1,500,000 gas).
Command: `npx tsx scripts/read-vault.ts 0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C`

```
Vault:        0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C
Network:      Sepolia (11155111), block 12280946

Vault state:
  owner():                0xfbe1390B783589d2e62603d46b2E5db55a3fe154
  getBroadcasters():
                          0x0c0438C0bf49497BDD0b55A14A546E9321e9cfb4
  getRecovery():          0xfbe1390B783589d2e62603d46b2E5db55a3fe154
  getTimeLockPeriodSec(): 86400 seconds (~1.00 days)

My wallets vs vault roles:
  OWNER       0xfbe1390B783589d2e62603d46b2E5db55a3fe154  is owner? yes  in broadcaster list? no   -> MATCH
  BROADCASTER 0x0c0438C0bf49497BDD0b55A14A546E9321e9cfb4  is owner? no   in broadcaster list? yes  -> MATCH
  AGENT       0xcD9B7303C1949c85aC97423499a985736B63a83C  is owner? no   in broadcaster list? no   -> MATCH
```

**Conclusion:** the BROADCASTER wallet is a vault broadcaster. The broadcaster-mismatch
hypothesis is ruled out. Follow-up simulation (`scripts/simulate-guard-batch.ts`, no tx sent):
the guard batch returns empty revert data (OOG) at gas 1,500,000 and succeeds at 10,000,000
and 30,000,000; `estimateGas` = 5,624,264. The original 1.5M limit was too low.

```
BATCH guard register=0x04e45aaf target=0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E
  gas   1,500,000 -> empty
  gas  10,000,000 -> OK
  gas  30,000,000 -> OK
  estimateGas       -> 5624264
BATCH role  CREATE_ROLE(AGENT)+ADD_WALLET+ADD_FUNCTION_TO_ROLE
  gas   1,500,000 -> empty
  gas  10,000,000 -> OK
  gas  30,000,000 -> OK
  estimateGas       -> 4617803
```
