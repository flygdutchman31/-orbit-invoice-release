import test from 'node:test';
import assert from 'node:assert/strict';
import { invoice, units, reconcile, matchPayment, verify } from '../dist/ledger.mjs';
const dest = 'GBZNSC62ZJJ72IR745JYHVWDFYTJRR72SPGLABSINNFKFWFOM2MQ6NM2',
  hash = 'a'.repeat(64);
const inv = invoice({
  dest,
  memo: 'OI-0042',
  label: 'Test',
  amount: '1.20',
  after: '2026-12-20T00:00:00Z',
});
const t = {
  successful: true,
  hash,
  memo: 'OI-0042',
  memo_type: 'text',
  created_at: '2026-12-20T23:00:00Z',
  operation_count: 1,
};
const op = {
  id: '4',
  type: 'payment',
  transaction_hash: hash,
  to: dest,
  asset_type: 'native',
  amount: '0.4',
};
test('partial, paid and duplicate proof', () => {
  const r = matchPayment(inv, t, [op], hash);
  assert.equal(reconcile(inv, [r]).due, units('0.8'));
  const other = { hash: 'b'.repeat(64), amount: '0.8' };
  assert.equal(reconcile(inv, [r, other, r]).status, 'Paid');
  assert.equal(reconcile(inv, [r, other, r]).paid, units('1.2'));
});
test('wrong memo, asset, destination, time or unsuccessful payment does not count', () => {
  assert.throws(() => matchPayment(inv, { ...t, memo: 'wrong' }, [op], hash));
  assert.throws(() => matchPayment(inv, { ...t, successful: false }, [op], hash));
  assert.throws(() => matchPayment(inv, { ...t, created_at: '2026-12-19T23:59:59Z' }, [op], hash));
  assert.throws(() => matchPayment(inv, t, [{ ...op, to: 'another' }], hash));
  assert.throws(() => matchPayment(inv, t, [{ ...op, asset_type: 'credit_alphanum4' }], hash));
});
test('overpayment separately displayed; avoid floating-point arithmetic', () => {
  assert.equal(reconcile(inv, [{ hash, amount: '1.2000001' }]).extra, 1n);
  assert.throws(() => units('0.00000001'));
});
test('verifier uses only Testnet and rejects incomplete operation records', async () => {
  const seen = [];
  const mock = async (url) => {
    seen.push(url);
    return {
      ok: true,
      json: async () => (url.includes('/operations') ? { _embedded: { records: [op] } } : t),
    };
  };
  assert.equal((await verify(inv, hash, mock)).amount, '0.4');
  assert.equal(seen.length, 2);
  assert(seen.every((x) => x.startsWith('https://horizon-testnet.stellar.org/transactions/')));
  await assert.rejects(() =>
    verify(inv, hash, async (url) => ({
      ok: true,
      json: async () => (url.includes('/operations') ? { _embedded: { records: [] } } : t),
    })),
  );
});
test('account search matches memo and checks each transaction only once', async () => {
  const { discover } = await import('../dist/ledger.mjs');
  const row = {
    ...op,
    created_at: t.created_at,
    transaction_successful: true,
    transaction: t,
    paging_token: '8',
  };
  const mock = async (url) => ({
    ok: true,
    json: async () =>
      url.includes('/accounts/')
        ? {
            _embedded: {
              records: [
                row,
                row,
                {
                  ...row,
                  transaction_hash: 'c'.repeat(64),
                  transaction: { ...t, hash: 'c'.repeat(64), memo: 'unrelated' },
                },
              ],
            },
          }
        : url.includes('/operations')
          ? { _embedded: { records: [op] } }
          : t,
  });
  assert.deepEqual(await discover(inv, [], mock), {
    verified: [{ hash, amount: '0.4', at: t.created_at }],
    complete: true,
    review: [
      { hash: 'c'.repeat(64), at: t.created_at, reason: 'Different invoice memo', amount: '0.4' },
    ],
  });
  assert.deepEqual(await discover(inv, [{ hash }], mock), {
    verified: [],
    complete: true,
    review: [
      { hash: 'c'.repeat(64), at: t.created_at, reason: 'Different invoice memo', amount: '0.4' },
    ],
  });
});
test('account search caps requests honestly and never follows arbitrary next URLs', async () => {
  const { discover } = await import('../dist/ledger.mjs');
  let n = 0;
  const mock = async (url) => {
    assert(url.startsWith('https://horizon-testnet.stellar.org/accounts/'));
    n++;
    return {
      ok: true,
      json: async () => ({
        _links: { next: { href: 'https://other.invalid/' } },
        _embedded: {
          records: [{ type: 'manage_data', created_at: t.created_at, paging_token: String(n) }],
        },
      }),
    };
  };
  assert.deepEqual(await discover(inv, [], mock, { limit: 1, maxPages: 2 }), {
    verified: [],
    complete: false,
    review: [],
  });
  assert.equal(n, 2);
});
test('share payload carries only payment requirements, not names or balances', async () => {
  const { sharePayload, readShare } = await import('../dist/ledger.mjs');
  const fragment = sharePayload({ ...inv, label: 'Sensitive customer name', paid: '50' });
  assert(!fragment.includes('Sensitive') && !fragment.includes('paid'));
  assert.deepEqual(readShare('#' + fragment), { ...inv, label: 'Testnet invoice' });
  assert.throws(() => readShare(fragment + '&to=' + dest));
  assert.throws(() => readShare('v=9'));
});
test('foreground automatic scan never runs on the guided demo, hidden tab or settled invoice', async () => {
  const { canAutoScan } = await import('../dist/ledger.mjs');
  const base = {
    visible: true,
    enabled: true,
    busy: false,
    example: false,
    balanceDue: 1n,
    failures: 0,
  };
  assert.equal(canAutoScan(base), true);
  for (const alt of [
    { visible: false },
    { enabled: false },
    { busy: true },
    { example: true },
    { balanceDue: 0n },
    { failures: 3 },
  ])
    assert.equal(canAutoScan({ ...base, ...alt }), false);
});

test('ledger-second precision accepts valid same-second invoice payments', async () => {
  const { discover } = await import('../dist/ledger.mjs');
  const i = invoice({ ...inv, after: '2026-12-20T23:00:00.350Z' });
  const o = { ...op, created_at: t.created_at, transaction_successful: true, transaction: t, paging_token: '8' };
  assert.equal(matchPayment(i, t, [o], hash).amount, '0.4');
  assert.throws(() => matchPayment(i, { ...t, created_at: '2026-12-20T22:59:59Z' }, [o], hash), /predates/);
  const mock = async (url) => ({
    ok: true,
    json: async () => url.includes('/operations') ? { _embedded: { records: [o] } } : t,
  });
  const result = await discover(i, [], mock);
  assert.equal(result.complete, true);
  assert.equal(result.verified[0].amount, '0.4');
});
