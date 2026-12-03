// The clickable UI: the build menu along the bottom, the supplier panel, the ledger's upgrade and
// hire buttons, and the lot itself. It turns pointer and key input into world/sim calls and keeps
// the small bit of UI state the renderer needs (the hovered tile and the chosen building).
import { BUILDINGS, BUILDING_BY_ID, GRID, STOCK_PACK } from './config.js';
import { LAYOUT } from './render.js';
import { PHASE } from './world.js';

export function createHud(world, sim) {
  const { state } = world;
  const ui = { hover: null, hoverCard: null, selectedDef: null, message: '', messageT: 0 };

  function say(message) {
    ui.message = message;
    ui.messageT = 2.4;
  }

  function tileUnder(x, y) {
    const col = Math.floor((x - GRID.x) / GRID.tile);
    const row = Math.floor((y - GRID.y) / GRID.tile);
    if (col < 0 || row < 0 || col >= GRID.cols || row >= GRID.rows) return null;
    return { col, row };
  }

  function cardAt(x, y) {
    for (let i = 0; i < BUILDINGS.length; i += 1) {
      const cx = LAYOUT.card.x + i * (LAYOUT.card.w + LAYOUT.card.gap);
      const cy = LAYOUT.card.y;
      if (x >= cx && x <= cx + LAYOUT.card.w && y >= cy && y <= cy + LAYOUT.card.h) return BUILDINGS[i];
    }
    return null;
  }

  /** The build card under a point, for the hover glow. */
  function cardHover(x, y) {
    return cardAt(x, y)?.id ?? null;
  }

  function inRect(r, x, y) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function selectDef(id) {
    ui.selectedDef = id;
    state.selectedDef = id;
    state.selected = null;
  }

  function onMove(x, y) {
    ui.hover = tileUnder(x, y);
    ui.hoverCard = cardHover(x, y);
    state.hover = ui.hover;
  }

  function onClick(x, y) {
    if (state.phase === PHASE.TITLE || state.phase === PHASE.REPORT) return false;

    // build menu cards
    if (state.phase === PHASE.BUILD || state.phase === PHASE.OPEN) {
      const def = cardAt(x, y);
      if (def) {
        selectDef(def.id);
        return true;
      }
    }

    // supplier stock buttons
    for (const rect of LAYOUT.stockButtons) {
      if (inRect(rect, x, y)) {
        if (sim.buyStock(rect.kind)) say(`Bought ${STOCK_PACK} ${rect.kind}.`);
        else say('Not enough money.');
        return true;
      }
    }

    // hire
    if (inRect(LAYOUT.hireButton, x, y)) {
      if (state.baristas >= 4) say('Four baristas is the whole crew.');
      else if (sim.hire()) say('Barista hired — throughput up.');
      else say('Not enough money to hire.');
      return true;
    }

    // upgrade the selected building
    if (state.selected && inRect(LAYOUT.upgradeButton, x, y)) {
      const building = world.buildingById(state.selected);
      if (building) {
        if (building.level >= 3) say('Already at the top level.');
        else if (sim.upgrade(building)) say(`${building.def.short} upgraded.`);
        else say('Not enough money to upgrade.');
      }
      return true;
    }

    // the lot
    const tile = world.tileAt(x, y);
    if (tile) {
      if (tile.building) {
        state.selected = tile.building.id;
        return true;
      }
      if (ui.selectedDef && (state.phase === PHASE.BUILD || state.phase === PHASE.OPEN)) {
        const def = BUILDING_BY_ID[ui.selectedDef];
        if (state.money < def.cost) {
          say('Not enough money for that.');
          return true;
        }
        if (!world.canPlace(def, tile.col, tile.row)) {
          say('That spot is taken or off the sand.');
          return true;
        }
        sim.build(def.id, tile.col, tile.row);
        state.selected = null;
        if (state.money < def.cost) ui.selectedDef = null;
        state.selectedDef = ui.selectedDef;
        say(`${def.name} built.`);
        return true;
      }
      state.selected = null;
      return true;
    }
    return false;
  }

  function onKey(key) {
    if (key === 'Escape') {
      ui.selectedDef = null;
      state.selectedDef = null;
      state.selected = null;
      return true;
    }
    const n = Number.parseInt(key, 10);
    if (Number.isInteger(n) && n >= 1 && n <= BUILDINGS.length) {
      selectDef(BUILDINGS[n - 1].id);
      return true;
    }
    return false;
  }

  function tick(dt) {
    if (ui.messageT > 0) ui.messageT = Math.max(0, ui.messageT - dt);
  }

  return { ui, onClick, onMove, onKey, say, tick };
}

