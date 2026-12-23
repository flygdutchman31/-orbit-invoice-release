import { invoice, verify, discover, units, hashPattern, canAutoScan, validAddress } from './ledger.mjs';
import { item, readBook, fresh, storeKey, summary, activity, applyScan, csv, transferCsv } from './book.mjs';
import { checkDemo } from './evidence.mjs';
import {
  $,
  brand,
  network,
  esc,
  icon,
  short,
  date as localDate,
  amount,
  dec,
  copyText,
  detailsText,
  notify,
  failure,
} from './ui.mjs';
import * as v from './views.mjs';


// Optional, local-only interaction audio. No audio starts without a user click.
const soundKey = 'orbit.ui.sound.v1';
let soundEnabled = true;
let audioContext;
try { soundEnabled = localStorage.getItem(soundKey) !== 'off'; } catch {}
function tapSound(action) {
  if (!soundEnabled || document.hidden || !['overview','invoices','activity','settings','new','help','demo','manual','advance','share','scan','audit','close'].includes(action)) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    audioContext ??= new Audio();
    const ctx = audioContext;
    const play = () => {
      if (ctx.state !== 'running' || !soundEnabled || document.hidden) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(action === 'advance' ? 660 : 490, now);
      osc.frequency.exponentialRampToValueAtTime(action === 'advance' ? 860 : 370, now + .065);
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.022, now + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .095);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      osc.start(now);
      osc.stop(now + .11);
    };
    if (ctx.state === 'suspended') ctx.resume().then(play).catch(() => {});
    else play();
  } catch {}
}

let page = 'overview',
  book = fresh(),
  demo = null,
  sample = null,
  sheet = '',
  current = null,
  receipt = null;
let timer,
  autoTimer,
  failures = 0,
  unavailable = false,
  conflict = false,
  prevAmount = 0n,
  counter,
  opening = null;
const scans = new Set(),
  sheetEl = $('#sheet');
const screens = ['overview', 'invoices', 'activity', 'settings'];
const all = () => (demo ? [demo.row] : book.records);
const selected = () => demo?.row ?? book.records.find((q) => q.id === book.selected && !q.archived);
const reduce = () => book.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
const isVisible = () => !document.hidden && !conflict;
const sampleData = async () => {
  if (sample) return sample;
  const response = await fetch('./demo.json', { cache: 'no-store' });
  if (!response.ok) throw Error('Demo data is unavailable.');
  sample = await response.json();
  return sample;
};
function notice(s) {
  $('#notice').hidden = !s;
  $('#notice').textContent = s;
}
function load() {
  try {
    book = readBook(localStorage);
    if (book.skipped)
      notice('Some old invoices could not be read. The V5 data is still in browser storage.');
  } catch {
    unavailable = true;
    notice('Storage unavailable. Changes will only last in this tab. Export CSV before leaving.');
  }
}
function save() {
  if (unavailable || conflict) return;
  try {
    localStorage.setItem(storeKey, JSON.stringify(book));
  } catch {
    unavailable = true;
    notice('Could not save. Export CSV before leaving.');
  }
}
function go(to) {
  close();
  page = to;
  if (page === 'settings') demo = null;
  if (demo && page !== 'overview') demo.play = false;
  render();
  scrollTo(0, 0);
  plan();
}
function nav() {
  const link = (n) =>
    `<button data-act="${n}" ${page === n ? 'aria-current="page"' : ''}>${icon(n)}${n[0].toUpperCase() + n.slice(1)}</button>`;
  $('.top').innerHTML =
    `<button class="brand-button" data-act="overview" aria-label="Orbit Invoice overview">${brand}</button>
 <nav aria-label="Main">${screens.slice(0, 2).map(link).join('')}<button class="fab" data-act="new" aria-label="Create invoice">${icon('plus', 26)}</button>${screens.slice(2).map(link).join('')}</nav>
 <div class="row top-end">${network}${v.square('help', 'help', 'Guide and video')}<span class="workspace-note">Test environment<br>Local workspace</span></div>`;
}
function countUp() {
  const el = $('#received');
  if (!el) return;
  const target = BigInt(el.dataset.total), start = prevAmount;
  prevAmount = target;
  // The amount is always exact; animate only opacity, never intermediate money values.
  el.textContent = dec(target);
  if (start === target || reduce()) return;
  if (typeof el.animate === 'function') {
    el.animate([{ opacity: .84 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
  }
}
function render() {
  const oldBar = $('.focus .track div');
  const from = oldBar?.style.getPropertyValue('--pct');
  const oldId = oldBar?.dataset.memo;
  const oldFilter = $('#filter')?.value,
    oldQ = $('#query')?.value;
  const was = $('#query') === document.activeElement,
    caret = $('#query')?.selectionStart;
  const lastPage = $('#app').dataset.page;
  const oldNav = document.activeElement?.dataset?.act;
  document.body.classList.toggle('reduced', reduce());
  if (lastPage !== page) {
    nav();
    $('#app').dataset.page = page;
  }
  if (page === 'overview') {
    $('#app').innerHTML = v.overview(all(), selected(), demo);
    const bar = $('.focus .track div');
    if (bar) {
      const same = oldId === selected().invoice.memo;
      const end = bar.style.getPropertyValue('--pct');
      bar.dataset.memo = selected().invoice.memo;
      bar.style.setProperty('--from', same ? from : end);
      if (!same || from === end) bar.style.animation = 'none';
    }
    countUp();
  } else if (page === 'settings') $('#app').innerHTML = v.settings(book, soundEnabled);
  else {
    $('#app').innerHTML = v.listView(page, demo);
    if (lastPage === page && oldFilter) {
      $('#filter').value = oldFilter;
      $('#query').value = oldQ || '';
    }
    if (was) {
      $('#query').focus();
      $('#query').setSelectionRange(caret, caret);
    }
    filter();
  }
  if (lastPage === page && oldNav && document.activeElement === document.body)
    $('#app [data-act="' + oldNav + '"]')?.focus({ preventScroll: true });
  refreshBusy();
  scheduleDemo();
}
function filter() {
  const keyword = $('#query').value.trim().toLowerCase(),
    opt = $('#filter').value,
    rows = all();
  const matches = (q, x = '') =>
    [q.invoice.label, q.invoice.memo, q.invoice.dest, x].join(' ').toLowerCase().includes(keyword);
  let result;
  if (page === 'invoices') {
    result = rows.filter(
      (q) =>
        matches(q) &&
        (opt === 'Archived'
          ? q.archived
          : !q.archived &&
            (opt === 'Active' ||
              (summary(q).status === 'Awaiting payment' ? 'Unpaid' : summary(q).status.split(' ')[0]) ===
                opt)),
    );
    $('#matches').innerHTML = v.invoiceRows(result, rows);
  } else {
    result = activity(
      rows.filter((q) => !q.archived),
      rows,
    ).filter(
      (p) =>
        (p.reason
          ? [p.q.invoice.dest, p.reason, p.hash].join(' ').toLowerCase().includes(keyword)
          : matches(p.q, p.hash)) && (opt === 'All transfers' || (opt === 'Matched' ? !p.reason : p.reason)),
    );
    $('#matches').innerHTML =
      v.paymentRows(result.slice(0, limit), rows) +
      (result.length > limit ? v.act('more', 'Show more', '', 'btn wide') : '');
  }
  $('#count').textContent =
    result.length +
    ' ' +
    (result.length === 1 ? 'result' : 'results') +
    (page === 'activity' ? ' · CSV includes all filtered transfers from active invoices' : '');
  return result;
}
let limit = 50;
let clipURL = null,
  clipLoad = null,
  seekId = 0;
function releaseClip() {
  seekId++;
  clipLoad?.abort();
  clipLoad = null;
  if (clipURL) URL.revokeObjectURL(clipURL);
  clipURL = null;
}
async function jumpTo(seconds) {
  const video = $('video'),
    id = ++seekId;
  if (!video) return;
  clipLoad?.abort();
  const task = (clipLoad = new AbortController());
  const note = $('.video .muted');
  const canSeek = [...Array(video.seekable.length).keys()].some(
    (i) => video.seekable.start(i) <= seconds && video.seekable.end(i) >= seconds,
  );
  try {
    if (!canSeek && !clipURL && seconds > 0) {
      // A local static server may ignore Range headers. Let the browser seek in
      // a temporary blob in that case. No video is loaded on dashboard startup.
      note.textContent = 'Loading chapter…';
      const source = video.currentSrc || video.src;
      video.pause();
      const response = await fetch(source, { signal: task.signal });
      if (!response.ok) throw Error('Video unavailable.');
      const file = await response.blob();
      if (id !== seekId) return;
      clipURL = URL.createObjectURL(file);
      video.src = clipURL;
    }
    if (!video.readyState)
      await new Promise((resolve, reject) => {
        video.addEventListener('loadedmetadata', resolve, { once: true, signal: task.signal });
        video.addEventListener('error', reject, { once: true, signal: task.signal });
        task.signal.addEventListener('abort', reject, { once: true });
      });
    if (id !== seekId) return;
    video.currentTime = seconds;
    note.textContent = '42 seconds · All steps are captioned on screen.';
    await video.play();
  } catch {
    if (id === seekId) note.textContent = 'Tap play in the video controls or reopen the walkthrough.';
  }
}

function close() {
  if (!sheet) return;
  document.body.append($('#toast'));
  $('#toast').hidden = true;
  sheetEl.querySelector('video')?.pause();
  releaseClip();
  sheetEl.close();
  sheet = '';
  opening = null;
  $('#inside').replaceChildren();
  document.body.classList.remove('locked');
  scheduleDemo();
}
function show(kind, title, html, back = '') {
  const changed = sheet !== kind;
  sheet = kind;
  opening = Symbol();
  sheetEl.className = kind;
  $('#inside').innerHTML =
    `<div class="modal-head">${back ? v.square(back, 'back', 'Back') : ''}<h2 id="sheet-title">${esc(title)}</h2>${v.square('close', 'close', 'Close')}</div><div class="modal-body">${html}</div>`;
  if (!sheetEl.open) {
    sheetEl.showModal();
    document.body.classList.add('locked');
  }
  if (changed) {
    sheetEl.scrollTop = 0;
    sheetEl.querySelector('button[data-act=close]')?.focus({ preventScroll: true });
  }
  refreshBusy();
  scheduleDemo();
}
function detail(q) {
  if (!q) return;
  current = q;
  if (!demo && !q.archived && q.id !== book.selected) {
    book.selected = q.id;
    failures = 0;
    save();
    if (page === 'overview') render();
  }
  if (demo) demo.play = false;
  show('detail', q.invoice.label, v.detail(q, all()));
  plan();
}
function feedback(text, bad = false) {
  const node = $('.feedback');
  if (node) {
    node.textContent = text;
    node.classList.toggle('bad', bad);
  } else notify(text);
}
async function share(q) {
  if (!q) return;
  current = q;
  show('share', q.invoice.label, v.share(q), 'detail');
  const session = opening;
  try {
    const { qrcode } = await import('./vendor/qr.mjs');
    if (opening !== session) return;
    const code = qrcode(0, 'M');
    code.addData(v.urlOf(q.invoice));
    code.make();
    $('#qr').innerHTML = code.createSvgTag({
      cellSize: 4,
      margin: 16,
      scalable: true,
      alt: 'Buyer page QR',
    });
  } catch {
    if (opening === session) $('#qr').textContent = 'QR unavailable. Copy the link below.';
  }
}
function refreshBusy() {
  for (const b of document.querySelectorAll('[data-act="scan"],#proof button,[data-act="archive"]')) {
    const q = b.closest('dialog') ? current : selected();
    const busy = scans.has(q) || !!(q?.example && demo?.busy);
    b.disabled = busy;
    if (b.dataset.act === 'scan') b.classList.toggle('busy', busy);
  }
}
function plan(now = false) {
  clearTimeout(autoTimer);
  const q = selected();
  if (
    q &&
    canAutoScan({
      visible: isVisible(),
      enabled: book.auto,
      busy: scans.has(q),
      example: q.example,
      balanceDue: summary(q).due,
      failures,
    })
  ) {
    autoTimer = setTimeout(() => scan(q, null, true), now ? 200 : 20000);
  }
}
async function scan(q, raw = null, auto = false) {
  if (
    conflict ||
    !q ||
    q.archived ||
    scans.has(q) ||
    (auto && !isVisible()) ||
    (demo?.busy && q.example)
  )
    return;
  if (q.example) demo.play = false;
  const rows = all(),
    sameView = () =>
      all().includes(q) && (sheet ? current === q && sheet === 'detail' : selected() === q);
  const hash = raw?.trim().toLowerCase();
  if (raw !== null) {
    if (!hashPattern.test(hash))
      return feedback('Paste a complete 64-character transaction hash.', true);
    if (q.receipts.some((p) => p.hash === hash))
      return feedback('Already counted. The total is unchanged.');
  }
  if (!auto && q === selected()) failures = 0;
  const count = q.receipts.length,
    reviewCount = q.review.length;
  const signature = () =>
    [q.incomplete, q.review.map((r) => r.hash + '-' + r.amount + '-' + r.reason).join(',')].join('|');
  const before = signature();
  scans.add(q);
  refreshBusy();
  const oldHash = $('#proof input')?.value;
  if (!auto && sameView() && sheet === 'detail') feedback('Checking Stellar Testnet…');
  try {
    if (raw !== null) {
      const p = await verify(q.invoice, hash);
      if (!q.receipts.some((x) => x.hash === p.hash)) q.receipts.push(p);
      q.review = q.review.filter((x) => x.hash !== hash);
    } else {
      const otherMemos = rows
        .filter((r) => r !== q && r.invoice.dest === q.invoice.dest)
        .map((r) => r.invoice.memo);
      applyScan(q, await discover(q.invoice, q.receipts, fetch, { otherMemos }));
    }
    if (selected() === q) failures = 0;
    const delta = q.receipts.length - count,
      changed = delta || before !== signature();
    if (conflict) return;
    if (!q.example && (!auto || changed)) save();
    if (!all().includes(q)) return;
    if (q.example && demo) {
      demo.step = demoStep(q);
      demo.error = '';
    }
    if (page !== 'settings' && (!auto || changed)) render();
    else if (page === 'overview' && selected() === q && $('.focus .note'))
      $('.focus .note').textContent = q.incomplete
        ? 'Partial scan · Check older payments by hash'
        : 'Last scan · ' + localDate(q.checked, true);
    if (sameView()) {
      if (sheet === 'detail' && (!auto || changed)) {
        const draft = $('#proof input')?.value,
          open = $('.manual')?.open;
        detail(q);
        if (open && raw === null) {
          $('.manual').open = true;
          $('#proof input').value = draft || oldHash || '';
        }
      }
      if (!auto || changed)
        feedback(
          q.incomplete
            ? 'Partial scan. Verify older payments by hash.'
            : delta
              ? 'Payment verified. Balance updated.'
              : reviewCount !== q.review.length
                ? 'Review queue updated.'
                : 'No new matching payments.',
        );
    }
  } catch (e) {
    if (selected() === q && auto) failures++;
    if (sameView() && (!auto || failures >= 3))
      feedback(auto ? 'Auto-check paused. Use Find payments to retry.' : e.message, true);
  } finally {
    scans.delete(q);
    refreshBusy();
    plan();
  }
}
function demoStep(q) {
  if (!sample) return 0;
  const n = sample.hashes.filter((h) => q.receipts.some((p) => p.hash === h)).length;
  return n === 2 && q.review.some((p) => p.hash === sample.reviewHash && p.reason === 'No invoice memo')
    ? 3
    : n;
}
function scheduleDemo() {
  clearTimeout(timer);
  if (
    !demo ||
    !demo.play ||
    demo.busy ||
    sheet ||
    !isVisible() ||
    page !== 'overview' ||
    demo.step === 3
  )
    return;
  timer = setTimeout(advance, demo.step === 0 ? 1450 : 3200);
}
async function startDemo(manual = false) {
  try {
    const data = await sampleData();
    const q = item(invoice({ ...data.invoice, label: 'Coffee wholesale' }));
    q.example = true;
    close();
    demo = { row: q, step: 0, play: !manual && !reduce(), busy: false, error: '' };
    go('overview');
  } catch (e) {
    notify('Could not start the demo. Check your connection.');
  }
}
async function advance() {
  const d = demo;
  if (!d || d.busy || scans.has(d.row) || d.step >= 3) return;
  clearTimeout(timer);
  d.busy = true;
  d.error = '';
  render();
  try {
    if (d.step < 2) {
      const h = sample.hashes.find((x) => !d.row.receipts.some((p) => p.hash === x));
      const p = await verify(d.row.invoice, h);
      if (demo !== d) return;
      d.row.receipts.push(p);
    } else {
      const result = await discover(d.row.invoice, d.row.receipts);
      if (demo !== d) return;
      const missing = result.review.find(
        (p) => p.hash === sample.reviewHash && p.reason === 'No invoice memo' && p.amount === '0.2',
      );
      if (!missing) throw Error('Missing-memo payment unavailable. Retry or check the receipts.');
      d.row.review = [missing];
    }
    d.step = demoStep(d.row);
    $('#sr').textContent = v.demoText[d.step];
  } catch (e) {
    d.error = e.message;
    d.play = false;
  } finally {
    d.busy = false;
    if (demo === d) {
      render();
      if (!conflict && sheet === 'detail' && current === d.row) detail(d.row);
    }
  }
}
async function audit() {
  show('audit', 'Check all 3 receipts', '<p role="status">Checking three Testnet transfers…</p>');
  const session = opening;
  try {
    const result = await checkDemo(await sampleData());
    if (opening !== session) return;
    show(
      'audit',
      'Receipts verified',
      `<p class="success">${icon('shield')} Stellar Testnet · Live check</p><p>1.20 XLM matched the coffee order. The additional 0.20 XLM stays in review.</p>${result.map((p) => `<a class="audit-row" href="https://horizon-testnet.stellar.org/transactions/${p.hash}/operations" target="_blank" rel="noopener noreferrer"><span><b>${amount(units(p.amount))} · ${p.reason || 'Matched'}</b><span class="muted">${short(p.hash, 10)}</span></span>${icon('up')}</a>`).join('')}<p class="muted">Open any receipt to inspect its operations. Saved invoices are unchanged.</p>`,
    );
  } catch (e) {
    if (opening === session)
      show(
        'audit',
        'Check incomplete',
        `<p class="bad">${failure(e)}</p>${v.act('audit', 'Retry', 'refresh')}`,
      );
  }
}
function exportRows(transfers = false) {
  const rows = transfers ? filter() : all();
  if (!rows.length) return notify(transfers ? 'No matching transfers to export.' : 'No invoices to export yet.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([transfers ? transferCsv(rows) : csv(rows)], { type: 'text/csv;charset=utf-8' }));
  link.download = transfers
    ? (demo ? 'orbit-demo-transfers-testnet.csv' : 'orbit-transfers-testnet.csv')
    : demo ? 'orbit-demo-testnet.csv' : 'orbit-invoices-testnet.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
function newInvoice(form) {
  if (book.records.filter((q) => !q.archived).length >= 100)
    throw Error('Archive an invoice before creating another. Limit of 100 active invoices.');
  const f = new FormData(form),
    label = f.get('label').trim();
  if (!label) throw Error('Enter an invoice name.');
  const memo =
    'OI-' +
    Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    );
  const inv = invoice({
    label,
    dest: f.get('dest'),
    memo,
    amount: f.get('amount').trim().replace(',', '.'),
    after: new Date().toISOString(),
  });
  const q = item(inv);
  if (book.records.some((x) => x.id === q.id)) throw Error('Could not generate a new memo. Try again.');
  book.records.unshift(q);
  book.selected = q.id;
  failures = 0;
  save();
  demo = null;
  go('overview');
  detail(q);
}
function archive() {
  if (!current || current.example || scans.has(current)) return;
  if (current.archived && book.records.filter((x) => !x.archived).length >= 100)
    return notify('Archive another invoice first.');
  current.archived = !current.archived;
  book.selected = current.archived ? book.records.find((q) => !q.archived)?.id || null : current.id;
  failures = 0;
  save();
  close();
  render();
  plan();
  notify(current.archived ? 'Archived. Restore from the Archived filter.' : 'Invoice restored.');
}
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (conflict) return;
  const form = e.target,
    f = new FormData(form);
  try {
    if (form.id === 'make') newInvoice(form);
    else if (form.id === 'proof') scan(current, f.get('hash'));
    else if (form.id === 'account') {
      const account = f.get('dest').trim();
      if (account && !validAddress(account))
        throw Error('Use a valid public Stellar address starting with G.');
      book.account = account;
      save();
      form.querySelector('.bad').textContent = '';
      notify('Default address updated.');
    }
  } catch (e) {
    form.querySelector('.bad').textContent = e.message;
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'query' || e.target.id === 'filter') {
    limit = 50;
    filter();
  }
  if (e.target.id === 'ui-sounds') {
    soundEnabled = e.target.checked;
    try { localStorage.setItem(soundKey, soundEnabled ? 'on' : 'off'); } catch {}
    if (soundEnabled) tapSound('settings');
  }
  if (['auto', 'reduced'].includes(e.target.id)) {
    book[e.target.id] = e.target.checked;
    save();
    failures = 0;
    plan(book.auto);
    document.body.classList.toggle('reduced', reduce());
  }
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled || conflict) return;
  const action = b.dataset.act;
  if (e.isTrusted) tapSound(action);
  if (b.dataset.copy && current) return copyText(current.invoice[b.dataset.copy]);
  if (screens.includes(action)) return go(action);
  const q = b.closest('dialog') ? current : selected();
  switch (action) {
    case 'new':
      show('new', 'Create invoice', v.newForm(book));
      break;
    case 'demo':
      startDemo();
      break;
    case 'manual':
      startDemo(true);
      break;
    case 'exit':
      demo = null;
      go('overview');
      break;
    case 'advance':
      advance();
      break;
    case 'pause':
      demo.play = !demo.play;
      render();
      break;
    case 'help':
      show('help', 'Guide & demo', v.guide());
      break;
    case 'watch':
      show('video', 'Product walkthrough', v.video());
      $('video')
        .play()
        .catch(() => {});
      break;
    case 'chapter':
      jumpTo(Number(b.dataset.at));
      break;
    case 'close':
      close();
      break;
    case 'more':
      limit += 50;
      filter();
      break;
    case 'row':
      detail(all()[Number(b.dataset.pos)]);
      break;
    case 'detail':
      detail(q);
      break;
    case 'inspect':
    case 'proof': {
      current = action === 'inspect' ? demo.row : all()[Number(b.dataset.pos)];
      receipt = activity([current], all()).find(
        (p) => p.hash === (action === 'inspect' ? sample.reviewHash : b.dataset.hash),
      );
      if (receipt) show('proof', 'Transfer details', v.proof(receipt));
      break;
    }
    case 'hash':
      copyText(receipt.hash);
      break;
    case 'share':
      share(q);
      break;
    case 'native':
      try {
        await navigator.share({ url: v.urlOf(q.invoice), title: 'Orbit Invoice · Testnet' });
      } catch (e) {
        if (e.name !== 'AbortError') notify('Could not share. Copy the link instead.');
      }
      break;
    case 'link':
      copyText(v.urlOf(q.invoice));
      break;
    case 'instructions':
      if (summary(q).due) copyText(detailsText(q.invoice, summary(q).due));
      else notify('Already paid.');
      break;
    case 'audit':
      audit();
      break;
    case 'scan':
      scan(q);
      break;
    case 'transfers':
      exportRows(true);
      break;
    case 'export':
      exportRows();
      break;
    case 'archive':
      archive();
      break;
  }
});
sheetEl.addEventListener('cancel', (e) => {
  e.preventDefault();
  close();
});
sheetEl.addEventListener('click', (e) => {
  if (e.target === sheetEl) close();
});
document.addEventListener('visibilitychange', () => {
  plan(!document.hidden);
  scheduleDemo();
});
// Stop a stale document from overwriting a newer ledger. Refresh idle views
// automatically, but keep any in-progress input visible for copying.
window.addEventListener('storage', (e) => {
  if (e.key !== storeKey && e.key !== null) return;
  if (!sheet && page !== 'settings' && !scans.size && !conflict) {
    load();
    render();
    plan();
    notify('Updated from another tab.');
    return;
  }
  conflict = true;
  plan();
  scheduleDemo();
  const banner = () => {
    const el = document.createElement('div');
    el.className = 'conflict';
    el.setAttribute('role', 'alert');
    el.textContent = 'Invoices changed in another tab. Copy any pending input before reloading.';
    const button = document.createElement('button');
    button.className = 'btn';
    button.textContent = 'Reload latest';
    button.onclick = () => location.reload();
    el.append(button);
    return el;
  };
  if (!document.querySelector('.conflict')) {
    $('#app').inert = true;
    $('.top').inert = true;
    $('#app').before(banner());
    window.scrollTo(0, 0);
    if (sheet) {
      $('#inside').inert = true;
      sheetEl.prepend(banner());
      sheetEl.scrollTop = 0;
      for (const input of sheetEl.querySelectorAll('input,textarea')) input.readOnly = true;
      $('#inside').inert = false;
      for (const btn of sheetEl.querySelectorAll('#inside button')) btn.disabled = true;
    }
  }
});
load();
render();
plan(true);
