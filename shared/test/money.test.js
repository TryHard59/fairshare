import { describe, expect, it } from 'vitest';
import {
  MAX_AMOUNT_PAISE,
  formatPaise,
  isAmountPaise,
  paiseToRupees,
  rupeesToPaise,
} from '../src/money.js';

describe('rupeesToPaise', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.05', 1205],
    ['0.01', 1],
    ['1,250.50', 125050],
    ['  7 ', 700],
    ['007.10', 710],
  ])('reads %j as %i paise', (text, paise) => {
    expect(rupeesToPaise(text)).toBe(paise);
  });

  it.each(['', 'abc', '1.234', '-5', '1e3', '.5', '12.', '12.5.1', '9'.repeat(20)])(
    'rejects %j',
    (text) => {
      expect(rupeesToPaise(text)).toBeNull();
    },
  );
});

describe('formatPaise', () => {
  it.each([
    [0, '₹0.00'],
    [5, '₹0.05'],
    [125050, '₹1,250.50'],
    [123456789, '₹12,34,567.89'],
    [-250, '-₹2.50'],
  ])('formats %i paise as %s', (paise, text) => {
    expect(formatPaise(paise)).toBe(text);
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

  it.each([0, -1, 1.5, MAX_AMOUNT_PAISE + 1, Number.NaN, '100'])('rejects %j', (value) => {
    expect(isAmountPaise(value)).toBe(false);
  });
});
