// AI-generated with claude-code, review pending (M3 task 3.3: quote + exactInputSingle calldata).
//
// Builds the ONLY permitted action (CLAUDE.md §2.3): SwapRouter02.exactInputSingle, WETH -> USDC, fee 3000 (D13-A),
// recipient = the vault. Returns the execution params (args only; the guard prepends the selector,
// EngineBlox.buildCallData) and checks the encoding by decoding it back.
// amountOutMinimum: quote - SLIPPAGE_BPS (default 100 = 1%). That is D14 option A, PENDING OWNER APPROVAL;
// SLIPPAGE_BPS=10000 gives amountOutMinimum 0 (option B).

import { decodeFunctionData, encodeFunctionData, getAddress, parseAbi, type Address, type Hex, type PublicClient } from 'viem';
import { EXACT_INPUT_SINGLE_SELECTOR, USDC, WETH } from '../../scripts/lib/vault.js';
import { FEE_TIER } from '../../scripts/lib/policy.js';

export const QUOTER_V2 = getAddress('0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3'); // verified in M0 0.7

const routerAbi = parseAbi([
  'struct ExactInputSingleParams { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }',
  'function exactInputSingle(ExactInputSingleParams params) payable returns (uint256 amountOut)',
]);
const quoterV2Abi = parseAbi([
  'struct QuoteExactInputSingleParams { address tokenIn; address tokenOut; uint256 amountIn; uint24 fee; uint160 sqrtPriceLimitX96; }',
  'function quoteExactInputSingle(QuoteExactInputSingleParams params) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)',
]);

export async function quoteWethToUsdc(client: PublicClient, amountIn: bigint): Promise<bigint> {
  const { result } = await client.simulateContract({
    address: QUOTER_V2,
    abi: quoterV2Abi,
    functionName: 'quoteExactInputSingle',
    args: [{ tokenIn: WETH, tokenOut: USDC, amountIn, fee: FEE_TIER, sqrtPriceLimitX96: 0n }],
  });
  return result[0];
}

export function slippageBps(): bigint {
  const raw = process.env.SLIPPAGE_BPS?.trim();
  if (!raw) return 100n;
  if (!/^\d+$/.test(raw) || BigInt(raw) > 10_000n) throw new Error('SLIPPAGE_BPS must be an integer 0..10000');
  return BigInt(raw);
}

export function minOut(quote: bigint, bps: bigint): bigint {
  return (quote * (10_000n - bps)) / 10_000n;
}

/** exactInputSingle execution params (args only), recipient = vault. Throws if the round-trip decode differs. */
export function buildSwapParams(vault: Address, amountIn: bigint, amountOutMinimum: bigint): Hex {
  const p = { tokenIn: WETH, tokenOut: USDC, fee: FEE_TIER, recipient: vault, amountIn, amountOutMinimum, sqrtPriceLimitX96: 0n };
  const full = encodeFunctionData({ abi: routerAbi, functionName: 'exactInputSingle', args: [p] });
  if (full.slice(0, 10).toLowerCase() !== EXACT_INPUT_SINGLE_SELECTOR.toLowerCase()) throw new Error('selector mismatch');
  const back = decodeFunctionData({ abi: routerAbi, data: full }).args[0];
  const same =
    getAddress(back.tokenIn) === WETH &&
    getAddress(back.tokenOut) === USDC &&
    back.fee === FEE_TIER &&
    getAddress(back.recipient) === vault &&
    back.amountIn === amountIn &&
    back.amountOutMinimum === amountOutMinimum &&
    back.sqrtPriceLimitX96 === 0n;
  if (!same) throw new Error('exactInputSingle calldata does not decode to the intended swap');
  return `0x${full.slice(10)}` as Hex;
}
