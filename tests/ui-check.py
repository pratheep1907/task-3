from playwright.sync_api import sync_playwright
import os
url = "file://" + os.path.abspath("index.html")
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width":1000,"height":760})
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
    pg.goto(url); pg.wait_for_timeout(250)
    pg.screenshot(path="screenshots/01-loading.png")
    pg.wait_for_selector("tr.row"); print("rows:", pg.locator("tr.row").count())
    pg.screenshot(path="screenshots/02-loaded.png")
    pg.click("tr.row[data-id='SERVICE-0001']"); pg.select_option("#slot","15:30"); pg.fill("#cust","Test Customer")
    pg.click("#submit"); pg.wait_for_timeout(200); print("btn:", pg.inner_text("#submit"))
    pg.wait_for_selector("#result .msg"); print(pg.inner_text("#result"))
    pg.screenshot(path="screenshots/03-constraint-violation.png")
    pg.select_option("#slot","11:00"); pg.click("#submit"); pg.wait_for_selector("#result .msg.ok"); print(pg.inner_text("#result"))
    pg.select_option("#scenario","empty"); pg.wait_for_selector("#status .msg:has-text('No services')"); pg.screenshot(path="screenshots/04-empty.png")
    pg.select_option("#scenario","server_error"); pg.wait_for_selector("#retry"); print(pg.inner_text("#status")); pg.screenshot(path="screenshots/05-server-error.png")
    print("errors:", errs); b.close()
