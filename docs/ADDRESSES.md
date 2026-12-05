# Addresses — Ethereum Sepolia (chain id 11155111)

All rows are **UNVERIFIED** until you check them on https://sepolia.etherscan.io (contract code present, name matches) and fill "Verified by".

| Contract | Address | Source | Status / verified by |
|---|---|---|---|
| Bloxchain BasicFactory | `0xd0b7fb73518a6f02a06213c909ecb9f410c48da8` | `docs/BLOXCHAIN_NOTES.md` §1 (from `official-deployed-addresses.json`, catalog `createx-v1.1.0`) | VERIFIED |
| Bloxchain BasicAccount | `0xcd82b509a099b69e612ebc8c20bbe9f900b17402` | `docs/BLOXCHAIN_NOTES.md` §1 (from `official-deployed-addresses.json`, catalog `createx-v1.1.0`) | VERIFIED (clone template in createx-v1.1.0; implementation vs clone: VERIFY) |
| Bloxchain EngineBlox | `0x3500b5a7b73d691b32cec7bb7346dc16e78808a3` | `docs/BLOXCHAIN_NOTES.md` §1 (from `official-deployed-addresses.json`, catalog `createx-v1.1.0`) | VERIFIED |
| Bloxchain SecureOwnableDefinitions | `0x45daf8a1ad56f9d6095df38e562dddcdbc2652e7` | `docs/BLOXCHAIN_NOTES.md` §1 (from `official-deployed-addresses.json`, catalog `createx-v1.1.0`) | VERIFIED |
| Bloxchain RuntimeRBACDefinitions | `0xebf95ea80e5a5576f49b1458babbe5694e01c895` | `docs/BLOXCHAIN_NOTES.md` §1 (from `official-deployed-addresses.json`, catalog `createx-v1.1.0`) | VERIFIED |
| Bloxchain GuardControllerDefinitions | `0xc3978841885f8c6f7b408b7264c63842d66d0b2c` | `docs/BLOXCHAIN_NOTES.md` §1 (from `official-deployed-addresses.json`, catalog `createx-v1.1.0`) | VERIFIED |
| Uniswap v3 SwapRouter02 | `0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E` | Your brief; matches third-party recipe | VERIFIED |
| Uniswap v3 Factory | `0x0227628f3F023bb0B980b67D528571c95c6DaC1c` | QuickNode Sepolia guide | VERIFIED |
| Uniswap v3 QuoterV2 | TODO(me) | Uniswap deployments page | UNVERIFIED |
| WETH | `0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14` | Common Sepolia WETH9 | VERIFIED |
| USDC | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | Circle Sepolia USDC | VERIFIED |
| ENS (Sepolia) | Use https://sepolia.app.ens.domains and the ENSv2 deployments page | docs.ens.domains | UNVERIFIED |

Official Bloxchain list: https://github.com/PracticalParticle/Bloxchain-Protocol/blob/main/official-deployed-addresses.json — re-check it in M0; it wins over this table.

The six Bloxchain rows were updated on 2026-12-05 under decision D19 (approved by the owner) from catalog `createx-v1.1.0`; the previous addresses came from the archived catalog `createx-v1`. Every address was copied verbatim from `docs/BLOXCHAIN_NOTES.md` §1 and no row has been verified — the owner checks each on Sepolia Etherscan and fills "Status". No address was missing from that file, so there is no TODO in the Bloxchain rows.

`docs/BLOXCHAIN_NOTES.md` does **not** contradict the Uniswap SwapRouter02, WETH or USDC rows, so they are unchanged. Its only comment on them is that the contract at the SwapRouter02 address is still unconfirmed to be SwapRouter02 (task 0.6, VERIFY IN M0).

## Project addresses (fill as you deploy)
| Item | Address | Tx |
|---|---|---|
| OWNER (human) | TODO(me) | — |
| BROADCASTER (bot) | TODO(me) | — |
| AGENT (bot) | TODO(me) | — |
| vault-01 | TODO(me) | TODO(me) |
| vault-02 | TODO(me) | TODO(me) |
| ATTACKER (demo) | TODO(me) | — |
