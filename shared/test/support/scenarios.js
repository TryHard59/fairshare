import { MAX_AMOUNT_PAISE } from '../../src/money.js';

/** A valid, lowercase ObjectId-shaped id whose sort order follows `n`. */
export function fakeId(n) {
  return n.toString(16).padStart(24, '0');
}

const PEOPLE = Array.from({ length: 12 }, (_, n) => fakeId(n + 1));

/**
 * The n-th of a fixed series of split scenarios. Plain arithmetic on n varies the number of
 * people, the order they are listed in and the amount, from a few paise to near the maximum,
 * so a failing scenario is replayed from its number alone.
 */
export function splitScenario(n) {
  const count = 1 + ((n * 7) % PEOPLE.length);
  const offset = (n * 5) % PEOPLE.length;
  const rotated = [...PEOPLE.slice(offset), ...PEOPLE.slice(0, offset)];
  const ordered = n % 2 === 0 ? rotated : rotated.reverse();
  const amountPaise = n % 4 === 0 ? 1 + (n % 10) : 1 + ((n ** 3 * 9973) % MAX_AMOUNT_PAISE);
  return { n, users: ordered.slice(0, count), amountPaise };
}

/** Splits total into `parts` uneven, non-negative integers that add up to it exactly. */
export function partition(total, parts, n) {
  const weights = Array.from({ length: parts }, (_, index) => 1 + ((index + n) % 4));
  const weightTotal = sum(weights);
  const portions = weights.map((weight) => Math.floor((total * weight) / weightTotal));
  portions[parts - 1] += total - sum(portions);
  return portions;
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}
