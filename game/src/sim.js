// The economy and the customers: one fixed step advances the clock, lets people in, walks them
// along the boardwalk, serves them at a counter, seats them, and closes the day with a ledger.
// It reads and writes world.state and returns event bit flags; it never draws.
import {
  BARISTA_SPEED, BUILDING_BY_ID, CUSTOMER_SPEED, DAY_SECONDS, DEMAND_BASE,
  DEMAND_PER_REP, GRID, GRID_W, RENT, REP_ANGRY, REP_LOST, REP_SERVED, STOCK, STOCK_PACK, WAGE,
  WEEKEND_MULT, WEATHER, WEATHER_ROLL,
} from './config.js';
import { EV, MOOD, PHASE, emptyLedger, isWeekend } from './world.js';

const QUEUE_GAP = 26;
const BOARD_Y = GRID.y + GRID.boardRow * GRID.tile + GRID.tile * 0.62;
const EAT_MIN = 3.2;
const EAT_MAX = 6.5;
const WALK_SPEED = CUSTOMER_SPEED;

export function createSim(world, random) {
  const { state } = world;

  /** How many people want to come today, before the weather. */
  function demandToday() {
    let demand = DEMAND_BASE + state.rep * DEMAND_PER_REP + world.demandBoost();
    if (isWeekend(state.dayIndex)) demand *= WEEKEND_MULT;
    demand *= WEATHER[state.weather].mult;
    return Math.max(3, Math.round(demand));
  }

  function serviceTime(building) {
    const speed = 1 + state.baristas * BARISTA_SPEED;
    const level = building.level > 1 ? 1.5 : 1;
    return building.def.service / (speed * level);
  }

  function unitPrice(building) {
    const level = building.level > 1 ? 1.25 : 1;
    return building.def.price * (1 + world.priceBonus()) * level;
  }

  function rollWeather() {
    state.weather = random.weighted(WEATHER_ROLL);
  }

  /** Fresh ledger for the day about to be planned; called when a day begins, before building. */
  function beginDay() {
    state.ledger = emptyLedger();
    state.ledger.repStart = state.rep;
    // fixed costs are committed up front so the live net is honest all day
    state.ledger.rent = RENT;
    state.ledger.wages = state.baristas * WAGE;
    state.ledger.expense = state.ledger.rent + state.ledger.wages;
    state.served = 0;
    state.lost = 0;
    state.angry = 0;
    state.tips = 0;
  }

  function startDay() {
    rollWeather();
    state.phase = PHASE.OPEN;
    state.clock = 0;
    state.served = 0;
    state.lost = 0;
    state.angry = 0;
    state.tips = 0;
    state.spawnTimer = 0.8;
    const target = demandToday();
    state.spawnEvery = Math.max(0.55, DAY_SECONDS / Math.max(1, target));
    state.customers.length = 0;
    for (const b of state.buildings) {
      b.progress = 0;
      b.dry = false;
      b.queue.length = 0;
      b.served = 0;
      b.earned = 0;
    }
  }

  function endDay() {
    const l = state.ledger;
    // anyone still in the shop when the doors shut went unserved
    for (const customer of state.customers) {
      if (customer.mood === MOOD.LEAVE || customer.mood === MOOD.ANGRY) continue;
      l.lost += 1;
      state.lost += 1;
    }
    l.dry = state.beans <= 0 || state.pastries <= 0;
    l.queueLost = l.lost - l.angry;
    // a barista hired mid-day is paid for the day
    const wages = state.baristas * WAGE;
    if (wages !== l.wages) {
      l.expense += wages - l.wages;
      l.wages = wages;
    }
    state.money -= l.rent + l.wages;
    const net = l.income - l.expense;
    const repChange = state.rep - l.repStart;
    state.lastReport = {
      day: state.day,
      dayIndex: state.dayIndex,
      weather: state.weather,
      income: l.income,
      expense: l.expense,
      capex: l.capex,
      net,
      rent: l.rent,
      wages: l.wages,
      stockCost: l.stockCost,
      beans: l.beans,
      pastries: l.pastries,
      tips: l.tips,
      served: l.served,
      lost: l.lost,
      angry: l.angry,
      dry: l.dry,
      queueLost: l.queueLost,
      repStart: l.repStart,
      repEnd: state.rep,
      repChange,
      money: state.money,
      target: demandToday(),
    };
    state.history.push(state.lastReport);
    state.phase = PHASE.REPORT;
    state.customers.length = 0;
  }

  function nextDay() {
    state.day += 1;
    state.dayIndex += 1;
    state.phase = PHASE.BUILD;
    beginDay();
  }

  /** What a case of `kind` costs today: a roastery buys beans cheaper. */
  function stockCost(kind, packs = 1) {
    let unit = STOCK[kind].buy;
    if (kind === 'beans') {
      for (const b of state.buildings) if (b.def.beans) unit *= 1 - 0.06 * b.def.beans * b.level;
    }
    return Math.round(unit * STOCK_PACK * packs * 100) / 100;
  }

  /** Buy a case of stock; returns false when the money is not there. */
  function buyStock(kind, packs = 1) {
    const cost = stockCost(kind, packs);
    if (state.money < cost) return false;
    world.spend(cost);
    state.ledger.stockCost += cost;
    world.addStock(kind, STOCK_PACK * packs);
    for (const b of state.buildings) if (b.def.stock === kind) b.dry = false;
    return true;
  }

  function build(defId, col, row) {
    const def = BUILDING_BY_ID[defId];
    if (!def || state.money < def.cost) return null;
    if (!world.canPlace(def, col, row)) return null;
    world.spend(def.cost, true);
    const building = world.place(def, col, row);
    world.float(`-$${def.cost}`, building.x + building.w / 2, building.y + 20, '#c9483a', 17);
    return building;
  }

  function upgradeCost(building) {
    return Math.round(building.def.cost * 0.85 * building.level);
  }

  function upgrade(building) {
    if (building.level >= 3) return false;
    const cost = upgradeCost(building);
    if (state.money < cost) return false;
    world.spend(cost, true);
    building.level += 1;
    world.float(`Lv${building.level}`, building.x + building.w / 2, building.y + building.h / 2, '#f0b429', 20);
    return true;
  }

  function hire() {
    if (state.money < WAGE) return false;
    state.baristas += 1;
    world.float('Hired', 250, 300, '#3f9d6a', 18);
    return true;
  }

  /**
   * Where the `index`-th person in a counter's queue stands: a line just below the counter when
   * the tile under it is free, else out on the boardwalk so the line never crosses a building.
   */
  function queueSlot(building, index) {
    const spread = Math.min(world.capacityOf(building), 6);
    const startX = building.x + building.w / 2 - ((spread - 1) * QUEUE_GAP) / 2;
    return { x: startX + index * QUEUE_GAP, y: queueY(building) };
  }

  function queueY(building) {
    const below = world.tileOf(building.col, building.row + 1);
    if (below && below.building === null && below.row !== GRID.boardRow) return building.y + building.h + 20;
    return BOARD_Y;
  }

  /** A walk along the boardwalk to `x`, then up or down to `y`. */
  function routeTo(x, y) {
    if (y === BOARD_Y) return [{ x, y }];
    return [{ x, y: BOARD_Y }, { x, y }];
  }

  function seatSpot(building, index) {
    const perRow = Math.min(building.def.seats, 3);
    const col = index % perRow;
    const rowI = Math.floor(index / perRow);
    return {
      x: building.x + 18 + col * ((building.w - 36) / Math.max(1, perRow - 1 || 1)),
      y: building.y + building.h - 16 + rowI * 18,
    };
  }

  function assignSeat(customer) {
    const seats = [];
    for (const b of state.buildings) {
      if (b.def.kind !== 'seat') continue;
      const count = b.def.seats * (b.level > 1 ? 2 : 1);
      for (let i = 0; i < count; i += 1) seats.push({ building: b, index: i });
    }
    const taken = new Set(state.customers.filter((c) => c.seat).map((c) => `${c.seat.building.id}:${c.seat.index}`));
    for (const seat of seats) {
      if (!taken.has(`${seat.building.id}:${seat.index}`)) {
        customer.seat = seat;
        return seatSpot(seat.building, seat.index);
      }
    }
    return null;
  }

  function sendToQueue(customer) {
    const open = world.openSellers().filter((b) => !b.dry);
    if (open.length === 0) {
      customer.mood = MOOD.ANGRY;
      customer.angry = true;
      customer.patience = 0;
      customer.path = [{ x: customer.x, y: BOARD_Y }, { x: -60, y: BOARD_Y }];
      state.lost += 1;
      state.ledger.lost += 1;
      state.ledger.angry += 1;
      state.rep = Math.max(0, state.rep - REP_ANGRY);
      world.float('no room', customer.x, customer.y - 40, '#c9483a', 15);
      return;
    }
    const building = open[0];
    building.queue.push(customer);
    customer.target = building;
    customer.mood = MOOD.QUEUE;
    customer.wait = 0;
    const slot = queueSlot(building, building.queue.length - 1);
    customer.path = routeTo(slot.x, slot.y);
  }

  /** Follow the customer's waypoint list; true once the last one is reached. */
  function walkToward(customer, dt) {
    if (customer.path.length === 0) return true;
    const next = customer.path[0];
    const dx = next.x - customer.x;
    const dy = next.y - customer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.5) {
      customer.x = next.x;
      customer.y = next.y;
      customer.path.shift();
      return customer.path.length === 0;
    }
    const step = Math.min(dist, WALK_SPEED * customer.speed * dt);
    customer.x += (dx / dist) * step;
    customer.y += (dy / dist) * step;
    customer.bob += dt * 9;
    return false;
  }

  function leave(customer, angry) {
    customer.mood = MOOD.LEAVE;
    customer.angry = angry;
    customer.seat = null;
    customer.path = [{ x: customer.x, y: BOARD_Y }, { x: -60, y: BOARD_Y }];
  }

  function serveFront(building) {
    const customer = building.queue.shift();
    if (!customer) return 0;
    const kind = building.def.stock;
    if (world.stockOf(kind) <= 0) {
      // the counter is dry: this guest leaves angry, and the counter stops taking orders
      customer.mood = MOOD.ANGRY;
      state.lost += 1;
      state.ledger.lost += 1;
      state.angry += 1;
      state.ledger.angry += 1;
      state.rep = Math.max(0, state.rep - REP_LOST);
      world.float('sold out', customer.x, customer.y - 40, '#c9483a', 16);
      building.dry = true;
      leave(customer, true);
      return EV.LOST | EV.ANGRY;
    }

    world.addStock(kind, -1);
    if (building.dry && world.stockOf(kind) > 0) building.dry = false;
    const price = unitPrice(building);
    world.earn(price, kind);
    state.served += 1;
    state.ledger.served += 1;
    building.served += 1;
    building.earned += price;
    customer.spent = price;
    building.queue.forEach((other, index) => {
      const slot = queueSlot(building, index);
      other.path = routeTo(slot.x, slot.y);
    });
    state.rep = Math.min(100, state.rep + REP_SERVED + world.repBonus());
    world.float(`+$${price.toFixed(2)}`, customer.x, customer.y - 34, '#f0b429', 17);
    const seat = assignSeat(customer);
    if (seat) {
      customer.mood = MOOD.EAT;
      customer.eat = random.range(EAT_MIN, EAT_MAX);
      customer.path = routeTo(seat.x, seat.y);
    } else {
      leave(customer, false);
    }
    return EV.SALE;
  }

  function updateBuildings(dt) {
    let events = 0;
    for (const building of state.buildings) {
      if (building.def.kind !== 'seller') continue;
      const front = building.queue[0];
      if (front) {
        front.mood = MOOD.ORDER;
        if (front.path.length === 0 && Math.abs(front.y - BOARD_Y) > 2) {
          front.path = routeTo(front.x, BOARD_Y);
        }
      }
      if (building.queue.length === 0) {
        building.progress = 0;
        continue;
      }
      building.progress += dt;
      if (building.progress >= serviceTime(building)) {
        building.progress = 0;
        events |= serveFront(building);
      }
    }
    return events;
  }

  function updateCustomers(dt) {
    let events = 0;
    for (let i = state.customers.length - 1; i >= 0; i -= 1) {
      const customer = state.customers[i];
      if (customer.mood === MOOD.WALK) {
        if (walkToward(customer, dt)) sendToQueue(customer);
      } else if (customer.mood === MOOD.QUEUE) {
        walkToward(customer, dt);
        customer.wait += dt;
        if (customer.wait > customer.patience) {
          const building = customer.target;
          if (building) {
            const at = building.queue.indexOf(customer);
            if (at >= 0) building.queue.splice(at, 1);
            building.queue.forEach((other, index) => {
              const slot = queueSlot(building, index);
              other.path = routeTo(slot.x, slot.y);
            });
          }
          state.lost += 1;
          state.ledger.lost += 1;
          state.rep = Math.max(0, state.rep - REP_ANGRY);
          world.float('gave up', customer.x, customer.y - 40, '#c9483a', 15);
          leave(customer, true);
          events |= EV.ANGRY;
        }
      } else if (customer.mood === MOOD.ORDER) {
        walkToward(customer, dt);
        customer.wait += dt;
      } else if (customer.mood === MOOD.EAT) {
        if (walkToward(customer, dt)) {
          customer.eat -= dt;
          if (customer.eat <= 0) {
            const tip = customer.spent * (customer.seat ? customer.seat.building.def.tip : 0);
            if (tip > 0) {
              world.earn(tip, 'tips');
              state.tips += tip;
              world.float(`+$${tip.toFixed(2)}`, customer.x, customer.y - 40, '#3f9d6a', 15);
            }
            leave(customer, false);
          }
        }
      } else if (customer.mood === MOOD.LEAVE || customer.mood === MOOD.ANGRY) {
        walkToward(customer, dt);
        if (customer.x < -20) state.customers.splice(i, 1);
      }
    }
    return events;
  }

  function spawn() {
    const customer = world.newCustomer();
    customer.y = BOARD_Y;
    customer.path = [{ x: -20, y: BOARD_Y }, { x: random.range(GRID.x + 40, GRID.x + GRID_W - 40), y: BOARD_Y }];
    state.customers.push(customer);
    return EV.ENTER;
  }

  /** One fixed step while the shop is open. */
  function step(dt) {
    if (state.phase !== PHASE.OPEN) return 0;
    let events = 0;
    state.clock += dt;
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.clock < DAY_SECONDS - 8) {
      state.spawnTimer = state.spawnEvery * random.range(0.72, 1.28);
      events |= spawn();
    }

    events |= updateBuildings(dt);
    events |= updateCustomers(dt);

    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      const float = state.floats[i];
      float.life += dt;
      if (float.life >= float.ttl) state.floats.splice(i, 1);
    }

    if (state.clock >= DAY_SECONDS - 1e-6) {
      endDay();
      events |= EV.DAY_END;
    }
    return events;
  }

  /** Run the clock forward without spawning or serving: used to stage a screenshot. */
  function fastForward(seconds) {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i += 1) step(1 / 60);
  }

  return {
    beginDay, startDay, endDay, nextDay, step, demandToday, serviceTime, unitPrice,
    buyStock, stockCost, build, upgrade, upgradeCost, hire, fastForward, queueSlot, seatSpot,
  };
}
