// AI-generated with claude-code, review pending (M0 task 0.7, plan decision D13).
//
// Read-only check of Uniswap v3 WETH/USDC liquidity on Sepolia.
// Sends no transactions and loads no private keys. Needs only SEPOLIA_RPC_URL.
//
// Usage:
//   npm run check:pool
//   npm run check:pool -- --amount 0.01            (WETH amount to quote, default 0.001)
//   npm run check:pool -- --quoter 0x...           (QuoterV2 address, once verified in docs/ADDRESSES.md)
//
// Exit code: 0 = at least one fee tier has in-range liquidity, 2 = no liquidity found, 1 = error.
//
// ABI sources (standard Uniswap v3 interfaces, not invented):
//   IUniswapV3Factory.getPool          - Uniswap/v3-core
//   IUniswapV3Pool.slot0/liquidity/token0/token1 - Uniswap/v3-core
//   IQuoterV2.quoteExactInputSingle    - Uniswap/v3-periphery
//   PeripheryImmutableState.factory/WETH9 (inherited by SwapRouter02) - Uniswap/swap-router-contracts

import 'dotenv/config';
import {
  createPublicClient,
  formatUnits,
  getAddress,
  http,
  isAddress,
  parseAbi,
  parseUnits,
  zeroAddress,
  type Address,
} from 'viem';
import { sepolia } from 'viem/chains';

// Addresses from docs/ADDRESSES.md. All are still UNVERIFIED there (task 0.6, owner).
// This script prints whether contract code exists at each one, which helps that check.
const ADDR = {
  factory: getAddress('0x0227628f3F023bb0B980b67D528571c95c6DaC1c'),
  swapRouter02: getAddress('0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E'),
  weth: getAddress('0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14'),
  usdc: getAddress('0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238'),
} as const;

const FEE_TIERS = [500, 3000, 10000] as const;
const SEPOLIA_CHAIN_ID = 11155111;

const factoryAbi = parseAbi([
  'function getPool(address tokenA, address tokenB, uint24 fee) view returns (address pool)',
]);
const poolAbi = parseAbi([
  'function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)',
  'function liquidity() view returns (uint128)',
  'function token0() view returns (address)',
  'function token1() view returns (address)',
]);
const erc20Abi = parseAbi([
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address) view returns (uint256)',
]);
const routerAbi = parseAbi([
  'function factory() view returns (address)',
  'function WETH9() view returns (address)',
]);
const quoterV2Abi = parseAbi([
  'struct QuoteExactInputSingleParams { address tokenIn; address tokenOut; uint256 amountIn; uint24 fee; uint160 sqrtPriceLimitX96; }',
  'function quoteExactInputSingle(QuoteExactInputSingleParams params) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)',
]);

function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function fail(msg: string): never {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const rpcUrl = process.env.SEPOLIA_RPC_URL;
  if (!rpcUrl) fail('SEPOLIA_RPC_URL is not set in .env');

  const amountArg = argValue('--amount') ?? '0.001';
  const quoterArg = argValue('--quoter');
  if (quoterArg !== undefined && !isAddress(quoterArg)) fail(`--quoter is not an address: ${quoterArg}`);
  const quoter: Address | undefined = quoterArg ? getAddress(quoterArg) : undefined;

  const client = createPublicClient({ chain: sepolia, transport: http(rpcUrl) });

  const chainId = await client.getChainId();
  if (chainId !== SEPOLIA_CHAIN_ID) fail(`RPC chain id is ${chainId}, expected ${SEPOLIA_CHAIN_ID} (Sepolia)`);
  console.log(`Chain: Sepolia (${chainId}), block ${await client.getBlockNumber()}`);

  // 1. Code present at each address (helps task 0.6; not a substitute for the Etherscan name check).
  console.log('\nContract code check:');
  for (const [name, address] of Object.entries(ADDR)) {
    const code = await client.getCode({ address });
    const has = code !== undefined && code !== '0x';
    console.log(`  ${name.padEnd(13)} ${address}  ${has ? 'code present' : 'NO CODE'}`);
  }
  if (quoter) {
    const code = await client.getCode({ address: quoter });
    console.log(`  ${'quoterV2'.padEnd(13)} ${quoter}  ${code && code !== '0x' ? 'code present' : 'NO CODE'}`);
  }

  // 2. Router wiring: SwapRouter02 must point at the same factory and WETH we use.
  try {
    const [rFactory, rWeth] = await Promise.all([
      client.readContract({ address: ADDR.swapRouter02, abi: routerAbi, functionName: 'factory' }),
      client.readContract({ address: ADDR.swapRouter02, abi: routerAbi, functionName: 'WETH9' }),
    ]);
    console.log('\nSwapRouter02 wiring:');
    console.log(`  factory() = ${rFactory}  ${getAddress(rFactory) === ADDR.factory ? 'matches' : 'MISMATCH with docs/ADDRESSES.md'}`);
    console.log(`  WETH9()   = ${rWeth}  ${getAddress(rWeth) === ADDR.weth ? 'matches' : 'MISMATCH with docs/ADDRESSES.md'}`);
  } catch (e) {
    console.log(`\nSwapRouter02 wiring: could not read factory()/WETH9(): ${(e as Error).message.split('\n')[0]}`);
  }

  // 3. Token metadata.
  const [wethSym, wethDec, usdcSym, usdcDec] = await Promise.all([
    client.readContract({ address: ADDR.weth, abi: erc20Abi, functionName: 'symbol' }),
    client.readContract({ address: ADDR.weth, abi: erc20Abi, functionName: 'decimals' }),
    client.readContract({ address: ADDR.usdc, abi: erc20Abi, functionName: 'symbol' }),
    client.readContract({ address: ADDR.usdc, abi: erc20Abi, functionName: 'decimals' }),
  ]);
  console.log(`\nTokens: ${wethSym} (${wethDec} dec) / ${usdcSym} (${usdcDec} dec)`);

  const amountIn = parseUnits(amountArg, wethDec);

  // 4. Pools per fee tier.
  let liquidTiers = 0;
  console.log(`\nPools (quote: ${amountArg} ${wethSym} -> ${usdcSym}):`);
  for (const fee of FEE_TIERS) {
    const pool = await client.readContract({
      address: ADDR.factory,
      abi: factoryAbi,
      functionName: 'getPool',
      args: [ADDR.weth, ADDR.usdc, fee],
    });
    if (pool === zeroAddress) {
      console.log(`  fee ${fee}: no pool`);
      continue;
    }

    const [slot0, liquidity, token0, poolWeth, poolUsdc] = await Promise.all([
      client.readContract({ address: pool, abi: poolAbi, functionName: 'slot0' }),
      client.readContract({ address: pool, abi: poolAbi, functionName: 'liquidity' }),
      client.readContract({ address: pool, abi: poolAbi, functionName: 'token0' }),
      client.readContract({ address: ADDR.weth, abi: erc20Abi, functionName: 'balanceOf', args: [pool] }),
      client.readContract({ address: ADDR.usdc, abi: erc20Abi, functionName: 'balanceOf', args: [pool] }),
    ]);

    // Spot price from sqrtPriceX96: raw price = token1 per token0 = (sqrtPriceX96 / 2^96)^2.
    const sqrtP = Number(slot0[0]) / 2 ** 96;
    const raw1per0 = sqrtP * sqrtP;
    const wethIsToken0 = getAddress(token0) === ADDR.weth;
    const usdcPerWeth = wethIsToken0
      ? raw1per0 * 10 ** (wethDec - usdcDec)
      : raw1per0 === 0 ? 0 : 1 / (raw1per0 * 10 ** (usdcDec - wethDec));

    const inRange = liquidity > 0n;
    if (inRange) liquidTiers++;

    console.log(`  fee ${fee}: pool ${pool}`);
    console.log(`    in-range liquidity: ${liquidity}${inRange ? '' : '  (ZERO: swaps will fail or get nothing)'}`);
    console.log(`    reserves: ${formatUnits(poolWeth, wethDec)} ${wethSym}, ${formatUnits(poolUsdc, usdcDec)} ${usdcSym}`);
    console.log(`    spot price: ~${usdcPerWeth.toPrecision(6)} ${usdcSym} per ${wethSym} (tick ${slot0[1]})`);

    if (quoter && inRange) {
      try {
        const { result } = await client.simulateContract({
          address: quoter,
          abi: quoterV2Abi,
          functionName: 'quoteExactInputSingle',
          args: [{ tokenIn: ADDR.weth, tokenOut: ADDR.usdc, amountIn, fee, sqrtPriceLimitX96: 0n }],
        });
        const [amountOut, , ticksCrossed, gasEstimate] = result;
        console.log(`    quote: ${amountArg} ${wethSym} -> ${formatUnits(amountOut, usdcDec)} ${usdcSym} (ticks crossed ${ticksCrossed}, gas ~${gasEstimate})`);
      } catch (e) {
        console.log(`    quote: FAILED: ${(e as Error).message.split('\n')[0]}`);
      }
    } else if (!quoter) {
      console.log('    quote: skipped (pass --quoter <QuoterV2 address> once verified)');
    }
  }

  console.log('');
  if (liquidTiers === 0) {
    console.log('RESULT: no liquidity on any WETH/USDC fee tier. See DECISIONS.md D13.');
    process.exit(2);
  }
  console.log(`RESULT: ${liquidTiers} fee tier(s) with in-range liquidity. Pick the tier with the best quote/reserves (D13).`);
}

main().catch((e: unknown) => fail((e as Error).message));
