import { readShare, discover, reconcile, units } from './ledger.mjs';
import {
  $,
  network,
  brand,
  fields,
  flag,
  copyText,
  detailsText,
  amount,
  icon,
  short,
  failure,
} from './ui.mjs';
import { proofLink } from './evidence.mjs';
$('.top').innerHTML = brand + network;
let current;
function openLink() {
  current = null;
  $('#instructions').replaceChildren();
  $('#matches').replaceChildren();
  try {
    const i = readShare(location.hash);
    current = { i, pending: false, due: null };
    $('#instructions').innerHTML =
      `<section class="card instructions"><h2>Payment details</h2>${fields(i)}
  <div id="advice"></div><button id="pay-copy" class="btn primary wide" disabled>${icon('copy')} Copy payment details</button></section>`;
    refresh();
  } catch {
    $('#balance').innerHTML =
      '<section class="card"><h2>Invalid invoice link</h2><p>Ask the seller for a new link with the complete address, amount and memo.</p></section>';
  }
}
async function refresh() {
  const state = current;
  if (!state || state.pending) return;
  const { i } = state;
  state.pending = true;
  state.due = null;
  $('#pay-copy').disabled = true;
  $('#pay-copy').hidden = true;
  $('#instructions').hidden = true;
  $('#balance').innerHTML =
    '<div class="card" role="status">Checking payments on Stellar Testnet…</div>';
  $('#matches').replaceChildren();
  try {
    const { verified, complete } = await discover(i);
    if (state !== current) return;
    if (!complete)
      throw Error(
        'The scan could not reach the invoice date or verify every payment. Ask the seller to confirm the balance.',
      );
    const s = reconcile(i, verified);
    state.due = s.due;
    $('#balance').innerHTML =
      `<div class="card bill"><div class="art"><img src="planet.svg" alt=""></div>
  <div class="row split">${flag(s.status)}<button class="square" id="refresh" aria-label="Check again">${icon('refresh')}</button></div>
  <h1>${s.due ? 'Amount due' : 'Paid in full'}</h1>
  <div id="pay-due" class="sum">${amount(s.due)}</div>
  <p>Received ${amount(s.paid)} of ${amount(units(i.amount))}</p>
  ${s.extra ? '<p class="warn">Overpaid by ' + amount(s.extra) + '. Contact the seller.</p>' : ''}</div>`;
    $('#instructions').hidden = false;
    $('#advice').innerHTML = s.due
      ? '<p>Send the remaining test XLM from a separate Testnet wallet. Include the exact text memo.</p>'
      : '<p class="success">' + icon('check') + ' No further payment is needed.</p>';
    $('#pay-copy').disabled = !s.due;
    $('#pay-copy').hidden = !s.due;
    if (verified.length)
      $('#matches').innerHTML =
        `<section class="card table"><h2 class="title row">Verified payments</h2>${verified.map((p) => `<a class="listrow payment" target="_blank" rel="noopener noreferrer" href="${proofLink(p.hash)}"><span class="token">${icon('down')}</span><span class="name">${short(p.hash)}</span><span class="amt">${amount(units(p.amount))}</span>${icon('up', 16)}</a>`).join('')}</section>`;
  } catch (e) {
    if (state !== current) return;
    $('#balance').innerHTML =
      `<section class="card stack"><h2>Balance not verified</h2><p>${failure(e)}</p><button class="btn" id="refresh">${icon('refresh')} Check again</button></section>`;
  } finally {
    state.pending = false;
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !current) return;
  if (b.id === 'refresh') refresh();
  if (b.dataset.copy) copyText(current.i[b.dataset.copy]);
  if (b.id === 'pay-copy' && current.due) copyText(detailsText(current.i, current.due));
});
window.addEventListener('hashchange', openLink);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) openLink();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
openLink();
