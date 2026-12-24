import { invoice, units, xlm, reconcile, hashPattern, validAddress } from './ledger.mjs';
export const storeKey = 'orbit.invoice.v3';
export const idOf = (i) => i.dest + ':' + i.memo;
export const item = (inv) => ({
  invoice: inv,
  id: idOf(inv),
  receipts: [],
  review: [],
  archived: false,
  incomplete: false,
});
export const summary = (row) => reconcile(row.invoice, row.receipts);
export const fresh = () => ({ records: [], selected: null, auto: true, reduced: false, account: '' });
function proofs(list, review = false) {
  const seen = new Set(),
    out = [];
  for (const p of Array.isArray(list) ? list : []) {
    if (typeof p?.hash !== 'string' || !hashPattern.test(p.hash) || seen.has(p.hash.toLowerCase()))
      continue;
    try {
      const hash = p.hash.toLowerCase(),
        a = units(p.amount);
      if (!a) continue;
      const proof = { hash, amount: xlm(a) };
      if (Number.isFinite(Date.parse(p.at))) proof.at = new Date(p.at).toISOString();
      if (review) {
        if (!['No invoice memo', 'Different invoice memo'].includes(p.reason)) continue;
        proof.reason = p.reason;
      }
      out.push(proof);
      seen.add(hash);
    } catch {}
  }
  return out;
}
export function readBook(storage) {
  const b = fresh();
  const raw = storage.getItem(storeKey) ?? storage.getItem('orbit.invoice.v2');
  const old = raw ? JSON.parse(raw) : null;
  const legacy = !old && storage.getItem('orbit.invoice.v1');
  const parsed = legacy ? { records: [JSON.parse(legacy)] } : old;
  if (!parsed) return b;
  if (!Array.isArray(parsed.records)) throw Error('Unreadable invoice storage.');
  b.reduced = parsed.reduced === true;
  b.auto = parsed.auto !== false;
  if (typeof parsed.account === 'string' && validAddress(parsed.account)) b.account = parsed.account;
  for (const r of parsed.records) {
    if (r?.example === true) continue;
    try {
      const q = item(invoice(r.invoice));
      if (b.records.some((x) => x.id === q.id)) continue;
      q.archived = r.archived === true;
      q.receipts = proofs(r.receipts);
      q.review = proofs(r.review, true);
      if (Number.isFinite(Date.parse(r.checked))) q.checked = new Date(r.checked).toISOString();
      q.incomplete = r.incomplete === true;
      b.records.push(q);
    } catch {
      b.skipped = (b.skipped || 0) + 1;
    }
  }
  b.selected =
    b.records.find((q) => !q.archived && q.id === parsed.selected)?.id ??
    b.records.find((q) => !q.archived)?.id ??
    null;
  return b;
}
export function applyScan(row, { verified, review, complete }) {
  const old = new Set(row.receipts.map((x) => x.hash));
  for (const p of verified)
    if (!old.has(p.hash)) {
      row.receipts.push(p);
      old.add(p.hash);
    }
  // An incomplete scan cannot establish that an older review transfer vanished.
  // Keep previously observed unresolved entries until a complete scan can replace them.
  const unresolved = new Map((complete ? [] : row.review).map((p) => [p.hash, p]));
  for (const p of review) {
    const previous = unresolved.get(p.hash);
    unresolved.set(p.hash, previous && units(previous.amount) > units(p.amount)
      ? { ...p, amount: previous.amount }
      : p);
  }
  for (const p of row.receipts) unresolved.delete(p.hash);
  row.review = [...unresolved.values()];
  row.checked = new Date().toISOString();
  row.incomplete = !complete;
}
// An unmatched transfer can occur in several scans of the same receiving account.
// Count it once, and never classify a payment matched on another invoice as unassigned.
export function activity(records, all = records) {
  const used = new Set(all.flatMap((q) => q.receipts.map((p) => q.invoice.dest + p.hash)));
  const list = [];
  for (const q of records) {
    for (const p of q.receipts) list.push({ ...p, q });
    for (const p of q.review) {
      const k = q.invoice.dest + p.hash;
      if (used.has(k)) continue;
      used.add(k);
      list.push({ ...p, q });
    }
  }
  return list.sort(
    (a, b) => Date.parse(b.at || b.q.invoice.after) - Date.parse(a.at || a.q.invoice.after),
  );
}
export function totals(records, all = records) {
  const t = { received: 0n, due: 0n, invoiced: 0n, review: 0n };
  for (const q of records) {
    const s = summary(q);
    t.received += s.paid;
    t.due += s.due;
    t.invoiced += units(q.invoice.amount);
  }
  for (const p of activity(records, all)) if (p.reason) t.review += units(p.amount);
  return t;
}
export function csv(records) {
  const rows = [
    [
      'invoice',
      'memo',
      'receiving_account',
      'issued_utc',
      'amount_test_xlm',
      'received_test_xlm',
      'remaining_test_xlm',
      'overpaid_test_xlm',
      'status',
      'verified_hashes',
      'archived',
    ],
  ];
  for (const q of records) {
    const i = q.invoice,
      r = summary(q);
    rows.push([
      i.label,
      i.memo,
      i.dest,
      i.after,
      i.amount,
      xlm(r.paid),
      xlm(r.due),
      xlm(r.extra),
      r.status,
      q.receipts.map((r) => r.hash).join(' '),
      q.archived ? 'Yes' : 'No',
    ]);
  }
  return encodeCsv(rows);
}

// A review row belongs to a receiving account, never to the order that found it.
export function transferCsv(payments) {
  return encodeCsv([
    ['status', 'reason', 'received_utc', 'amount_test_xlm', 'receiving_account',
      'matched_invoice', 'matched_memo', 'transaction_hash', 'operations_url'],
    ...payments.map(({ q: { invoice }, reason, at, amount, hash }) => [
      reason ? 'Needs review' : 'Matched', reason || '', at || '', amount, invoice.dest,
      reason ? '' : invoice.label, reason ? '' : invoice.memo, hash,
      'https://horizon-testnet.stellar.org/transactions/' + hash + '/operations',
    ]),
  ]);
}

function encodeCsv(rows) {
  const cells = (x) => {
    x = String(x);
    if (/^\s*[=+\-@]/.test(x)) x = "'" + x;
    return '"' + x.replace(/"/g, '""') + '"';
  };
  return rows.map((row) => row.map(cells).join(',')).join('\r\n') + '\r\n';
}
