import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, records } from '../scripts/sample.mjs';
import {
  matchPayment,
  invoice,
  verify,
  discover,
  units,
  readShare,
  sharePayload,
  reconcile,
} from '../dist/ledger.mjs';
import { item, readBook, applyScan, totals, activity, csv, transferCsv } from '../dist/book.mjs';
const inv = invoice(sample.invoice),
  op = records[2];
const receipt = { amount: '0.4', hash: op.transaction_hash };
const exception = { amount: '0.2', hash: sample.reviewHash, reason: 'No invoice memo' };
const row = item(inv);
const saved = (data) =>
  readBook({ getItem: (k) => (k === 'orbit.invoice.v2' ? JSON.stringify(data) : null) });
const history = (rows) => async () => Response.json({ _embedded: { records: rows } });
test('address checksum is enforced for invoices and buyer links', () => {
  const bad = inv.dest.slice(0, -1) + '3';
  assert.throws(() => invoice({ ...inv, dest: bad }), /checksum/);
  assert.throws(() => readShare(sharePayload(inv).replace(inv.dest, bad)), /checksum/);
});
test('amounts preserve one stroop and the integer limit', () => {
  assert.equal(units('0.0000001'), 1n);
  assert.equal(units('922337203685.4775807'), 9223372036854775807n);
  for (const a of ['0', '-1', '1e7', '922337203685.4775808', '0.12345678', 'NaN'])
    assert.throws(() => invoice({ ...inv, amount: a }));
});
test('a payment from the receiving account back to itself is not income', async () => {
  const self = { ...op, from: inv.dest };
  assert.throws(() => matchPayment(inv, op.transaction, [self], op.transaction_hash), /direct XLM/);
  assert.deepEqual(await discover(inv, [], history([self])), {
    complete: true,
    review: [],
    verified: [],
  });
});
test('mixed operations sum only the external payments addressed to this account', () => {
  const ops = [
    op,
    { ...op, id: '195', amount: '0.10' },
    { ...op, id: '196', from: inv.dest },
    { ...op, id: '197', type: 'manage_data' },
  ];
  assert.equal(matchPayment(inv, op.transaction, ops, op.transaction_hash).amount, '0.5');
});
test('broken operation, false success and malformed hashes never credit a balance', async () => {
  for (const change of [
    { id: null },
    { transaction_successful: false },
    { transaction_hash: sample.reviewHash },
  ]) {
    assert.throws(() => matchPayment(inv, op.transaction, [{ ...op, ...change }], op.transaction_hash));
  }
  await assert.rejects(
    verify(inv, 'a'.repeat(63), async () => assert.fail('no request for invalid hash')),
    /64-character/,
  );
});
test('an unreadable history fails instead of reporting a full amount due', async () => {
  await assert.rejects(discover(inv, [], history([{ ...op, created_at: 'invalid' }])), /Incomplete/);
  await assert.rejects(discover(inv, [], history([{ ...op, transaction: null }])), /complete/);
  await assert.rejects(
    discover(inv, [], async () => new Response('', { status: 429 })),
    /busy/,
  );
  await assert.rejects(
    discover(inv, [], async () => new Response('', { status: 404 })),
    /account/,
  );
});
test('review operations deduplicate by id, sum once, and skip other known memos', async () => {
  const u = records[0];
  const data = await discover(
    inv,
    [],
    history([
      { ...op, transaction: { ...op.transaction, memo: 'an-other' } },
      u,
      u,
      { ...u, id: '193', amount: '0.3' },
    ]),
    { otherMemos: ['an-other'] },
  );
  assert.equal(data.review.length, 1);
  assert.equal(data.review[0].amount, '0.5');
  assert.equal(data.verified.length, 0);
});
test('the same unmatched transfer is only listed once across invoices', () => {
  const a = { ...row, review: [exception] },
    b = { ...item({ ...inv, memo: 'order-2' }), review: [exception] };
  assert.equal(activity([a, b]).length, 1);
  assert.equal(totals([a, b]).review, units('0.2'));
  const c = {
    ...item({ ...inv, memo: 'order-3' }),
    receipts: [{ hash: exception.hash, amount: '0.2' }],
  };
  assert.equal(totals([a, b], [a, b, c]).review, 0n);
});
test('idempotent scan and excess payments stay separate from unassigned transfers', () => {
  const q = item(inv);
  const scan = {
    complete: false,
    verified: [receipt, { amount: '1.0', hash: sample.hashes[1] }],
    review: [exception],
  };
  applyScan(q, scan);
  applyScan(q, scan);
  assert.equal(q.incomplete, true);
  assert.equal(reconcile(inv, q.receipts).extra, units('0.2'));
  assert.deepEqual(totals([q]), {
    received: units('1.4'),
    due: 0n,
    invoiced: units('1.2'),
    review: units('0.2'),
  });
});
test('legacy data migrates without examples, duplicates or bad receipts', () => {
  const old = {
    ...row,
    receipts: [receipt, receipt, { amount: 'oops', hash: sample.hashes[1] }],
    review: [exception],
  };
  const b = saved({
    records: [{ ...old, example: true }, old, old, { invoice: {} }],
    selected: 'missing',
  });
  assert.equal(b.records.length, 1);
  assert.equal(b.skipped, 1);
  assert.equal(b.selected, row.id);
  assert.equal(totals(b.records).received, units('0.4'));
  assert.equal(b.records[0].review.length, 1);
  assert.equal(saved({ records: [{ ...old, example: true }] }).records.length, 0);
});
test('CSV exports only matched hashes and escapes names and quotes', () => {
  const data = csv([
    { ...row, invoice: { ...inv, label: '=SUM("3")' }, receipts: [receipt], review: [exception] },
  ]);
  assert(data.includes("'=SUM("));
  assert(data.includes('""3""'));
  assert(data.includes(receipt.hash));
  assert(!data.includes(exception.hash));
});
test('a truncated account page keeps the result incomplete', async () => {
  const data = await discover(inv, [], history([records[0]]), { limit: 1, maxPages: 1 });
  assert.equal(data.complete, false);
});

test('review report has one proof and no inferred order, even across repeated scans', () => {
  const q = { ...row, review: [exception] };
  const report = transferCsv(activity([q, q]));
  assert.equal(report.trim().split('\r\n').length, 2);
  assert.ok(report.includes('"' + inv.dest + '","","","' + exception.hash + '"'));
  assert.ok(report.includes(exception.hash + '/operations'));
  assert.ok(!report.includes(inv.memo));
});

test('matched report carries the memo, exact amount and spreadsheet-safe label', () => {
  const q = { ...row, invoice: { ...inv, label: '=1+2' }, receipts: [receipt] };
  const report = transferCsv(activity([q]));
  assert.ok(report.includes('"' + inv.memo + '"'));
  assert.ok(report.includes('"0.4"'));
  assert.ok(report.includes("'=1+2"));
});

test('partial scan retains earlier unresolved transfers and removes reconciled receipts', () => {
  const q = item(inv);
  applyScan(q, { verified: [], review: [exception], complete: true });
  applyScan(q, { verified: [], review: [], complete: false });
  assert.equal(q.incomplete, true);
  assert.deepEqual(q.review, [exception]);
  assert.equal(totals([q]).review, units('0.2'));
  applyScan(q, { verified: [], review: [{ ...exception, amount: '0.1' }], complete: false });
  assert.equal(totals([q]).review, units('0.2'));
  applyScan(q, { verified: [{ hash: exception.hash, amount: exception.amount }], review: [exception], complete: false });
  assert.equal(q.review.length, 0);
  assert.equal(totals([q]).review, 0n);
});

test('complete scan replaces outdated unmatched review entries', () => {
  const q = item(inv);
  applyScan(q, { verified: [], review: [exception], complete: true });
  applyScan(q, { verified: [], review: [], complete: true });
  assert.equal(q.incomplete, false);
  assert.equal(q.review.length, 0);
});
