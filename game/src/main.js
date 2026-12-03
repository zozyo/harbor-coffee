// Boot, input and the one loop. `state.phase` is the single source of truth for which screen is
// up; the world advances in fixed 1/60 s steps (several in a slow frame, none in a fast one) and
// the renderer paints what is there. Screens: title, build (plan the day), open (customers trade),
// report (the day's profit), over (the week's end).
//
// ?seed=N fixes the weather and the crowd. ?shot=title|build|shop|profit stages that scene from a
// fresh shop and sets window.__shotReady once two frames are painted.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { EV, PHASE, createWorld } from './world.js';
import { createSim } from './sim.js';
import { createRenderer, LAYOUT } from './render.js';
import { createHud } from './hud.js';
import { REPORT_BUTTON, TITLE_BUTTON, drawOver, drawReport, drawTitle } from './screens.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const LAST_DAY = 7;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const sim = createSim(world, random);
const renderer = createRenderer(canvas);
const hud = createHud(world, sim);
const { state } = world;

renderer.bindWorld(world.buildingById, world.canPlace);
renderer.setStockCost((kind) => sim.stockCost(kind));

let accumulator = 0;
let last = performance.now();
let clock = 0;

function announce(message) {
  status.textContent = message;
}

/** Push the numbers the renderer cannot derive itself (demand, service time) into it. */
function refreshReadouts() {
  renderer.setDemandLabel(String(sim.demandToday()));
  const fastest = state.buildings.reduce(
    (min, b) => (b.def.kind === 'seller' ? Math.min(min, sim.serviceTime(b)) : min), 99,
  );
  renderer.setServiceSeconds(fastest);
}

function setPhase(phase) {
  state.phase = phase;
}

function startGame() {
  world.reset();
  sim.beginDay();
  setPhase(PHASE.BUILD);
  accumulator = 0;
  refreshReadouts();
  hud.say('Click a card, then a sand tile.');
  announce('Build phase. Click a card, then a sand tile. Space opens the day.');
}

function openDay() {
  sim.startDay();
  setPhase(PHASE.OPEN);
  refreshReadouts();
  announce(`Day ${state.day}, ${state.weather}. The shop is open.`);
}

function closeDay() {
  sim.endDay();
  setPhase(PHASE.REPORT);
  refreshReadouts();
  const net = state.lastReport.net;
  announce(`Day ${state.day} closed. Net ${net >= 0 ? 'profit' : 'loss'} ${Math.abs(Math.round(net))} dollars.`);
}

function advanceDay() {
  if (state.day >= LAST_DAY) {
    setPhase(PHASE.OVER);
    announce('The week is over.');
    return;
  }
  sim.nextDay();
  setPhase(PHASE.BUILD);
  refreshReadouts();
  announce(`Day ${state.day}. Build, then open.`);
}

function step() {
  if (state.phase === PHASE.OPEN) {
    const events = sim.step(STEP);
    if (events & EV.DAY_END) closeDay();
    else refreshReadouts();
  }
  hud.tick(STEP);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  clock += dt;
  accumulator += dt;
  while (accumulator >= STEP) {
    step();
    accumulator -= STEP;
  }
  paint();
}

function paint() {
  renderer.draw(state, hud.ui);
  if (state.phase === PHASE.TITLE) drawTitle(renderer.ctx, state, clock);
  else if (state.phase === PHASE.REPORT && state.lastReport) drawReport(renderer.ctx, state.lastReport);
  else if (state.phase === PHASE.OVER) drawOver(renderer.ctx, state);
}

function pointer(clientX, clientY) {
  return renderer.toLogical(clientX, clientY);
}

function hit(rect, p) {
  return p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
}

canvas.addEventListener('pointermove', (event) => {
  const p = pointer(event.clientX, event.clientY);
  hud.onMove(p.x, p.y);
});

canvas.addEventListener('pointerdown', (event) => {
  const p = pointer(event.clientX, event.clientY);
  if (state.phase === PHASE.TITLE) {
    if (hit(TITLE_BUTTON, p)) startGame();
    return;
  }
  if (state.phase === PHASE.REPORT) {
    if (hit(REPORT_BUTTON, p)) advanceDay();
    return;
  }
  if (state.phase === PHASE.BUILD && hit(LAYOUT.openButton, p)) {
    openDay();
    return;
  }
  hud.onClick(p.x, p.y);
});

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === ' ' || key === 'Enter') {
    event.preventDefault();
    if (state.phase === PHASE.TITLE) startGame();
    else if (state.phase === PHASE.BUILD) openDay();
    else if (state.phase === PHASE.REPORT) advanceDay();
    return;
  }
  if (state.phase === PHASE.BUILD || state.phase === PHASE.OPEN) hud.onKey(key);
});

window.addEventListener('resize', () => renderer.resize());

// A small handle for the screenshot script and for poking at a run in the console.
window.__harbor = { world, sim, hud, openDay, advanceDay, startGame };

function runShot(name) {
  const scene = stageShot(name, world, sim, hud);
  refreshReadouts();
  renderer.resize();
  let painted = 0;
  function paintShot() {
    renderer.draw(world.state, hud.ui);
    if (scene.screen === PHASE.TITLE) drawTitle(renderer.ctx, world.state, clock);
    else if (scene.screen === PHASE.REPORT) drawReport(renderer.ctx, world.state.lastReport);
    else if (scene.screen === PHASE.OVER) drawOver(renderer.ctx, world.state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintShot);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintShot);
}

renderer.resize();
if (shot) {
  runShot(shot);
} else {
  world.reset();
  announce('Harbor Coffee. Press Space or click to open the shop.');
  requestAnimationFrame(frame);
}
