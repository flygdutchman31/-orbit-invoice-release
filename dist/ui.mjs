import { xlm } from './ledger.mjs';
import { proofLink } from './evidence.mjs';
export const $ = (s) => document.querySelector(s);
export function esc(t) {
  return String(t ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}
const paths = {
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  invoices: 'M5 3h14v19l-3.5-2-3.5 2-3.5-2L5 22zM9 8h6M9 12h4',
  activity: 'M2 12h5l3-9 4 18 3-9h5',
  settings:
    'M4 7h8m5 0h3M4 17h3m5 0h8M12 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M7 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  play: 'M6.5 4.5v15L19 12z',
  pause: 'M8 5v14m8-14v14',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  right: 'm9 6 6 6-6 6',
  back: 'm15 6-6 6 6 6',
  up: 'M5 19 19 5M6 5h13v13',
  down: 'M19 5 5 19M18 19H5V6',
  chev: 'm6 9 6 6 6-6',
  check: 'm5 12 4.5 4.5L19 7',
  clock: 'M12 7v5l3 2M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0',
  help: 'M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17h.01M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0',
  alert: 'M12 7v6M12 17h.01M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0',
  copy: 'M9 9h11v12H9zM15 6V3H4v12h2',
  link: 'm9 15 6-6M8 11l-3 3a4 4 0 0 0 6 6l3-3M16 13l3-3a4 4 0 0 0-6-6l-3 3',
  scan: 'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5M4 12h16',
  refresh: 'M20 10a8 8 0 1 0-.5 6M20 4v6h-6',
  wallet: 'M20 7H5a2 2 0 1 1 0-4h12v4M3 5v13q0 2 2 2h15v-4m0-9v4M21 11h-5a2.5 2.5 0 1 0 0 5h5Z',
  file: 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  search: 'M17 17l5 5M3 11a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
  archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  share: 'M12 15V3M7 8l5-5 5 5M5 12H4v9h16v-9h-1',
  eye: 'M2 12q10-15 20 0-10 15-20 0M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  coffee: 'M3 9h14v6q0 5-5 5H8q-5 0-5-5zM17 9h1.5a3.5 3.5 0 0 1 0 7H17M6 3v2m4-2v2m4-2v2',
  qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4m0-3v.1M14 20h.1M18 21h3',
  shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 12l3 3 5-6',
  star: 'M12 2Q12 12 22 12 12 12 12 22 12 12 2 12 12 12 12 2Z',
};
export function icon(name, size = 19) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
export const brand =
  '<span class="brand"><img src="mark.svg" alt="" width="38" height="38">Orbit<span>Invoice</span></span>';
export const network = '<span class="network"><i></i>Stellar Testnet</span>';
export function dec(n) {
  const [a, b = ''] = xlm(n).split('.');
  return a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + b.padEnd(2, '0');
}
export const amount = (n) => dec(n) + ' <small>XLM</small>';
export const short = (s, n = 7) => s.slice(0, n) + '…' + s.slice(-n);
export const date = (t, time = false) =>
  t
    ? new Date(t).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        ...(time ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }),
      })
    : '';
export const flag = (s) =>
  '<span class="pill ' +
  (s === 'Paid' ? 'paid' : s === 'Partial payment' ? 'partial' : 'open') +
  '">' +
  icon(s === 'Paid' ? 'check' : 'clock', 14) +
  (s === 'Paid' ? 'Paid' : s === 'Partial payment' ? 'Partial' : 'Unpaid') +
  '</span>';
export const external = (hash) =>
  '<a class="btn" rel="noopener noreferrer" target="_blank" href="' +
  proofLink(hash) +
  '">View on Horizon ' +
  icon('up', 16) +
  '</a>';
export const detailsText = (i, due) =>
  'Stellar Testnet only\nAmount remaining: ' +
  xlm(due) +
  ' test XLM\nTo: ' +
  i.dest +
  '\nMemo (text): ' +
  i.memo;
export function fields(inv, compact = false) {
  return (
    '<div class="info"><div><div><span class="muted">Receiving account</span>' +
    (compact
      ? '<details><summary class="mono">' +
        short(inv.dest, 9) +
        '</summary><div class="mono">' +
        inv.dest +
        '</div></details>'
      : '<div class="mono">' + inv.dest + '</div>') +
    '</div><button class="square" data-copy="dest" aria-label="Copy full receiving account">' +
    icon('copy') +
    '</button></div><div><div><span class="muted">Text memo</span><div class="mono">' +
    inv.memo +
    '</div></div><button class="square" data-copy="memo" aria-label="Copy memo">' +
    icon('copy') +
    '</button></div></div>'
  );
}
let toastId;
export function notify(message) {
  let toast = $('#toast');
  const destination = document.querySelector('dialog[open]') || document.body;
  if (toast.parentElement !== destination) destination.append(toast);
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastId);
  toastId = setTimeout(() => (toast.hidden = true), 3200);
}
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    notify('Copied to clipboard.');
  } catch {
    window.prompt('Copy this text', text);
  }
}
export function failure(e) {
  return esc(e?.message || 'Unable to complete the request. Please try again.');
}
