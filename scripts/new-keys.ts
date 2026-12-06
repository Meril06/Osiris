// AI-generated with claude-code, review pending (M6 task 6.1: fresh guard keypair for vault-02, §2.7b).
//
// RUN BY THE OWNER ONLY, on the owner's machine. Creates AGENT_2 and BROADCASTER_2 (vault-02's fresh agent and
// broadcaster keys) if .env does not already hold them, and writes them straight into .env:
//   AGENT_2_PRIVATE_KEY / AGENT_2_ADDRESS / BROADCASTER_2_PRIVATE_KEY / BROADCASTER_2_ADDRESS
// The keys are NEVER printed, logged or returned; only the two public addresses are shown. Existing non-empty values
// are kept (idempotent). Empty placeholder lines from .env.example are filled in place; missing ones are appended.
// After this: fund BROADCASTER_2 with Sepolia ETH (it submits vault-02's setup and swaps). AGENT_2 needs no ETH.
// Usage: npx tsx scripts/new-keys.ts

import { readFileSync, writeFileSync } from 'node:fs';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const FILE = process.env.OSIRIS_ENV_FILE ?? '.env';

function main(): void {
  let text: string;
  try {
    text = readFileSync(FILE, 'utf8');
  } catch {
    throw new Error(`cannot read ${FILE}`);
  }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const valueOf = (name: string) => {
    for (const l of lines) {
      const m = new RegExp(`^\\s*${name}\\s*=\\s*([^#\\s]*)`).exec(l);
      if (m) return m[1] ?? '';
    }
    return undefined;
  };
  const set = (name: string, value: string) => {
    const i = lines.findIndex((l) => new RegExp(`^\\s*${name}\\s*=`).test(l));
    if (i >= 0) lines[i] = `${name}=${value}`;
    else lines.push(`${name}=${value}`);
  };

  const old = new Set(
    ['AGENT_PRIVATE_KEY', 'BROADCASTER_PRIVATE_KEY', 'OWNER_PRIVATE_KEY']
      .map((n) => valueOf(n))
      .filter((v): v is string => !!v)
      .map((v) => privateKeyToAccount((v.startsWith('0x') ? v : `0x${v}`) as `0x${string}`).address),
  );

  for (const prefix of ['AGENT_2', 'BROADCASTER_2']) {
    const existing = valueOf(`${prefix}_PRIVATE_KEY`);
    let address: string;
    if (existing) {
      address = privateKeyToAccount((existing.startsWith('0x') ? existing : `0x${existing}`) as `0x${string}`).address;
      console.log(`${prefix.padEnd(14)} kept      ${address}`);
    } else {
      const key = generatePrivateKey();
      address = privateKeyToAccount(key).address;
      set(`${prefix}_PRIVATE_KEY`, key);
      console.log(`${prefix.padEnd(14)} CREATED   ${address}`);
    }
    if (old.has(address as `0x${string}`)) throw new Error(`${prefix} equals a vault-01 key; vault-02 keys must be fresh`);
    set(`${prefix}_ADDRESS`, address);
  }
  writeFileSync(FILE, lines.join(eol));
  console.log(`\nwritten    ${FILE} (keys not shown). Next: send ~0.05 Sepolia ETH to BROADCASTER_2.`);
}

try {
  main();
} catch (e) {
  console.error(`ERROR: ${(e as Error).message}`);
  process.exit(1);
}
