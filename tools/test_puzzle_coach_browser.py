"""Exercise hints, feedback, review progress and opening comparisons in Chromium."""
import os
from urllib.parse import urlsplit
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport={'width': 390, 'height': 850}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(10000)
    root = Path(__file__).resolve().parents[1]
    def serve(route):
        path = (root / urlsplit(route.request.url).path.lstrip('/')).resolve()
        if path.is_relative_to(root) and path.is_file():
            route.fulfill(path=path)
        else:
            route.fulfill(status=404)
    page.route('http://localhost/**', serve)
    page.goto('http://localhost/index.html')
    assert page.inner_text('footer a') == 'ライセンス'
    assert page.locator('footer a').get_attribute('href') == 'LICENSE.txt'
    assert '© 2026 moenium. All rights reserved.' in (root / 'LICENSE.txt').read_text(encoding='utf8')
    page.click('button[data-tab="puzzle"]')
    page.select_option('#puzzle-grade', '4')
    assert page.locator('.puzzle-item').count() == 8
    page.select_option('#puzzle-grade', '0')
    page.click('[data-puzzle-index="28"]')
    def move(start, end):
        for square in (start, end):
            page.click(f'#board [data-square="{square}"]')
    move('f6', 'e6')
    assert 'Ke6' in page.inner_text('#puzzle-feedback')
    assert page.locator('.coach-focus').count() == 2
    page.click('#btn-puzzle-hint')
    move('a1', 'h1')
    page.wait_for_selector('#board .lastmove[data-square=f8]')
    assert not page.inner_text('#puzzle-feedback')
    page.click('#btn-puzzle-hint')
    assert 'チェック' in page.inner_text('#puzzle-goal')
    page.click('#btn-puzzle-hint')
    assert page.locator('.hint-sq').count() == 2
    page.select_option('#sel-language', 'en')
    assert page.inner_text('footer a') == 'Licenses'
    assert 'check' in page.inner_text('#puzzle-goal')
    page.reload()
    page.click('button[data-tab="puzzle"]')
    page.click('#puzzle-review')
    assert page.locator('.puzzle-item').count() == 1
    page.click('[data-puzzle-index="28"]')
    move('a1', 'h1')
    page.wait_for_selector('#board .lastmove[data-square=f8]')
    move('h1', 'h8')
    assert page.locator('.puzzle-item').count() == 0
    assert page.evaluate("JSON.parse(localStorage.animalchess_review_v1).length === 0 && JSON.parse(localStorage.animalchess_solved_v4).includes('puzzle-029')")
    page.click('button[data-tab="learn"]')
    page.locator('#learn-cats .chip').nth(4).click()
    page.locator('#learn-list .study-item').nth(12).click()
    page.click('#btn-compare-other')
    page.click('#btn-replay-last')
    assert 'Nc6+' in page.inner_text('#study-compare-line')
    assert page.locator('#board .check[data-square=e8]').count() == 1
    assert not errors, errors
    browser.close()
    print('PASS: mobile puzzle feedback, review, hint stages, language switch and Petroff')
