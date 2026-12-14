"""Check the installed static archive. No prediction API or solver is started."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import expect, sync_playwright
from fluxatlas.cli import project_root


def check(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    error = page.locator("#field-error")
    expect(error).to_have_text("5.56%")
    expect(page.locator("#error-detail")).to_contain_text("6.67%")
    page.locator('[data-energy="0"]').press("Enter")
    expect(error).to_have_text("21.66%")
    page.locator('[data-energy="1"]').press("Enter")
    expect(error).to_have_text("3.86%")
    page.locator("#case-selector").select_option("33")
    expect(page.locator("#coverage-detail")).to_contain_text("outside calibration")
    page.locator("#next-miss").press("Enter")
    slider = page.locator("#cell-position")
    expect(slider).to_be_focused()
    expect(page.locator("#cell-readout")).to_contain_text("Fast outside")
    assert slider.evaluate("el => getComputedStyle(el).outlineStyle !== 'none'")
    slider.press("Home")
    slider.press("ArrowUp")
    expect(slider).to_have_value("24")
    expect(page.locator("#cell-readout")).to_contain_text("Column 1, row 2")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    page.close()
    print(f"Checked group switching, interval denominators and keyboard cell navigation at {width}px")


def main():
    handler = partial(SimpleHTTPRequestHandler, directory=project_root() / "web")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(channel="chrome")
                try:
                    for width in (390, 1280):
                        check(browser, f"http://127.0.0.1:{server.server_port}", width)
                finally:
                    browser.close()
        finally:
            server.shutdown()
            worker.join(timeout=5)


if __name__ == "__main__":
    main()
