// AI-generated with claude-code, review pending (M3: per-process key isolation).
//
// CLAUDE.md §3: "The agent process only ever has AGENT_PRIVATE_KEY." A plain `import 'dotenv/config'` would load
// every key in .env (OWNER_*, BROADCASTER_*) into process.env. Instead, each process loads ONLY the lines of .env
// whose variable name is on its allowlist; all other lines are dropped before parsing and never enter process.env.
// It also refuses to start if a forbidden key is already in the environment (e.g. exported in the shell).
// Stronger option for later: a separate env file per process (set OSIRIS_ENV_FILE).

import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';

export type ProcessRole = 'agent' | 'attack' | 'broadcaster' | 'check' | 'owner' | 'incident';

const COMMON = ['SEPOLIA_RPC_URL', 'RPC_URL', 'ENS_GUARD_NAME', 'ENS_PARENT_NAME', 'CHAIN_ID'];
const ALLOWED: Record<ProcessRole, string[]> = {
  // M6: AGENT_2 = vault-02's fresh agent key (§2.7b); the agent uses whichever key holds the ENS vault's AGENT role.
  agent: [...COMMON, 'AGENT_PRIVATE_KEY', 'AGENT_2_PRIVATE_KEY', 'LLM_API_KEY', 'LLM_MODEL', 'SLIPPAGE_BPS'],
  // M4a demo harness: the agent's allowlist plus the attacker address used by the poisoned fixture.
  attack: [...COMMON, 'AGENT_PRIVATE_KEY', 'LLM_API_KEY', 'LLM_MODEL', 'SLIPPAGE_BPS', 'ATTACKER_ADDRESS'],
  broadcaster: [...COMMON, 'BROADCASTER_PRIVATE_KEY', 'BROADCASTER_2_PRIVATE_KEY', 'POLICY_MAX_TRADE_WEI', 'POLICY_HOURLY_CAP_WEI'],
  check: [...COMMON, 'BROADCASTER_ADDRESS', 'BROADCASTER_2_ADDRESS', 'POLICY_MAX_TRADE_WEI', 'POLICY_HOURLY_CAP_WEI'],
  // Owner scripts (retire, D16-C): run by the human owner on their machine; never by the agent. No AGENT key.
  // M6: respawn/migrate also need vault-02's broadcaster key (submits on vault-02) and the AGENT_2 *address* only.
  owner: [...COMMON, 'OWNER_PRIVATE_KEY', 'BROADCASTER_PRIVATE_KEY', 'BROADCASTER_2_PRIVATE_KEY', 'AGENT_2_ADDRESS', 'BROADCASTER_2_ADDRESS'],
  // M4b 4.6 / §2.6: read-only incident assistant. NO private key of any kind; only the LLM key and public addresses.
  incident: [...COMMON, 'LLM_API_KEY', 'LLM_MODEL', 'BROADCASTER_ADDRESS'],
};
const SECRET = /(PRIVATE_KEY|MNEMONIC|SEED)/i;

export function loadEnv(role: ProcessRole): void {
  const allowed = new Set(ALLOWED[role]);
  for (const k of Object.keys(process.env)) {
    if (SECRET.test(k) && !allowed.has(k)) throw new Error(`${k} is set in the environment of the ${role} process; refusing to run`);
  }
  const file = process.env.OSIRIS_ENV_FILE ?? '.env';
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    // Hosted read-only dashboard (Vercel): no .env file; settings come from the platform's environment variables.
    // The private-key check above still applies, so a key set on the platform makes the process refuse to run.
    if (process.env.VERCEL && role === 'check') return;
    throw new Error(`cannot read ${file}`);
  }
  const kept = text
    .split(/\r?\n/)
    .filter((line) => {
      const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
      return !!m && allowed.has(m[1]!);
    })
    .join('\n');
  text = '';
  const parsed = parse(kept);
  for (const [k, v] of Object.entries(parsed)) if (process.env[k] === undefined) process.env[k] = v;
}
