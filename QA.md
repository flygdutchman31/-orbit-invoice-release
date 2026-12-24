# V6 checks

- Run `node --test` with Node 24. The 29 offline tests cover payment validation, address checksums, self-transfers, missing and mismatched memos, duplicate hashes, overpayments, scan limits, buyer links, read failures, integer precision, migration, CSV output, retaining unresolved transfers during partial scans and second-granular ledger timestamps.
- Run `node scripts/check.mjs` for the live three-receipt check. This is independent of the offline examples and does not send tokens.
- Optional smoke test with Python 3, the Playwright package, Chromium and Node 24 installed. Run `python3 scripts/browser-qa.py`. Set CHROMIUM_PATH if using an existing Chromium executable. This test intercepts Horizon calls inside a disposable browser context and serves the original sample's public fields. No such intercept exists in the app.

## Preview validation

- Browser checks used desktop Chromium and emulated viewports. Eight layouts, including the maximum accepted amount and a long name, were checked for horizontal overflow across 28 sizes from 320 to 2560 CSS pixels.
- The full seller and buyer flows were exercised at 320, 390, 768 and 1440 pixels. Scenarios included search, archive and restore, settings, CSV, demo isolation, QR generation, an invalid buyer link and a settled invoice. A QR was decoded from a rendered mobile capture.
- Manually checked additional scenarios with browser automation including a simulated 503 and retry, duplicate and invalid proofs, chapter seeking on a server without Range support and a conflicting browser tab.
- No physical-device, native iOS, Android app or production deployment test is implied. The preview is a web app. The demo video uses captured responses for controlled timing. The web app requires connectivity to verify actual Testnet data.

## Before a public release

Use a reachable HTTPS origin when sharing buyer links across devices. Verify the three live hashes again after any Testnet reset. Confirm that the public build URL serves the buyer page and ES modules. The package contains no account credentials or server-side secrets. Vercel security headers are declared in vercel.json.

## Public release verification — 24 December 2026

- Production: https://orbit-invoice-release.vercel.app/. The app opened successfully using the original dark planet layout. Vercel publishes the contents of `dist`.
- The 26 offline tests were rerun after guide and sound changes. A live browser run independently matched the 0.40 and 0.80 Testnet XLM transactions, excluded the 0.20 transfer with no memo, and verified the review filter. The amount now changes directly to its exact value rather than interpolating money amounts.
- The 42-second video played, all seven chapter buttons were present, and Review sought to 30 seconds. Optional click sounds can be disabled and that preference survived reload.
- Opening the demo buyer link in a separate browser tab returned Paid in full, 0.00 XLM due and two verified payments totaling 1.20 XLM. No live payment or wallet signature was performed. Physical iPhone verification remains unconfirmed; historical emulated tests apply to the earlier V6 layout.

## Reconciliation maintenance — 25 December 2026

- All 29 offline tests passed, including new coverage for retention of unresolved review transfers and ledger-second timestamp matching. The independent live receipt check also returned two matched payments and one excluded missing-memo payment.
- The Chromium smoke test is configured to serve the same security headers as Vercel; the local Chromium executable and browser download were unavailable in this environment. This is not a claim that a new browser run passed.
