// A tiny seeded generator (mulberry32) so a day's weather, a customer's coat and a screenshot all
// replay the same from the same seed. Nothing here touches the browser.

export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A float in [min, max). */
    range: (min, max) => min + next() * (max - min),
    /** An integer in [min, max]. */
    int: (min, max) => Math.floor(min + next() * (max - min + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
    /** One entry of [[value, weight], ...], by weight. */
    weighted(entries) {
      let total = 0;
      for (const entry of entries) total += entry[1];
      let roll = next() * total;
      for (const entry of entries) {
        roll -= entry[1];
        if (roll <= 0) return entry[0];
      }
      return entries[entries.length - 1][0];
    },
  };
}
