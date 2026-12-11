/**
 * Deterministic pseudo-random numbers (mulberry32), so that a randomised test which fails
 * can be replayed exactly from its seed.
 */
export function createRandom(seed) {
  let state = seed >>> 0;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }

  function integer(min, max) {
    return min + Math.floor(next() * (max - min + 1));
  }

  function shuffle(items) {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapWith = integer(0, index);
      [shuffled[index], shuffled[swapWith]] = [shuffled[swapWith], shuffled[index]];
    }
    return shuffled;
  }

  /** Splits total into `parts` non-negative integers that add up to it exactly. */
  function partition(total, parts) {
    const cuts = Array.from({ length: parts - 1 }, () => integer(0, total)).sort((a, b) => a - b);
    const bounds = [0, ...cuts, total];
    return bounds.slice(1).map((bound, index) => bound - bounds[index]);
  }

  return { integer, shuffle, partition };
}

/** A valid, lowercase ObjectId-shaped id whose sort order follows `n`. */
export function fakeId(n) {
  return n.toString(16).padStart(24, '0');
}
