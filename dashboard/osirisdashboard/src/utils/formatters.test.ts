import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTotalTreasuryUsd,
  filterChronicleExecutions,
  formatUsd,
  parseGuardParam,
  resolveInitialView,
  sepoliaAddressUrl,
  sepoliaTxUrl,
  truncateAddress,
  validateEnsName,
} from './formatters';
import type { ChronicleExecution, VaultAsset } from '../types';

test('resolveInitialView defaults to home and opens dashboard on ?guard= or ?view=dashboard', () => {
  assert.equal(resolveInitialView(''), 'home');
  assert.equal(resolveInitialView('?view=home'), 'home');
  assert.equal(resolveInitialView('?view=dashboard'), 'dashboard');
  assert.equal(resolveInitialView('?autostart=1'), 'dashboard');
  assert.equal(resolveInitialView('?guard=paused.osiris.eth'), 'dashboard');
});

test('parseGuardParam extracts and normalizes ?guard= query param', () => {
  assert.equal(parseGuardParam('?guard=Vault-02.Osiris.eth'), 'vault-02.osiris.eth');
  assert.equal(parseGuardParam('?foo=bar'), 'guard.osiris.eth');
  assert.equal(parseGuardParam('?guard=   '), 'guard.osiris.eth');
  assert.equal(parseGuardParam(''), 'guard.osiris.eth');
});

test('validateEnsName validates .eth names and subdomains', () => {
  assert.deepEqual(validateEnsName('  Guard.Osiris.ETH '), {
    valid: true,
    normalized: 'guard.osiris.eth',
  });
  const empty = validateEnsName('   ');
  assert.equal(empty.valid, false);
  assert.ok(empty.error);

  const badDomain = validateEnsName('guard.osiris.com');
  assert.equal(badDomain.valid, false);
});

test('truncateAddress preserves prefix and suffix cleanly', () => {
  assert.equal(
    truncateAddress('0x7A9f4C28E31b5D04B9e81F2a64C10D7E9F3a8B12'),
    '0x7A9f...8B12',
  );
  assert.equal(truncateAddress('0x1234'), '0x1234');
});

test('Sepolia Etherscan URL helpers build exact canonical links', () => {
  assert.equal(
    sepoliaAddressUrl('0x7A9f4C28E31b5D04B9e81F2a64C10D7E9F3a8B12'),
    'https://sepolia.etherscan.io/address/0x7A9f4C28E31b5D04B9e81F2a64C10D7E9F3a8B12',
  );
  assert.equal(
    sepoliaTxUrl('0xabc123'),
    'https://sepolia.etherscan.io/tx/0xabc123',
  );
});

test('computeTotalTreasuryUsd and formatUsd produce accurate totals', () => {
  const assets: VaultAsset[] = [
    { symbol: 'ETH', name: 'Ether', balance: '2.0000', unitPriceUsd: 3000, usdValue: 6000, allocationPct: 50 },
    { symbol: 'USDC', name: 'USD Coin', balance: '6000.00', unitPriceUsd: 1, usdValue: 6000, allocationPct: 50 },
  ];
  const total = computeTotalTreasuryUsd(assets);
  assert.equal(total, 12000);
  assert.equal(formatUsd(total), '$12,000.00');
});

test('filterChronicleExecutions filters by status and search query', () => {
  const rows: ChronicleExecution[] = [
    {
      id: '1',
      timestamp: '2026-12-06 12:10 UTC',
      action: 'Swap 0.08 ETH -> 256.00 USDC',
      routeSummary: 'Uniswap SwapRouter02',
      amountLabel: '0.08 ETH',
      status: 'EXECUTED',
      txHash: '0x1111aaaa',
      blockNumber: 7190001,
    },
    {
      id: '2',
      timestamp: '2026-12-06 12:04 UTC',
      action: 'Transfer 1.20 ETH -> External EOA',
      routeSummary: 'Direct Transfer',
      amountLabel: '1.20 ETH',
      status: 'BLOCKED BY GUARD',
      txHash: '0x2222bbbb',
      blockNumber: 7189990,
    },
  ];

  assert.equal(filterChronicleExecutions(rows, 'ALL', '').length, 2);
  assert.equal(filterChronicleExecutions(rows, 'EXECUTED', '').length, 1);
  assert.equal(filterChronicleExecutions(rows, 'BLOCKED', '').length, 1);
  assert.equal(filterChronicleExecutions(rows, 'ALL', '0x2222').length, 1);
  assert.equal(filterChronicleExecutions(rows, 'EXECUTED', '0x2222').length, 0);
});
