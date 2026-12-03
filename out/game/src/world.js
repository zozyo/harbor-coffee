// The shop's state, with no drawing and no browser in it: the lot, the buildings on it, the
// customers walking the boardwalk, the day's ledger and the reputation that pulls the next crowd
// in. sim.js reads and writes this; render.js only reads it.
import {
  BUILDINGS, BUILDING_BY_ID, DAY_NAMES, GRID, GRID_W, START_BEANS, START_MONEY,
  START_PASTRY, START_REP,
} from './config.js';

export const PHASE = { TITLE: 'title', BUILD: 'build', OPEN: 'open', REPORT: 'report', OVER: 'over' };

export const TILE = { SAND: 0, SEA: 1, BOARD: 2, PLAZA: 3, BUILD: 4 };

/** Customer moods, in the order a visit moves through them. */
export const MOOD = { WALK: 'walk', QUEUE: 'queue', ORDER: 'order', EAT: 'eat', LEAVE: 'leave', ANGRY: 'angry' };

export const EV = {
  SALE: 1,
  LOST: 2,
  ANGRY: 4,
  DAY_END: 8,
  ENTER: 16,
};

const COATS = ['#c95f4a', '#4a7fb5', '#5aa06a', '#c9a24a', '#8a6bb0', '#3f8f8f', '#b5577f', '#7a7f4a'];
const SKINS = ['#f0c9a4', '#d9a678', '#b07a4e', '#8a5a36', '#f4dcc2'];

export function createWorld(random) {
  const state = {
    phase: PHASE.TITLE,
    day: 1,
    dayIndex: 0,
    clock: 0,
    money: START_MONEY,
    rep: START_REP,
    beans: START_BEANS,
    pastries: START_PASTRY,
    baristas: 0,
    weather: 'sunny',
    tiles: [],
    buildings: [],
    customers: [],
    floats: [],
    ledger: emptyLedger(),
    history: [],
    lastReport: null,
    selected: null,
    selectedDef: null,
    hover: null,
    spawnTimer: 0,
    spawnEvery: 1,
    served: 0,
    lost: 0,
    angry: 0,
    tips: 0,
    nextId: 1,
    flash: 0,
  };

  for (let row = 0; row < GRID.rows; row += 1) {
    for (let col = 0; col < GRID.cols; col += 1) {
      const kind = row === GRID.boardRow ? TILE.BOARD : TILE.SAND;
      state.tiles.push({ col, row, kind, building: null });
    }
  }

  function reset() {
    state.phase = PHASE.TITLE;
    state.day = 1;
    state.dayIndex = 0;
    state.clock = 0;
    state.money = START_MONEY;
    state.rep = START_REP;
    state.beans = START_BEANS;
    state.pastries = START_PASTRY;
    state.baristas = 0;
    state.weather = 'sunny';
    state.buildings = [];
    state.customers = [];
    state.floats = [];
    state.ledger = emptyLedger();
    state.history = [];
    state.lastReport = null;
    state.selected = null;
    state.selectedDef = null;
    state.hover = null;
    state.spawnTimer = 0;
    state.spawnEvery = 1;
    state.served = 0;
    state.lost = 0;
    state.angry = 0;
    state.tips = 0;
    state.nextId = 1;
    state.flash = 0;
    for (const tile of state.tiles) {
      tile.kind = tile.row === GRID.boardRow ? TILE.BOARD : TILE.SAND;
      tile.building = null;
    }
  }

  /** The tile under a point in logical pixels, or null off the lot. */
  function tileAt(x, y) {
    const col = Math.floor((x - GRID.x) / GRID.tile);
    const row = Math.floor((y - GRID.y) / GRID.tile);
    if (col < 0 || row < 0 || col >= GRID.cols || row >= GRID.rows) return null;
    return state.tiles[row * GRID.cols + col];
  }

  function tileOf(col, row) {
    if (col < 0 || row < 0 || col >= GRID.cols || row >= GRID.rows) return null;
    return state.tiles[row * GRID.cols + col];
  }

  /** Whether a building of `def` fits with its top-left at (col, row): sand only, nothing built. */
  function canPlace(def, col, row) {
    if (col < 0 || row < 0 || col + def.w > GRID.cols || row + def.h > GRID.rows) return false;
    for (let r = row; r < row + def.h; r += 1) {
      for (let c = col; c < col + def.w; c += 1) {
        const tile = tileOf(c, r);
        if (tile === null || tile.kind !== TILE.SAND || tile.building !== null) return false;
      }
    }
    return true;
  }

  function place(def, col, row) {
    const building = {
      id: state.nextId++, def, col, row, level: 1, progress: 0, queue: [],
      x: GRID.x + col * GRID.tile, y: GRID.y + row * GRID.tile,
      w: def.w * GRID.tile, h: def.h * GRID.tile,
      served: 0, earned: 0,
    };
    for (let r = row; r < row + def.h; r += 1) {
      for (let c = col; c < col + def.w; c += 1) {
        const tile = tileOf(c, r);
        tile.kind = TILE.BUILD;
        tile.building = building;
      }
    }
    state.buildings.push(building);
    return building;
  }

  function buildingById(id) {
    for (const b of state.buildings) if (b.id === id) return b;
    return null;
  }

  /** Sellers that can take an order right now, cheapest queue first. */
  function openSellers() {
    const open = [];
    for (const b of state.buildings) {
      if (b.def.kind !== 'seller') continue;
      if (b.queue.length >= capacityOf(b)) continue;
      open.push(b);
    }
    open.sort((a, b) => a.queue.length - b.queue.length);
    return open;
  }

  function capacityOf(building) {
    return Math.round(building.def.capacity * (building.level > 1 ? 2 : 1));
  }

  function seatsOf() {
    let seats = 0;
    for (const b of state.buildings) {
      if (b.def.kind === 'seat') seats += b.def.seats * (b.level > 1 ? 2 : 1);
    }
    return seats;
  }

  function demandBoost() {
    let boost = 0;
    for (const b of state.buildings) if (b.def.demand) boost += b.def.demand * (b.level > 1 ? 1.5 : 1);
    return boost;
  }

  function priceBonus() {
    let bonus = 0;
    for (const b of state.buildings) if (b.def.priceBonus) bonus += b.def.priceBonus * (b.level > 1 ? 1.5 : 1);
    return bonus;
  }

  function repBonus() {
    let bonus = 0;
    for (const b of state.buildings) if (b.def.rep) bonus += b.def.rep * b.level;
    return bonus;
  }

  function stockOf(kind) {
    return kind === 'beans' ? state.beans : state.pastries;
  }

  function addStock(kind, amount) {
    if (kind === 'beans') state.beans = Math.max(0, state.beans + amount);
    else state.pastries = Math.max(0, state.pastries + amount);
  }

  function spend(amount, capex = false) {
    state.money -= amount;
    if (capex) state.ledger.capex += amount;
    else state.ledger.expense += amount;
  }

  function earn(amount, category) {
    state.money += amount;
    state.ledger.income += amount;
    if (category) state.ledger[category] += amount;
  }

  function float(text, x, y, color, size) {
    state.floats.push({ text, x, y, color, size: size ?? 20, life: 0, ttl: 1.5, toMoney: text.startsWith('+') });
  }

  function newCustomer(wants) {
    const id = state.nextId++;
    return {
      id,
      mood: MOOD.WALK,
      x: -30,
      y: GRID.y + GRID.boardRow * GRID.tile + GRID.tile * 0.55,
      tx: 0, ty: 0,
      path: [],
      target: null,
      wants: wants ?? random.pick(['beans', 'pastries', 'beans', 'beans']),
      patience: 24,
      wait: 0,
      eat: 0,
      coat: random.pick(COATS),
      skin: random.pick(SKINS),
      hat: random.chance(0.35),
      bob: random.range(0, Math.PI * 2),
      seat: null,
      speed: random.range(0.86, 1.12),
      spent: 0,
    };
  }

  return {
    state, reset, tileAt, tileOf, canPlace, place, buildingById,
    openSellers, capacityOf, seatsOf, demandBoost, priceBonus, repBonus,
    stockOf, addStock, spend, earn, float, newCustomer,
  };
}

export function emptyLedger() {
  return {
    income: 0, expense: 0, capex: 0, beans: 0, pastries: 0, tips: 0,
    rent: 0, wages: 0, stockCost: 0, served: 0, lost: 0, angry: 0, repStart: 0,
  };
}

export function dayName(dayIndex) {
  return DAY_NAMES[dayIndex % 7];
}

export function isWeekend(dayIndex) {
  const name = DAY_NAMES[dayIndex % 7];
  return name === 'Sat' || name === 'Sun';
}

/** The grid's pixel bounds, for the renderer and for clamping the pointer. */
export const LOT = { x: GRID.x, y: GRID.y, w: GRID_W, h: GRID.rows * GRID.tile };

export function defOf(id) {
  return BUILDING_BY_ID[id];
}

export { BUILDINGS };
