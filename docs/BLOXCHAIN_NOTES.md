# Bloxchain notes (M0 task 0.5)

Written 2026-12-05 by claude-code. Review pending.

## Sources
Everything below comes from the installed packages. Nothing is from memory.

| Package | Version | What it contains |
|---|---|---|
| `@bloxchain/contracts` | 2.0.0 (npm `latest`) | Solidity source (`core/`, `account/BasicAccount.sol`, `factory/BasicFactory.sol`), ABIs, artifacts, `official-deployed-addresses.json` |
| `@bloxchain/sdk` | 2.0.2 (npm `latest`) | TypeScript wrappers built on viem: `BasicFactory`, `SecureOwnable`, `RuntimeRBAC`, `GuardController`, `Definitions`, batch encoders, EIP-712 meta-tx helpers, revert decoding, `ENGINE_BLOX_EVENTS_ABI`, official-address helpers |

Both packages are published from the official repo, `github.com/PracticalParticle/Bloxchain-Protocol`. Their peer dependencies are `viem ^2.49.4` and `@bloxchain/contracts ^2.0.0`. The SDK recommends TypeScript 6.x.

The web docs at docs.bloxchain.app were **not** consulted. The Solidity source is the authority here. Paths below are relative to `node_modules/@bloxchain/contracts/`.

## Headline findings (read these first)

1. **The addresses in `docs/ADDRESSES.md` are stale.** All six Bloxchain addresses there belong to catalog `createx-v1`, archived 2026-12-01. The official Sepolia catalog is now `createx-v1.1.0`:

   | Contract | Current address (createx-v1.1.0) |
   |---|---|
   | BasicFactory | `0xd0b7fb73518a6f02a06213c909ecb9f410c48da8` |
   | BasicAccount (clone template) | `0xcd82b509a099b69e612ebc8c20bbe9f900b17402` |
   | EngineBlox | `0x3500b5a7b73d691b32cec7bb7346dc16e78808a3` |
   | SecureOwnableDefinitions | `0x45daf8a1ad56f9d6095df38e562dddcdbc2652e7` |
   | RuntimeRBACDefinitions | `0xebf95ea80e5a5576f49b1458babbe5694e01c895` |
   | GuardControllerDefinitions | `0xc3978841885f8c6f7b408b7264c63842d66d0b2c` |

   Source: `official-deployed-addresses.json` (`catalog.contracts`, `networks.sepolia.status = "official"`). Use the SDK's `getOfficialBasicMint()` rather than hardcoding these.

2. **Minting on Sepolia uses about 76.7M gas.** The send limit must be 100M, set via `basicFactorySendGasLimit(network)` (`networks.sepolia.gas.BasicFactory`). At 1 gwei that is about 0.077 ETH per mint; at 5 gwei, about 0.38 ETH. The plan needs two or three mints (spike, vault-01, vault-02), so OWNER may need more than the planned 0.3 ETH.

3. **The `BasicAccount` timelock has a minimum of 1 day** (`MIN_TIME_LOCK_PERIOD = 1 days`, `MAX = 90 days`; `account/BasicAccount.sol:30-33,110-114`). A held request cannot release on its own in under 24 h. The owner can still approve it at any time through the meta-tx path (see A3).

4. **The guard checks only the target address per function selector. It never inspects calldata.** A poisoned `exactInputSingle` call to the allowlisted SwapRouter02 with `recipient = attacker` passes the guard and **executes**. See A7 and D2.

5. **A guard rejection reverts the whole transaction and leaves no on-chain record.** Held, cancelled and inner-failed transactions do leave records. See A5 and D4.

6. **Every owner config change is an owner-signed meta-tx that a broadcaster must submit.** The owner cannot submit role or allowlist changes alone. See A1, A2 and D16.

## Answers to A1–A8

### A1. One owner tx can revoke all execution roles and clear the allowlist: **NOT FOUND**
- Role changes and allowlist changes use two separate entry points:
  - `roleConfigBatchRequestAndApprove(metaTx)` runs `executeRoleConfigBatch` (`core/access/RuntimeRBAC.sol:90,115`).
  - `guardConfigBatchRequestAndApprove(metaTx)` runs `executeGuardConfigBatch` (`core/execution/GuardController.sol:310,328`).
- Both execution functions are `_validateExecuteBySelf()` only. Routing one through the other via `requestAndApproveExecution` is blocked by `_validateNotInternalFunction` (`GuardController.sol:281-300`).
- **Minimum is two transactions**, each signed by OWNER and submitted by a BROADCASTER (`_validateBroadcaster(msg.sender)`):
  1. An RBAC batch with `REVOKE_WALLET` (agent) and, optionally, `REMOVE_FUNCTION_FROM_ROLE` / `REMOVE_ROLE`.
  2. A guard batch with `REMOVE_TARGET_FROM_WHITELIST` (router) and, optionally, `UNREGISTER_FUNCTION(exactInputSingle, false)`.
- Pending requests are **not** auto-cancelled. However, approval re-checks the whitelist (`core/lib/EngineBlox.sol:485,566`), so clearing the whitelist neutralises them while it stays clear. If the whitelist is ever re-filled (for example during the D6 migration), old pending requests become approvable again unless they are cancelled first: `cancelTimeLockExecutionWithMetaTx`, owner-signed and broadcaster-submitted.
- Feeds **D7** and **D6**.

### A2. An emergency / fast-path role or action exists: **PARTIAL**
- There is no pause and no dedicated emergency role. (The protected roles are only `OWNER_ROLE`, `BROADCASTER_ROLE` with up to 3 wallets, and `RECOVERY_ROLE`; `EngineBlox.sol:295-297`.)
- The fast path does exist. Owner-signed config batches use `requestAndApprove`, which executes in the same transaction with no timelock (`EngineBlox.sol:592-621`). Revoking the agent takes effect in the block where the broadcaster submits it.
- Caveat: it **needs a live broadcaster**. See **D16**.

### A3. Time delay is configurable per action: **NOT FOUND as per-action; two per-request paths CONFIRMED**
- The timelock is a single per-account value, `timeLockPeriodSec`. `releaseTime = block.timestamp + timeLockPeriodSec` (`EngineBlox.sol:811`). It is 1–90 days on `BasicAccount`.
- The plan's function names exist, plus their meta-tx variants:
  - `executeWithTimeLock(address,uint256,bytes4,bytes,uint256,bytes32)` creates a PENDING record (`GuardController.sol:113`).
  - `approveTimeLockExecution(uint256)` runs it only after `releaseTime` (`EngineBlox.sol:486`).
  - `cancelTimeLockExecution(uint256)`.
  - `approveTimeLockExecutionWithMetaTx(metaTx)`: **timelock intentionally not enforced** (`EngineBlox.sol:557-560`). This is the owner's "approve the held trade now" action.
  - `cancelTimeLockExecutionWithMetaTx(metaTx)`.
  - `requestAndApproveExecution(metaTx)`: the immediate path with no hold (`GuardController.sol:252`).
- `executeWithTimeLock` has **no meta-tx variant** (its schema supports only `EXECUTE_TIME_DELAY_REQUEST`; `GuardControllerDefinitions.sol:158-168`). Whoever files a hold must send the transaction directly from a wallet whose role has `EXECUTE_TIME_DELAY_REQUEST` on both `executeWithTimeLock` and `exactInputSingle`. See **D17**.

### A4. Native amount caps exist: **NOT FOUND**
- Validation covers role permissions, the target whitelist and the meta-tx fields (nonce, deadline, chain id, `maxGasPrice`). Nothing checks the value of an execution parameter.
- Per-selector "hooks" exist in storage (`EngineBlox.setHook`, `EngineBlox.sol:1559`), but `BasicAccount` only has an internal `_setHook` (`BaseStateMachine.sol:302`) and nothing calls hooks during execution.
- D1 option A is therefore unavailable.

### A5. Exact event names: **CONFIRMED**
| Event | Emitted when | Source |
|---|---|---|
| `TransactionEvent(uint256 indexed txId, bytes4 indexed functionHash, TxStatus status, address indexed requester, address target, bytes32 operationType, bytes32 resultHash)` | Request (PENDING), cancel (CANCELLED), execution end (COMPLETED / FAILED) | `EngineBlox.sol:251,2141-2169` |
| `TxExecutionResult(uint256 indexed txId, bytes result)` | Execution end only | `EngineBlox.sol:264,2272` |
| `ComponentEvent(bytes4 indexed functionSelector, bytes data)` | Role / guard / ownership config changes (data is ABI-encoded action) | `core/base/BaseStateMachine.sol:51` |
| `EthReceived(address indexed sender, uint256 value)` | Plain ETH in | `core/pattern/Account.sol:33` |
| `BloxCloned(address indexed original, address indexed clone, address indexed initialOwner)` | Mint (on the factory) | `factory/BasicFactory.sol:106` |

- `TxStatus` values: `UNDEFINED, PENDING, EXECUTING, PROCESSING_PAYMENT, CANCELLED, COMPLETED, FAILED` (`EngineBlox.sol:67-75`).
- `TransactionEvent` is declared in a library, so it may be missing from the `BasicAccount` ABI. Decode it with the SDK's `ENGINE_BLOX_EVENTS_ABI`.
- **An inner failure is not a revert.** If the target call fails (for example the Uniswap swap reverts), the outer transaction still succeeds and the record becomes `FAILED` with both events (`EngineBlox.sol:683-694,2262-2266`). The SDK provides `waitForTransactionAndAssertInner` to detect this. M3 must use it; "mined" does not mean "swapped".
- **A guard rejection is a revert:** `TargetNotWhitelisted`, `NoPermission` or `SignerNotAuthorized` revert the whole transaction, leaving no record and no event. Feeds **D4**.

### A6. Taint routing can pick the delayed path per request: **PARTIAL**
- Each request independently takes either the immediate path (`requestAndApproveExecution`) or the hold (`executeWithTimeLock`). Nothing on-chain knows about taint. The choice belongs to whoever builds and submits the transaction.
- Separately, the protocol refuses a `FunctionPermission` that holds both meta-sign and meta-execute actions (`ConflictingMetaTxPermissions`, `EngineBlox.sol:2527-2557`). This enforces signer and broadcaster separation per role (consistent with D8).
- Feeds **D5** and **D17**.

### A7. Allowlist is per function selector: **CONFIRMED (target per selector; calldata not inspected)**
- Storage is `functionTargetWhitelist[bytes4 selector] -> AddressSet` (`EngineBlox.sol:201`).
- `_validateTargetWhitelist(selector, target)` reverts `TargetNotWhitelisted(target, selector)` unless the target is in the set (`EngineBlox.sol:1471-1502`). It runs at request and again at approval.
- An empty set means deny-all. `target == address(this)` is always allowed for registered selectors. `NATIVE_TRANSFER_SELECTOR` destinations are **not** gated (`EngineBlox.sol:1483`), so never grant the agent role native-transfer permission.
- Neither the parameters (the `recipient` and `amountIn` fields of `exactInputSingle`) nor the token spender in `approve` are checked. Feeds **D1, D2, D3**.
- `exactInputSingle` must first be registered with a guard batch action `REGISTER_FUNCTION` before it can be whitelisted (`GuardController.sol:383-392`).
- Computed selector for SwapRouter02's `exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))` is `0x04e45aaf` (viem `toFunctionSelector`). The older SwapRouter variant with a `deadline` field is `0x414bf389`. That the contract at `0x3bFA…e48E` is SwapRouter02 is still unverified (task 0.6).

### A8. `BasicAccount` supports ERC-1271 (`isValidSignature`): **NOT FOUND**
- There is no `isValidSignature` and no `IERC1271` anywhere in the contracts package. Plan decision **D12** falls back to B (skip ENSIP-28).

## Other facts M1–M5 will need
- **Mint:** `BasicFactory.cloneBlox(initialOwner, broadcaster, recovery, timeLockPeriodSec, …)` or `cloneBloxDeterministic`. The **caller must be `initialOwner`**, so the OWNER wallet sends the mint (`factory/BasicFactory.sol:167,194`; SDK README).
- **Permissions for the agent's immediate swap (`requestAndApproveExecution`):**
  - The agent role (signer) needs `SIGN_META_REQUEST_AND_APPROVE` on both `requestAndApproveExecution` and `exactInputSingle`.
  - The submitting broadcaster needs `EXECUTE_META_REQUEST_AND_APPROVE` on both (`EngineBlox.sol:599,1859-1863`).
  - The broadcaster already has it on the handler by default (`GuardControllerDefinitions.sol:466-473`). The `exactInputSingle` grant must be added with `ADD_FUNCTION_TO_ROLE`, which is allowed on protected roles (`RuntimeRBAC.sol:216-227`).
- **Meta-tx fields:** signer nonce, `deadline`, `chainId`, `maxGasPrice` (`tx.gasprice` cap), and `handlerContract == vault`. Signing is EIP-712 with domain name `"Bloxchain"`, version `"1.1.0"`.
- **Role-gated views:** most views revert for callers without a role, including `getTransaction`, `getPendingTransactions`, `getAuthorizedWallets`, `getFunctionWhitelistTargets` and `getSignerNonce` (`BaseStateMachine.sol:416-588`). The dashboard can `eth_call` with `from` set to a role holder's public address (SDK: `BaseStateMachine.setReadSender()` / `readAs`), or read the public events. No key is needed either way.
- **Changing the broadcaster:** `updateBroadcasterRequest` (owner, direct call, timelocked) or `updateBroadcasterApprovalWithMetaTx` (owner signs, current broadcaster submits) (`core/security/SecureOwnable.sol:181,218`).

## ENS (M2 task 2.5, 2026-12-06, claude-code)
Sources: ENS docs pages `/ensv2/overview`, `/learn/deployments` (Sepolia ENSv2), `/ensv2/enhanced-access-control`,
`/ensv2/permissioned-resolver`, `/ensv2/subnames`, `/ensip/25`, `/ensip/26`; the ERC-8004 repo README +
`ERC8004SPEC.md` (github.com/erc-8004/erc-8004-contracts). Each on-chain fact below was checked read-only on Sepolia.

### ENSv2 status of `osiris.eth`: **CONFIRMED ENSv2**
- The legacy ENSv1 registry `0x0000…2e1e` has no owner, resolver or record for `osiris.eth` (`recordExists` = false).
- The Universal Resolver (`0xeEeE…EeEe`, viem's default, now an upgradable proxy) resolves `osiris.eth` to resolver
  `0x20df40F0B4e6434846F485d58413ce6097b7Cc41`. That is a 77-byte proxy whose ERC-1967 implementation slot is
  `0x115eb53F…2b2C`, the docs' Sepolia `PermissionedResolverImpl`. An unregistered `.eth` name resolves to no resolver.
- Subnames: ENSv2 offers (1) records for full names (`guard.osiris.eth`) written on the parent's resolver and
  resolved by wildcard (ENSIP-10), with no token, or (2) owned subname tokens through a `UserRegistry` attached with
  `setSubregistry()`. Today `guard.` and `vault-01.osiris.eth` reach the parent's resolver and return empty records
  (task 2.1–2.3 not done yet). `agent/src/ens.ts` works with either method because it reads through the Universal Resolver.
- With method (1), "who can repoint `guard`" = whoever holds `ROLE_SET_ADDRESS` on the parent resolver. That must be OWNER only.

### D10 Enhanced Access Control: **SUPPORTED (with one caveat)**
- The resolver is a PermissionedResolver, which supports per-text-key roles: `ROLE_SET_TEXT` (`1 << 4`), with resource
  = `keccak256(bytes(key))`. Grants go through `grantSetterRoles(setter, account)` and revokes through
  `revokeRoles(resource, ROLE_SET_TEXT, account)` (docs; ABI not fetched, VERIFY before use).
- Caveat (docs): "There is no per-name scoping". A grant for key `agent-context` lets the holder write `agent-context`
  on **every** name this resolver serves (`osiris.eth`, `guard.`, `vault-01.`). It is harmless for `agent-context`, but
  `addr`, `max_trade`, `hourly_cap`, `allowed_router`, `status`, `flagged_recipient` and `incident_hash` must never be delegated.

### D11 ENSIP-25 / ERC-8004: **REGISTRY FOUND on Sepolia**
- The official repo README lists the Ethereum Sepolia IdentityRegistry as `0x8004A818BFB912233c491871b3d84c89A494BD9e`
  (ReputationRegistry `0x8004B663056A597Dffe9eCcC1965A193B7388713`; no Validation Registry listed). On-chain it has proxy
  code, and `name()`/`symbol()` = `AgentIdentity`/`AGENT`. A second live contract `0x8004a609…8847` (`AID`) is not in
  the repo: do not use it.
- Registration: `register(string agentURI) returns (uint256 agentId)` mints an ERC-721 to `msg.sender` (spec). It
  should be sent by OWNER, not the agent key (the agent never writes identity or ENS).
- ENSIP-25 record on `guard.osiris.eth`: key `agent-registration[<ERC-7930 registry>][<agentId>]`, value `1`.
  ERC-7930 encoding, derived from the ENSIP-25 mainnet example
  (`0x0001 0000 01 01 14 <addr>` = version, eip155 type, chain-ref length, chain id, address length, address):
  Sepolia (chain id `0xaa36a7`, 3 bytes) gives `0x00010000 03 aa36a7 14 8004a818bfb912233c491871b3d84c89a494bd9e`
  (no spaces). VERIFY against ERC-7930 before writing the record.

### D12 ENSIP-28 / ERC-1271: **NOT SUPPORTED** (confirms A8)
- `BasicAccount.abi.json` has no `isValidSignature`, so the vault cannot give ERC-1271 consent. Option B (skip ENSIP-28).

### ENSIP-26 keys (for task 2.3)
- `agent-context`: any format suitable for agents (plain text, Markdown, YAML, JSON). This is the entry point.
- `agent-endpoint[<protocol>]`: a URL or `ipfs://` URI; protocols `mcp`, `a2a`, `web`. We use `agent-endpoint[web]` = dashboard URL.
