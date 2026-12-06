// AI-generated with claude-code, review pending (M0 task 0.8/0.9 evidence).
//
// Read-only: lists the EngineBlox records of a vault from its event logs.
// For every outer tx: block, tx hash, gasUsed / gas limit, receipt status, and each
// TransactionEvent (txId, status, functionHash) plus TxExecutionResult (decoded when possible).
// Loads no private keys. Needs only SEPOLIA_RPC_URL.
//
// Usage: npx tsx scripts/vault-events.ts [vault] [--blocks 20000]

import 'dotenv/config';
import { createPublicClient, getAddress, http, isAddress, parseEventLogs, type Abi, type Address, type Hex, type Log } from 'viem';
import { sepolia } from 'viem/chains';
import { ALL_ERROR_ABI, ENGINE_BLOX_EVENTS_ABI, decodeRevert, txStatusName } from '@bloxchain/sdk';

const DEFAULT_VAULT = getAddress('0xc87AA49b7a28Fed00d3e64B1ce93C2E98061468C'); // vault-01

function fail(msg: string): never {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 6): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= attempts) throw e;
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
}

function describeResult(result: Hex): string {
  if (result === '0x') return 'empty (no return/revert data: plain revert() or out-of-gas inside the call)';
  const decoded = decodeRevert(result, ALL_ERROR_ABI);
  if (decoded?.errorName) return `${decoded.errorName}${decoded.args ? ` ${JSON.stringify(decoded.args, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))}` : ''}`;
  return `${result.length > 74 ? `${result.slice(0, 74)}…` : result} (${(result.length - 2) / 2} bytes)`;
}

async function main(): Promise<void> {
  const positional = process.argv.slice(2).find((a, i, arr) => !a.startsWith('--') && arr[i - 1] !== '--blocks');
  const vaultRaw = positional ?? DEFAULT_VAULT;
  if (!isAddress(vaultRaw)) fail(`not an address: ${vaultRaw}`);
  const vault: Address = getAddress(vaultRaw);
  const span = BigInt(argValue('--blocks') ?? '20000');

  const url = process.env.SEPOLIA_RPC_URL;
  if (!url) fail('SEPOLIA_RPC_URL is not set in .env');
  const client = createPublicClient({ chain: sepolia, transport: http(url) });
  if ((await client.getChainId()) !== 11155111) fail('RPC is not Sepolia');

  const latest = await client.getBlockNumber();
  const from = latest > span ? latest - span : 0n;

  // Fetch in chunks (free-tier RPCs cap eth_getLogs at ~10 blocks); retry with backoff on errors.
  const logs: Log[] = [];
  const chunk = BigInt(argValue('--chunk') ?? '10');
  for (let start = from; start <= latest; ) {
    const end = start + chunk - 1n > latest ? latest : start + chunk - 1n;
    logs.push(...(await withRetry(() => client.getLogs({ address: vault, fromBlock: start, toBlock: end }))));
    start = end + 1n;
  }

  console.log(`Vault ${vault}  blocks ${from}..${latest}  logs ${logs.length}`);
  const byTx = new Map<Hex, Log[]>();
  for (const l of logs) {
    const h = l.transactionHash as Hex;
    byTx.set(h, [...(byTx.get(h) ?? []), l]);
  }

  for (const [hash, txLogs] of byTx) {
    const tx = await withRetry(() => client.getTransaction({ hash }));
    const receipt = await withRetry(() => client.getTransactionReceipt({ hash }));
    console.log(`\ntx ${hash}`);
    console.log(`  block ${receipt.blockNumber}  receipt ${receipt.status}  gasUsed ${receipt.gasUsed} / limit ${tx.gas}  from ${tx.from}  selector ${tx.input.slice(0, 10)}`);
    const events = parseEventLogs({ abi: ENGINE_BLOX_EVENTS_ABI as unknown as Abi, logs: txLogs, strict: false }) as unknown as Array<{
      eventName: string;
      args: Record<string, unknown>;
    }>;
    for (const e of events) {
      if (e.eventName === 'TransactionEvent') {
        console.log(`  TransactionEvent  txId=${e.args.txId} status=${txStatusName(Number(e.args.status))} function=${e.args.functionHash} target=${e.args.target}`);
      } else if (e.eventName === 'TxExecutionResult') {
        console.log(`  TxExecutionResult txId=${e.args.txId} result=${describeResult(e.args.result as Hex)}`);
      } else {
        console.log(`  ${e.eventName}`);
      }
    }
    const other = txLogs.length - events.length;
    if (other > 0) console.log(`  (+${other} other log(s), e.g. ComponentEvent)`);
  }
}

main().catch((e: unknown) => {
  const err = e as { shortMessage?: string; details?: string; message?: string };
  fail(`${err.shortMessage ?? err.message?.split('\n')[0] ?? String(e)}${err.details ? ` | details: ${err.details}` : ''}`);
});
