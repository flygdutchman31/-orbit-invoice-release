import { esc, amount, dec, short, flag, icon, date, fields, external } from './ui.mjs';
import { activity, totals, summary } from './book.mjs';
import { units, sharePayload } from './ledger.mjs';
export const urlOf = (i) => new URL('./pay.html#' + sharePayload(i), location.href).href;
export const act = (cmd, text, ic = '', cls = 'btn', attr = '') =>
  `<button class="${cls}" data-act="${cmd}" ${attr}>${ic ? icon(ic, 18) : ''}${text}</button>`;
export const square = (cmd, ic, label) =>
  act(cmd, '', ic, 'square', `aria-label="${label}" title="${label}"`);
export const create = act('new', 'Create invoice', 'plus', 'btn primary');
export const tryDemo = act('demo', 'Try live demo', 'play', 'btn');
const watch = act('watch', 'Watch video', 'play', 'text-btn');
const go = (cmd, text) => act(cmd, text + icon('arrow', 16), '', 'text-btn');
const empty = (ic, title, text) =>
  `<div class="empty"><span class="token">${icon(ic, 21)}</span><div><strong>${title}</strong><p>${text}</p></div></div>`;
export function heading(title, buttons = '', demo = false) {
  return `<div class="headline"><div class="row"><h1>${title}</h1>${demo ? '<span class="tag">Demo</span>' : ''}</div><div class="actions">${buttons}</div></div>`;
}
export function hero(rows, all) {
  const t = totals(rows, all);
  return `<section class="dashboard-metrics" aria-label="Invoice totals">
    <div class="metric-card metric-primary"><div class="metric-label">${icon('wallet', 18)}Total received</div><div class="figure ${dec(t.received).length > 6 ? 'long' : ''}"><span id="received" data-total="${t.received}">${dec(t.received)}</span> <small>XLM</small></div><span class="metric-foot">Matched Stellar payments</span></div>
    ${[
      ['Invoiced', t.invoiced, 'file', 'Total active invoices'],
      ['Outstanding', t.due, 'clock', 'Remaining balance'],
      ['In review', t.review, 'alert', 'Unassigned transfers'],
    ].map(([name,n,ic,description],j)=>`<div class="metric-card metric-${j}"><div class="metric-label">${icon(ic,18)}${name}</div><strong class="metric-value ${dec(n).length > 10 ? 'long' : ''}">${amount(n)}</strong><span class="metric-foot">${description}</span></div>`).join('')}
  </section>`;
}
export function bar(row) {
  const s = summary(row),
    total = units(row.invoice.amount),
    pc = Number(((s.paid > total ? total : s.paid) * 10000n) / total) / 100;
  return `<div class="progress"><div class="row split"><span>${amount(s.paid)} received</span><span>${amount(s.due)} due</span></div><div class="track" role="progressbar" aria-label="Received" aria-valuenow="${pc}"><div style="--pct:${pc}%"></div></div></div>`;
}
export function intro() {
  return `<section class="card starter onboarding"><span class="onboarding-label">GET STARTED</span><h2>See how payments match</h2><p>Walk through a real Testnet order in under a minute, no wallet required.</p><div class="onboarding-flow"><div><span>01</span><strong>Issue</strong><small>Create the invoice</small></div><div><span>02</span><strong>Match</strong><small>Check transfers</small></div><div><span>03</span><strong>Review</strong><small>Resolve exceptions</small></div></div><button class="onboarding-video" data-act="watch" aria-label="Watch video"><img src="media/cover.webp" alt="" loading="lazy" decoding="async"><span>${icon('play', 20)} Product walkthrough <small>42 sec</small></span></button><div class="actions">${act('demo', 'Try live demo', 'play', 'btn primary')}${act('help', 'How it works', 'help', 'btn')}</div></section>`;
}
export const demoText = [
  'The order is ready. Check the first transfer.',
  '0.40 XLM matched. Check the second transfer.',
  'Paid in full. Look for an unmatched transfer.',
  '0.20 XLM has no memo. It stays out of the total.',
];
export function focus(row, demo) {
  const s = summary(row),
    i = row.invoice;
  return `<section class="card focus"><div class="row split"><div class="eyebrow">${demo ? 'Live demo · ' + (demo.step === 3 ? 'Complete' : 'Step ' + (demo.step + 1) + ' of 3') : 'Current invoice'}</div>${flag(s.status)}</div>
 <button class="row focus-title" data-act="detail"><span>${esc(i.label)}</span>${icon('right', 17)}</button>
 ${bar(row)}
 ${
   demo
     ? `<div role="status" class="note ${demo.error ? 'bad' : ''}">${demo.error ? esc(demo.error) : demo.busy ? 'Reading Stellar Testnet…' : demoText[demo.step]}</div>
 <div class="row">${
   demo.step === 3
     ? act('inspect', 'Review transfer', 'alert', 'btn primary') +
       act('demo', 'Replay', 'refresh', 'text-btn')
     : act(
         'advance',
         demo.error
           ? 'Retry'
           : demo.busy
             ? 'Checking…'
             : ['Verify first payment', 'Verify final payment', 'Find payments'][demo.step],
         demo.busy ? 'refresh' : 'scan',
         'btn primary',
         demo.busy ? 'disabled' : '',
       ) + act('pause', demo.play ? 'Pause' : 'Auto', demo.play ? 'pause' : 'play', 'text-btn')
 }</div>`
     : `<div class="note">${s.extra ? 'Overpaid by ' + amount(s.extra) : row.incomplete ? 'Partial scan · Check older payments by hash' : row.checked ? 'Last scan · ' + date(row.checked, true) : 'Issued ' + date(i.after)}</div><div class="row">${s.due ? act('share', 'Share invoice', 'share', 'btn primary') : act('detail', 'View invoice', 'file', 'btn')}${act('scan', 'Find payments', 'refresh', 'text-btn')}</div>`
 }
 </section>`;
}
export function invoiceRows(rows, all, home = false) {
  if (!rows.length)
    return empty(
      'file',
      home ? 'No invoices yet' : 'No matching invoices',
      home ? 'Your first invoice will appear here.' : 'Try another search or filter.',
    );
  return rows
    .map((q) => {
      const i = q.invoice,
        s = summary(q);
      return `<button data-act="row" data-pos="${all.indexOf(q)}" class="listrow">
 <span class="token">${icon(q.example ? 'coffee' : 'file', 20)}</span><span class="name"><b>${esc(i.label)}</b><span class="muted">${q.archived ? 'Archived · ' : ''}${date(i.after)}</span></span>
 <span class="amt">${amount(units(i.amount))}</span>${flag(s.status)}${icon('right', 17)}</button>`;
    })
    .join('');
}
export function paymentRows(rows, all, home = false) {
  if (!rows.length)
    return empty(
      'activity',
      home ? 'No transfers yet' : 'No matching transfers',
      home
        ? 'Matched payments and exceptions appear here.'
        : 'Check your filter or find payments on an invoice.',
    );
  return rows
    .map(
      (
        p,
      ) => `<button class="listrow payment ${p.reason ? 'review' : ''}" data-act="proof" data-pos="${all.indexOf(p.q)}" data-hash="${p.hash}">
 <span class="token">${icon(p.reason ? 'alert' : 'down', 20)}</span>
 <span class="name"><b>${p.reason ? 'Needs review' : home ? 'Payment matched' : esc(p.q.invoice.label)}</b><span class="muted">${p.reason || short(p.hash)}${!home && p.at ? ' · ' + date(p.at, true) : ''}</span></span>
 <span class="amt">${p.reason ? '' : '+ '}${amount(units(p.amount))}</span>${icon('right', 16)}</button>`,
    )
    .join('');
}
export function overview(all, selected, demo) {
  const rows = all.filter((q) => !q.archived),
    payments = activity(rows, all);
  const head = heading(
    'Overview',
    demo
      ? act('exit', 'Exit demo', 'close')
      : `${rows.length ? tryDemo : watch}${rows.length ? act('help', 'How it works', 'help', 'text-btn') : ''}<span class="desk">${create}</span>`,
    demo,
  );
  return (
    head +
    `<p class="workspace-summary">Track incoming Stellar Testnet payments from invoice to settlement.</p>${hero(rows, all)}<div class="board overview-grid">
 ${selected ? focus(selected, demo) : intro()}
 <div class="overview-tables"><section class="card table overview-invoices"><div class="row split title"><h2>Recent invoices</h2>${go('invoices', 'View all')}</div>${invoiceRows(rows.slice(0, 4), all, true)}
 ${demo ? `<div class="sample-tools"><p class="muted">Demo only · Your saved invoices stay separate.</p><div class="actions">${act('audit', 'Check all 3 receipts', 'shield', 'text-btn')}${watch}</div></div>` : ''}</section>
 <section class="card table overview-activity"><div class="row split title"><h2>Recent activity</h2>${go('activity', 'View all')}</div>${paymentRows(payments.slice(0, 4), all, true)}</section></div>
 </div>`
  );
}
export function listView(page, demo) {
  const inv = page === 'invoices';
  const opt = inv
    ? ['Active', 'Unpaid', 'Partial', 'Paid', 'Archived']
    : ['All transfers', 'Matched', 'Needs review'];
  return (
    heading(
      inv ? 'Invoices' : 'Activity',
      (demo
        ? act('exit', 'Exit demo', 'close')
        : inv
          ? '<span class="desk">' + create + '</span>'
          : '') + act(inv ? 'export' : 'transfers', 'Export CSV', 'download', 'btn export',
            inv ? 'aria-label="Export all invoices as CSV"' : 'aria-label="Export filtered transfers as CSV"'),
      demo,
    ) +
    `<section class="card table"><div class="filters"><label class="finder">${icon('search')}<input type="search" placeholder="${inv ? 'Search name or memo' : 'Search account, reason or hash'}" aria-label="Search" id="query"></label><select id="filter" aria-label="Filter">${opt.map((x) => '<option>' + x + '</option>').join('')}</select></div><div id="matches"></div></section><p class="muted" id="count"></p>`
  );
}
export function settings(b, soundEnabled = true) {
  const toggle = (id, title, note, checked) =>
    `<label class="pref"><span>${title}<span class="muted">${note}</span></span><input type="checkbox" role="switch" id="${id}" ${checked ? 'checked' : ''}></label>`;
  return (
    heading('Settings') +
    `<div class="board"><section class="card prefs"><h2>Preferences</h2>
 ${toggle('auto', 'Automatic checks', 'Scan the selected unpaid invoice every 20 seconds while this tab is visible.', b.auto)}
 ${toggle('reduced', 'Reduce motion', 'Keep transitions and the orbit still. Your system setting also applies.', b.reduced)}
 ${toggle('ui-sounds', 'Interaction sounds', 'Quiet click tones. Turn off for silent use.', soundEnabled)}
 <form id="account"><label>Default receiving account<input name="dest" maxlength="56" spellcheck="false" autocomplete="off" placeholder="G… public address" value="${esc(b.account)}"></label>
 <p class="muted">Optional. Clear the field and save to remove the default.</p><p class="bad" role="alert"></p><button class="btn">Save address</button></form></section>
 <div class="stack"><section class="card prefs"><h2>Invoice data</h2><p>${b.records.length} saved in this browser, including archived invoices. Clearing site data removes them.</p>${act('export', 'Export CSV', 'download', 'btn', b.records.length ? '' : 'disabled')}</section>
 <section class="card prefs"><h2>Stellar Testnet</h2><p>Test XLM only. Orbit reads public transactions and never asks for your secret key.</p>${act('help', 'Guide & demo', 'help', 'text-btn')}</section></div></div>`
  );
}
export function newForm(b) {
  return `<form id="make">
 <label>Invoice name<input name="label" required maxlength="70" placeholder="e.g. Coffee wholesale" autocomplete="off"></label>
 <label>Amount in test XLM<input name="amount" required inputmode="decimal" autocomplete="off" placeholder="0.00"></label>
 <label>Receiving account<textarea rows="2" name="dest" spellcheck="false" required maxlength="100" autocapitalize="characters" placeholder="G… public Stellar address">${esc(b.account)}</textarea></label>
 <p class="muted">Use a funded Testnet account. Orbit adds a unique text memo for this order.</p>
 <p class="bad" role="alert"></p><button class="btn primary wide">${icon('plus')}Create invoice</button></form>`;
}
export function detail(q, all) {
  const i = q.invoice,
    s = summary(q),
    rows = activity([q], all);
  return `<div class="row split">${flag(s.status)}<span class="muted">${date(i.after, true)}</span></div><h2 class="sum">${amount(units(i.amount))}</h2>${bar(q)}
 ${s.extra ? '<p class="warn">Overpaid by ' + amount(s.extra) + '. No automatic refund.</p>' : ''}
 ${q.incomplete ? '<p class="warn">Scan incomplete. Check older transfers by hash.</p>' : ''}
 ${fields(i, true)}
 <div class="actions">${act('share', s.due ? 'Share invoice' : 'Share receipt', 'share', 'btn primary')}${!q.archived ? act('scan', 'Find payments', 'scan') : ''}</div>
 <p class="feedback" role="status"></p>
 ${!q.archived ? `<details class="manual"><summary>Verify a transaction hash</summary><form id="proof"><label>Transaction hash<input name="hash" required spellcheck="false" placeholder="64-character hash" maxlength="66" autocomplete="off"></label><button class="btn wide">Verify payment</button></form></details>` : ''}
 <div class="proofs"><h3>Transfers</h3>${paymentRows(rows, all, true)}</div>
 ${!q.example ? act('archive', q.archived ? 'Restore invoice' : 'Archive invoice', 'archive', 'text-btn') : ''}`;
}
export function share(q) {
  const url = urlOf(q.invoice),
    s = summary(q);
  return `<div class="center"><div id="qr">Generating QR…</div><h3>${s.due ? amount(s.due) + ' due' : 'Paid in full'}</h3>
 <p class="muted">${q.example ? 'Historical demo. The buyer page shows the current Testnet result, even during replay.' : 'The QR opens the buyer page. It checks the balance directly on Testnet.'}</p></div>
 ${location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? '<p class="warn">Local preview. This link only works on this device.</p>' : ''}
 <div class="stack">${act('link', 'Copy invoice link', 'link', 'btn primary')}${navigator.share ? act('native', 'Share link', 'share') : ''}
 <a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open buyer view ${icon('up', 16)}</a>
 ${s.due && !q.example ? act('instructions', 'Copy payment details', 'copy') : ''}</div>`;
}
export function proof(p) {
  return `<span class="eyebrow ${p.reason ? 'warn' : ''}">${p.reason ? 'Needs review' : 'Matched'}</span><h2 class="sum">${amount(units(p.amount))}</h2>
 <p>${p.reason ? esc(p.reason) + '. This transfer is excluded from the invoice balance. Confirm the order with the sender.' : 'The destination and memo match ' + esc(p.q.invoice.label) + '.'}</p>
 ${p.at ? '<p class="muted">' + date(p.at, true) + ' · Local time</p>' : ''}
 <div class="info"><div><div><span class="muted">Transaction hash</span><div class="mono">${p.hash}</div></div>${square('hash', 'copy', 'Copy hash')}</div></div>
 <div class="actions">${external(p.hash)}${act('detail', p.reason ? 'View scanned invoice' : 'View invoice', 'file', 'text-btn')}</div>`;
}
export function guide() {
  const step = (n, title, body) => `<li class="guide-step"><span class="guide-number">${n}</span><div><strong>${title}</strong><p>${body}</p></div></li>`;
  return `<section class="guide-block"><div class="eyebrow">Quick start · No wallet required</div><h3>Try the judge walkthrough</h3><p>Follow one 1.20 XLM coffee invoice through three verified historical Stellar Testnet transfers. Your own invoices stay separate.</p>
 <ol class="guide-steps">${step(1, 'Start the live demo', 'The sample invoice begins unpaid.')}${step(2, 'Watch partial become paid', '0.40 XLM arrives first; another 0.80 XLM clears the remaining balance.')}${step(3, 'Inspect the exception', 'The separate 0.20 XLM transfer has no memo. It appears in Activity → Needs review, not in invoice revenue.')}</ol>
 <div class="actions">${act('demo', 'Try live demo', 'play', 'btn primary')}${act('manual', 'Step by step', 'coffee')}${act('audit', 'Check all 3 receipts', 'shield')}</div></section>
 <section class="guide-block"><div class="eyebrow">Product walkthrough</div><h3>Watch the 42-second demo</h3><button class="guide-preview" data-act="watch" aria-label="Play the 42-second Orbit Invoice walkthrough"><img src="media/cover.webp" alt="" loading="lazy" decoding="async"><span>${icon('play', 24)} Watch video</span></button><p class="muted">Seven chapters, captions and playback controls. The video loads only when you open it.</p></section>
 <section class="guide-block"><div class="eyebrow">Seller workflow</div><h3>Create, share and reconcile</h3>
 <ol class="guide-steps">${step(1,'Create an invoice','Choose Create invoice, enter an order name, amount in test XLM and a funded Stellar Testnet public receiving address.')}${step(2,'Share the invoice','Open the invoice and choose Share invoice. Copy the buyer link or QR. Confirm the receiving address separately.')}${step(3,'Buyer pays in Testnet','The buyer opens the link and sends test XLM with the exact text memo in their own wallet. Orbit never signs or sends funds.')}${step(4,'Find payments','Open the invoice and choose Find payments, or verify a transaction hash. The balance updates for matching transfers and counts each operation only once.')}${step(5,'Review and export','Open Activity → Needs review for unmatched transfers. Contact the sender to confirm the order; do not count it as paid. Export CSV to keep a report.')}</ol></section>
 <section class="guide-block"><h3>What to know</h3><p>Stellar Testnet only. No real funds. Automatic checks work while the browser tab is visible. Data stays on this browser and CSV is a report, not a restorable backup. If an older transaction is outside the scan range, verify its hash.</p><p class="muted">The live demo reads historical Testnet transactions; no payment is sent. The buyer page reads current history. If the Testnet resets, historical receipts may no longer be available.</p></section>`;
}
export function video() {
  return `<video controls playsinline preload="metadata" poster="media/cover.webp" src="media/orbit-v6.mp4" aria-label="Orbit Invoice walkthrough"></video>
 <div class="actions chapters">${['The order', 'Create', 'Share', 'Match', 'Settle', 'Review', 'Verify'].map((n, j) => act('chapter', n, '', 'btn', `data-at="${j * 6}"`)).join('')}</div><p class="muted">42 seconds · All steps are captioned on screen.</p>`;
}
