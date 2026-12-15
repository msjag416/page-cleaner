// Page Cleaner Clicker
// Runs on Facebook's Content Library screen and clicks Delete (or Archive) on each post,
// one at a time, the same way a person would. Progress is saved in the browser, so a
// reload or a closed tab doesn't lose track. It reloads the page now and then to check
// that what Facebook said was removed is really gone.

(() => {
  if (window.top !== window) return;            // only the main page, not frames

  // ===== Settings =====
  const WAIT_MIN_MS = 2500, WAIT_MAX_MS = 4500;  // pause between posts
  const RELOAD_EVERY = 40;                       // reload to check after this many removals
  const BLOCK_WAIT_MS = 30 * 60 * 1000;          // wait if Facebook says slow down
  const MAX_TRIES = 2;                           // give up on a post after this many failed tries
  const KEY = 'pageCleanerClicker';

  // ===== Saved progress =====
  const fresh = () => ({
    running: false, mode: 'delete', dryRun: false,
    keepIds: [], keepText: [],
    done: {},        // id -> time Facebook said it was removed
    failed: {},      // id -> failed tries
    cameBack: 0,     // removed, but still there after a reload
    backCount: {},   // id -> times it came back
    keptSeen: {},    // id -> true for kept posts seen
    wouldRemove: 0,
    backup: {},      // id -> { date, text, link }
    sinceReload: 0, finalCheck: false, pauseUntil: 0,
    log: [],
  });
  let S = fresh();
  const save = () => chrome.storage.local.set({ [KEY]: S });
  const load = async () => { const r = await chrome.storage.local.get(KEY); S = Object.assign(fresh(), r[KEY] || {}); };

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  function log(text) {
    S.log.push(new Date().toLocaleTimeString() + '  ' + text);
    if (S.log.length > 60) S.log = S.log.slice(-60);
    render();
  }

  // ===== Reading Facebook's screen =====
  const actionButtons = () => [...document.querySelectorAll('[aria-label="Actions for this post"], [aria-label^="Actions for"]')];
  function getRows() {
    const rows = [];
    for (const btn of actionButtons()) {
      const row = btn.closest('[role="row"]') || btn.parentElement;
      if (!row || rows.some(r => r.el === row)) continue;
      const link = row.querySelector('a[href*="content_id="]');
      let id = '';
      if (link) { const m = link.href.match(/content_id=(\d+)/); if (m) id = m[1]; }
      const text = (row.innerText || '').replace(/\s+/g, ' ').trim();
      if (!id) id = 'text:' + text.slice(0, 80);
      rows.push({ el: row, btn, id, text, link: link ? link.href : '' });
    }
    return rows;
  }
  function isKept(r) {
    if (S.keepIds.includes(r.id)) return true;
    const t = r.text.toLowerCase();
    return S.keepText.some(k => k && t.includes(k.toLowerCase()));
  }
  async function waitFor(fn, ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(250); }
    return null;
  }
  const visible = el => !!(el && el.getClientRects().length);
  const findByText = (sel, re, root) => [...(root || document).querySelectorAll(sel)].find(e => visible(e) && re.test((e.innerText || e.textContent || '').trim()));
  function pressEscape() { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true })); }
  const blockedMessage = () => /temporarily blocked|you're going too fast|you.re going too fast|try again later/i.test(document.body.innerText || '');

  // ===== One post =====
  async function removeOne(r) {
    const archive = S.mode === 'archive';
    r.el.scrollIntoView({ block: 'center' });
    await sleep(400);
    r.btn.click();
    const item = await waitFor(() => findByText('[role="menuitem"]', archive ? /^(archive|move to archive)/i : /^delete( post)?$/i), 5000);
    if (!item) { pressEscape(); return 'No ' + (archive ? 'Archive' : 'Delete') + ' choice in the menu'; }
    item.click();
    const confirm = await waitFor(() => {
      for (const d of document.querySelectorAll('[role="dialog"]')) {
        const b = findByText('[role="button"], button', archive ? /^(archive|move)$/i : /^delete$/i, d);
        if (b) return b;
      }
      return null;
    }, 5000);
    if (!confirm) { pressEscape(); return 'No confirm button'; }
    confirm.click();
    const ok = await waitFor(() => !document.body.contains(r.el) ||
      /your post has been (deleted|archived)|post (deleted|archived)|moved to archive/i.test(document.body.innerText || ''), 8000);
    return ok ? '' : "Facebook didn't confirm";
  }

  // ===== Main loop =====
  let looping = false, thisLoad = new Set(), checkedLoad = false, emptyTries = 0;

  async function loop() {
    if (looping) return;
    looping = true;
    try {
      while (S.running) {
        if (S.pauseUntil > Date.now()) {
          render('Waiting until ' + new Date(S.pauseUntil).toLocaleTimeString() + ' because Facebook asked to slow down.');
          await sleep(15000); continue;
        }
        if (blockedMessage()) {
          S.pauseUntil = Date.now() + BLOCK_WAIT_MS;
          log('Facebook asked to slow down. Waiting 30 minutes.');
          await save(); setTimeout(() => location.reload(), BLOCK_WAIT_MS + 2000);
          continue;
        }
        let rows = getRows();
        if (!checkedLoad) {
          // First look after a (re)load: wait for the list, then check that removed posts are gone
          rows = (await waitFor(() => { const x = getRows(); return x.length ? x : null; }, 20000)) || [];
          checkedLoad = true;
        }
        // A post Facebook said was removed, still on the list after a reload, didn't go.
        // Try it again, but after it comes back MAX_TRIES times, count it as failed.
        for (const r of rows) {
          if (!S.done[r.id] || thisLoad.has(r.id)) continue;
          delete S.done[r.id]; S.cameBack++;
          S.backCount[r.id] = (S.backCount[r.id] || 0) + 1;
          if (S.backCount[r.id] >= MAX_TRIES) { S.failed[r.id] = MAX_TRIES; log('Post ' + r.id + ' keeps coming back after a reload. Skipping it. Delete it by hand.'); }
          else log('Post ' + r.id + ' was still there after the reload. Trying it again.');
          await save();
        }
        for (const r of rows) if (!S.backup[r.id]) S.backup[r.id] = { date: '', text: r.text.slice(0, 300), link: r.link };
        const next = rows.find(r => !thisLoad.has(r.id) && !(S.done[r.id]) && (S.failed[r.id] || 0) < MAX_TRIES && !isKept(r));
        rows.forEach(r => { if (isKept(r)) S.keptSeen[r.id] = true; });

        if (!next) {
          // Nothing left on screen: scroll down to load more
          if (emptyTries < 3) {
            emptyTries++;
            const last = rows[rows.length - 1];
            if (last) last.el.scrollIntoView({ block: 'end' });
            window.scrollTo(0, document.body.scrollHeight);
            await sleep(3000); continue;
          }
          if (!S.dryRun && (S.sinceReload > 0 || !S.finalCheck)) {
            S.sinceReload = 0; S.finalCheck = true;
            log('Reloading to check that everything removed is gone.');
            await save(); location.reload(); return;
          }
          S.running = false; S.finalCheck = false;
          log(S.dryRun ? 'Dry run finished. ' + S.wouldRemove + ' posts would be removed. No posts were deleted.'
                       : 'Finished. ' + Object.keys(S.done).length + ' posts removed and checked after a reload.' + (Object.values(S.failed).some(n => n >= MAX_TRIES) ? ' Some failed: see the Failed count and the downloaded list.' : ''));
          await save(); render(); break;
        }
        emptyTries = 0;
        thisLoad.add(next.id);

        if (S.dryRun) {
          next.el.style.outline = '3px solid #f0b400';
          S.wouldRemove++; await save(); render();
          await sleep(150); continue;
        }

        render('Removing post ' + next.id + '…');
        const err = await removeOne(next);
        if (err) {
          S.failed[next.id] = (S.failed[next.id] || 0) + 1;
          log('Failed ' + next.id + ': ' + err);
        } else {
          S.done[next.id] = Date.now(); S.sinceReload++; S.finalCheck = false;
        }
        await save(); render();
        if (S.sinceReload >= RELOAD_EVERY) {
          S.sinceReload = 0; log('Reloading to check the last ' + RELOAD_EVERY + '.');
          await save(); location.reload(); return;
        }
        await sleep(rand(WAIT_MIN_MS, WAIT_MAX_MS));
      }
    } finally { looping = false; }
  }

  // ===== Panel on the page =====
  let host = null, ui = {};
  function buildPanel() {
    host = document.createElement('div');
    host.id = 'page-cleaner-clicker';
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
<style>
  .p{width:320px;font:13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d2430;background:#fff;border:1px solid #cfd6e2;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:12px}
  h3{margin:0 0 6px;font-size:15px;display:flex;justify-content:space-between}
  .min{background:none;border:0;font-size:16px;cursor:pointer;color:#5b6575;padding:0}
  .stats{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px;margin:6px 0}
  .stats b{font-variant-numeric:tabular-nums}
  textarea{width:100%;height:46px;font:12px system-ui;border:1px solid #cfd6e2;border-radius:6px;padding:4px;box-sizing:border-box}
  .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center}
  button.b{font:inherit;border:0;border-radius:6px;padding:6px 10px;cursor:pointer;background:#e8ecf3;color:#1d2430}
  button.go{background:#c22b2b;color:#fff}
  #status{margin:6px 0;color:#1f5fd1;min-height:18px}
  #log{font:11px/1.35 ui-monospace,Menlo,monospace;background:#11161f;color:#cfd6e2;border-radius:6px;padding:6px;height:90px;overflow:auto;white-space:pre-wrap}
  .body.hide{display:none}
  label{cursor:pointer}
</style>
<div class="p">
  <h3>Page Cleaner Clicker <button class="min" id="min" title="Hide">–</button></h3>
  <div class="body" id="body">
    <div id="status"></div>
    <div class="stats">
      <span>Removed: <b id="nDone">0</b></span>
      <span>Failed: <b id="nFail">0</b></span>
      <span>Kept: <b id="nKept">0</b></span>
      <span>Came back: <b id="nBack">0</b></span>
      <span>Dry run found: <b id="nWould">0</b></span>
      <span>On backup list: <b id="nBackup">0</b></span>
    </div>
    <div>Keep these (one per line: a post ID, or words in the post such as "Dec 13 at"):</div>
    <textarea id="keep"></textarea>
    <div class="row">
      <label><input type="radio" name="mode" value="delete"> Delete</label>
      <label><input type="radio" name="mode" value="archive"> Archive</label>
      <label><input type="checkbox" id="dry"> Dry run (no deleting)</label>
    </div>
    <div class="row">
      <button class="b go" id="start">Start</button>
      <button class="b" id="pause">Pause</button>
      <button class="b" id="dl">Download list</button>
      <button class="b" id="reset">Clear progress</button>
    </div>
    <div class="row"><div id="log" style="width:100%"></div></div>
  </div>
</div>`;
    ['body', 'status', 'nDone', 'nFail', 'nKept', 'nBack', 'nWould', 'nBackup', 'keep', 'dry', 'start', 'pause', 'dl', 'reset', 'log', 'min'].forEach(k => ui[k] = root.getElementById(k));
    ui.modes = [...root.querySelectorAll('input[name=mode]')];
    document.documentElement.appendChild(host);

    ui.min.onclick = () => ui.body.classList.toggle('hide');
    ui.start.onclick = async () => {
      readSettings();
      if (!S.dryRun && !confirm((S.mode === 'archive' ? 'Archive' : 'Delete') + ' every post on this list that isn\'t on your keep list?' +
          (S.mode === 'delete' ? "\n\nDeleting can't be undone. Download the list first if you want a backup." : ''))) return;
      if (S.dryRun) { S.wouldRemove = 0; thisLoad = new Set(); }
      S.running = true; S.pauseUntil = 0; checkedLoad = true;
      log((S.dryRun ? 'Dry run started.' : 'Started. Mode: ' + S.mode + '.') + ' Keeping ' + (S.keepIds.length + S.keepText.length) + ' items on your keep list.');
      await save(); loop();
    };
    ui.pause.onclick = async () => { S.running = false; log('Paused.'); await save(); render(); };
    ui.dl.onclick = downloadList;
    ui.reset.onclick = async () => {
      if (S.running) return alert('Pause first.');
      if (!confirm('Clear the saved progress and the backup list? Your keep list stays.')) return;
      const keepIds = S.keepIds, keepText = S.keepText, mode = S.mode;
      S = fresh(); Object.assign(S, { keepIds, keepText, mode }); thisLoad = new Set();
      await save(); render();
    };
    ui.keep.onchange = async () => { readSettings(); await save(); };
    ui.dry.onchange = ui.keep.onchange;
    ui.modes.forEach(m => m.onchange = ui.keep.onchange);
  }
  function readSettings() {
    const lines = ui.keep.value.split('\n').map(s => s.trim()).filter(Boolean);
    S.keepIds = lines.filter(l => /^\d{6,}$/.test(l));
    S.keepText = lines.filter(l => !/^\d{6,}$/.test(l));
    S.dryRun = ui.dry.checked;
    S.mode = (ui.modes.find(m => m.checked) || {}).value || 'delete';
  }
  function render(status) {
    if (!host) return;
    ui.nDone.textContent = Object.keys(S.done).length;
    ui.nFail.textContent = Object.values(S.failed).filter(n => n >= MAX_TRIES).length;
    ui.nKept.textContent = Object.keys(S.keptSeen).length; ui.nBack.textContent = S.cameBack;
    ui.nWould.textContent = S.wouldRemove; ui.nBackup.textContent = Object.keys(S.backup).length;
    if (document.activeElement !== host) {
      ui.keep.value = S.keepIds.concat(S.keepText).join('\n');
      ui.dry.checked = S.dryRun;
      ui.modes.forEach(m => m.checked = m.value === S.mode);
    }
    ui.start.disabled = S.running; ui.pause.disabled = !S.running;
    ui.status.textContent = status || (S.running ? 'Running. Keep this tab open.' : 'Stopped.');
    ui.log.textContent = S.log.join('\n'); ui.log.scrollTop = ui.log.scrollHeight;
  }
  function downloadList() {
    const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = [['ID', 'Status', 'Text', 'Link'].map(esc).join(',')];
    for (const [id, b] of Object.entries(S.backup)) {
      const st = S.done[id] ? 'removed' : (S.failed[id] >= MAX_TRIES ? 'failed' : (S.keepIds.includes(id) || S.keptSeen[id] ? 'kept' : 'on page'));
      rows.push([id, st, b.text, b.link].map(esc).join(','));
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv' }));
    a.download = 'facebook-posts-list-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    log('Saved the list of ' + (rows.length - 1) + ' posts.');
  }

  // ===== Start up =====
  // The panel shows only on a screen with Facebook's post list, or while a run is going.
  (async () => {
    await load();
    const check = () => {
      if (!host && (S.running || actionButtons().length)) { buildPanel(); render(); }
      if (host && S.running && !looping) loop();
    };
    check();
    setInterval(check, 2000);
  })();
})();
