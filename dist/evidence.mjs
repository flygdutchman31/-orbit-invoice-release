import { invoice, verify, discover, reconcile, units, HORIZON } from './ledger.mjs';

// Check the sample from scratch, independently of saved invoices and cached balances.
export async function checkDemo(demo, fetcher = fetch) {
  const inv = invoice(demo.invoice);
  const { hashes, reviewHash } = demo;
  if (hashes.length !== 2 || !reviewHash || new Set([...hashes, reviewHash]).size !== 3)
    throw Error('The sample needs three distinct receipts. Regenerate both fixtures.');
  const matched = await Promise.all(hashes.map((h) => verify(inv, h, fetcher)));
  const { review } = await discover(inv, matched, fetcher);
  const exception = review.find((row) => row.hash === reviewHash);
  if (!exception || exception.reason !== 'No invoice memo' || exception.amount !== '0.2')
    throw Error('The missing-memo receipt could not be confirmed in recent history.');
  const total = reconcile(inv, matched);
  if (
    matched[0].amount !== '0.4' ||
    matched[1].amount !== '0.8' ||
    total.paid !== units('1.2') ||
    total.due ||
    total.extra
  )
    throw Error('The sample amounts do not match the invoice.');
  return [...matched, exception];
}

export function proofLink(hash) {
  return HORIZON + '/transactions/' + hash + '/operations';
}
