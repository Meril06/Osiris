# Addresses: Ethereum Sepolia (chain id 11155111)

Status key:
- **VERIFIED (owner)**: checked on sepolia.etherscan.io by the owner. Code present and name matches.
- **VERIFY**: still needs a check on Etherscan or the Uniswap deployments page before it can be relied on.
- **UNVERIFIED**: not yet checked.

| Contract | Address | Source | Status |
|---|---|---|---|
| Bloxchain BasicFactory | `0xd0b7fb73518a6f02a06213c909ecb9f410c48da8` | `docs/BLOXCHAIN_NOTES.md` §1 (`official-deployed-addresses.json`, catalog `createx-v1.1.0`) | VERIFIED (owner, task 0.6) |
| Bloxchain BasicAccount (clone template) | `0xcd82b509a099b69e612ebc8c20bbe9f900b17402` | `docs/BLOXCHAIN_NOTES.md` §1 (`createx-v1.1.0`) | VERIFIED (owner): verified source BasicAccount.sol (v0.8.35). Implementation that vault-01 clones (EIP-1167). Constructor disables initializers, so it is a clone source, not a usable vault |
| Bloxchain EngineBlox | `0x3500b5a7b73d691b32cec7bb7346dc16e78808a3` | `docs/BLOXCHAIN_NOTES.md` §1 (`createx-v1.1.0`) | VERIFIED (owner, task 0.6) |
| Bloxchain SecureOwnableDefinitions | `0x45daf8a1ad56f9d6095df38e562dddcdbc2652e7` | `docs/BLOXCHAIN_NOTES.md` §1 (`createx-v1.1.0`) | VERIFIED (owner, task 0.6) |
| Bloxchain RuntimeRBACDefinitions | `0xebf95ea80e5a5576f49b1458babbe5694e01c895` | `docs/BLOXCHAIN_NOTES.md` §1 (`createx-v1.1.0`) | VERIFIED (owner, task 0.6) |
| Bloxchain GuardControllerDefinitions | `0xc3978841885f8c6f7b408b7264c63842d66d0b2c` | `docs/BLOXCHAIN_NOTES.md` §1 (`createx-v1.1.0`) | VERIFIED (owner, task 0.6) |
| Uniswap v3 Factory | `0x0227628f3F023bb0B980b67D528571c95c6DaC1c` | QuickNode Sepolia guide; used in `check:pool` run | VERIFIED (owner, task 0.6: "Uniswap V3 Sepolia contracts") |
| Uniswap v3 SwapRouter02 | `0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E` | Project brief; `check:pool` confirmed factory and WETH9 wiring | VERIFIED (owner): Etherscan name SwapRouter02, verified source (v0.7.6), constructor matches. Not an upgradeable proxy: "Read as Proxy" shows implementation = same address, and the read functions (WETH9, factory, factoryV2, positionManager, checkOracleSlippage) are SwapRouter02's own. Contract is called directly |
| Uniswap v3 QuoterV2 | `0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3` | Uniswap Sepolia reference list; used in 0.7 quote run (block 12279950) | VERIFIED (owner): verified source on Etherscan, name QuoterV2; quote method "Quote Exact Input" seen in transaction history |
| WETH | `0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14` | Common Sepolia WETH9; used in `check:pool` run | VERIFIED (owner): contract name WETH9, verified source (v0.4.19); token name "Wrapped Ether", symbol WETH, 18 decimals. Not a proxy |
| USDC | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | Circle Sepolia USDC; used in `check:pool` run | VERIFIED (owner): FiatTokenProxy (Circle, verified source v0.6.12). Implementation `0xDa317C1d3E835dD5F1BE459006471aCAA1289068` is FiatTokenV2_2. Read via Read as Proxy on the proxy address: symbol() = USDC, decimals() = 6 |
| ENS (Sepolia) | Use https://sepolia.app.ens.domains and the ENSv2 deployments page | docs.ens.domains | UNVERIFIED (needed for M2, not M0) |

Official Bloxchain list: https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json. Re-check it before M2; it takes precedence over this table.

D19 (approved 2026-12-05): the six Bloxchain rows were updated from catalog `createx-v1.1.0`. The previous addresses came from the archived catalog `createx-v1`.

## Project addresses (fill as you deploy)

| Item | Address | Tx | Status |
|---|---|---|---|
| OWNER (human) | `0xfbe1390B783589d2e62603d46b2E5db55a3fe154` | none | Public address only. Matches vault-01 creator |
| BROADCASTER (bot) | `0x0c0438C0bf49497BDD0b55A14A546E9321e9cfb4` | none | Public address only. On vault-01 broadcaster list (`read-vault.ts`, block 12281283). Sender of the reverted guard batch (`0xfc19b794…a3a0b9b`) |
| AGENT (bot) | `0xcD9B7303C1949c85aC97423499a985736B63a83C` | none | Public address only. Must not hold owner or broadcaster roles (D8) |
| vault-01 | `0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C` | deploy tx `0xe50112402fefca79b0d6320bae0f090cf702c85c93fdd2b86b7b163b118a9d96` | VERIFIED (owner): Minimal Proxy (EIP-1167) to `0xcD82…900b17402`; creator `0xfbe1390B…55a3fe154` = OWNER wallet; deploy tx status Success. Broadcaster list not yet checked (see `scripts/read-vault.ts`) |
| vault-02 | `0xc02181475D85008B895988409EB96c3917280692` (predicted) | TODO | Not deployed. Deterministic address from `scripts/respawn.ts` (official BasicFactory `predictClone(OWNER, OWNER, index 0, salt 0)`); confirmed only after the mint |
| ATTACKER (demo) | TODO(owner) | none | Not created |

Note: the vault-01 broadcaster authorization check (`scripts/read-vault.ts`) is still pending. See `STATUS.md` blockers.