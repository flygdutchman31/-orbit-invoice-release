"""Optional offline Chromium smoke test. Run from the project root with Playwright installed."""
import contextlib
import functools
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import threading

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        for rule in json.loads(Path("vercel.json").read_text())["headers"]:
            for header in rule["headers"]:
                self.send_header(header["key"], header["value"])
        super().end_headers()

    def log_message(self, *_):
        pass


def run():
    data = subprocess.check_output([
        "node", "--input-type=module", "-e",
        "import {sample,records} from './scripts/sample.mjs';"
        "console.log(JSON.stringify({sample,records}))",
    ])
    fixtures = json.loads(data)
    sample, records = fixtures["sample"], fixtures["records"]
    assert Path("dist/index.html").exists(), "Run in the repository root"

    def route(request):
        url = request.request.url
        if url.endswith("/demo.json"):
            request.fulfill(json=sample)
        elif "/accounts/" in url:
            request.fulfill(json={"_embedded": {"records": records}})
        else:
            op = next((r for r in records if r["transaction_hash"] in url), None)
            if not op:
                request.fulfill(status=404, json={})
            elif "/operations" in url:
                request.fulfill(json={"_embedded": {"records": [op]}})
            else:
                request.fulfill(json=op["transaction"])

    with contextlib.ExitStack() as stack:
        server = stack.enter_context(ThreadingHTTPServer(
            ("127.0.0.1", 0), functools.partial(Handler, directory="dist")
        ))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        stack.callback(server.shutdown)
        pw = stack.enter_context(sync_playwright())
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
        stack.callback(browser.close)
        page = browser.new_page(reduced_motion="reduce")
        page.set_default_timeout(10000)
        page.route("https://horizon-testnet.stellar.org/**", route)
        page.route("**/demo.json", route)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda message: errors.append(message.text) if "Content Security Policy" in message.text and message.type == "error" else None)
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.wait_for_selector("main h1")
        page.evaluate("document.fonts.ready")

        def click(name):
            page.locator(f'button[data-act="{name}"]:visible').last.click()

        def layout():
            for width in [320, 360, 390, 430, 760, 761, 768, 900, 901, 1024, 1440, 1920, 2560]:
                page.set_viewport_size({"width": width, "height": 844})
                assert page.evaluate(
                    "document.documentElement.scrollWidth <= innerWidth"
                ), f"Horizontal overflow at {width}"

        layout()
        click("demo")
        for expected in ["0.40", "1.20", "1.20"]:
            click("advance")
            page.wait_for_selector('[data-act="advance"]:enabled, [data-act="inspect"]')
            assert page.inner_text("#received") == expected
        assert page.locator(".payment.review").count() == 1
        layout()
        click("activity")
        layout()
        page.select_option("#filter", label="Needs review")
        page.fill("#query", "no invoice memo")
        with page.expect_download() as report:
            click("transfers")
        lines = report.value.path().read_text().splitlines()
        assert len(lines) == 2 and sample["reviewHash"] in lines[1]
        assert sample["invoice"]["memo"] not in lines[1]
        page.fill("#query", sample["invoice"]["memo"])
        assert page.locator(".payment.review").count() == 0
        page.select_option("#filter", label="Matched")
        assert page.locator(".payment").count() == 2
        click("overview")
        click("audit")
        page.wait_for_selector(".audit-row")
        assert page.locator(".audit-row").count() == 3
        click("close")
        click("row")
        click("scan")
        page.wait_for_selector('dialog [data-act="scan"]:enabled')
        assert page.locator("dialog .payment").count() == 3
        click("share")
        page.wait_for_selector("#qr svg")
        buyer = page.locator("dialog a").get_attribute("href")
        click("close")
        click("exit")
        assert page.locator(".listrow").count() == 0
        page.set_viewport_size({"width": 390, "height": 844})
        click("new")
        page.fill('#make [name=label]', "Sample purchase")
        page.fill('#make [name=amount]', "2,50")
        page.fill('#make [name=dest]', sample["invoice"]["dest"])
        page.click("#make button")
        page.wait_for_selector("dialog.detail")
        click("close")
        page.reload()
        assert page.inner_text(".focus-title") == "Sample purchase"
        click("invoices")
        with page.expect_download() as export:
            click("export")
        assert "Sample purchase" in export.value.path().read_text()
        click("row")
        click("archive")
        page.select_option("#filter", label="Archived")
        click("row")
        click("archive")
        page.select_option("#filter", label="Active")
        assert page.locator(".listrow").count() == 1
        page.goto(buyer)
        assert page.inner_text("#pay-due") == "0.00 XLM"
        assert page.locator("#pay-copy").is_hidden()
        assert not errors, errors
        print("Browser checks passed. Historical fixtures only. Run node scripts/check.mjs for live evidence.")


if __name__ == "__main__":
    run()

