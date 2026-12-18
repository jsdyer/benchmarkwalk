"""Test the real edition, local searches and optional map at a project subpath."""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import tempfile
from threading import Thread
from xml.etree import ElementTree
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(browser, base, width):
    page = browser.new_page(viewport={'width':width, 'height':900}, geolocation={
        'latitude':49.18561, 'longitude':-122.67533}, permissions=['geolocation'])
    errors, external, requests = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(6000)

    def route(req):
        url = req.request.url
        if url.startswith(base):
            requests.append(url)
            return req.continue_()
        if url.startswith('https://tile.openstreetmap.org/'):
            external.append((url,req.request.headers.get("referer")))
            return req.abort()  # No tile traffic in CI. Also verify the fallback.
        return req.abort()

    page.route('**/*', route)
    page.goto(base+'?gcm=415133&edition=2026-12-18')
    page.wait_for_selector('#work')
    assert page.inner_text('#mark') == '88H4682'
    assert '63,473' in page.inner_text('#total')
    assert page.inner_text('#area') == '29 records'
    assert page.get_attribute('#names', 'href') == 'https://coolcode.ca/bcplacenames/#near=49.185609,-122.675335&km=10'
    assert page.get_attribute('#record','href').endswith('CQL_FILTER=GCM_NUMBER=415133')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.locator('#query').bounding_box()['y'] < 620
    assert page.locator('#scope').evaluate('(c)=>c.width>0 && c.height>0')
    page.screenshot(path=ROOT/'browser-checks'/f'{width}.png',full_page=True)
    page.click('#save')
    page.select_option('#radius','500')
    assert page.inner_text('#area') == '4 records'
    button = page.locator('#neighbours [data-gcm="41210"]')
    assert '147 m · 240° SW' in button.inner_text()
    button.focus()
    page.keyboard.press('Enter')
    assert page.inner_text('#mark') == '88H4641'
    page.click('#save')
    assert page.locator('#saved li').count()==2
    for control,expected in (('csv',[415133,41210]),('areaCsv',[415133,41210,379230,872291])):
        with page.expect_download() as event:
            page.click('#'+control)
        with event.value.path().open(encoding='utf-8') as stream:
            rows=list(csv.DictReader(stream))
            assert [int(row['GCM_NUMBER']) for row in rows]==expected
            assert rows[0]['capture_date_utc']=='2026-12-18'
            assert rows[0]['TABLET_MARKING']=='88H4682'
    with page.expect_download() as event:
        page.click('#gpx')
    gpx=ElementTree.parse(event.value.path())
    assert [p.text for p in gpx.findall('.//{*}wpt/{*}name')]==['GCM 415133','GCM 41210']
    page.emulate_media(media='print')
    assert page.is_visible('#saved') and not page.is_visible('#plot')
    page.emulate_media(media='screen')
    page.click('#centre')
    assert '41210' in page.inner_text('#origin')
    page.fill('#query','<img src=x onerror=alert(1)>')
    page.click('#find')
    assert 'No matching record' in page.inner_text('#message')
    assert not page.locator('img').count()
    page.fill('#query','88h 4682')
    page.click('#find')
    assert page.inner_text('#gcm')=='GCM 415133'
    page.select_option('#place','LANGLEY TOWNSHIP')
    assert '1,364' in page.inner_text('#matchCount')
    first=page.inner_text('#results')
    page.click('#resultPages button:last-child')
    assert first!=page.inner_text('#results')
    page.click('#dismiss')
    page.select_option('#place','')
    page.fill('#query','0, 0')
    page.click('#find')
    assert page.is_visible('#noSelection')
    assert not page.is_enabled('#areaCsv')
    page.fill('#query','49.283743, -123.120267')
    page.press('#query','Enter')
    assert page.inner_text('#gcm')=='GCM 813733'
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.click('#locate')
    page.wait_for_selector('#message:has-text("Estimated accuracy")')
    assert '415133' in page.inner_text('#gcm')
    assert not external
    assert not any('49.283743' in r or '49.18561' in r for r in requests)
    page.click('#mapToggle')
    page.wait_for_selector('#streetError:has-text("could not load")')
    assert external and 'OpenStreetMap' in page.inner_text('.leaflet-control-attribution')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert all(t[1]==base.split('/benchmarkwalk/')[0]+'/' for t in external),external[:1]
    page.select_option('#radius','1000')
    assert not page.is_visible('#map')
    page.click('#mapToggle')
    page.wait_for_selector('#map .leaflet-tile-pane',state='attached')
    page.click('#choices button:nth-child(2)')
    assert not page.is_visible('#map')
    page.reload()
    page.wait_for_selector('#work')
    assert page.locator('#saved li').count()==0
    assert not errors,errors
    page.close()


def main():
    (ROOT/'browser-checks').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as directory:
        shutil.copytree(ROOT/'dist',Path(directory)/'benchmarkwalk')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=directory))
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'))
                for width in [360,1280]:
                    exercise(browser,f'http://127.0.0.1:{server.server_port}/benchmarkwalk/',width)
                    print(width,'passed')
                browser.close()
        finally:
            server.shutdown()
            server.server_close()


if __name__=='__main__':
    main()
