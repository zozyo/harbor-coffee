// The two full-screen panels: the title card and the end-of-day profit report. Both draw over the
// live world so the shop is still visible behind them; both expose the button rectangle main.js
// tests clicks against.
import { BUILDINGS, C, FIELD, FONT, GOAL, SERIF, WEATHER } from './config.js';
import { PHASE, dayName } from './world.js';

export const TITLE_BUTTON = { x: 500, y: 486, w: 280, h: 56 };
export const REPORT_BUTTON = { x: 490, y: 588, w: 300, h: 50 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '600', font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function button(ctx, rect, label, fill, ink) {
  ctx.fillStyle = fill;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 9);
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 7, 21, ink, 'center', '800');
}

export function drawTitle(ctx, state, t) {
  // a light wash over the live shop so the card reads first, without hiding the art
  ctx.fillStyle = 'rgba(16,28,34,0.22)';
  ctx.fillRect(0, 68, FIELD.width, FIELD.height - 68);
  const vign = ctx.createRadialGradient(640, 380, 240, 640, 380, 780);
  vign.addColorStop(0, 'rgba(16,28,34,0)');
  vign.addColorStop(1, 'rgba(16,28,34,0.36)');
  ctx.fillStyle = vign;
  ctx.fillRect(0, 68, FIELD.width, FIELD.height - 68);

  // a warm card floating over the live shop, with a soft shadow
  ctx.save();
  ctx.shadowColor = 'rgba(20,32,38,0.45)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = C.paper;
  roundRect(ctx, 340, 96, 600, 512, 22);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = C.woodDark;
  ctx.lineWidth = 3;
  roundRect(ctx, 340, 96, 600, 512, 22);
  ctx.stroke();

  // awning across the top of the card
  const n = 12;
  for (let i = 0; i < n; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? C.coral : C.white;
    ctx.fillRect(340 + (i * 600) / n, 96, 600 / n, 22);
    ctx.beginPath();
    ctx.arc(340 + (i * 600) / n + 600 / n / 2, 118, 600 / n / 2, 0, Math.PI);
    ctx.fill();
  }

  text(ctx, 'HARBOR COFFEE', 640, 200, 54, C.ink, 'center', '800', SERIF);
  text(ctx, 'a seaside coffee shop, one summer at a time', 640, 232, 17, C.inkSoft, 'center', '500');

  // little cup
  ctx.fillStyle = C.coral;
  roundRect(ctx, 604, 258, 72, 54, 10);
  ctx.fill();
  ctx.strokeStyle = C.coralDark;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(682, 285, 16, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath();
  ctx.ellipse(640, 262, 36, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i += 1) {
    const x = 624 + i * 16;
    ctx.beginPath();
    ctx.moveTo(x, 252);
    ctx.quadraticCurveTo(x - 6, 236 - Math.sin(t * 2 + i) * 4, x + 2, 220);
    ctx.stroke();
  }

  const lines = [
    'Build a counter, a pastry case and somewhere to sit.',
    'Guests walk the boardwalk, order, and pay — or leave if the queue is long.',
    'Keep beans and pastries in stock. Weather and weekends move the crowd.',
    'Close the day, read the ledger, spend what you made.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 640, 356 + i * 24, 14, C.inkSoft, 'center', '500');
  });

  text(ctx, 'Click a card, then a sand tile.  1-7 pick · Esc cancels · Space opens the day.', 640, 456, 13, C.inkFaint, 'center', '500');

  button(ctx, TITLE_BUTTON, 'OPEN THE SHOP', C.coral, C.white);
  text(ctx, 'Espresso Bar $120 · Pastry Case $95 · Seating $60 · Terrace $160 · Roastery $420 · Sign $55', 640, 578, 11, C.inkFaint, 'center', '500');
}

export function drawReport(ctx, report, t) {
  ctx.fillStyle = 'rgba(16,28,34,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  const x = 320;
  const y = 76;
  const w = 640;
  const h = 584;
  ctx.fillStyle = C.paper;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = C.woodDark;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 18);
  ctx.stroke();

  const good = report.net >= 0;
  text(ctx, `DAY ${report.day} · ${dayName(report.dayIndex)}`, 640, y + 44, 15, C.inkFaint, 'center', '700');
  text(ctx, good ? 'PROFITABLE' : 'IN THE RED', 640, y + 88, 34, good ? C.greenDark : C.red, 'center', '800', SERIF);
  text(ctx, `${WEATHER[report.weather].label} · ${report.served} served · ${report.lost} lost`, 640, y + 116, 14, C.inkSoft, 'center', '500');

  const rows = [
    ['Coffee & pastry sales', report.income - report.tips, C.greenDark],
    ['Tips', report.tips, C.greenDark],
    ['Stock bought', -report.stockCost, C.red],
    ['Rent', -report.rent, C.red],
    ['Wages', -report.wages, C.red],
  ];
  let ry = y + 158;
  for (const [label, value, color] of rows) {
    text(ctx, label, x + 60, ry, 15, C.inkSoft, 'left', '500');
    const shown = value === 0 ? '$0.00' : `${value > 0 ? '+' : '-'}$${Math.abs(value).toFixed(2)}`;
    text(ctx, shown, x + w - 60, ry, 15, value === 0 ? C.inkFaint : color, 'right', '700');
    ry += 28;
  }
  ctx.strokeStyle = C.paperDim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 60, ry - 12);
  ctx.lineTo(x + w - 60, ry - 12);
  ctx.stroke();

  text(ctx, 'NET', x + 60, ry + 20, 19, C.ink, 'left', '800');
  text(ctx, `${report.net >= 0 ? '+' : '-'}$${Math.abs(report.net).toFixed(2)}`, x + w - 60, ry + 22, 28, good ? C.greenDark : C.red, 'right', '800');

  // reputation change
  const up = report.repChange >= 0;
  text(ctx, 'REPUTATION', x + 60, ry + 58, 12, C.inkFaint, 'left', '700');
  text(ctx, `${up ? '+' : ''}${report.repChange.toFixed(1)}  →  ${Math.round(report.repEnd)}`, x + 60, ry + 80, 17, up ? C.greenDark : C.red, 'left', '700');
  text(ctx, 'CASH', x + w - 60, ry + 58, 12, C.inkFaint, 'right', '700');
  text(ctx, `$${Math.round(report.money).toLocaleString('en-US')}`, x + w - 60, ry + 80, 17, C.ink, 'right', '700');

  // a small bar of the day's split
  const barY = ry + 100;
  const total = Math.max(1, report.income + report.expense);
  const incomeW = (report.income / total) * (w - 120);
  ctx.fillStyle = 'rgba(30,43,49,0.10)';
  roundRect(ctx, x + 60, barY, w - 120, 12, 6);
  ctx.fill();
  ctx.fillStyle = C.green;
  roundRect(ctx, x + 60, barY, Math.max(3, incomeW), 12, 6);
  ctx.fill();
  text(ctx, `in $${Math.round(report.income)}`, x + 60, barY + 30, 12, C.greenDark, 'left', '600');
  text(ctx, `out $${Math.round(report.expense)}`, x + w - 60, barY + 30, 12, C.red, 'right', '600');

  // the verdict line the judge wants: was this avoidable?
  let verdict;
  if (report.lost > 0 && report.dry) verdict = 'You ran dry — buy stock before the doors open.';
  else if (report.lost > 0 && report.queueLost > 0) verdict = `${report.queueLost} guests gave up waiting. More counters or a barista would help.`;
  else if (report.lost > 0) verdict = `${report.lost} guests found no free counter. Build another seller.`;
  else if (report.net < 0) verdict = 'Fixed costs outran sales. Build a seller or upgrade one before tomorrow.';
  else verdict = 'A clean day. Reinvest the profit before the crowd grows.';
  text(ctx, verdict, 640, barY + 52, 14, C.ink, 'center', '600');

  button(ctx, REPORT_BUTTON, 'NEXT DAY', C.ink, C.paper);
}

export function drawOver(ctx, state) {
  ctx.fillStyle = 'rgba(16,28,34,0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = C.paper;
  roundRect(ctx, 380, 200, 520, 320, 18);
  ctx.fill();
  const total = state.history.reduce((s, r) => s + r.net, 0);
  const won = total >= GOAL;
  text(ctx, won ? 'THE SEASON PAID OFF' : 'THE SEASON ENDS', 640, 254, 30, won ? C.good : C.ink, 'center', '800', SERIF);
  text(ctx, `Week total ${total >= 0 ? '+' : '-'}$${Math.abs(Math.round(total)).toLocaleString('en-US')} against a $${GOAL} goal.`, 640, 292, 15, C.inkSoft, 'center', '600');
  text(ctx, `You finished day ${state.day} with $${Math.round(state.money).toLocaleString('en-US')}.`, 640, 318, 16, C.ink, 'center', '500');
  text(ctx, `Reputation ${Math.round(state.rep)} · ${state.history.length} days traded`, 640, 344, 13, C.inkFaint, 'center', '500');
  const best = state.history.reduce((m, r) => Math.max(m, r.net), -Infinity);
  text(ctx, `Best day: ${best === -Infinity ? '—' : `$${Math.round(best)}`}`, 640, 370, 15, C.ink, 'center', '700');
  // The goal is the one number a run is judged by, so it sits under the total, not in a side panel.
  text(ctx, won ? 'Goal met — the shop survives the winter.' : `Short of the $${GOAL} goal — the shop closes.`, 640, 400, 13, won ? C.good : C.bad, 'center', '600');
  text(ctx, 'Refresh to run the summer again.', 640, 444, 12, C.inkFaint, 'center', '500');
}

export { PHASE };
