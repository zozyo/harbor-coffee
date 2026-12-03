// The screenshot scenes behind ?shot=title|build|shop|profit. Each plays the real rules forward
// from a fresh shop so the frame is what a short session really looks like, and the same seed
// always gives the same frame.

import { PHASE } from './world.js';


const SHOP_LAYOUT = [
  ['sign', 4, 0], ['espresso', 1, 1], ['pastry', 2, 1], ['seating', 3, 1],
  ['coldbrew', 1, 2], ['terrace', 3, 2], ['seating', 6, 2], ['roastery', 5, 0],
];

function furnish(sim, world) {
  world.state.money = 2000;
  for (const [id, col, row] of SHOP_LAYOUT) sim.build(id, col, row);
  sim.buyStock('beans', 3);
  sim.buyStock('pastries', 2);
  sim.hire();
  // the build spend belongs to yesterday: start the shown day with a clean ledger
  sim.beginDay();
}

/** Stage `name` on `world` and return the screen to draw over it. */
export function stageShot(name, world, sim, hud) {
  const { state } = world;
  world.reset();
  hud.ui.selectedDef = null;
  state.selectedDef = null;

  if (name === 'title') {
    sim.beginDay();
    sim.startDay();
    furnish(sim, world);
    sim.fastForward(6);
    state.phase = PHASE.TITLE;
    return { screen: PHASE.TITLE };
  }

  if (name === 'build') {
    state.day = 3;
    state.dayIndex = 3;
    state.rep = 60;
    sim.beginDay();
    sim.startDay();
    furnish(sim, world);
    state.money = 640;
    state.phase = PHASE.BUILD;
    hud.ui.selectedDef = 'terrace';
    state.selectedDef = 'terrace';
    hud.ui.hover = { col: 5, row: 3 };
    state.hover = hud.ui.hover;
    state.floats.length = 0;
    return { screen: PHASE.BUILD };
  }

  if (name === 'shop') {
    state.day = 4;
    state.dayIndex = 4;
    state.rep = 68;
    sim.beginDay();
    sim.startDay();
    furnish(sim, world);
    state.money = 780;
    sim.fastForward(22);
    hud.ui.selectedDef = null;
    state.selectedDef = null;
    return { screen: PHASE.OPEN };
  }

  // profit: trade a full day out, then close it
  state.day = 5;
  state.dayIndex = 5;
  state.rep = 72;
  sim.beginDay();
  sim.startDay();
  furnish(sim, world);
  state.money = 820;
  sim.build('espresso', 4, 2);
  sim.buyStock('beans', 3);
  sim.buyStock('pastries', 2);
  while (state.phase === PHASE.OPEN) sim.step(1 / 60);
  return { screen: PHASE.REPORT };
}
