# Orbit Invoice

**Which transfer belongs to which order?** A small seller receives 1.4 test XLM for what looks like a 1.2 XLM coffee order. Two transfers carry the order memo. The third has no memo. Orbit marks the invoice paid and puts the extra transfer in a review queue without attributing it to the buyer.

[Open live app](https://orbit-invoice-release.vercel.app/) · [Watch the 42-second demo](https://orbit-invoice-release.vercel.app/media/orbit-v6.mp4) · [Project description](SUBMISSION.md) · [ISC license](LICENSE)

## Verify the result in under a minute

Open the [live app](https://orbit-invoice-release.vercel.app/) and select **Try live demo**. After all three steps, open **Activity → Needs review → Export CSV**. The one review row shows 0.2 test XLM, its receiving account and the public operations link. Its invoice and memo fields stay blank. Switch to **Matched** and export again for the two payments totaling 1.2 test XLM. No wallet or payment is needed.

## Run locally

Use a recent browser and Python 3. No wallet, API key, SDK installation or build step is required for the web app. Run from the repository root.

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:4173/ in a browser with internet access. For static hosting, use the contents of dist/ and serve .mjs as JavaScript.

## Judge walkthrough

1. Choose **Try live demo**. The coffee order opens in a separate demo workspace. The three steps use historical transactions fetched from Horizon. The checks run automatically unless reduced motion is enabled. To advance manually, choose **How it works → Step by step**.
2. Verify the first payment. The order shows 0.40 XLM received and 0.80 due. Verify the final payment to see the balance reach zero.
3. Choose **Find payments**. A third transfer of 0.20 XLM appears in **Activity → Needs review**. The matched total stays at 1.20 XLM. Open the coffee invoice and scan again to check idempotency.
4. Choose **Check all 3 receipts** from Overview or the help menu. The independent check reads the two transaction proofs and the receiving account history. Each result links to the relevant operations. The demo does not write to the seller ledger.
5. Select **Exit demo**. Use **Create invoice** or the center + button on mobile. Enter a name, amount and a funded Testnet receiving address. Copy the link, show its QR or open the buyer view. Use the public HTTPS deployment for sharing between devices. Localhost links work only on the same machine.
6. A buyer can pay with a separate Testnet wallet using the exact text memo. Return to the invoice and select **Find payments** or verify a hash manually. The buyer page computes its own balance each time it opens or regains visibility.

## Workspace

- **Overview** shows the totals of active invoices. An unmatched transfer is excluded from received XLM. A payment above the invoice amount is disclosed separately in the invoice.
- **Invoices** supports search, status filters, CSV export and reversible archiving. Export includes archived rows. The current workspace determines whether the export contains demo or seller data.
- **Activity** lists matched and unassigned transfers for active invoices. A transfer seen in multiple scans of one account is listed once. Export CSV includes every filtered result, even beyond the first 50 rows. Find unassigned transfers by receiving account, reason or transaction hash. Searching by invoice label or memo only returns matched transfers.
- **Settings** stores an optional default public address, the automatic check preference and reduced motion. The browser also honors the system motion preference.

Browser storage is scoped to the origin. V6 imports valid V5 records on the same origin, skips the legacy demo and leaves the old storage key intact. Keep the same protocol, host and port to see existing data. An address that fails the Stellar checksum is skipped on migration. CSV is a report, not a restorable backup.

## Testnet evidence

The December 20, 2026 UTC example uses classic Stellar payments. No contract is involved. The account is [GBZNSC62ZJJ72IR745JYHVWDFYTJRR72SPGLABSINNFKFWFOM2MQ6NM2](https://horizon-testnet.stellar.org/accounts/GBZNSC62ZJJ72IR745JYHVWDFYTJRR72SPGLABSINNFKFWFOM2MQ6NM2/operations?join=transactions&order=desc). The invoice memo is `OI-demo-f811b323`.

| UTC | Test XLM | Result | Transaction hash |
| --- | ---: | --- | --- |
| 23:13:06 | 0.4 | Partial | [8cd8e6de9d890afca2f9271d8dbd9c5a76d691d51b80783fcf00435020e20b12](https://horizon-testnet.stellar.org/transactions/8cd8e6de9d890afca2f9271d8dbd9c5a76d691d51b80783fcf00435020e20b12) |
| 23:13:11 | 0.8 | Paid | [cbcc548e1db6079c89839e190c3818ebddec2056b3cce0c16658a7baa4327ab0](https://horizon-testnet.stellar.org/transactions/cbcc548e1db6079c89839e190c3818ebddec2056b3cce0c16658a7baa4327ab0) |
| 23:22:51 | 0.2 | Excluded, no memo | [014b3eca02cc9f66915cc304e9aa43f5974f63f30e4ab0cd6000cf6df00cc13a](https://horizon-testnet.stellar.org/transactions/014b3eca02cc9f66915cc304e9aa43f5974f63f30e4ab0cd6000cf6df00cc13a) |

## Reproduce the checks

With Node 24, run `node --test` for 29 offline tests and `node scripts/check.mjs` for independent live verification. On a managed network that requires an environment proxy, use `NODE_USE_ENV_PROXY=1 node scripts/check.mjs`. A live failure exits with a nonzero status. Offline tests replay selected fields in scripts/sample.mjs and never supply the web app with a balance.

Testnet history can reset. If receipts expire, run `npm ci`, then `npm run demo`, then `node scripts/seed-review.mjs` and finally `node scripts/check.mjs`. Only this optional regeneration path uses the Stellar SDK, Friendbot and ephemeral keys. It sends test tokens and replaces dist/demo.json. Reload in a fresh browser profile. New transactions have different hashes, so update the evidence links and any recordings before releasing a regenerated demo.

## How matching works

- dist/ledger.mjs checks the transaction result, timestamp, exact text memo, receiving account, native asset and payment operations. It sums integer stroops and deduplicates operations and transaction hashes. Overpayment is shown separately.
- dist/app.mjs keeps up to 100 active invoices plus archived rows in browser storage. An unpaid, non-demo invoice can refresh every 20 seconds while visible. Automatic checks pause after three errors. The review list omits payments tagged for another saved invoice at the same account.
- dist/pay.mjs reads the destination, date, amount and memo from a URL fragment. The invoice name stays with the seller. Buyer links are unsigned. Confirm the destination separately before using a test wallet.
- dist/evidence.mjs rechecks the two matches and looks up the exact missing-memo hash in recent history. It does not read saved invoice balances.

## Assets and verification

The app uses local assets and native ES modules. Vercel response headers restrict resource origins, framing, and unnecessary device permissions. The QR module loads only when sharing. The smaller 720p cut of the walkthrough loads on demand. See [third-party notices](THIRD_PARTY.md) and the [QA checklist](QA.md).

## Limits

Testnet only. The web app does not sign, custody, refund or move funds. Browser storage is editable and clearing it removes saved invoices. A scan covers at most 200 recent operations and verifies up to 20 new matching transactions. Incomplete scans retain previously observed unresolved transfers; they are not proof that other transfers are absent. For incomplete scans use individual transaction hashes. The buyer view withholds its balance until the scan is complete. No shared database, exchange-rate conversion, mainnet support or automatic resolution of exceptions is provided.
