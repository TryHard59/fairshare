import { describe, expect, it } from 'vitest';
import { MAX_AMOUNT_PAISE } from '../src/money.js';
import {
  SplitError,
  TOTAL_BASIS_POINTS,
  basisPointsToPercent,
  computeShares,
  findSplitIssues,
  formatBasisPoints,
  percentToBasisPoints,
} from '../src/splits.js';
import { fakeId, partition, splitScenario } from './support/scenarios.js';

const [alice, bob, chandra] = [fakeId(1), fakeId(2), fakeId(3)];

function sharesByUser(shares) {
  return Object.fromEntries(shares.map(({ user, sharePaise }) => [user, sharePaise]));
}

function totalOf(shares) {
  return shares.reduce((total, { sharePaise }) => total + sharePaise, 0);
}

function issuesOf(input) {
  expect(() => computeShares(input)).toThrow(SplitError);
  return findSplitIssues(input);
}

describe('computeShares with EQUAL', () => {
  it('gives the leftover paise to the lowest user ids, whatever the input order', () => {
    const shares = computeShares({
      amountPaise: 100,
      splitType: 'EQUAL',
      participants: [{ user: chandra }, { user: alice }, { user: bob }],
    });

    expect(sharesByUser(shares)).toEqual({ [alice]: 34, [bob]: 33, [chandra]: 33 });
    expect(shares.map((share) => share.user)).toEqual([chandra, alice, bob]);
  });

  it('splits one paise across three people as 1, 0, 0', () => {
    const shares = computeShares({
      amountPaise: 1,
      splitType: 'EQUAL',
      participants: [{ user: bob }, { user: chandra }, { user: alice }],
    });

    expect(sharesByUser(shares)).toEqual({ [alice]: 1, [bob]: 0, [chandra]: 0 });
  });

  it('gives the whole amount to a single participant', () => {
    expect(
      computeShares({ amountPaise: 999, splitType: 'EQUAL', participants: [{ user: bob }] }),
    ).toEqual([{ user: bob, sharePaise: 999 }]);
  });
});

describe('computeShares with EXACT', () => {
  it('keeps the shares exactly as given', () => {
    const shares = computeShares({
      amountPaise: 1000,
      splitType: 'EXACT',
      participants: [
        { user: alice, sharePaise: 700 },
        { user: bob, sharePaise: 300 },
        { user: chandra, sharePaise: 0 },
      ],
    });

    expect(sharesByUser(shares)).toEqual({ [alice]: 700, [bob]: 300, [chandra]: 0 });
  });

  it('rejects shares one paise short of or over the total instead of fixing them', () => {
    for (const [assigned, word] of [
      [999, 'short'],
      [1001, 'over'],
    ]) {
      const issues = issuesOf({
        amountPaise: 1000,
        splitType: 'EXACT',
        participants: [
          { user: alice, sharePaise: assigned - 400 },
          { user: bob, sharePaise: 400 },
        ],
      });

      expect(issues).toHaveLength(1);
      expect(issues[0].path).toEqual(['splits']);
      expect(issues[0].message).toContain('Splits must sum to the total of ₹10.00');
      expect(issues[0].message).toContain(`₹0.01 ${word}`);
    }
  });

  it('rejects a share that is negative or fractional', () => {
    const issues = issuesOf({
      amountPaise: 1000,
      splitType: 'EXACT',
      participants: [
        { user: alice, sharePaise: -100 },
        { user: bob, sharePaise: 1100.5 },
      ],
    });

    expect(issues.map((issue) => issue.path)).toEqual([
      ['splits', 0, 'sharePaise'],
      ['splits', 1, 'sharePaise'],
    ]);
  });
});

describe('computeShares with PERCENT', () => {
  it('hands the leftover paise to the largest remainder', () => {
    const shares = computeShares({
      amountPaise: 100,
      splitType: 'PERCENT',
      participants: [
        { user: alice, basisPoints: 3333 },
        { user: bob, basisPoints: 3333 },
        { user: chandra, basisPoints: 3334 },
      ],
    });

    expect(sharesByUser(shares)).toEqual({ [alice]: 33, [bob]: 33, [chandra]: 34 });
    expect(shares.map((share) => share.basisPoints)).toEqual([3333, 3333, 3334]);
  });

  it('breaks a tie between equal remainders by the lower user id', () => {
    const shares = computeShares({
      amountPaise: 1,
      splitType: 'PERCENT',
      participants: [
        { user: bob, basisPoints: 5000 },
        { user: alice, basisPoints: 5000 },
      ],
    });

    expect(sharesByUser(shares)).toEqual({ [alice]: 1, [bob]: 0 });
  });

  it('rejects basis points that sum to one short of or over 10000', () => {
    for (const total of [9999, 10001]) {
      const issues = issuesOf({
        amountPaise: 1000,
        splitType: 'PERCENT',
        participants: [
          { user: alice, basisPoints: 5000 },
          { user: bob, basisPoints: total - 5000 },
        ],
      });

      expect(issues).toEqual([
        {
          path: ['splits'],
          message: `Percentages must add up to 100%. They add up to ${formatBasisPoints(total)}.`,
        },
      ]);
    }
  });

  it('rejects a single portion above 100 percent', () => {
    const issues = issuesOf({
      amountPaise: 1000,
      splitType: 'PERCENT',
      participants: [
        { user: alice, basisPoints: 10001 },
        { user: bob, basisPoints: -1 },
      ],
    });

    expect(issues.map((issue) => issue.path)).toEqual([
      ['splits', 0, 'basisPoints'],
      ['splits', 1, 'basisPoints'],
    ]);
  });
});

describe('computeShares rejects malformed splits', () => {
  it('rejects an amount that is not a whole number of paise within range', () => {
    for (const amountPaise of [0, -100, 10.5, MAX_AMOUNT_PAISE + 1]) {
      const issues = issuesOf({ amountPaise, splitType: 'EQUAL', participants: [{ user: alice }] });

      expect(issues[0].path, `amount ${amountPaise}`).toEqual(['amountPaise']);
    }
  });

  it('rejects an unknown split type', () => {
    const issues = issuesOf({
      amountPaise: 100,
      splitType: 'SHARES',
      participants: [{ user: alice }],
    });

    expect(issues[0].path).toEqual(['splitType']);
  });

  it('rejects an empty participant list', () => {
    const issues = issuesOf({ amountPaise: 100, splitType: 'EQUAL', participants: [] });

    expect(issues[0]).toEqual({
      path: ['splits'],
      message: 'Choose at least one person to share this expense.',
    });
  });

  it('rejects a missing or non-array participant list exactly as it does an empty one', () => {
    const emptyListIssues = findSplitIssues({
      amountPaise: 100,
      splitType: 'EQUAL',
      participants: [],
    });
    for (const participants of [null, undefined, {}, 'alice']) {
      const issues = issuesOf({ amountPaise: 100, splitType: 'EQUAL', participants });

      expect(issues, `participants ${JSON.stringify(participants)}`).toEqual(emptyListIssues);
    }
  });

  it('rejects the same person appearing twice', () => {
    const issues = issuesOf({
      amountPaise: 100,
      splitType: 'EQUAL',
      participants: [{ user: alice }, { user: bob }, { user: alice }],
    });

    expect(issues).toEqual([
      { path: ['splits', 2, 'user'], message: 'This person is already in the split.' },
    ]);
  });

  it('reports nothing for a valid split', () => {
    expect(
      findSplitIssues({ amountPaise: 100, splitType: 'EQUAL', participants: [{ user: alice }] }),
    ).toEqual([]);
  });

  it('throws a SplitError whose message is the first issue', () => {
    expect(() => computeShares({ amountPaise: 100, splitType: 'EQUAL', participants: [] })).toThrow(
      'Choose at least one person to share this expense.',
    );
  });
});

describe('the sum invariant over generated splits', () => {
  const scenarios = Array.from({ length: 100 }, (_, n) => splitScenario(n));

  it('holds for EQUAL in 100 scenarios, with no two shares more than one paise apart', () => {
    for (const { n, users, amountPaise } of scenarios) {
      const shares = computeShares({
        amountPaise,
        splitType: 'EQUAL',
        participants: users.map((user) => ({ user })),
      });
      const values = shares.map((share) => share.sharePaise);

      expect(totalOf(shares), `scenario ${n}`).toBe(amountPaise);
      expect(Math.max(...values) - Math.min(...values), `scenario ${n}`).toBeLessThanOrEqual(1);
    }
  });

  it('holds for EXACT in 100 scenarios', () => {
    for (const { n, users, amountPaise } of scenarios) {
      const portions = partition(amountPaise, users.length, n);
      const shares = computeShares({
        amountPaise,
        splitType: 'EXACT',
        participants: users.map((user, position) => ({ user, sharePaise: portions[position] })),
      });

      expect(totalOf(shares), `scenario ${n}`).toBe(amountPaise);
    }
  });

  it('holds for PERCENT in 100 scenarios, with every share within one paise of exact', () => {
    for (const { n, users, amountPaise } of scenarios) {
      const portions = partition(TOTAL_BASIS_POINTS, users.length, n);
      const shares = computeShares({
        amountPaise,
        splitType: 'PERCENT',
        participants: users.map((user, position) => ({ user, basisPoints: portions[position] })),
      });

      expect(totalOf(shares), `scenario ${n}`).toBe(amountPaise);
      for (const { sharePaise, basisPoints } of shares) {
        const distanceFromExact = Math.abs(
          sharePaise * TOTAL_BASIS_POINTS - amountPaise * basisPoints,
        );
        expect(distanceFromExact, `scenario ${n}`).toBeLessThan(TOTAL_BASIS_POINTS);
      }
    }
  });
});

describe('percentage text', () => {
  it('reads percentage text as basis points and writes it back the same way', () => {
    for (const [text, basisPoints] of [
      ['33.33', 3333],
      ['50', 5000],
      ['0.5', 50],
      ['100', 10000],
    ]) {
      expect(percentToBasisPoints(text), text).toBe(basisPoints);
      expect(basisPointsToPercent(basisPoints), text).toBe(text);
    }
  });

  it('formats basis points for display', () => {
    expect(formatBasisPoints(3330)).toBe('33.3%');
    expect(formatBasisPoints(0)).toBe('0%');
  });
});
