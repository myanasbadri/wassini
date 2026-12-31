import { t } from '../text.js';
import { formatMillimes } from './money.js';
import { formatDateTime, formatQty, optionsText } from './format.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Simple paper ticket for the shop: code, customer name, items, total. Opens the print dialog. */
export function printTicket(order) {
  const win = window.open('', '_blank', 'width=380,height=600');
  if (!win) return false;
  const rows = order.items
    .map((i) => `<tr><td>${esc(i.name)} <small>${esc(formatQty(i.quantity, i.unit))}</small>${i.options?.length ? `<br><b>${esc(optionsText(i.options))}</b>` : ''}</td><td class="n">${esc(formatMillimes(Math.round(i.unitPrice * i.quantity)))}</td></tr>`)
    .join('');
  win.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(order.code)}</title>
<style>body{font:16px sans-serif;margin:12px;max-width:72mm}h1{font-size:26px;margin:0;letter-spacing:2px}table{width:100%;border-collapse:collapse}
td{padding:4px 0;border-bottom:1px dashed #999}.n{text-align:left;direction:ltr;white-space:nowrap}.t{font-weight:bold;font-size:18px}</style></head>
<body><p>${esc(t.appName)}${order.shop ? ` · ${esc(order.shop.name)}` : ''}</p><h1 dir="ltr">${esc(order.code)}</h1>
<p>${esc(formatDateTime(order.createdAt))}<br>👤 ${esc(order.customer.name)}</p>
${order.customer.note ? `<p>📝 ${esc(order.customer.note)}</p>` : ''}
<table>${rows}<tr><td class="t">${esc(t.shopDash.ticketTotal)}</td><td class="n t">${esc(formatMillimes(order.itemsTotal))}</td></tr></table>
<script>window.onload=function(){window.print();setTimeout(function(){window.close()},500)}</script></body></html>`);
  win.document.close();
  return true;
}
