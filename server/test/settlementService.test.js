import { describe, expect, it } from 'vitest';
import { simplifyDebts } from '../src/services/settlementService.js';

function userId(n) {
  return n.toString(16).padStart(24, '0');
}

function balancesOf(...nets) {
  return nets.map((netPaise, index) => ({ userId: userId(index + 1), netPaise }));
}

// The n-th of a fixed series of balance sets: between 2 and 10 people with nets from -1000 to
// +1000 paise and a last person who makes the total zero. Every fifth set repeats one amount,
// so ties between equally large creditors or debtors are exercised too.
function balanceScenario(n) {
  const count = 2 + (n % 9);
  const nets = Array.from({ length: count - 1 }, (_, index) =>
    n % 5 === 0 ? 250 : ((n * 37 + index * 101) % 2001) - 1000,
  );
  const balancing = -nets.reduce((sum, net) => sum + net, 0);
  return balancesOf(...nets, balancing);
}

function netsAfter(balances, payments) {
  const nets = new Map(balances.map(({ userId: id, netPaise }) => [id, netPaise]));
  for (const { from, to, amountPaise } of payments) {
    nets.set(from, nets.get(from) + amountPaise);
    nets.set(to, nets.get(to) - amountPaise);
  }
  return [...nets.values()];
}

describe('simplifyDebts', () => {
  it('has every debtor pay the single creditor', () => {
    const [asha, rohan, meera] = [userId(1), userId(2), userId(3)];

    expect(simplifyDebts(balancesOf(120000, -70000, -50000))).toEqual([
      { from: rohan, to: asha, amountPaise: 70000 },
      { from: meera, to: asha, amountPaise: 50000 },
    ]);
  });

  it('proposes nothing when everyone is already settled', () => {
    expect(simplifyDebts(balancesOf(0, 0, 0))).toEqual([]);
    expect(simplifyDebts([])).toEqual([]);
  });

  it('breaks ties between equal balances by the lower user id', () => {
    const [first, second, third, fourth] = [userId(1), userId(2), userId(3), userId(4)];

    expect(simplifyDebts(balancesOf(500, 500, -500, -500))).toEqual([
      { from: third, to: first, amountPaise: 500 },
      { from: fourth, to: second, amountPaise: 500 },
    ]);
  });

  it('is a heuristic: it makes four payments for +8, +6, -6, -5, -3 where three would do', () => {
    const payments = simplifyDebts(balancesOf(8, 6, -6, -5, -3));

    expect(payments).toHaveLength(4);
    expect(netsAfter(balancesOf(8, 6, -6, -5, -3), payments)).toEqual([0, 0, 0, 0, 0]);
  });

  it('refuses balances that do not sum to zero', () => {
    expect(() => simplifyDebts(balancesOf(100, -99))).toThrow(
      'Balances must sum to zero to be settled, but they sum to 1.',
    );
  });

  it('zeroes every net in at most n - 1 payments, debtor to creditor, across 100 balance sets', () => {
    for (let n = 0; n < 100; n += 1) {
      const balances = balanceScenario(n);
      const netOf = new Map(balances.map(({ userId: id, netPaise }) => [id, netPaise]));
      const unsettled = balances.filter(({ netPaise }) => netPaise !== 0).length;

      const payments = simplifyDebts(balances);

      expect(payments.length, `set ${n}`).toBeLessThanOrEqual(Math.max(unsettled - 1, 0));
      expect(
        netsAfter(balances, payments).every((net) => net === 0),
        `set ${n}`,
      ).toBe(true);
      for (const { from, to, amountPaise } of payments) {
        expect(Number.isSafeInteger(amountPaise) && amountPaise > 0, `set ${n}`).toBe(true);
        expect(netOf.get(from), `set ${n}`).toBeLessThan(0);
        expect(netOf.get(to), `set ${n}`).toBeGreaterThan(0);
      }
    }
  });
});
