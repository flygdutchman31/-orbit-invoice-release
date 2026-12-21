import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDemo } from '../dist/evidence.mjs';
import { sample, records } from '../scripts/sample.mjs';
function replay(rows) {
  return async (url) => {
    const op = rows.find((x) => url.includes(x.transaction_hash));
    const data = url.includes('/accounts/')
      ? { _embedded: { records: rows } }
      : url.includes('/operations')
        ? { _embedded: { records: [op] } }
        : op.transaction;
    return Response.json(data);
  };
}
test('sample reconciles two payments and excludes the third', async () => {
  const result = await checkDemo(sample, replay(records));
  assert.deepEqual(
    result.map((r) => r.amount),
    ['0.4', '0.8', '0.2'],
  );
  assert.equal(result[2].reason, 'No invoice memo');
});
test('duplicate references cannot prove settlement', async () => {
  await assert.rejects(
    checkDemo({ ...sample, reviewHash: sample.hashes[0] }, replay(records)),
    /distinct/,
  );
});
test('a different memo is not evidence of a missing memo', async () => {
  const rows = structuredClone(records);
  Object.assign(rows[0].transaction, { memo_type: 'text', memo: 'other' });
  await assert.rejects(checkDemo(sample, replay(rows)), /missing-memo/);
});
test('a failed network check cannot show a passing audit', async () => {
  await assert.rejects(
    checkDemo(sample, async () => new Response('', { status: 503 })),
    /unavailable/,
  );
});
