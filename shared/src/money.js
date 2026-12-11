/**
 * Money is an integer number of paise everywhere in FairShare. These helpers are the only
 * place where text typed by a person becomes an integer, or an integer becomes text, and
 * they work on digits rather than on floating-point arithmetic.
 */

// Comfortably above any household or trip expense, and small enough that an amount
// multiplied by 10000 basis points stays far inside Number.MAX_SAFE_INTEGER.
export const MAX_AMOUNT_PAISE = 1_000_000_000;

const twoDecimalPattern = /^(\d+)(?:\.(\d{1,2}))?$/;
const indianGrouping = new Intl.NumberFormat('en-IN');

export const AMOUNT_RULE = `Enter an amount from ${formatPaise(1)} to ${formatPaise(MAX_AMOUNT_PAISE)}.`;

export function isAmountPaise(value) {
  return Number.isSafeInteger(value) && value >= 1 && value <= MAX_AMOUNT_PAISE;
}

/**
 * Reads decimal text with at most two fractional digits as a count of hundredths, so
 * "12.5" becomes 1250. Grouping commas are ignored. Returns null for anything else,
 * including negative numbers and exponent notation.
 */
export function parseHundredths(text) {
  const match = twoDecimalPattern.exec(String(text).replaceAll(',', '').trim());
  if (match === null) {
    return null;
  }
  const [, whole, fraction = ''] = match;
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(hundredths) ? hundredths : null;
}

/** The inverse of parseHundredths: 1250 becomes "12.50". */
export function formatHundredths(value) {
  const { sign, whole, fraction } = splitHundredths(value);
  return `${sign}${whole}.${fraction}`;
}

export function rupeesToPaise(text) {
  return parseHundredths(text);
}

export function paiseToRupees(paise) {
  return formatHundredths(paise);
}

/** Display form with Indian digit grouping: 12345678 becomes "₹1,23,456.78". */
export function formatPaise(paise) {
  const { sign, whole, fraction } = splitHundredths(paise);
  return `${sign}₹${indianGrouping.format(whole)}.${fraction}`;
}

function splitHundredths(value) {
  const absolute = Math.abs(value);
  const remainder = absolute % 100;
  return {
    sign: value < 0 ? '-' : '',
    whole: (absolute - remainder) / 100,
    fraction: String(remainder).padStart(2, '0'),
  };
}
