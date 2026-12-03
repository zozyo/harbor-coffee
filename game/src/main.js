// Boot, input and the one loop. The world advances in fixed 1/60 s steps (several in a slow frame,
// none in a fast one); the renderer paints what is there. Screens: title, build (plan the day),
// open (customers trade), report (the day's profit), over (the season's end).
//
// ?seed=N fixes the weather and the crowd. ?shot=title|shop|build|profit stages that scene from a
// fresh shop and sets window.__shotReady once two frames are painted, for the screenshot script.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { EV, PHASE, createWorld } from './world.js';
import { createSim } from './sim.js';
import { createRenderer, LAYOUT } from './render.js';
import { createHud } from './hud.js';
import { REPORT_BUTTON, TITLE_BUTTON, drawOver, drawReport, drawTitle } from './screens.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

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

function announce(message) {
  status.textContent = message;
}

let screen = PHASE.TITLE;
let accumulator = 0;
let last = performance.now();
let clock = 0;

function refreshDemand() {
  renderer.setDemandLabel(String(sim.demandToday()));
}

function startGame() {
  world.reset();
  sim.beginDay();
  screen = PHASE.BUILD;
  state.phase = PHASE.BUILD;
  accumulator = 0;
  refreshDemand();
  announce('Build phase. Click a card, then a sand tile. Space opens the day.');
}

function openDay() {
  sim.startDay();
  screen = PHASE.OPEN;
  state.phase = PHASE.OPEN;
  refreshDemand();
  announce(`Day ${state.day}, ${state.weather}. The shop is open.`);
}

function closeDay() {
  sim.endDay();
  screen = PHASE.REPORT;
  state.phase = PHASE.REPORT;
  announce(`Day ${state.day} closed. Net ${state.lastReport.net >= 0 ? 'profit' : 'loss'} ${Math.abs(Math.round(state.lastReport.net))} dollars.`);
}

function advanceDay() {
  if (state.day >= 7) {
    screen = PHASE.OVER;
    state.phase = PHASE.OVER;
    announce('The week is over.');
    return;
  }
  sim.nextDay();
  screen = PHASE.BUILD;
  state.phase = PHASE.BUILD;
  refreshDemand();
  announce(`Day ${state.day}. Build, then open.`);
}

function step() {
  if (screen === PHASE.OPEN) {
    const events = sim.step(STEP);
    if (events & EV.DAY_END) closeDay();
    refreshDemand();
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
  if (screen === PHASE.TITLE) drawTitle(renderer.ctx, state, clock);
  if (screen === PHASE.REPORT && state.lastReport) drawReport(renderer.ctx, state.lastReport, clock);
  if (screen === PHASE.OVER) drawOver(renderer.ctx, state);
}

function pointer(clientX, clientY) {
  return renderer.toLogical(clientX, clientY);
}

canvas.addEventListener('pointermove', (event) => {
  const p = pointer(event.clientX, event.clientY);
  hud.onMove(p.x, p.y);
});

canvas.addEventListener('pointerdown', (event) => {
  const p = pointer(event.clientX, event.clientY);
  if (screen === PHASE.TITLE) {
    if (hit(TITLE_BUTTON, p)) startGame();
    return;
  }
  if (screen === PHASE.REPORT) {
    if (hit(REPORT_BUTTON, p)) advanceDay();
    return;
  }
  if (screen === PHASE.BUILD && hit(LAYOUT.openButton, p)) {
    openDay();
    return;
  }
  hud.onClick(p.x, p.y);
});

function hit(rect, p) {
  return p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
}

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === ' ' || key === 'Enter') {
    event.preventDefault();
    if (screen === PHASE.TITLE) startGame();
    else if (screen === PHASE.BUILD) openDay();
    else if (screen === PHASE.REPORT) advanceDay();
    return;
  }
  if (screen === PHASE.BUILD || screen === PHASE.OPEN) hud.onKey(key);
});

window.addEventListener('resize', () => renderer.resize());

// ---- screenshots ----

function runShot(name) {
  const scene = stageShot(name, world, sim, hud);
  refreshDemand();
  renderer.resize();
  let painted = 0;
  function paintShot() {
    renderer.draw(world.state, hud.ui);
    if (scene.screen === PHASE.TITLE) drawTitle(renderer.ctx, world.state, clock);
    else if (scene.screen === PHASE.REPORT) drawReport(renderer.ctx, world.state.lastReport, clock);
    else if (scene.screen === PHASE.OVER) drawOver(renderer.ctx, world.state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintShot);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintShot);
}

if (shot) {
  renderer.resize();
  runShot(shot);
} else {
  renderer.resize();
  world.reset();
  announce('Harbor Coffee. Press Space or click to open the shop.');
  requestAnimationFrame(frame);
}
