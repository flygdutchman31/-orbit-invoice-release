# Orbit Invoice

**Tagline**

Match Stellar payments to orders, even when customers pay in parts.

**Project description**

Small online sellers often receive payment screenshots in chat. A screenshot does not tell them whether the transfer settled, whether it belongs to this order or whether they have already counted it.

Orbit Invoice gives each order a unique Stellar text memo. The seller shares a link with the amount, destination and memo. Both buyer and seller can independently check the same public Testnet history. The seller can also paste a transaction hash or export matched receipts as CSV.

Consider a coffee wholesaler expecting 1.2 XLM. Two payments of 0.4 and 0.8 XLM have the right memo. A third transfer of 0.2 XLM arrives without a memo. The seller sees 1.2 XLM paid and a separate 0.2 XLM to investigate. A second scan leaves the balance unchanged. This distinction matters when a single account receives transfers for many orders.

**Built with**

Stellar Testnet, Horizon, native XLM payments, text memos, JavaScript modules, BigInt and local browser storage. The optional fixture generator uses the Stellar JavaScript SDK.

**Judge walkthrough**

From the repository root, run `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist` and open http://127.0.0.1:4173/. Select “Try live demo” and follow the coffee order from unpaid to partial to paid. Open the unmatched 0.20 XLM transfer and check the missing memo. In Activity, filter by “Needs review” and export the CSV. The extra transfer has a proof link and no assigned order. Switch to “Matched” to export the two payments. Return to Overview and select “Check all 3 receipts” to review the public operations. A 42-second video is available in the guide. No wallet is needed for the demo.

**Demo notes**

The video predates the filtered Activity export. It first shows how to create and share a fresh invoice. At 0:18 it switches to a separate historical order. The replay uses real Testnet transfers. The live app fetches its data from Horizon. The video uses screen captures with recorded Horizon responses, on-screen tap indicators and original instrumental audio.

**Scope and next step**

This is a Testnet prototype for a single browser. The next step is to test the review queue with small merchants and measure time per order and incorrect matches against their current workflow.

**Transaction references**
- https://horizon-testnet.stellar.org/transactions/8cd8e6de9d890afca2f9271d8dbd9c5a76d691d51b80783fcf00435020e20b12
- https://horizon-testnet.stellar.org/transactions/cbcc548e1db6079c89839e190c3818ebddec2056b3cce0c16658a7baa4327ab0
- https://horizon-testnet.stellar.org/transactions/014b3eca02cc9f66915cc304e9aa43f5974f63f30e4ab0cd6000cf6df00cc13a
