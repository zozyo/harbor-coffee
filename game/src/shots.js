// The screenshot scenes behind ?shot=title|build|shop|profit. Each plays the real rules forward
// from a fresh shop so the frame is what a short session really looks like, and the same seed
// always gives the same frame.

import { PHASE } from './world.js';

const SHOP_LAYOUT = [
  ['sign', 0, 0], ['espresso', 1, 0], ['pastry', 2, 0], ['seating', 3, 0],
  ['roastery', 5, 0], ['coldbrew', 1, 1], ['terrace', 3, 1], ['seating', 6, 1],
  ['espresso', 1, 2], ['pastry', 2, 2], ['terrace', 4, 2],
  ['coldbrew', 1, 3], ['seating', 3, 3], ['sign', 5, 3], ['pastry', 6, 3], ['seating', 0, 3],
];

/** Put a full shop on the lot; the build spend stays out of the day's ledger. */
function furnish(sim, world) {
  world.state.money = 4000;
  for (const [id, col, row] of SHOP_LAYOUT) sim.build(id, col, row);
  sim.buyStock('beans', 3);
  sim.buyStock('pastries', 2);
  sim.hire();
  sim.beginDay();
}

/** Stage `name` on `world` and return the screen to draw over it. */
export function stageShot(name, world, sim, hud) {
  const { state } = world;
  world.reset();
  hud.ui.selectedDef = null;
  state.selectedDef = null;

  if (name === 'title') {
    // a furnished shop behind the card, but the HUD reads like a fresh game
    sim.beginDay();
    furnish(sim, world);
    sim.startDay();
    sim.fastForward(8);
    state.money = 520;
    state.rep = 55;
    state.day = 1;
    state.dayIndex = 0;
    state.phase = PHASE.TITLE;
    return { screen: PHASE.TITLE };
  }

  if (name === 'build') {
    state.day = 3;
    state.dayIndex = 3;
    state.rep = 60;
    sim.beginDay();
    furnish(sim, world);
    state.money = 640;
    state.phase = PHASE.BUILD;
    hud.ui.selectedDef = 'terrace';
    state.selectedDef = 'terrace';
    hud.ui.hover = { col: 6, row: 2 };
    hud.ui.hoverCard = 'terrace';
    state.hover = hud.ui.hover;
    state.floats.length = 0;
    return { screen: PHASE.BUILD };
  }

  if (name === 'shop') {
    state.day = 4;
    // Three closed days behind us, so the week's goal bar has something to show.
    state.history = [
      { day: 1, net: 118, income: 402, expense: 284 },
      { day: 2, net: 206, income: 518, expense: 312 },
      { day: 3, net: 174, income: 466, expense: 292 },
    ];
    state.dayIndex = 4;
    state.rep = 68;
    sim.beginDay();
    furnish(sim, world);
    state.money = 780;
    sim.startDay();
    sim.fastForward(26);
    hud.ui.selectedDef = null;
    state.selectedDef = null;
    return { screen: PHASE.OPEN };
  }

  // profit: trade a full day out, then close it
  state.day = 5;
  state.dayIndex = 5;
  state.rep = 72;
  sim.beginDay();
  furnish(sim, world);
  state.money = 820;
  sim.build('espresso', 4, 2);
  sim.buyStock('beans', 3);
  sim.buyStock('pastries', 2);
  sim.beginDay();
  sim.startDay();
  while (state.phase === PHASE.OPEN) sim.step(1 / 60);
  return { screen: PHASE.REPORT };
}
