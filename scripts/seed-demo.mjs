import * as sdk from '@stellar/stellar-sdk';
import { writeFile } from 'node:fs/promises';
import { invoice, verify, reconcile, HORIZON, units } from '../dist/ledger.mjs';
const { Horizon, Keypair, TransactionBuilder, Operation, Memo, Asset, Networks } = sdk;
const server = new Horizon.Server(HORIZON, { timeout: 18000 });
const payer = Keypair.random(),
  receiver = Keypair.random();
const memo = 'OI-demo-' + crypto.randomUUID().slice(0, 8);
const inv = invoice({
  label: 'Demo order: coffee wholesale',
  dest: receiver.publicKey(),
  memo,
  amount: '1.2',
  after: new Date(Date.now() - 1000).toISOString(),
});
const friend = async (k) => {
  const response = await fetch(
    'https://friendbot.stellar.org/?addr=' + encodeURIComponent(k.publicKey()),
    { signal: AbortSignal.timeout(24000) },
  );
  if (!response.ok) throw Error('Stellar Friendbot rejected test account: ' + response.status);
};
await Promise.all([friend(payer), friend(receiver)]);
const hashes = [];
for (const amount of ['0.4', '0.8']) {
  const base = await server.loadAccount(payer.publicKey());
  const tx = new TransactionBuilder(base, { fee: '100', networkPassphrase: Networks.TESTNET })
    .addMemo(Memo.text(inv.memo))
    .addOperation(Operation.payment({ destination: inv.dest, asset: Asset.native(), amount }))
    .setTimeout(90)
    .build();
  tx.sign(payer);
  const res = await server.submitTransaction(tx);
  if (res.successful !== true) throw Error('Test payment not confirmed.');
  hashes.push(res.hash);
}
const receipts = [];
receipts.push(await verify(inv, hashes[0]));
if (reconcile(inv, receipts).status !== 'Partial payment') throw Error('Partial payment mismatch.');
receipts.push(await verify(inv, hashes[1]));
if (
  reconcile(inv, receipts).status !== 'Paid' ||
  reconcile(inv, [...receipts, receipts[0]]).paid !== units('1.2')
)
  throw Error('Final/replay mismatch.');
await writeFile(
  new URL('../dist/demo.json', import.meta.url),
  JSON.stringify({ invoice: inv, hashes }, null, 2) + '\n',
);
console.log(
  JSON.stringify({
    network: 'STELLAR TESTNET',
    hashes,
    verified: ['Partial payment', 'Paid', 'Replay ignored'],
  }),
);
