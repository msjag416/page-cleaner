"""Tests Page Cleaner's "Test a few first" and backup list against a fake Facebook API.
Run: python3 test/test_page_cleaner.py"""
import os, re, sys, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
HTML = open(os.path.join(HERE, '..', 'index.html')).read().replace('const DELAY_MS = 3000;', 'const DELAY_MS = 10;')

FAKE_SDK = r"""
window.calls = [];
const posts = [];
for (let i = 1; i <= 5; i++) posts.push({ id: 'p1_' + i, created_time: '2019-03-0' + i + 'T10:00:00+0000', message: 'Old post ' + i, permalink_url: 'https://facebook.com/p/' + i, application: { id: '1', name: 'Facebook' } });
for (let i = 6; i <= 9; i++) posts.push({ id: 'p1_' + i, created_time: '2018-01-0' + i + 'T10:00:00+0000', message: 'Auto post "' + i + '", with comma', application: { id: '2', name: 'IFTTT' } });
const photos = [{ id: 'ph1', created_time: '2017-01-01T00:00:00+0000', name: 'Photo 1' }, { id: 'ph2', created_time: '2017-01-02T00:00:00+0000' }];
window.FB = {
  init() {},
  api(path, method, params, cb) {
    window.calls.push(method + ' ' + path);
    const ok = d => setTimeout(() => cb(d), 5), err = e => setTimeout(() => cb({ error: e }), 5);
    if (method === 'DELETE') {
      const id = path.slice(1);
      if (id.startsWith('ph')) return err({ code: 200, message: 'Permissions error: can only delete photos created by the same app' });
      const p = posts.find(x => x.id === id);
      if (p && p.application.name === 'IFTTT') return err({ code: 200, message: 'Permissions error' });
      return ok({ success: true });
    }
    if (path === '/me/accounts') return ok({ data: [{ id: 'p1', name: 'Pro RN Inc. Medico-Legal Nursing Reviews', access_token: 'pt' }] });
    if (path === '/p1/posts') return ok({ data: params.limit === 25 ? [] : posts });
    if (path === '/p1/photos') return ok({ data: photos });
    if (path === '/p1/albums') return ok({ data: [] });
    if (path === '/p1') return ok({});
    return ok({ data: [] });
  }
};
setTimeout(() => window.fbAsyncInit(), 0);
"""

fails = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    ctx = b.new_context(accept_downloads=True)
    ctx.route(re.compile(r'https://msjag416\.github\.io/page-cleaner/.*'), lambda r: r.fulfill(status=200, content_type='text/html', body=HTML))
    ctx.route(re.compile(r'https://connect\.facebook\.net/.*'), lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE_SDK))
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('https://msjag416.github.io/page-cleaner/#access_token=abc')
    page.wait_for_selector('#stepPage:not(.hidden)', timeout=10000)
    page.click('#scanBtn')
    page.wait_for_function("document.getElementById('scanStatus').textContent.startsWith('Scan finished')", timeout=10000)
    labels = page.eval_on_selector_all('#typeList label', 'ls => ls.map(l => l.innerText.replace(/\\s+/g, " "))')
    print('groups:', labels)
    if not any('Posts made in Facebook' in l and l.endswith('5') for l in labels): fails.append('no Facebook posts group of 5')
    if not any('Posts made by IFTTT' in l and l.endswith('4') for l in labels): fails.append('no IFTTT group of 4')

    with page.expect_download() as d:
        page.click('#downloadBtn')
    csv = open(d.value.path(), encoding='utf-8-sig').read()
    print('backup rows:', len(csv.strip().splitlines()) - 1)
    if len(csv.strip().splitlines()) - 1 != 11: fails.append('backup list should have 11 rows')
    if '"Auto post ""6"", with comma"' not in csv: fails.append('CSV quoting wrong')

    page.eval_on_selector_all('.typeBox', 'bs => bs.forEach(b => { b.checked = true; b.onchange(); })')
    page.fill('#confirmName', 'Pro RN Inc. Medico-Legal Nursing Reviews')
    page.click('#testBtn')
    page.wait_for_function("document.getElementById('testMsg').textContent.startsWith('Test done')", timeout=20000)
    print('test:', page.inner_text('#testMsg'))
    ticked = page.eval_on_selector_all('.typeBox', 'bs => bs.filter(b => b.checked).map(b => b.value)')
    print('still ticked:', ticked)
    if ticked != ['posts:Facebook']: fails.append(f'after test, ticked should be only Facebook posts, got {ticked}')
    tags = page.eval_on_selector_all('.tag', 'ts => ts.map(t => t.textContent)')
    if sorted(tags) != ['Facebook allows', 'Facebook refuses', 'Facebook refuses']: fails.append(f'tags wrong: {tags}')

    page.evaluate('window.calls = []')
    page.click('#deleteBtn')
    page.wait_for_function("document.getElementById('runStatus').textContent.startsWith('Finished')", timeout=20000)
    dels = page.evaluate("window.calls.filter(c => c.startsWith('DELETE'))")
    print('main run deletes:', dels, ' deleted stat:', page.inner_text('#sDeleted'))
    if dels != ['DELETE /p1_4', 'DELETE /p1_5']: fails.append(f'main run should delete only p1_4 and p1_5, got {dels}')
    if errors: fails.append('page errors: ' + '; '.join(errors))
    page.screenshot(path='/tmp/pc_test.png', full_page=True)
    b.close()

print('PASS' if not fails else 'FAIL: ' + '; '.join(fails))
sys.exit(1 if fails else 0)
