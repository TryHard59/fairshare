import { describe, expect, it } from 'vitest';
import {
  MAX_AMOUNT_PAISE,
  formatPaise,
  isAmountPaise,
  paiseToRupees,
  rupeesToPaise,
} from '../src/money.js';

describe('rupeesToPaise', () => {
  it('reads rupee text with up to two decimals, grouping commas and padding as paise', () => {
    for (const [text, paise] of [
      ['12', 1200],
      ['12.5', 1250],
      ['12.05', 1205],
      ['0.01', 1],
      ['1,250.50', 125050],
      ['  7 ', 700],
      ['007.10', 710],
    ]) {
      expect(rupeesToPaise(text), JSON.stringify(text)).toBe(paise);
    }
  });

  it('rejects empty, negative, exponent, over-precise and unsafely large text', () => {
    for (const text of ['', 'abc', '1.234', '-5', '1e3', '.5', '12.', '12.5.1', '9'.repeat(20)]) {
      expect(rupeesToPaise(text), JSON.stringify(text)).toBeNull();
    }
  });
});

describe('formatPaise', () => {
  it('formats paise as rupees with Indian digit grouping and a leading sign', () => {
    for (const [paise, text] of [
      [0, '₹0.00'],
      [5, '₹0.05'],
      [125050, '₹1,250.50'],
      [123456789, '₹12,34,567.89'],
      [-250, '-₹2.50'],
    ]) {
      expect(formatPaise(paise)).toBe(text);
    }
  });
});

describe('paiseToRupees', () => {
  it('produces text that reads back as the same number of paise', () => {
    for (const paise of [0, 1, 99, 100, 1205, 125050, MAX_AMOUNT_PAISE]) {
      expect(rupeesToPaise(paiseToRupees(paise))).toBe(paise);
    }
  });
});

describe('isAmountPaise', () => {
  it('accepts whole amounts from one paise up to the maximum', () => {
    expect(isAmountPaise(1)).toBe(true);
    expect(isAmountPaise(MAX_AMOUNT_PAISE)).toBe(true);
  });

  it('rejects zero, negatives, fractions, amounts over the maximum and non-numbers', () => {
    for (const value of [0, -1, 1.5, MAX_AMOUNT_PAISE + 1, Number.NaN, '100']) {
      expect(isAmountPaise(value), JSON.stringify(value)).toBe(false);
    }
  });
});
