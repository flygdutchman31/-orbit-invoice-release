import * as sdk from '@stellar/stellar-sdk';
import { readFile, writeFile } from 'node:fs/promises';
import { discover, invoice, HORIZON, reconcile } from '../dist/ledger.mjs';
const path = new URL('../dist/demo.json', import.meta.url);
const data = JSON.parse(await readFile(path, 'utf8'));
const inv = invoice(data.invoice);
if (data.reviewHash)
  throw Error('A demo review receipt has already been recorded. Do not send it again.');
const { Horizon, Keypair, TransactionBuilder, Operation, Asset, Networks } = sdk;
const payer = Keypair.random();
const friend = await fetch('https://friendbot.stellar.org/?addr=' + payer.publicKey(), {
  signal: AbortSignal.timeout(24000),
});
if (!friend.ok) throw Error('Friendbot unavailable: ' + friend.status);
const server = new Horizon.Server(HORIZON, { timeout: 15000 });
const src = await server.loadAccount(payer.publicKey());
const tx = new TransactionBuilder(src, { fee: '100', networkPassphrase: Networks.TESTNET })
  .addOperation(Operation.payment({ destination: inv.dest, asset: Asset.native(), amount: '0.2' }))
  .setTimeout(90)
  .build();
tx.sign(payer);
const res = await server.submitTransaction(tx);
if (res.successful !== true) throw Error('Review receipt not confirmed.');
data.reviewHash = res.hash;
await writeFile(path, JSON.stringify(data, null, 2) + '\n');
const scan = await discover(inv);
if (
  !scan.review.some(
    (x) => x.hash === res.hash && x.amount === '0.2' && x.reason === 'No invoice memo',
  ) ||
  reconcile(inv, scan.verified).paid !== 12000000n
)
  throw Error('Review classification failed.');
console.log(
  JSON.stringify({
    verified: 'Two receipts exactly 1.2 XLM, missing memo 0.2 XLM moved to review',
    reviewHash: res.hash,
  }),
);
