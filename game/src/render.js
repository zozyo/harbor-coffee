// Drawing only: the world's state in, pixels out. The 1280x720 logical field is scaled to fit the
// window and centred. Flat shapes and canvas text; nothing here changes the state.
import {
  BUILDINGS, C, DAY_SECONDS, FIELD, FONT, GRID, GRID_W, HUD_H, MENU_H, MENU_Y, MONEY_ANCHOR,
  STOCK, STOCK_PACK, WEATHER, GOAL } from './config.js';
import { MOOD, PHASE, TILE, dayName } from './world.js';

export const LAYOUT = {
  ledger: { x: 12, y: 158, w: 248, h: 286 },
  shop: { x: 1020, y: 158, w: 248, h: 356 },
  menu: { x: 0, y: MENU_Y, w: FIELD.width, h: MENU_H },
  card: { w: 168, h: 78, gap: 8, x: 24, y: MENU_Y + 8 },
  stockButtons: [],
  hireButton: { x: 1032, y: 366, w: 224, h: 36 },
  upgradeButton: { x: 1032, y: 296, w: 224, h: 38 },
  openButton: { x: 1032, y: 448, w: 224, h: 50 },
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let state = null;
  let ui = null;
  let demandLabel = '—';

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const fit = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    const w = Math.round(FIELD.width * fit);
    const h = Math.round(FIELD.height * fit);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(FIELD.width * fit * dpr);
    canvas.height = Math.round(FIELD.height * fit * dpr);
    ctx.setTransform(fit * dpr, 0, 0, fit * dpr, 0, 0);
  }

  /** Window coordinates to logical field coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * FIELD.width,
      y: ((clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(str, x, y, size, color, align = 'left', weight = '600') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function money(value) {
    return `$${Math.round(value).toLocaleString('en-US')}`;
  }

  function panel(x, y, w, h, alpha = 0.94) {
    ctx.fillStyle = `rgba(30,43,49,${alpha})`;
    roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  // ---- backdrop ----

  function drawSand() {
    // the shore outside the lot: a shade darker so the lot reads as the buildable ground
    ctx.fillStyle = '#d9bd80';
    ctx.fillRect(0, 152, FIELD.width, FIELD.height - 152);
    ctx.fillStyle = 'rgba(176,142,88,0.30)';
    for (let i = 0; i < 30; i += 1) {
      const x = (i * 271) % FIELD.width;
      const y = 178 + ((i * 97) % 420);
      ctx.beginPath();
      ctx.ellipse(x, y, 24 + (i % 3) * 9, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // shells and pebbles on the shore
    for (let i = 0; i < 18; i += 1) {
      const x = (i * 173 + 40) % FIELD.width;
      const y = 180 + ((i * 131) % 400);
      ctx.fillStyle = i % 2 ? 'rgba(255,250,240,0.55)' : 'rgba(150,120,80,0.35)';
      ctx.beginPath();
      ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSea(t) {
    const sky = WEATHER[state.weather]?.sky ?? '#8fd3e8';
    const sea = WEATHER[state.weather]?.sea ?? C.sea;
    const grad = ctx.createLinearGradient(0, HUD_H, 0, 156);
    grad.addColorStop(0, sky);
    grad.addColorStop(1, sea);
    ctx.fillStyle = grad;
    ctx.fillRect(0, HUD_H, FIELD.width, 156 - HUD_H);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 7; i += 1) {
      const x = ((i * 197 + t * 12) % (FIELD.width + 120)) - 60;
      const y = 88 + (i % 3) * 16;
      ctx.beginPath();
      ctx.ellipse(x, y, 32 + (i % 2) * 12, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 9; i += 1) {
      const x = ((i * 151 + t * 8) % (FIELD.width + 80)) - 40;
      const y = 120 + (i % 4) * 8;
      ctx.beginPath();
      ctx.ellipse(x, y, 22, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(40,80,95,0.32)';
    ctx.beginPath();
    ctx.moveTo(880, 152);
    ctx.quadraticCurveTo(980, 110, 1090, 152);
    ctx.closePath();
    ctx.fill();
  }

  function drawSeaEdge() {
    ctx.fillStyle = C.foam;
    ctx.beginPath();
    ctx.moveTo(0, 152);
    for (let x = 0; x <= FIELD.width; x += 40) ctx.lineTo(x, 152 + Math.sin(x * 0.03) * 4);
    ctx.lineTo(FIELD.width, 158);
    ctx.lineTo(0, 158);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(47,127,158,0.5)';
    ctx.fillRect(0, 158, FIELD.width, 5);
  }

  function drawPier() {
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(0, 130, 214, 14);
    ctx.fillStyle = C.wood;
    for (let x = 0; x < 214; x += 22) ctx.fillRect(x + 2, 132, 18, 10);
    ctx.fillStyle = C.woodDark;
    for (let x = 12; x < 214; x += 48) ctx.fillRect(x, 144, 6, 28);
    ctx.fillStyle = C.coral;
    ctx.beginPath();
    ctx.moveTo(226, 138);
    ctx.lineTo(270, 138);
    ctx.lineTo(260, 150);
    ctx.lineTo(236, 150);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = C.woodDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(248, 138);
    ctx.lineTo(248, 114);
    ctx.stroke();
    ctx.fillStyle = C.white;
    ctx.beginPath();
    ctx.moveTo(250, 116);
    ctx.lineTo(270, 130);
    ctx.lineTo(250, 134);
    ctx.closePath();
    ctx.fill();
  }

  function drawSun() {
    ctx.fillStyle = 'rgba(255,236,180,0.9)';
    ctx.beginPath();
    ctx.arc(1150, 108, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,236,180,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(1150 + Math.cos(a) * 32, 108 + Math.sin(a) * 32);
      ctx.lineTo(1150 + Math.cos(a) * 42, 108 + Math.sin(a) * 42);
      ctx.stroke();
    }
  }

  function drawPalm(x, y, s) {
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(x - 3 * s, y - 54 * s, 6 * s, 54 * s);
    ctx.fillStyle = '#3f8f5a';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * 22 * s, y - 56 * s + Math.sin(a) * 12 * s, 22 * s, 7 * s, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2f6f45';
    ctx.beginPath();
    ctx.arc(x, y - 56 * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBoardwalk() {
    const y = GRID.y + GRID.boardRow * GRID.tile;
    const h = GRID.tile;
    ctx.fillStyle = C.woodLight;
    ctx.fillRect(0, y, FIELD.width, h);
    ctx.strokeStyle = 'rgba(125,79,40,0.3)';
    ctx.lineWidth = 1;
    for (let x = 0; x < FIELD.width; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(125,79,40,0.55)';
    ctx.fillRect(0, y, FIELD.width, 3);
    ctx.fillRect(0, y + h - 3, FIELD.width, 3);
    ctx.fillStyle = C.woodDark;
    for (let x = 20; x < FIELD.width; x += 92) ctx.fillRect(x, y + h - 12, 5, 12);
  }

  function drawLot() {
    const lotH = GRID.boardRow * GRID.tile;
    // the lot's own deck: a raised wooden platform with lighter sand on top
    ctx.save();
    ctx.shadowColor = 'rgba(60,44,24,0.4)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 7;
    ctx.fillStyle = C.wood;
    ctx.fillRect(GRID.x - 9, GRID.y - 9, GRID_W + 18, lotH + 18);
    ctx.restore();
    ctx.fillStyle = C.sand;
    ctx.fillRect(GRID.x, GRID.y, GRID_W, lotH);

    for (const tile of state.tiles) {
      if (tile.row === GRID.boardRow) continue;
      const x = GRID.x + tile.col * GRID.tile;
      const y = GRID.y + tile.row * GRID.tile;
      if (tile.building) continue;
      // a free plot: warm sand with a dashed outline and a faint plus
      ctx.fillStyle = (tile.col + tile.row) % 2 === 0 ? 'rgba(255,250,232,0.55)' : 'rgba(206,176,120,0.22)';
      ctx.fillRect(x + 3, y + 3, GRID.tile - 6, GRID.tile - 6);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(150,116,64,0.6)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 5.5, y + 5.5, GRID.tile - 11, GRID.tile - 11);
      ctx.restore();
      ctx.strokeStyle = 'rgba(160,126,72,0.42)';
      ctx.lineWidth = 2;
      const cx = x + GRID.tile / 2;
      const cy = y + GRID.tile / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy);
      ctx.lineTo(cx + 7, cy);
      ctx.moveTo(cx, cy - 7);
      ctx.lineTo(cx, cy + 7);
      ctx.stroke();
    }
    // plank kerb
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(GRID.x - 9, GRID.y - 9, GRID_W + 18, 3);
    ctx.fillRect(GRID.x - 9, GRID.y - 9, 3, lotH + 18);
    ctx.fillRect(GRID.x + GRID_W + 6, GRID.y - 9, 3, lotH + 18);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(GRID.x - 9, GRID.y - 9, GRID_W + 18, 1);
  }

  /** The strip between the lot and the bottom edge: dunes, grass and beach clutter. */
  function drawForeground(t) {
    const top = GRID.y + GRID.boardRow * GRID.tile + GRID.tile;
    ctx.fillStyle = '#dcc084';
    ctx.fillRect(0, top, FIELD.width, FIELD.height - top);
    ctx.fillStyle = '#d2b273';
    ctx.beginPath();
    ctx.moveTo(0, top + 30);
    for (let x = 0; x <= FIELD.width; x += 60) {
      ctx.quadraticCurveTo(x + 30, top + 12 + Math.sin(x * 0.02) * 10, x + 60, top + 30);
    }
    ctx.lineTo(FIELD.width, FIELD.height);
    ctx.lineTo(0, FIELD.height);
    ctx.closePath();
    ctx.fill();
    // beach grass, swaying
    for (let i = 0; i < 30; i += 1) {
      const x = (i * 137 + 41) % FIELD.width;
      const y = top + 20 + ((i * 53) % 32);
      ctx.strokeStyle = 'rgba(122,142,84,0.75)';
      ctx.lineWidth = 2;
      for (let b = 0; b < 3; b += 1) {
        ctx.beginPath();
        ctx.moveTo(x + b * 3, y);
        ctx.quadraticCurveTo(x + b * 3 - 4 + Math.sin(t * 1.4 + i) * 2, y - 9, x + b * 3 - 8 + b * 2, y - 17);
        ctx.stroke();
      }
    }
    // shells, pebbles and a starfish
    for (let i = 0; i < 16; i += 1) {
      const x = (i * 211 + 90) % FIELD.width;
      const y = top + 26 + ((i * 71) % 58);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(232,115,74,0.8)' : 'rgba(255,250,240,0.85)';
      ctx.beginPath();
      ctx.arc(x, y, 2.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    const sx = 1100;
    const sy = top + 54;
    ctx.fillStyle = 'rgba(232,115,74,0.85)';
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(sx + Math.cos(a) * 9, sy + Math.sin(a) * 9, 8, 3.2, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- buildings ----

  function shadow(x, y, w, h) {
    ctx.fillStyle = 'rgba(30,43,49,0.22)';
    roundRect(x + 3, y + 6, w - 6, h - 8, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(30,43,49,0.14)';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h - 3, w * 0.46, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function awning(x, y, w, color, stripe) {
    const n = Math.max(3, Math.round(w / 14));
    for (let i = 0; i < n; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? color : stripe;
      ctx.fillRect(x + (i * w) / n, y, w / n, 9);
      ctx.beginPath();
      ctx.arc(x + (i * w) / n + w / n / 2, y + 9, w / n / 2, 0, Math.PI);
      ctx.fill();
    }
  }

  // Each building is a front elevation on a small deck: a wall, a roof of its own shape and a
  // signature prop, so the seven silhouettes read apart at a glance.

  function deck(x, y, w, h) {
    ctx.fillStyle = 'rgba(125,79,40,0.22)';
    roundRect(x + 4, y + h - 12, w - 8, 12, 3);
    ctx.fill();
    ctx.fillStyle = C.wood;
    roundRect(x + 4, y + h - 14, w - 8, 10, 3);
    ctx.fill();
  }

  function wall(x, y, w, h, color, trim) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = trim;
    ctx.fillRect(x, y, w, 4);
    ctx.fillRect(x, y + h - 4, w, 4);
  }

  function window_(x, y, w, h) {
    ctx.fillStyle = '#f6e6c8';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = C.woodDark;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();
  }

  function drawEspresso(b, x, y, w, h) {
    const wallH = h - 26;
    deck(x, y, w, h);
    wall(x + 8, y + 20, w - 16, wallH - 4, '#f2e2c4', b.def.hue);
    // striped awning over the counter
    awning(x + 4, y + 16, w - 8, b.def.hue, C.white);
    // serving window with a barista
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(x + 18, y + 40, w - 36, 22);
    ctx.fillStyle = '#f0c9a4';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 52, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f3c44';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 50, 6.5, Math.PI, 0);
    ctx.fill();
    // espresso machine on the counter
    ctx.fillStyle = '#b9c4c8';
    roundRect(x + 18, y + 64, 26, 14, 3);
    ctx.fill();
    ctx.fillStyle = C.coralDark;
    ctx.fillRect(x + 22, y + 68, 6, 4);
    // steam
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + 26 + i * 10, y + 62);
      ctx.quadraticCurveTo(x + 22 + i * 10, y + 54, x + 30 + i * 10, y + 46);
      ctx.stroke();
    }
    // sign board
    ctx.fillStyle = C.woodDark;
    roundRect(x + 14, y + 4, w - 28, 14, 3);
    ctx.fill();
    text('ESPRESSO', x + w / 2, y + 15, 8, C.paper, 'center', '700');
  }

  function drawPastry(b, x, y, w, h) {
    const wallH = h - 24;
    deck(x, y, w, h);
    wall(x + 8, y + 22, w - 16, wallH - 6, '#f7ecd7', b.def.hue);
    // glass case
    ctx.fillStyle = '#dff0f2';
    roundRect(x + 14, y + 34, w - 28, 26, 3);
    ctx.fill();
    ctx.strokeStyle = C.woodDark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = b.def.hue;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(x + 24 + i * 14, y + 52, 5, Math.PI, 0);
      ctx.fill();
    }
    // scalloped awning
    awning(x + 10, y + 18, w - 20, '#fff3d6', b.def.hue);
    text('PASTRY', x + w / 2, y + 16, 7, C.woodDark, 'center', '700');
  }

  function drawColdBrew(b, x, y, w, h) {
    const wallH = h - 26;
    deck(x, y, w, h);
    wall(x + 10, y + 24, w - 20, wallH - 6, '#e8eef0', '#9fb4bb');
    // three taps on a board
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(x + 16, y + 34, w - 32, 8);
    for (let i = 0; i < 3; i += 1) {
      const tx = x + 24 + i * ((w - 48) / 2);
      ctx.fillStyle = '#7d8b90';
      ctx.fillRect(tx, y + 42, 4, 10);
      ctx.fillStyle = b.def.hue;
      ctx.beginPath();
      ctx.arc(tx + 2, y + 56, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // keg
    ctx.fillStyle = '#8d9aa0';
    roundRect(x + w / 2 - 14, y + 62, 28, 20, 5);
    ctx.fill();
    ctx.fillStyle = '#5f6d73';
    ctx.fillRect(x + w / 2 - 14, y + 68, 28, 3);
    // flat roof with a tank
    ctx.fillStyle = '#9fb4bb';
    ctx.fillRect(x + 6, y + 18, w - 12, 8);
    ctx.fillStyle = '#c7d4d8';
    roundRect(x + w - 34, y + 4, 22, 16, 4);
    ctx.fill();
  }

  function drawSeating(b, x, y, w, h) {
    deck(x, y, w, h);
    // a bench against the wall and a small round table
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(x + 8, y + 26, 26, 4);
    ctx.fillRect(x + 8, y + 34, 26, 4);
    ctx.fillRect(x + 10, y + 30, 3, 16);
    ctx.fillRect(x + 29, y + 30, 3, 16);
    ctx.fillStyle = b.def.hue;
    ctx.fillRect(x + 8, y + 22, 26, 4);
    // table with two stools
    const tx = x + w - 34;
    ctx.fillStyle = C.wood;
    ctx.beginPath();
    ctx.ellipse(tx, y + 44, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(tx - 2, y + 44, 4, 14);
    ctx.fillStyle = C.coral;
    ctx.beginPath();
    ctx.arc(tx - 18, y + 50, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tx + 18, y + 50, 5, 0, Math.PI * 2);
    ctx.fill();
    // a cup on the table
    ctx.fillStyle = C.paper;
    ctx.beginPath();
    ctx.arc(tx, y + 41, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // a potted plant
    ctx.fillStyle = '#3f8f5a';
    ctx.beginPath();
    ctx.arc(x + w - 16, y + 26, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.coral;
    ctx.fillRect(x + w - 21, y + 32, 10, 9);
  }

  function drawTerrace(b, x, y, w, h) {
    deck(x, y, w, h);
    // railing
    ctx.strokeStyle = C.woodDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 26);
    ctx.lineTo(x + w - 4, y + 26);
    ctx.stroke();
    for (let i = 0; i <= 6; i += 1) {
      const px = x + 6 + (i * (w - 12)) / 6;
      ctx.beginPath();
      ctx.moveTo(px, y + 26);
      ctx.lineTo(px, y + h - 16);
      ctx.stroke();
    }
    // three parasols with tables
    for (let i = 0; i < 3; i += 1) {
      const tx = x + 26 + i * ((w - 52) / 2);
      ctx.fillStyle = i === 1 ? C.green : C.coral;
      ctx.beginPath();
      ctx.moveTo(tx, y + 14);
      ctx.lineTo(tx + 22, y + 34);
      ctx.lineTo(tx - 22, y + 34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = C.white;
      ctx.beginPath();
      ctx.moveTo(tx, y + 14);
      ctx.lineTo(tx + 7, y + 34);
      ctx.lineTo(tx - 7, y + 34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(tx - 1, y + 34, 2, 20);
      ctx.fillStyle = C.wood;
      ctx.beginPath();
      ctx.ellipse(tx, y + 56, 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRoastery(b, x, y, w, h) {
    const wallH = h - 28;
    deck(x, y, w, h);
    wall(x + 6, y + 26, w - 12, wallH - 8, '#d9b28c', '#8d5b4a');
    // gabled roof
    ctx.fillStyle = '#8d5b4a';
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 28);
    ctx.lineTo(x + w / 2, y + 2);
    ctx.lineTo(x + w - 2, y + 28);
    ctx.closePath();
    ctx.fill();
    // chimney with smoke
    ctx.fillStyle = '#6d4438';
    ctx.fillRect(x + w - 34, y + 6, 12, 24);
    // drum roaster on a stand
    ctx.fillStyle = '#4a423a';
    ctx.fillRect(x + 26, y + h - 30, 6, 20);
    ctx.fillRect(x + 52, y + h - 30, 6, 20);
    ctx.fillStyle = '#6b5f52';
    roundRect(x + 18, y + h - 52, 48, 26, 12);
    ctx.fill();
    ctx.fillStyle = '#8d7f6d';
    roundRect(x + 22, y + h - 48, 40, 10, 5);
    ctx.fill();
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.arc(x + 42, y + h - 39, 4, 0, Math.PI * 2);
    ctx.fill();
    // hopper
    ctx.fillStyle = '#6b5f52';
    ctx.beginPath();
    ctx.moveTo(x + 34, y + h - 52);
    ctx.lineTo(x + 50, y + h - 52);
    ctx.lineTo(x + 46, y + h - 62);
    ctx.lineTo(x + 38, y + h - 62);
    ctx.closePath();
    ctx.fill();
    // sacks of beans
    ctx.fillStyle = '#c9a26a';
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath();
      ctx.ellipse(x + w - 40 + i * 18, y + h - 24, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    window_(x + w / 2 - 12, y + 40, 24, 18);
    // door
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(x + w - 26, y + h - 34, 16, 22);
  }

  function drawSign(b, x, y, w, h) {
    // a tall post with a hanging board
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(x + w / 2 - 3, y + 20, 6, h - 26);
    ctx.fillStyle = 'rgba(125,79,40,0.2)';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h - 4, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.def.hue;
    roundRect(x + 4, y + 4, w - 8, 30, 5);
    ctx.fill();
    ctx.strokeStyle = C.paper;
    ctx.lineWidth = 2;
    roundRect(x + 8, y + 8, w - 16, 22, 3);
    ctx.stroke();
    text('COFFEE', x + w / 2, y + 24, 11, C.paper, 'center', '800');
    // a cup on the board
    ctx.fillStyle = C.paper;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 40, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBuilding(b) {
    const { x, y, w, h } = b;
    shadow(x, y, w, h);
    const pad = 4;
    const bx = x + pad;
    const by = y + pad;
    const bw = w - pad * 2;
    const bh = h - pad * 2;
    if (b.def.id === 'espresso') drawEspresso(b, bx, by, bw, bh);
    else if (b.def.id === 'pastry') drawPastry(b, bx, by, bw, bh);
    else if (b.def.id === 'coldbrew') drawColdBrew(b, bx, by, bw, bh);
    else if (b.def.id === 'seating') drawSeating(b, bx, by, bw, bh);
    else if (b.def.id === 'terrace') drawTerrace(b, bx, by, bw, bh);
    else if (b.def.id === 'roastery') drawRoastery(b, bx, by, bw, bh);
    else if (b.def.id === 'sign') drawSign(b, bx, by, bw, bh);

    for (let i = 0; i < b.level; i += 1) {
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.arc(x + 11 + i * 9, y + 11, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.def.kind === 'seller' && b.queue.length > 0) {
      const p = Math.min(1, b.progress / serviceSeconds);
      ctx.fillStyle = 'rgba(30,43,49,0.22)';
      ctx.fillRect(x + 8, y + h - 5, w - 16, 3);
      ctx.fillStyle = C.green;
      ctx.fillRect(x + 8, y + h - 5, (w - 16) * p, 3);
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.arc(x + w - 13, y + 12, 9, 0, Math.PI * 2);
      ctx.fill();
      text(String(b.queue.length), x + w - 13, y + 16, 10, C.white, 'center', '700');
    }
  }

  function drawRoasterySmoke(b, t) {
    for (let i = 0; i < 3; i += 1) {
      const p = (t * 0.3 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(245,245,240,${0.4 * (1 - p)})`;
      ctx.beginPath();
      ctx.arc(b.x + b.w - 28 - p * 16, b.y + 6 - p * 34, 5 + p * 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- customers ----

  function drawCustomer(c) {
    const bob = Math.sin(c.bob) * 1.6;
    const x = c.x;
    const y = c.y + bob;
    ctx.fillStyle = 'rgba(30,43,49,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, c.y + 19, 9, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a4a52';
    ctx.fillRect(x - 5, y + 5, 4, 12);
    ctx.fillRect(x + 1, y + 5, 4, 12);
    ctx.fillStyle = c.coat;
    roundRect(x - 8, y - 10, 16, 17, 5);
    ctx.fill();
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(x, y - 15, 6.5, 0, Math.PI * 2);
    ctx.fill();
    if (c.hat) {
      ctx.fillStyle = '#2f3c44';
      ctx.beginPath();
      ctx.arc(x, y - 17, 7, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(x - 8, y - 17, 16, 2.5);
    }
    if (c.mood === MOOD.ANGRY || c.angry) {
      ctx.fillStyle = C.red;
      ctx.beginPath();
      ctx.arc(x + 10, y - 26, 6, 0, Math.PI * 2);
      ctx.fill();
      text('!', x + 10, y - 22, 10, C.white, 'center', '800');
    }
    if (c.mood === MOOD.EAT) {
      ctx.fillStyle = C.white;
      ctx.beginPath();
      ctx.arc(x + 8, y - 3, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- floats ----

  function drawFloats() {
    for (const f of state.floats) {
      const p = f.life / f.ttl;
      if (f.toMoney) {
        const e = 1 - (1 - p) * (1 - p);
        const x = f.x + (MONEY_ANCHOR.x - f.x) * e;
        const y = f.y + (MONEY_ANCHOR.y - f.y) * e - Math.sin(p * Math.PI) * 50;
        ctx.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : 1;
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        ctx.arc(x - 11, y - 5, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#b8860b';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        text(f.text, x, y, f.size, f.color, 'left', '700');
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = 1 - p;
        text(f.text, f.x, f.y - p * 32, f.size, f.color, 'center', '700');
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---- HUD ----

  function drawHud() {
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, FIELD.width, HUD_H);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, HUD_H - 4, FIELD.width, 4);

    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.arc(38, 34, 13, 0, Math.PI * 2);
    ctx.fill();
    text('$', 38, 40, 16, '#6b4a00', 'center', '800');
    text(money(state.money), 60, 43, 26, C.white, 'left', '700');

    text(`Day ${state.day} · ${dayName(state.dayIndex)}`, 250, 30, 17, C.paper, 'left', '700');
    // The week's goal, always visible: the run is judged on it, so the player watches it compound.
    const sofar = state.history.reduce((a, r) => a + r.net, 0);
    text(`GOAL $${GOAL}`, 250, 12, 10, C.inkFaint, 'left', '700');
    text(`${sofar >= 0 ? '+' : '-'}$${Math.abs(Math.round(sofar))}`, 320, 12, 10, sofar >= GOAL ? C.green : C.paperDim, 'left', '700');
    const pct = state.phase === PHASE.OPEN ? Math.min(1, state.clock / DAY_SECONDS) : state.phase === PHASE.REPORT ? 1 : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(250, 40, 180, 8, 4);
    ctx.fill();
    ctx.fillStyle = C.coral;
    roundRect(250, 40, Math.max(2, 180 * pct), 8, 4);
    ctx.fill();
    text(WEATHER[state.weather]?.label ?? '', 444, 48, 14, C.paperDim, 'left', '600');

    text('BEANS', 600, 26, 11, C.inkFaint, 'left', '700');
    text(String(state.beans), 600, 48, 20, state.beans < 6 ? C.coral : C.white, 'left', '700');
    text('PASTRY', 686, 26, 11, C.inkFaint, 'left', '700');
    text(String(state.pastries), 686, 48, 20, state.pastries < 6 ? C.coral : C.white, 'left', '700');
    text('BARISTAS', 776, 26, 11, C.inkFaint, 'left', '700');
    text(String(state.baristas), 776, 48, 20, C.white, 'left', '700');

    text('REPUTATION', 900, 26, 11, C.inkFaint, 'left', '700');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(900, 34, 190, 12, 6);
    ctx.fill();
    ctx.fillStyle = state.rep > 66 ? C.green : state.rep > 33 ? C.gold : C.coral;
    roundRect(900, 34, Math.max(4, 190 * (state.rep / 100)), 12, 6);
    ctx.fill();
    text(`${Math.round(state.rep)}`, 1100, 45, 16, C.white, 'left', '700');

    if (state.phase !== PHASE.TITLE) {
      const net = state.ledger.income - state.ledger.expense;
      text('TODAY', 1160, 26, 11, C.inkFaint, 'left', '700');
      text(`${net >= 0 ? '+' : '-'}$${Math.abs(Math.round(net))}`, 1160, 48, 19, net >= 0 ? '#7fe0a8' : '#ff9a8a', 'left', '700');
    }
  }

  function drawLedger() {
    const { x, y, w, h } = LAYOUT.ledger;
    panel(x, y, w, h);
    text("TODAY'S LEDGER", x + 16, y + 26, 13, C.paperDim, 'left', '700');
    const rows = [
      ['Coffee', state.ledger.beans, C.gold],
      ['Pastries', state.ledger.pastries, C.gold],
      ['Tips', state.ledger.tips, C.green],
      ['Stock bought', -state.ledger.stockCost, C.coral],
      ['Rent + wages', -(state.ledger.rent + state.ledger.wages), C.coral],
    ];
    let ry = y + 54;
    for (const [name, value, color] of rows) {
      const shown = value === 0 ? C.inkFaint : color;
      text(name, x + 16, ry, 13, C.paperDim, 'left', '500');
      text(`${value < 0 ? '-' : ''}$${Math.abs(value).toFixed(2)}`, x + w - 16, ry, 13, shown, 'right', '700');
      ry += 23;
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(x + 16, ry - 9);
    ctx.lineTo(x + w - 16, ry - 9);
    ctx.stroke();
    const net = state.ledger.income - state.ledger.expense;
    text('NET', x + 16, ry + 12, 13, C.paper, 'left', '700');
    text(`${net >= 0 ? '+' : '-'}$${Math.abs(net).toFixed(2)}`, x + w - 16, ry + 12, 15, net >= 0 ? '#7fe0a8' : '#ff9a8a', 'right', '800');

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + 12, y + h - 56, w - 24, 1);
    text(`Served ${state.ledger.served}`, x + 16, y + h - 36, 13, C.paperDim, 'left', '500');
    text(`Lost ${state.ledger.lost}`, x + 16, y + h - 16, 13, state.ledger.lost > 0 ? '#ff9a8a' : C.paperDim, 'left', '500');
    const showTarget = state.phase === PHASE.OPEN || state.phase === PHASE.BUILD;
    text(`Target ${showTarget ? demandLabel : '—'}`, x + w - 16, y + h - 16, 12, C.paperDim, 'right', '500');
  }

  function drawShopPanel() {
    const { x, y, w, h } = LAYOUT.shop;
    panel(x, y, w, h);
    text('SUPPLIER', x + 16, y + 26, 13, C.paperDim, 'left', '700');
    text('Buy a case of 10.', x + 16, y + 44, 11, C.inkFaint, 'left', '500');

    LAYOUT.stockButtons.length = 0;
    ['beans', 'pastries'].forEach((kind, i) => {
      const info = STOCK[kind];
      const by = y + 56 + i * 46;
      const rect = { x: x + 14, y: by, w: w - 28, h: 38, kind };
      LAYOUT.stockButtons.push(rect);
      const cost = stockCostOf(kind);
      const afford = state.money >= cost;
      ctx.fillStyle = afford ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.04)';
      roundRect(rect.x, rect.y, rect.w, rect.h, 7);
      ctx.fill();
      ctx.fillStyle = info.color;
      ctx.beginPath();
      ctx.arc(rect.x + 18, rect.y + 19, 7, 0, Math.PI * 2);
      ctx.fill();
      text(`${info.label} +${STOCK_PACK}`, rect.x + 34, rect.y + 24, 13, afford ? C.white : C.inkFaint, 'left', '600');
      text(`$${cost}`, rect.x + rect.w - 12, rect.y + 24, 13, afford ? C.gold : C.inkFaint, 'right', '700');
    });

    const sel = state.selected ? worldBuilding(state.selected) : null;
    const btn = LAYOUT.upgradeButton;
    if (sel) {
      const cost = sel.level >= 3 ? 0 : Math.round(sel.def.cost * 0.85 * sel.level);
      const afford = sel.level < 3 && state.money >= cost;
      ctx.fillStyle = sel.level >= 3 ? 'rgba(255,255,255,0.05)' : afford ? 'rgba(240,180,41,0.20)' : 'rgba(255,255,255,0.06)';
      roundRect(btn.x, btn.y, btn.w, btn.h, 7);
      ctx.fill();
      text(sel.level >= 3 ? `${sel.def.short} · max level` : `Upgrade ${sel.def.short} · $${cost}`, btn.x + btn.w / 2, btn.y + 25, 12, sel.level >= 3 ? C.inkFaint : afford ? C.gold : C.coral, 'center', '700');
    } else {
      text('Select a building to upgrade', x + 16, btn.y + 25, 11, C.inkFaint, 'left', '500');
    }

    const hire = LAYOUT.hireButton;
    const canHire = state.money >= 30 && state.baristas < 4;
    ctx.fillStyle = canHire ? 'rgba(63,157,106,0.22)' : 'rgba(255,255,255,0.04)';
    roundRect(hire.x, hire.y, hire.w, hire.h, 7);
    ctx.fill();
    text('Hire barista · $30/day', hire.x + 14, hire.y + 24, 12, canHire ? '#9fe8bd' : C.inkFaint, 'left', '700');
    text(`${state.baristas}/4`, hire.x + hire.w - 12, hire.y + 24, 12, C.paperDim, 'right', '600');

    const ob = LAYOUT.openButton;
    text('DEMAND TODAY', x + 16, ob.y - 22, 11, C.inkFaint, 'left', '700');
    text(`${state.phase === PHASE.OPEN || state.phase === PHASE.BUILD ? demandLabel : '—'} guests`, x + 16, ob.y - 4, 15, C.paper, 'left', '700');
    text(`Rep ${Math.round(state.rep)}`, x + w - 16, ob.y - 4, 13, C.paperDim, 'right', '600');

    if (state.phase === PHASE.BUILD) {
      ctx.fillStyle = C.coral;
      roundRect(ob.x, ob.y, ob.w, ob.h, 9);
      ctx.fill();
      text('OPEN THE DAY  ▸', ob.x + ob.w / 2, ob.y + 24, 15, C.white, 'center', '800');
      text('or press Space', ob.x + ob.w / 2, ob.y + 40, 10, 'rgba(255,255,255,0.75)', 'center', '600');
    } else if (state.phase === PHASE.OPEN) {
      ctx.fillStyle = 'rgba(232,115,74,0.18)';
      roundRect(ob.x, ob.y, ob.w, ob.h, 9);
      ctx.fill();
      const left = Math.max(0, DAY_SECONDS - state.clock);
      text(`CLOSING IN ${Math.ceil(left)}s`, ob.x + ob.w / 2, ob.y + 22, 14, C.coral, 'center', '800');
      text('the day ends on its own', ob.x + ob.w / 2, ob.y + 38, 10, C.inkFaint, 'center', '500');
    }
  }

  function drawMessage() {
    if (!ui || !ui.message || ui.messageT <= 0) return;
    ctx.globalAlpha = Math.min(1, ui.messageT / 0.4);
    ctx.fillStyle = C.ink;
    roundRect(560, 570, 400, 34, 8);
    ctx.fill();
    text(ui.message, 760, 593, 14, C.paper, 'center', '600');
    ctx.globalAlpha = 1;
  }

  // ---- build menu ----

  function drawMenu() {
    const m = LAYOUT.menu;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, m.y, FIELD.width, m.h);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(0, m.y, FIELD.width, 2);

    BUILDINGS.forEach((def, i) => {
      const cx = LAYOUT.card.x + i * (LAYOUT.card.w + LAYOUT.card.gap);
      const cy = LAYOUT.card.y;
      const afford = state.money >= def.cost;
      const selected = state.selectedDef === def.id;
      const hovered = ui && ui.hoverCard === def.id;
      ctx.fillStyle = selected ? 'rgba(232,115,74,0.25)' : hovered ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.06)';
      roundRect(cx, cy, LAYOUT.card.w, LAYOUT.card.h, 8);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = C.coral;
        ctx.lineWidth = 2;
        roundRect(cx, cy, LAYOUT.card.w, LAYOUT.card.h, 8);
        ctx.stroke();
      }
      // mini silhouette of the building's own shape
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      roundRect(cx + 8, cy + 12, 36, 40, 5);
      ctx.fill();
      ctx.fillStyle = def.hue;
      if (def.kind === 'seller') {
        ctx.fillRect(cx + 12, cy + 22, 28, 24);
        ctx.beginPath();
        ctx.moveTo(cx + 10, cy + 22);
        ctx.lineTo(cx + 44, cy + 22);
        ctx.lineTo(cx + 38, cy + 14);
        ctx.lineTo(cx + 16, cy + 14);
        ctx.closePath();
        ctx.fill();
      } else if (def.kind === 'seat') {
        ctx.beginPath();
        ctx.moveTo(cx + 26, cy + 12);
        ctx.lineTo(cx + 42, cy + 28);
        ctx.lineTo(cx + 10, cy + 28);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(cx + 24, cy + 28, 3, 16);
      } else if (def.id === 'roastery') {
        ctx.beginPath();
        ctx.moveTo(cx + 10, cy + 26);
        ctx.lineTo(cx + 26, cy + 12);
        ctx.lineTo(cx + 42, cy + 26);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(cx + 38, cy + 8, 5, 12);
      } else {
        ctx.fillRect(cx + 22, cy + 20, 3, 22);
        ctx.fillRect(cx + 14, cy + 14, 19, 12);
      }
      text(String(i + 1), cx + 26, cy + 66, 9, C.inkFaint, 'center', '700');
      text(def.short, cx + 52, cy + 22, 13, afford ? C.white : C.inkFaint, 'left', '700');
      const note = def.kind === 'seller'
        ? `${def.price.toFixed(2)}/sale · ${def.capacity} queue`
        : def.kind === 'seat' ? `${def.seats} seats · tips` : def.demand ? `+${def.demand} demand` : 'cheaper beans';
      text(note, cx + 52, cy + 38, 9, C.inkFaint, 'left', '500');
      text(`$${def.cost}`, cx + 52, cy + 60, 15, afford ? C.gold : C.coral, 'left', '800');
      if (def.w > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        roundRect(cx + 2, cy + 2, 22, 14, 4);
        ctx.fill();
        text(`${def.w}x${def.h}`, cx + 13, cy + 13, 9, C.paperDim, 'center', '700');
      }
    });
    text('Click a card, then a sand tile · keys 1-7 pick · Esc cancels · Space opens the day', 24, MENU_Y + 100, 10, 'rgba(139,147,163,0.85)', 'left', '500');
  }

  function drawPlacementPreview() {
    if (!ui || !state.selectedDef) return;
    const def = BUILDINGS.find((d) => d.id === state.selectedDef);
    if (!def) return;
    // every slot this footprint would fit in, as a soft tint
    if (state.phase === PHASE.BUILD) {
      for (let row = 0; row < GRID.rows; row += 1) {
        for (let col = 0; col < GRID.cols; col += 1) {
          if (!worldCanPlace(def, col, row)) continue;
          ctx.fillStyle = 'rgba(63,157,106,0.07)';
          ctx.fillRect(GRID.x + col * GRID.tile + 4, GRID.y + row * GRID.tile + 4, def.w * GRID.tile - 8, def.h * GRID.tile - 8);
          ctx.strokeStyle = 'rgba(63,157,106,0.28)';
          ctx.lineWidth = 1;
          ctx.strokeRect(GRID.x + col * GRID.tile + 4.5, GRID.y + row * GRID.tile + 4.5, def.w * GRID.tile - 9, def.h * GRID.tile - 9);
        }
      }
    }
    if (!ui.hover) return;
    const ok = worldCanPlace(def, ui.hover.col, ui.hover.row);
    ctx.fillStyle = ok ? 'rgba(63,157,106,0.28)' : 'rgba(201,72,58,0.28)';
    ctx.fillRect(GRID.x + ui.hover.col * GRID.tile, GRID.y + ui.hover.row * GRID.tile, def.w * GRID.tile, def.h * GRID.tile);
    ctx.strokeStyle = ok ? C.green : C.red;
    ctx.lineWidth = 2;
    ctx.strokeRect(GRID.x + ui.hover.col * GRID.tile + 1, GRID.y + ui.hover.row * GRID.tile + 1, def.w * GRID.tile - 2, def.h * GRID.tile - 2);
    // a pointer ring on the tile under the cursor
    const hx = GRID.x + (ui.hover.col + def.w / 2) * GRID.tile;
    const hy = GRID.y + (ui.hover.row + def.h / 2) * GRID.tile;
    ctx.strokeStyle = ok ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = ok ? C.green : C.red;
    ctx.beginPath();
    ctx.arc(hx, hy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  let serviceSeconds = 2.2;
  let stockCostOf = (kind) => STOCK[kind].buy * STOCK_PACK;

  function draw(stateIn, uiIn) {
    state = stateIn;
    ui = uiIn;
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    drawSand();
    drawSea(state.clock);
    drawSun();
    drawPier();
    drawSeaEdge();
    drawLot();
    drawBoardwalk();
    drawForeground(state.clock);
    drawPalm(152, 592, 1.0);
    drawPalm(1132, 598, 0.85);

    if (state.phase === PHASE.BUILD || state.phase === PHASE.OPEN) drawPlacementPreview();
    if (state.selected) {
      const b = worldBuilding(state.selected);
      if (b) {
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 3;
        ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
      }
    }

    const sorted = [...state.buildings].sort((a, b) => a.y - b.y);
    for (const b of sorted) {
      if (b.def.id === 'roastery') drawRoasterySmoke(b, state.clock);
      drawBuilding(b);
    }
    for (const c of state.customers) drawCustomer(c);
    drawFloats();

    drawHud();
    if (state.phase !== PHASE.TITLE) {
      drawLedger();
      drawShopPanel();
      drawMessage();
    }
    if (state.phase === PHASE.BUILD || state.phase === PHASE.OPEN) drawMenu();
  }

  let worldBuilding = () => null;
  let worldCanPlace = () => false;
  function bindWorld(buildingFn, placeFn) {
    worldBuilding = buildingFn;
    worldCanPlace = placeFn;
  }
  function setDemandLabel(value) { demandLabel = value; }
  function setServiceSeconds(value) { serviceSeconds = Math.max(0.3, value); }
  function setStockCost(fn) { stockCostOf = fn; }

  return { draw, resize, toLogical, setDemandLabel, setServiceSeconds, setStockCost, bindWorld, ctx };
}
