// AI-generated with claude-code, review pending (M0 task 0.8 diagnosis).
// Read-only: prints the call tree of a mined tx via debug_traceTransaction (callTracer), if the RPC supports it.
// Usage: npx tsx scripts/trace-tx.ts <txHash> [--depth 3]

import 'dotenv/config';
import { createPublicClient, http, isHash, type Hex } from 'viem';
import { sepolia } from 'viem/chains';
import { ALL_ERROR_ABI, decodeRevert } from '@bloxchain/sdk';

interface CallFrame {
  type: string;
  from: string;
  to?: string;
  gas: Hex;
  gasUsed: Hex;
  input: Hex;
  output?: Hex;
  error?: string;
  revertReason?: string;
  calls?: CallFrame[];
}

function fail(msg: string): never {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function show(f: CallFrame, depth: number, maxDepth: number): void {
  const pad = '  '.repeat(depth);
  const out = f.output && f.output !== '0x' ? (decodeRevert(f.output, ALL_ERROR_ABI)?.errorName ?? `${f.output.slice(0, 10)}…`) : '';
  console.log(
    `${pad}${f.type} ${f.to ?? '?'} sel=${f.input.slice(0, 10)} gas=${BigInt(f.gas)} used=${BigInt(f.gasUsed)}` +
      `${f.error ? ` ERROR=${f.error}` : ''}${f.revertReason ? ` reason=${f.revertReason}` : ''}${f.error && out ? ` data=${out}` : ''}`,
  );
  if (depth < maxDepth) for (const c of f.calls ?? []) show(c, depth + 1, maxDepth);
  else if (f.calls?.length) console.log(`${pad}  … ${f.calls.length} subcall(s)`);
}

async function main(): Promise<void> {
  const hash = process.argv[2];
  if (!hash || !isHash(hash)) fail('usage: npx tsx scripts/trace-tx.ts <txHash> [--depth 3]');
  const di = process.argv.indexOf('--depth');
  const maxDepth = di >= 0 ? Number(process.argv[di + 1]) : 3;
  const url = process.env.SEPOLIA_RPC_URL;
  if (!url) fail('SEPOLIA_RPC_URL is not set in .env');
  const client = createPublicClient({ chain: sepolia, transport: http(url) });
  const trace = (await client.request({
    method: 'debug_traceTransaction' as never,
    params: [hash, { tracer: 'callTracer' }] as never,
  })) as CallFrame;
  show(trace, 0, maxDepth);
}

main().catch((e: unknown) => {
  const err = e as { shortMessage?: string; details?: string; message?: string };
  fail(`${err.shortMessage ?? err.message?.split('\n')[0] ?? String(e)}${err.details ? ` | details: ${err.details}` : ''}`);
});
