import { validAddress } from './vendor/address.mjs';
export { validAddress };
export const HORIZON = 'https://horizon-testnet.stellar.org';
export const hashPattern = /^[0-9a-f]{64}$/i;
export const publicAccount = /^G[A-Z2-7]{55}$/;
const max = 9223372036854775807n;
// Stellar ledger close timestamps are second-granular; local invoice dates include milliseconds.
const ledgerSecond = (t) => Math.floor(Date.parse(t) / 1000);
export function units(s) {
  if (typeof s !== 'string' || !/^\d{1,12}(?:\.\d{1,7})?$/.test(s))
    throw Error('Use up to 7 decimal places.');
  const [whole, fraction = ''] = s.split('.');
  const n = BigInt(whole) * 10000000n + BigInt(fraction.padEnd(7, '0'));
  if (n > max) throw Error('Amount exceeds Stellar limit.');
  return n;
}
export function xlm(n) {
  const decimals = (n % 10000000n).toString().padStart(7, '0').replace(/0+$/, '');
  return (n / 10000000n).toString() + (decimals ? '.' + decimals : '');
}
export function invoice(input) {
  const dest = input.dest.trim(),
    memo = input.memo.trim(),
    amount = input.amount.trim();
  if (!publicAccount.test(dest) || !validAddress(dest))
    throw Error('Check the 56-character Stellar public address and its checksum.');
  if (!/^[A-Za-z0-9-]{4,28}$/.test(memo))
    throw Error('Use a unique reference of 4–28 letters, numbers or hyphens.');
  if (units(amount) < 1n) throw Error('Amount must be greater than zero.');
  const label = input.label.trim().slice(0, 70) || 'Untitled invoice';
  const after = Date.parse(input.after);
  if (!Number.isFinite(after)) throw Error('Invoice date could not be read.');
  return { dest, memo, amount, label, after: new Date(after).toISOString() };
}
export function matchPayment(inv, tx, ops, hash) {
  if (
    tx.hash?.toLowerCase() !== hash ||
    tx.successful !== true ||
    tx.memo_type !== 'text' ||
    tx.memo !== inv.memo
  )
    throw Error('Transaction failed or its memo does not match.');
  const submitted = ledgerSecond(tx.created_at);
  if (!Number.isFinite(submitted) || submitted < ledgerSecond(inv.after))
    throw Error('Transaction predates this invoice.');
  if (
    ops.some(
      (op) =>
        !op.id || op.transaction_hash?.toLowerCase() !== hash || op.transaction_successful === false,
    )
  )
    throw Error('Incomplete or inconsistent payment operations.');
  const pay = ops.filter(
    (p) =>
      p.transaction_hash?.toLowerCase() === hash &&
      p.type === 'payment' &&
      p.asset_type === 'native' &&
      p.to === inv.dest &&
      p.from !== inv.dest,
  );
  if (!pay.length) throw Error('No direct XLM payment to this invoice’s account.');
  const distinct = new Map(pay.map((p) => [String(p.id), units(p.amount)]));
  const received = [...distinct.values()].reduce((n, a) => n + a, 0n);
  if (received <= 0n) throw Error('No positive payment amount.');
  return { hash, amount: xlm(received), at: tx.created_at };
}
export function reconcile(inv, receipts) {
  const seen = new Map(receipts.map((r) => [r.hash.toLowerCase(), units(r.amount)]));
  const paid = [...seen.values()].reduce((n, p) => n + p, 0n);
  const total = units(inv.amount);
  return {
    paid,
    due: paid >= total ? 0n : total - paid,
    extra: paid > total ? paid - total : 0n,
    status: paid >= total ? 'Paid' : paid > 0n ? 'Partial payment' : 'Awaiting payment',
  };
}
async function read(url, fetcher) {
  const ctrl = new AbortController(),
    deadline = setTimeout(() => ctrl.abort(), 12000);
  try {
    const p = await fetcher(url, { cache: 'no-store', signal: ctrl.signal });
    if (p.status === 404 && url.includes('/accounts/'))
      throw Error('Receiving account not found on Testnet. Check the address or fund it on Testnet.');
    if (p.status === 429) throw Error('Testnet is busy. Wait a moment before trying again.');
    if (p.status === 404)
      throw Error(
        'Transaction not found on Stellar Testnet. Check the hash or try again after confirmation.',
      );
    if (!p.ok) throw Error('Stellar Testnet is temporarily unavailable. No payment was recorded.');
    return await p.json();
  } catch (e) {
    if (ctrl.signal.aborted) throw Error('Testnet took too long. Try again.');
    if (e instanceof TypeError || e instanceof SyntaxError)
      throw Error('Could not read Stellar Testnet. Check your connection and try again.');
    throw e;
  } finally {
    clearTimeout(deadline);
  }
}
export async function verify(inv, rawHash, fetcher = fetch) {
  const hash = rawHash.trim().toLowerCase();
  if (!hashPattern.test(hash)) throw Error('Paste a complete 64-character transaction hash.');
  const base = HORIZON + '/transactions/' + hash;
  const [tx, p] = await Promise.all([
    read(base, fetcher),
    read(base + '/operations?limit=200', fetcher),
  ]);
  const ops = p._embedded?.records;
  if (!Array.isArray(ops) || ops.length !== tx.operation_count)
    throw Error('Could not verify the full transaction. No payment was recorded.');
  return matchPayment(inv, tx, ops, hash);
}
export async function discover(
  inv,
  known = [],
  fetcher = fetch,
  { limit = 50, maxPages = 4, otherMemos = [] } = {},
) {
  const after = ledgerSecond(inv.after),
    prefix = HORIZON + '/accounts/' + inv.dest + '/operations';
  const already = new Set(known.map((x) => x.hash.toLowerCase())),
    found = new Set(),
    review = new Map();
  const other = new Set(otherMemos);
  let cursor = '',
    complete = false;
  for (let i = 0; i < maxPages && !complete; i++) {
    const params = new URLSearchParams({
      join: 'transactions',
      include_failed: 'false',
      order: 'desc',
      limit: String(limit),
    });
    if (cursor) params.set('cursor', cursor);
    const p = await read(prefix + '?' + params, fetcher),
      rows = p._embedded?.records;
    if (!Array.isArray(rows)) throw Error('Could not read the account history.');
    for (const op of rows) {
      const time = ledgerSecond(op.created_at);
      if (Number.isFinite(time) && time < after) {
        complete = true;
        break;
      }
      const hash = op.transaction_hash?.toLowerCase(),
        tx = op.transaction;
      if (
        op.type !== 'payment' ||
        op.asset_type !== 'native' ||
        op.to !== inv.dest ||
        op.from === inv.dest ||
        op.transaction_successful === false
      )
        continue;
      if (
        !Number.isFinite(time) ||
        !op.id ||
        op.transaction_successful !== true ||
        !hashPattern.test(hash ?? '')
      )
        throw Error('Incomplete Testnet history. Check again before paying.');
      if (already.has(hash)) continue;
      if (!tx || tx.hash?.toLowerCase() !== hash)
        throw Error(
          'Stellar did not provide complete transaction details. Try verifying the hash manually.',
        );
      if (tx.successful !== true) continue;
      if (tx.memo_type === 'text' && tx.memo === inv.memo) {
        found.add(hash);
        continue;
      }
      if (tx.memo_type === 'text' && other.has(tx.memo)) continue;
      const group = review.get(hash) ?? {
        at: op.created_at,
        reason: !tx.memo || tx.memo_type === 'none' ? 'No invoice memo' : 'Different invoice memo',
        ops: new Map(),
      };
      const paid = units(op.amount);
      if (paid > 0n) {
        group.ops.set(String(op.id), paid);
        review.set(hash, group);
      }
    }
    if (rows.length < limit) complete = true;
    if (!complete) {
      const next = String(rows.at(-1)?.paging_token ?? '');
      if (!/^\d+$/.test(next) || next === cursor) break;
      cursor = next;
    }
  }
  const verified = [];
  const pending = [...found].slice(0, 20);
  if (found.size > pending.length) complete = false;
  // Limit concurrent requests on mobile connections.
  for (let k = 0; k < pending.length; k += 3) {
    verified.push(...(await Promise.all(pending.slice(k, k + 3).map((h) => verify(inv, h, fetcher)))));
  }
  return {
    verified,
    complete,
    review: [...review].map(([hash, o]) => ({
      hash,
      at: o.at,
      reason: o.reason,
      amount: xlm([...o.ops.values()].reduce((x, y) => x + y, 0n)),
    })),
  };
}

export function sharePayload(record) {
  const { dest, memo, amount, after } = invoice(record);
  return new URLSearchParams({ v: '1', to: dest, memo, amount, from: after }).toString();
}
export function readShare(fragment) {
  if (typeof fragment !== 'string' || fragment.length > 420) throw Error('Invalid payment link.');
  const q = new URLSearchParams(fragment.replace(/^#/, ''));
  if (q.get('v') !== '1' || ['v', 'to', 'memo', 'amount', 'from'].some((k) => q.getAll(k).length !== 1))
    throw Error('Invalid payment link.');
  return invoice({
    label: 'Testnet invoice',
    dest: q.get('to'),
    memo: q.get('memo'),
    amount: q.get('amount'),
    after: q.get('from'),
  });
}

export function canAutoScan({ visible, enabled, busy, example, balanceDue, failures = 0 }) {
  return visible && enabled && !busy && !example && balanceDue > 0n && failures < 3;
}
