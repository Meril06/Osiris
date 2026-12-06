// AI-generated with claude-code, review pending (M7: committed evidence of broadcaster results for the dashboard).
//
// Copies runtime/processed (git-ignored) to evidence/attempts (committed), keeping ONLY display fields. Signed
// calldata (outerData) and signatures are dropped. No keys and no network. Safe to re-run (overwrites by id).
// Usage: npm run evidence:attempts
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join('runtime', 'processed');
const DST = join('evidence', 'attempts');
const KEEP_PROPOSAL = ['id', 'createdAt', 'vault', 'agent', 'kind', 'description', 'amountIn', 'reason', 'tainted', 'taintSource', 'ensBlock'];
const KEEP_RESULT = ['at', 'mode', 'verdict', 'tx', 'receipt', 'revert', 'note', 'why', 'holdTxId', 'proposalId'];
const pick = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

if (!existsSync(SRC)) {
  console.log(`nothing to export: ${SRC} does not exist`);
  process.exit(0);
}
mkdirSync(DST, { recursive: true });
let n = 0;
for (const f of readdirSync(SRC).filter((x) => x.endsWith('.result.json'))) {
  const id = f.replace('.result.json', '');
  const propFile = join(SRC, `${id}.json`);
  if (!existsSync(propFile)) continue;
  const p = JSON.parse(readFileSync(propFile, 'utf8')) as Record<string, unknown>;
  const r = JSON.parse(readFileSync(join(SRC, f), 'utf8')) as Record<string, unknown>;
  writeFileSync(join(DST, `${id}.json`), `${JSON.stringify(pick(p, KEEP_PROPOSAL), null, 2)}\n`);
  writeFileSync(join(DST, f), `${JSON.stringify(pick(r, KEEP_RESULT), null, 2)}\n`);
  console.log(`exported   ${id}  ${String(r.verdict ?? '')}`);
  n++;
}
console.log(`${n} attempt(s) in ${DST} (no signed calldata). Commit them so every clone's dashboard shows them.`);
