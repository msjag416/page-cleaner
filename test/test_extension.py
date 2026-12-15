"""Tests the Page Cleaner Clicker extension against a fake Content Library page.
Run: python3 test/test_extension.py   (needs Playwright and Chrome for Testing)"""
import os, re, shutil, sys, tempfile, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
EXT_SRC = os.path.join(HERE, '..', 'extension')
MOCK = open(os.path.join(HERE, 'mock-content-library.html')).read()
URL = 'https://business.facebook.com/latest/content_mock'

def fast_copy():
    d = tempfile.mkdtemp()
    shutil.copy(os.path.join(EXT_SRC, 'manifest.json'), d)
    js = open(os.path.join(EXT_SRC, 'content.js')).read()
    js = js.replace('WAIT_MIN_MS = 2500, WAIT_MAX_MS = 4500', 'WAIT_MIN_MS = 50, WAIT_MAX_MS = 100')
    js = js.replace('RELOAD_EVERY = 40', 'RELOAD_EVERY = 8')
    open(os.path.join(d, 'content.js'), 'w').write(js)
    return d

def panel(page, sel):
    return page.evaluate("s => document.getElementById('page-cleaner-clicker').shadowRoot.querySelector(s)", sel)

def run(mode, dry=False):
    ext = fast_copy()
    prof = tempfile.mkdtemp()
    failures = []
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(prof, executable_path='/usr/bin/google-chrome', headless=True,
            args=['--headless=new', f'--disable-extensions-except={ext}', f'--load-extension={ext}'])
        ctx.route(re.compile(r'https://business\.facebook\.com/latest/content_mock.*'),
                  lambda r: r.fulfill(status=200, content_type='text/html', body=MOCK))
        page = ctx.new_page()
        page.on('dialog', lambda d: d.accept())
        reloads = []
        page.on('load', lambda: reloads.append(time.time()))
        page.goto(URL)
        page.wait_for_function("document.getElementById('page-cleaner-clicker')", timeout=15000)
        sr = "document.getElementById('page-cleaner-clicker').shadowRoot"
        page.evaluate(f"""() => {{ const r = {sr};
            r.getElementById('keep').value = 'Dec 13 at'; r.getElementById('keep').dispatchEvent(new Event('change'));
            r.querySelector('input[value={mode}]').click();
            if ({'true' if dry else 'false'}) r.getElementById('dry').click();
            r.getElementById('start').click(); }}""")
        # mid-run: reload by hand once to check it picks up where it left off
        time.sleep(6)
        if not dry:
            page.reload()
        # wait for finish
        end = time.time() + 180
        while time.time() < end:
            try:
                st = page.evaluate(f"{sr}.getElementById('status').textContent")
                lg = page.evaluate(f"{sr}.getElementById('log').textContent")
                if 'finished' in lg.lower() and st == 'Stopped.': break
            except Exception: pass
            time.sleep(1)
        lg = page.evaluate(f"{sr}.getElementById('log').textContent")
        stats = page.evaluate(f"""() => {{ const r={sr}; return ['nDone','nFail','nKept','nBack','nWould','nBackup'].reduce((o,k)=>(o[k]=+r.getElementById(k).textContent,o),{{}}) }}""")
        key = 'mockDeleted' if mode == 'delete' else 'mockArchived'
        removed = set(page.evaluate(f"JSON.parse(localStorage.getItem('{key}')||'[]')"))
        remaining = page.evaluate("[...document.querySelectorAll('[role=row]')].map(r=>r.dataset.id)")
        print(f'--- mode={mode} dry={dry}  reloads={len(reloads)}  stats={stats}')
        print('log tail:\n  ' + '\n  '.join(lg.splitlines()[-6:]))
        ctx.close()
    expected = {str(1000000 + i) for i in range(3, 26)} - {'1000005', '1000007'}
    if dry:
        if removed: failures.append(f'dry run removed {removed}')
        if stats['nWould'] != 23: failures.append(f"dry run found {stats['nWould']}, expected 23")
    else:
        if removed != expected: failures.append(f'removed wrong set: missing {sorted(expected - removed)} extra {sorted(removed - expected)}')
        if '1000001' in removed or '1000002' in removed: failures.append('deleted a kept post')
        if stats['nBack'] < 1 or stats['nKept'] != 2: failures.append('came-back or kept count wrong')
        if stats['nFail'] != 2: failures.append(f"expected 2 failed (1000005 after retries, 1000007), got {stats['nFail']}")
        if sorted(remaining) != ['1000001', '1000002', '1000005', '1000007']: failures.append(f'left on page: {remaining}')
    return failures

if __name__ == '__main__':
    allf = []
    for args in [('delete', True), ('delete', False), ('archive', False)]:
        f = run(*args); allf += f
        print('PASS' if not f else 'FAIL: ' + '; '.join(f))
    sys.exit(1 if allf else 0)
