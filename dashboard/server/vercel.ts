// AI-generated with claude-code, review pending (M7 task 7.3: hosted read-only dashboard API on Vercel).
//
// Vercel serverless entry. Bundled by `npm run build:vercel-api` into api/dashboard.mjs (self-contained, committed).
// Read-only process role 'check': refuses to run if ANY private key is in the environment. Needs only
// SEPOLIA_RPC_URL (and optional ENS_GUARD_NAME / ENS_PARENT_NAME) in the Vercel project settings.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv } from '../../agent/src/env.js';
import { handle } from './api.js';

loadEnv('check');

export default function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handle(req, res);
}
