// Harbor Coffee — every tuning number, colour and label in one place. The game draws on a fixed
// 1280x720 logical canvas and the renderer scales it to the window, so no rule below depends on
// the screen size. Change a number here and the simulation, the HUD and the screens all follow.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Top status band and the build menu pinned to the bottom. */
export const HUD_H = 68;
export const MENU_Y = 616;
export const MENU_H = 104;

/** The lot: eight columns by five rows, the last row a boardwalk the customers walk. */
export const GRID = { cols: 8, rows: 5, tile: 84, x: 304, y: 160, boardRow: 4 };
export const GRID_W = GRID.cols * GRID.tile;
export const GRID_H = GRID.rows * GRID.tile;

/** One trading day, in seconds of real time. */
/** The week's profit target: the run is won when seven days of net beat it. */
export const GOAL = 900;

export const DAY_SECONDS = 60;

export const START_MONEY = 520;
export const START_REP = 55;
export const START_BEANS = 34;
export const START_PASTRY = 26;

/** Fixed costs charged at the close of every day. */
export const RENT = 40;
export const WAGE = 30;
export const MAX_BARISTAS = 4;

/** A barista lifts every counter's throughput and shortens every service. */
export const BARISTA_CAP = 0.22;
export const BARISTA_SPEED = 0.08;

export const CUSTOMER_SPEED = 76;

/** Reputation moves by these amounts per customer; it drives how many people turn up. */
export const REP_SERVED = 0.12;
export const REP_LOST = 0.9;
export const REP_ANGRY = 0.5;

/** The two things the shop sells through, bought by the case from the harbour supplier. */
export const STOCK = {
  beans: { label: 'Beans', buy: 1.1, price: 5.5, color: '#6b4a34' },
  pastries: { label: 'Pastries', buy: 1.0, price: 4.2, color: '#d9a441' },
};
/** Units bought per click of a stock button, and the case size a fresh shop starts with. */
export const STOCK_PACK = 10;

/**
 * The build menu. `kind` is what the building does: a seller turns stock into money, a seat gives
 * customers somewhere to linger (and a tip), a boost lifts demand or the price of everything.
 */
export const BUILDINGS = [
  { id: 'espresso', name: 'Espresso Bar', short: 'Espresso', cost: 120, w: 1, h: 1, kind: 'seller', stock: 'beans', capacity: 6, service: 1.6, price: 5.5, hue: '#c96a3f' },
  { id: 'pastry', name: 'Pastry Case', short: 'Pastry', cost: 95, w: 1, h: 1, kind: 'seller', stock: 'pastries', capacity: 5, service: 1.3, price: 4.2, hue: '#d9a441' },
  { id: 'coldbrew', name: 'Cold Brew Tap', short: 'Cold Brew', cost: 240, w: 1, h: 1, kind: 'seller', stock: 'beans', capacity: 5, service: 1.1, price: 6.5, hue: '#6b4a34' },
  { id: 'seating', name: 'Seating', short: 'Seating', cost: 60, w: 1, h: 1, kind: 'seat', seats: 3, tip: 0.14, hue: '#8f7a5c' },
  { id: 'terrace', name: 'Terrace', short: 'Terrace', cost: 160, w: 2, h: 1, kind: 'seat', seats: 6, tip: 0.20, demand: 7, hue: '#7f9c6a' },
  { id: 'roastery', name: 'Roastery', short: 'Roastery', cost: 420, w: 2, h: 1, kind: 'boost', beans: 3, priceBonus: 0.08, hue: '#8d5b4a' },
  { id: 'sign', name: 'Harbor Sign', short: 'Sign', cost: 55, w: 1, h: 1, kind: 'boost', demand: 6, rep: 0.12, hue: '#4f7f8a' },
];
export const BUILDING_BY_ID = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));

/** Weather rolls at dawn; each one scales the day's footfall. */
export const WEATHER = {
  sunny: { label: 'Sunny', mult: 1.15, sky: '#8fd3e8', sea: '#2f8fb0', tint: 'rgba(255,214,140,0.10)' },
  cloudy: { label: 'Cloudy', mult: 1.0, sky: '#b9cdd4', sea: '#3a7f96', tint: 'rgba(120,150,165,0.08)' },
  rain: { label: 'Rain', mult: 0.72, sky: '#8fa3ad', sea: '#2c6478', tint: 'rgba(70,110,130,0.14)' },
  storm: { label: 'Storm', mult: 0.55, sky: '#6f838d', sea: '#1f4f61', tint: 'rgba(40,70,85,0.20)' },
  heat: { label: 'Heatwave', mult: 1.28, sky: '#a8dcea', sea: '#3aa0bd', tint: 'rgba(255,170,90,0.12)' },
};
export const WEATHER_ROLL = [
  ['sunny', 34], ['cloudy', 26], ['rain', 18], ['heat', 14], ['storm', 8],
];

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Demand = base + reputation pull + boosts, then weather and the weekend scale it. */
export const DEMAND_BASE = 18;
export const DEMAND_PER_REP = 0.45;
export const WEEKEND_MULT = 1.3;

export const C = {
  ink: '#1e2b31',
  inkSoft: '#45606c',
  inkFaint: '#7b93a0',
  paper: '#f7f0e1',
  paperDim: '#e7dcc4',
  sand: '#eed9a6',
  sandDark: '#dcc287',
  sandLine: '#c9ab6f',
  sea: '#2f7f9e',
  seaDeep: '#1d5b78',
  seaLight: '#7fc6d4',
  foam: '#eaf7f7',
  wood: '#a9713f',
  woodDark: '#7d4f28',
  woodLight: '#c98f57',
  coral: '#e8734a',
  coralDark: '#c4552f',
  green: '#3f9d6a',
  greenDark: '#2c7a50',
  gold: '#f0b429',
  red: '#c9483a',
  white: '#fffaf0',
  shadow: 'rgba(30,43,49,0.18)',
  shadowSoft: 'rgba(30,43,49,0.09)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const SERIF = 'Georgia, "Times New Roman", serif';

/** Where the coin pop-ups fly to: the money readout in the HUD. */
export const MONEY_ANCHOR = { x: 96, y: 36 };
