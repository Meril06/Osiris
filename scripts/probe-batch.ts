// AI-generated with claude-code, review pending (M0 task 0.8 diagnosis).
//
// Read-only diagnosis of an EngineBlox meta-tx whose inner execution FAILED with empty result data.
// 1. Decodes the outer tx: handler, signed record gasLimit, execution selector, batch actions.
// 2. Replays the INNER call (vault.<executionSelector>(executionParams)) as an eth_call from the
//    vault itself (the batch functions only accept msg.sender == vault), with a large gas cap,
//    against the current state. A logic error shows up by name; success means gas was the problem.
// 3. Estimates the inner call's gas, to compare with the record gasLimit that was signed.
// Sends nothing, loads no private keys. Needs only SEPOLIA_RPC_URL.
//
// Usage: npx tsx scripts/probe-batch.ts <txHash> [vault]

import 'dotenv/config';
import {
  createPublicClient,
  decodeAbiParameters,
  decodeFunctionData,
  getAddress,
  http,
  isAddress,
  isHash,
  parseAbiParameters,
  parseEventLogs,
  type Abi,
  type Address,
  type Hex,
} from 'viem';
import { sepolia } from 'viem/chains';
import { ALL_ERROR_ABI, ENGINE_BLOX_EVENTS_ABI, decodeRevert, extractRevertData, txStatusName } from '@bloxchain/sdk';
import guardControllerAbiJson from '@bloxchain/contracts/abi/GuardController.abi.json' with { type: 'json' };
import runtimeRbacAbiJson from '@bloxchain/contracts/abi/RuntimeRBAC.abi.json' with { type: 'json' };

const DEFAULT_VAULT = getAddress('0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C');
const ROLE_ACTIONS = ['CREATE_ROLE', 'REMOVE_ROLE', 'ADD_WALLET', 'REVOKE_WALLET', 'ADD_FUNCTION_TO_ROLE', 'REMOVE_FUNCTION_FROM_ROLE'];
const GUARD_ACTIONS = ['ADD_TARGET_TO_WHITELIST', 'REMOVE_TARGET_FROM_WHITELIST', 'REGISTER_FUNCTION', 'UNREGISTER_FUNCTION'];

function fail(msg: string): never {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function errorName(e: unknown): string {
  const data = extractRevertData(e);
  if (!data || data === '0x') return 'empty revert data';
  return decodeRevert(data, ALL_ERROR_ABI)?.errorName ?? `undecoded ${data.slice(0, 10)}`;
}

function describeRoleAction(type: number, data: Hex): string {
  const name = ROLE_ACTIONS[type] ?? `type${type}`;
  try {
    if (name === 'CREATE_ROLE') {
      const [n, max] = decodeAbiParameters(parseAbiParameters('string, uint256'), data);
      return `${name}(name="${n}", maxWallets=${max})`;
    }
    if (name === 'ADD_WALLET' || name === 'REVOKE_WALLET') {
      const [role, w] = decodeAbiParameters(parseAbiParameters('bytes32, address'), data);
      return `${name}(role=${role.slice(0, 10)}…, wallet=${w})`;
    }
    if (name === 'ADD_FUNCTION_TO_ROLE') {
      const [role, perm] = decodeAbiParameters(parseAbiParameters('bytes32, (bytes4, uint16, bytes4[])'), data);
      return `${name}(role=${role.slice(0, 10)}…, selector=${perm[0]}, bitmap=${perm[1]}, handlers=[${perm[2].join(',')}])`;
    }
  } catch {
    /* fall through */
  }
  return `${name}(${data.length} hex chars)`;
}

function describeGuardAction(type: number, data: Hex): string {
  const name = GUARD_ACTIONS[type] ?? `type${type}`;
  try {
    if (name === 'ADD_TARGET_TO_WHITELIST' || name === 'REMOVE_TARGET_FROM_WHITELIST') {
      const [sel, t] = decodeAbiParameters(parseAbiParameters('bytes4, address'), data);
      return `${name}(selector=${sel}, target=${t})`;
    }
    if (name === 'REGISTER_FUNCTION') {
      const [sig, op, acts] = decodeAbiParameters(parseAbiParameters('string, string, uint8[]'), data);
      return `${name}("${sig}", "${op}", actions=[${acts.join(',')}])`;
    }
  } catch {
    /* fall through */
  }
  return `${name}(${data.length} hex chars)`;
}

async function main(): Promise<void> {
  const hash = process.argv[2];
  if (!hash || !isHash(hash)) fail('usage: npx tsx scripts/probe-batch.ts <txHash> [vault]');
  const vaultRaw = process.argv.slice(3).find((a) => !a.startsWith('--')) ?? DEFAULT_VAULT;
  if (!isAddress(vaultRaw)) fail('invalid vault');
  const vault: Address = getAddress(vaultRaw);

  const url = process.env.SEPOLIA_RPC_URL;
  if (!url) fail('SEPOLIA_RPC_URL is not set in .env');
  const client = createPublicClient({ chain: sepolia, transport: http(url) });

  const tx = await client.getTransaction({ hash });
  const abi = [...(guardControllerAbiJson as unknown as Abi), ...(runtimeRbacAbiJson as unknown as Abi)];
  const decoded = decodeFunctionData({ abi, data: tx.input });
  const metaTx = (decoded.args as unknown as [{ txRecord: { params: { gasLimit: bigint; executionSelector: Hex; executionParams: Hex; target: Address } } }])[0];
  const p = metaTx.txRecord.params;
  console.log(`outer       ${decoded.functionName}  (tx gas limit ${tx.gas}, block ${tx.blockNumber})`);
  console.log(`record      gasLimit=${p.gasLimit}  executionSelector=${p.executionSelector}  target=${p.target}`);

  // Batch actions are abi.encode((uint8,bytes)[]).
  const [actions] = decodeAbiParameters(parseAbiParameters('(uint8, bytes)[]'), p.executionParams);
  const isRole = decoded.functionName === 'roleConfigBatchRequestAndApprove';
  console.log(`actions     ${actions.length}`);
  actions.forEach(([t, d], i) => console.log(`  [${i}] ${isRole ? describeRoleAction(t, d) : describeGuardAction(t, d)}`));

  const innerData = `${p.executionSelector}${p.executionParams.slice(2)}` as Hex;

  // Replay inner call from the vault, at the state just before the tx and at the latest state.
  const before = (tx.blockNumber ?? 1n) - 1n;
  for (const [label, blockNumber] of [[`block ${before} (pre-tx)`, before], ['latest', undefined]] as const) {
    try {
      await client.call({ account: vault, to: vault, data: innerData, gas: 30_000_000n, blockNumber });
      console.log(`inner call  ${label}: OK with 30M gas`);
    } catch (e) {
      console.log(`inner call  ${label}: REVERT ${errorName(e)}`);
    }
  }
  for (const gas of [p.gasLimit, 6_000_000n, 4_000_000n, 3_300_000n]) {
    try {
      await client.call({ account: vault, to: vault, data: innerData, gas, blockNumber: before });
      console.log(`inner call  gas ${gas}: OK`);
    } catch (e) {
      console.log(`inner call  gas ${gas}: REVERT ${errorName(e)}`);
    }
  }
  // Re-run the WHOLE outer tx (same signed calldata, same sender) at the pre-tx state with eth_simulateV1,
  // which returns logs, so the inner TxStatus can be read for different outer gas limits.
  if (process.argv.includes('--outer')) {
    for (const gas of [tx.gas, 15_000_000n, 30_000_000n]) {
      try {
        const [block] = await client.simulateBlocks({
          blockNumber: before,
          blocks: [{ calls: [{ account: tx.from, to: vault, data: tx.input, gas }] }],
        });
        const call = block?.calls[0];
        const events = parseEventLogs({ abi: ENGINE_BLOX_EVENTS_ABI as unknown as Abi, logs: call?.logs ?? [], strict: false }) as unknown as Array<{
          eventName: string;
          args: Record<string, unknown>;
        }>;
        const statuses = events.filter((e) => e.eventName === 'TransactionEvent').map((e) => txStatusName(Number(e.args.status)));
        console.log(`outer sim   gas ${gas}: call ${call?.status} gasUsed ${call?.gasUsed} inner statuses [${statuses.join(' -> ')}]`);
      } catch (e) {
        const err = e as { shortMessage?: string; details?: string };
        console.log(`outer sim   gas ${gas}: unavailable (${err.details ?? err.shortMessage})`);
        break;
      }
    }
  }
  try {
    const est = await client.estimateGas({ account: vault, to: vault, data: innerData });
    // estimateGas includes the 21k base + calldata cost of a top-level tx; subtract for the in-call figure.
    console.log(`inner gas   estimateGas=${est} (includes ~21k base + calldata; signed record gasLimit=${p.gasLimit})`);
    console.log(`verdict     ${est > p.gasLimit ? 'record gasLimit TOO LOW for the inner batch (out-of-gas -> FAILED, empty result)' : 'record gasLimit looks sufficient; look elsewhere'}`);
  } catch (e) {
    console.log(`inner gas   estimateGas failed: ${errorName(e)}`);
  }
}

main().catch((e: unknown) => {
  const err = e as { shortMessage?: string; details?: string; message?: string };
  fail(`${err.shortMessage ?? err.message?.split('\n')[0] ?? String(e)}${err.details ? ` | details: ${err.details}` : ''}`);
});
