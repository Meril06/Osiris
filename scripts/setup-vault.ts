// AI-generated with claude-code, review pending (M1 deliverable: configure a vault idempotently).
//
// Reads the vault, works out which M1 config is missing, and builds only those batches:
//   1. guard batch (OWNER-signed): register + whitelist exactInputSingle -> SwapRouter02 (1.3),
//      register + whitelist approve -> WETH (D3-A)
//   2. role batch  (OWNER-signed): AGENT role + AGENT wallet + SIGN on exactInputSingle and
//      requestAndApproveExecution (1.2); BROADCASTER EXECUTE on exactInputSingle; OWNER SIGN and
//      BROADCASTER EXECUTE on approve (D3-A). The AGENT gets no approve, owner, broadcaster or recovery role.
//   3. approval    (OWNER-signed): WETH.approve(SwapRouter02, vault WETH balance) if the allowance is lower (1.4)
// The BROADCASTER submits each one. It never removes or changes an existing entry (that is retire's job, M5);
// a mismatching entry is reported and the script stops.
//
// NOT here (need owner decisions first, docs/DECISIONS.md): mint (vault-01 exists, D18-A; vault-02 is M6),
// 1.6 D1/D2 caps and recipient checks, D16 second broadcaster.
// M4b D21-A: exactInputSingle is registered with every action and the hold grants (SWAP_GRANTS) are added, so a new
// vault (vault-02) supports the review hold from the start. vault-01 was changed with scripts/reschema-swap.ts.
//
// Default is DRY-RUN. `--send` submits; it refuses unless eth_simulateV1 shows the inner status COMPLETED.
// Usage:
//   npx tsx scripts/setup-vault.ts                     # dry-run on vault-01
//   npx tsx scripts/setup-vault.ts --vault 0x... --send
// Keys: OWNER_PRIVATE_KEY (signs), BROADCASTER_PRIVATE_KEY (submits). AGENT is an address only.

import 'dotenv/config';
import { createWalletClient, encodeFunctionData, formatEther, http, type Address, type Hex, type PublicClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import {
  GUARD_CONTROLLER_FUNCTION_SELECTORS,
  GUARD_CONTROLLER_OPERATION_TYPES,
  GuardConfigActionType,
  RUNTIME_RBAC_FUNCTION_SELECTORS,
  RUNTIME_RBAC_OPERATION_TYPES,
  RoleConfigActionType,
  TxAction,
  createBitmapFromActions,
  encodeAddFunctionToRole,
  encodeAddTargetToWhitelist,
  encodeAddWallet,
  encodeCreateRole,
  encodeRegisterFunction,
  guardConfigBatchExecutionParams,
  roleConfigBatchExecutionParams,
} from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import runtimeRbacAbiJson from '@bloxchain/contracts/abi/RuntimeRBAC.abi.json' with { type: 'json' };
import {
  AGENT_ROLE,
  APPROVE_SELECTOR,
  APPROVE_SIG,
  BROADCASTER_ROLE,
  EXACT_INPUT_SINGLE_SELECTOR,
  EXACT_INPUT_SINGLE_SIG,
  GAS_GUARD,
  GAS_ROLE,
  OWNER_ROLE,
  REQUEST_AND_APPROVE_SELECTOR,
  SWAP_ACTIONS,
  SWAP_GRANTS,
  SWAP_ROUTER02,
  WETH,
  buildMetaTxCall,
  erc20Abi,
  errorName,
  fail,
  fnOf,
  innerStatuses,
  permBitmap,
  readKey,
  keysetArg,
  readSnapshot,
  roleOf,
  rpcUrl,
  sepoliaClient,
  vaultArg,
  walletAddress,
  type Grant,
  type VaultSnapshot,
} from './lib/vault.js';
import type { Abi } from 'viem';

const guardControllerAbi = guardControllerAbiJson as unknown as Abi;
const runtimeRbacAbi = runtimeRbacAbiJson as unknown as Abi;
const SIGN = TxAction.SIGN_META_REQUEST_AND_APPROVE;
const EXEC = TxAction.EXECUTE_META_REQUEST_AND_APPROVE;

interface Step {
  name: string;
  actions: string[];
  gas: bigint;
  build: () => Promise<Hex>;
}

interface Env {
  client: PublicClient;
  vault: Address;
  owner: Address;
  ownerKey: Hex;
  broadcaster: Address;
  broadcasterKey: Hex | undefined;
  agent: Address;
  send: boolean;
}

// ----------------------------------------------------------------------------- plan

function planGuard(env: Env, s: VaultSnapshot): Step | undefined {
  const actions: { actionType: GuardConfigActionType; data: Hex }[] = [];
  const names: string[] = [];
  const c = env.client;
  const swap = fnOf(s, EXACT_INPUT_SINGLE_SELECTOR);
  if (!swap) {
    actions.push({
      actionType: GuardConfigActionType.REGISTER_FUNCTION,
      // D21-A: all actions, so a held swap can be approved or cancelled.
      data: encodeRegisterFunction(c, env.vault, EXACT_INPUT_SINGLE_SIG, 'EXACT_INPUT_SINGLE', SWAP_ACTIONS as never),
    });
    names.push('REGISTER_FUNCTION exactInputSingle (all actions, D21-A)');
  }
  if (!swap?.targets.includes(SWAP_ROUTER02)) {
    actions.push({ actionType: GuardConfigActionType.ADD_TARGET_TO_WHITELIST, data: encodeAddTargetToWhitelist(c, env.vault, EXACT_INPUT_SINGLE_SELECTOR, SWAP_ROUTER02) });
    names.push('ADD_TARGET_TO_WHITELIST exactInputSingle -> SwapRouter02');
  }
  const appr = fnOf(s, APPROVE_SELECTOR);
  if (!appr) {
    actions.push({
      actionType: GuardConfigActionType.REGISTER_FUNCTION,
      data: encodeRegisterFunction(c, env.vault, APPROVE_SIG, 'ERC20_APPROVE', [SIGN, EXEC]),
    });
    names.push('REGISTER_FUNCTION approve');
  }
  if (!appr?.targets.includes(WETH)) {
    actions.push({ actionType: GuardConfigActionType.ADD_TARGET_TO_WHITELIST, data: encodeAddTargetToWhitelist(c, env.vault, APPROVE_SELECTOR, WETH) });
    names.push('ADD_TARGET_TO_WHITELIST approve -> WETH');
  }
  if (actions.length === 0) return undefined;
  return {
    name: 'guard batch',
    actions: names,
    gas: GAS_GUARD,
    build: () =>
      buildMetaTxCall(c, env.vault, {
        signerKey: env.ownerKey,
        handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_META_SELECTOR,
        operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_CONFIG_BATCH,
        target: env.vault,
        recordGasLimit: 8_000_000n,
        executionSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_EXECUTE_SELECTOR,
        executionParams: guardConfigBatchExecutionParams(c, env.vault, actions),
        abi: guardControllerAbi,
        functionName: 'guardConfigBatchRequestAndApprove',
      }),
  };
}

function planRole(env: Env, s: VaultSnapshot): Step | undefined {
  const c = env.client;
  const actions: { actionType: RoleConfigActionType; data: Hex }[] = [];
  const names: string[] = [];
  const agentRole = roleOf(s, AGENT_ROLE);
  if (!agentRole) {
    actions.push({ actionType: RoleConfigActionType.CREATE_ROLE, data: encodeCreateRole(c, env.vault, 'AGENT', 3n) });
    names.push('CREATE_ROLE AGENT');
  }
  if (!agentRole?.wallets.includes(env.agent)) {
    actions.push({ actionType: RoleConfigActionType.ADD_WALLET, data: encodeAddWallet(c, env.vault, AGENT_ROLE, env.agent) });
    names.push('ADD_WALLET AGENT <- agent');
  }
  // D21-A: swap grants (incl. hold file/approve/cancel) come from SWAP_GRANTS in lib/vault.ts.
  const grants: Grant[] = [
    ...SWAP_GRANTS,
    { label: 'AGENT requestAndApproveExecution SIGN', role: AGENT_ROLE, selector: REQUEST_AND_APPROVE_SELECTOR, actions: [SIGN] },
    { label: 'OWNER approve SIGN', role: OWNER_ROLE, selector: APPROVE_SELECTOR, actions: [SIGN] },
    { label: 'BROADCASTER approve EXECUTE', role: BROADCASTER_ROLE, selector: APPROVE_SELECTOR, actions: [EXEC] },
  ];
  for (const { label, role: hash, selector, actions: acts } of grants) {
    const role = hash === AGENT_ROLE ? agentRole : roleOf(s, hash);
    const have = permBitmap(role, selector);
    const want = createBitmapFromActions(acts as never);
    if (have === undefined) {
      actions.push({
        actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE,
        data: encodeAddFunctionToRole(c, env.vault, hash, { functionSelector: selector, grantedActionsBitmap: want }),
      });
      names.push(`ADD_FUNCTION_TO_ROLE ${label}`);
    } else if (have !== want) {
      fail(`${label}: existing permission bitmap ${have}, expected ${want}. Not changing it here (vault-01: run scripts/reschema-swap.ts, D21-A).`);
    }
  }
  if (actions.length === 0) return undefined;
  return {
    name: 'role batch',
    actions: names,
    gas: GAS_ROLE,
    build: () =>
      buildMetaTxCall(c, env.vault, {
        signerKey: env.ownerKey,
        handlerSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
        operationType: RUNTIME_RBAC_OPERATION_TYPES.ROLE_CONFIG_BATCH,
        target: env.vault,
        recordGasLimit: 8_000_000n,
        executionSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR,
        executionParams: roleConfigBatchExecutionParams(c, env.vault, actions),
        abi: runtimeRbacAbi,
        functionName: 'roleConfigBatchRequestAndApprove',
      }),
  };
}

function planApprove(env: Env, s: VaultSnapshot): Step | undefined {
  if (s.weth === 0n) {
    console.log('approval    skipped: vault holds no WETH (task 1.5, owner funds it)');
    return undefined;
  }
  if (s.allowance >= s.weth) return undefined;
  const full = encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [SWAP_ROUTER02, s.weth] });
  return {
    name: 'approval',
    actions: [`WETH.approve(SwapRouter02, ${s.weth} wei) (bounded to the vault balance)`],
    gas: GAS_GUARD,
    build: () =>
      buildMetaTxCall(env.client, env.vault, {
        signerKey: env.ownerKey,
        handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
        operationType: GUARD_CONTROLLER_OPERATION_TYPES.CONTROLLER_OPERATION,
        target: WETH,
        recordGasLimit: 200_000n,
        executionSelector: APPROVE_SELECTOR,
        executionParams: `0x${full.slice(10)}` as Hex,
        abi: guardControllerAbi,
        functionName: 'requestAndApproveExecution',
      }),
  };
}

// ----------------------------------------------------------------------------- run

async function runStep(env: Env, step: Step): Promise<boolean> {
  console.log(`\n== ${step.name} ==`);
  for (const a of step.actions) console.log(`  ${a}`);
  const data = await step.build();
  try {
    await env.client.call({ account: env.broadcaster, to: env.vault, data, gas: step.gas });
  } catch (e) {
    console.log(`  outer sim   ${errorName(e)}`);
    return false;
  }
  const statuses = await innerStatuses(env.client, env.broadcaster, env.vault, data, step.gas);
  const inner = statuses[statuses.length - 1] ?? 'NONE';
  console.log(`  inner sim   gas ${step.gas}: [${statuses.join(' -> ')}]`);
  if (inner !== 'COMPLETED') {
    console.log(`  NOT SENDING: inner execution would end ${inner}`);
    return false;
  }
  if (!env.send) {
    console.log('  dry-run: not sent');
    return true;
  }
  if (!env.broadcasterKey) fail('BROADCASTER_PRIVATE_KEY required to send');
  const gasPrice = await env.client.getGasPrice();
  const bal = await env.client.getBalance({ address: env.broadcaster });
  console.log(`  broadcaster ${formatEther(bal)} ETH, worst case ${formatEther(step.gas * gasPrice)} ETH`);
  if (bal < step.gas * gasPrice) fail('broadcaster cannot cover the gas');
  const wallet = createWalletClient({ account: privateKeyToAccount(env.broadcasterKey), chain: sepolia, transport: http(rpcUrl()) });
  const hash = await wallet.sendTransaction({ to: env.vault, data, gas: step.gas });
  const receipt = await env.client.waitForTransactionReceipt({ hash });
  console.log(`  tx          ${hash}`);
  console.log(`  link        https://sepolia.etherscan.io/tx/${hash}`);
  console.log(`  status      ${receipt.status}, gasUsed ${receipt.gasUsed}`);
  return receipt.status === 'success';
}

async function main(): Promise<void> {
  const send = process.argv.includes('--send');
  const vault = vaultArg();
  const ownerKey = readKey('OWNER') ?? fail('OWNER_PRIVATE_KEY required (signs config)');
  const owner = privateKeyToAccount(ownerKey).address;
  const gen = keysetArg(); // M6: --keyset 2 = vault-02's fresh BROADCASTER_2 / AGENT_2 (§2.7b)
  const broadcasterKey = readKey('BROADCASTER', gen);
  const broadcaster = walletAddress('BROADCASTER', gen) ?? fail(`BROADCASTER${gen === 2 ? '_2' : ''}_ADDRESS or key required`);
  const agent = walletAddress('AGENT', gen) ?? fail(`AGENT${gen === 2 ? '_2' : ''}_ADDRESS (or key) required`);
  if (agent === owner || agent === broadcaster) fail('AGENT must be a different wallet from OWNER and BROADCASTER');
  if (gen === 2 && (agent === walletAddress('AGENT', 1) || broadcaster === walletAddress('BROADCASTER', 1))) fail('vault-02 keys must be fresh (differ from vault-01 keys)');

  const client = await sepoliaClient();
  const env: Env = { client, vault, owner, ownerKey, broadcaster, broadcasterKey, agent, send };
  console.log(`setup-vault ${send ? '(SEND)' : '(dry-run)'}  vault ${vault}`);
  console.log(`OWNER ${owner}  BROADCASTER${gen === 2 ? '_2' : ''} ${broadcaster}  AGENT${gen === 2 ? '_2' : ''} ${agent}`);

  let s = await readSnapshot(client, vault, broadcaster, [agent]);
  if (s.owner !== owner) fail(`vault owner is ${s.owner}, not OWNER`);
  if (!s.broadcasters.includes(broadcaster)) fail('BROADCASTER is not a broadcaster on this vault');

  const planners = [planGuard, planRole, planApprove];
  let todo = 0;
  for (const plan of planners) {
    const step = plan(env, s);
    if (!step) continue;
    todo++;
    const ok = await runStep(env, step);
    if (!ok) {
      if (send) fail(`${step.name} did not complete; stopping`);
      console.log('  (dry-run: later steps depend on this one, so their simulation may fail until it is sent)');
      continue;
    }
    if (send) s = await readSnapshot(client, vault, broadcaster, [agent]);
  }
  console.log(todo === 0 ? '\nNothing to do: vault config already matches M1. Run scripts/read-vault.ts for the exit test.' : '');
}

main().catch((e: unknown) => fail((e as Error).message));
