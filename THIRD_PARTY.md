# Local dependencies

The ISC license covers the original Orbit Invoice work. The files below retain their upstream licenses.

- Inter Latin variable font from @fontsource-variable/inter 5.3.2. [SIL Open Font License](dist/vendor/inter-OFL.txt).
- QR Code Generator by Kazuhiko Arase, qrcode-generator 2.0.4. The ES module in dist/vendor/qr.mjs is copied as published. [MIT](dist/vendor/qr-license.txt).
- Stellar SDK 17.5.0 by Stellar Development Foundation. [Apache 2.0](dist/vendor/stellar-license.txt). The compiled dist/vendor/address.mjs contains the public address validation code, its dependencies and a wrapper exporting validAddress. It is bundled, tree-shaken and minified with esbuild 0.28.2.
- @exodus/bytes 1.16.0. [MIT](dist/vendor/bytes-license.txt).
- uint8array-extras 1.6.0. [MIT](dist/vendor/uint8array-license.txt).

To rebuild address.mjs after installing the pinned SDK with npm ci, run from the repository root with esbuild 0.28.2 on PATH.

```sh
esbuild scripts/address-entry.mjs --format=esm --minify --bundle --outfile=dist/vendor/address.mjs
```

Optional developer tools such as Playwright are not needed by app users. The demo contains original motion graphics and instrumental music with application screen captures. Testnet transaction references point to public Horizon data.
