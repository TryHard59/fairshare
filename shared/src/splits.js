import {
  AMOUNT_RULE,
  formatHundredths,
  formatPaise,
  isAmountPaise,
  parseHundredths,
} from './money.js';

export const SPLIT_TYPES = Object.freeze(['EQUAL', 'EXACT', 'PERCENT']);
export const TOTAL_BASIS_POINTS = 10_000;

const shareCalculators = {
  EQUAL: splitEqually,
  EXACT: takeExactShares,
  PERCENT: splitByBasisPoints,
};

export class SplitError extends Error {
  constructor(issues) {
    super(issues[0].message);
    this.name = 'SplitError';
    this.issues = issues;
  }
}

/**
 * Turns an expense into per-person shares. Whatever the split type, the returned shares add
 * up to amountPaise exactly; input that cannot meet that is rejected with a SplitError rather
 * than adjusted.
 *
 * participants is [{ user }] for EQUAL, [{ user, sharePaise }] for EXACT and
 * [{ user, basisPoints }] for PERCENT. The result is the splits array as stored on an
 * expense, in the order the participants were given.
 */
export function computeShares({ amountPaise, splitType, participants }) {
  const issues = findSplitIssues({ amountPaise, splitType, participants });
  if (issues.length > 0) {
    throw new SplitError(issues);
  }
  return shareCalculators[splitType](amountPaise, participants);
}

/**
 * Every reason a split cannot be computed that is knowable without the group: a bad amount,
 * a missing, empty or repeated participant list, invalid portions, and portions that do not
 * add up. The request schemas and the expense form's live preview both report these, so the
 * client and the server describe the same problem in the same words.
 */
export function findSplitIssues({ amountPaise, splitType, participants }) {
  if (!isAmountPaise(amountPaise)) {
    return [issueAt(['amountPaise'], AMOUNT_RULE)];
  }
  if (!SPLIT_TYPES.includes(splitType)) {
    return [issueAt(['splitType'], 'Choose how to split this expense.')];
  }
  if (!Array.isArray(participants) || participants.length === 0) {
    return [issueAt(['splits'], 'Choose at least one person to share this expense.')];
  }
  const entryIssues = [
    ...findRepeatedPeople(participants),
    ...findInvalidPortions(splitType, participants),
  ];
  if (entryIssues.length > 0) {
    return entryIssues;
  }
  return findTotalMismatch({ amountPaise, splitType, participants });
}

export function percentToBasisPoints(text) {
  return parseHundredths(text);
}

/** 3333 becomes "33.33" and 5000 becomes "50", the form a person would type. */
export function basisPointsToPercent(basisPoints) {
  const [whole, fraction] = formatHundredths(basisPoints).split('.');
  const significantFraction = fraction.replace(/0+$/, '');
  return significantFraction === '' ? whole : `${whole}.${significantFraction}`;
}

export function formatBasisPoints(basisPoints) {
  return `${basisPointsToPercent(basisPoints)}%`;
}

function splitEqually(amountPaise, participants) {
  const leftover = amountPaise % participants.length;
  const baseShare = (amountPaise - leftover) / participants.length;
  const roundedUp = new Set(
    participants
      .map(({ user }) => user)
      .sort(compareIds)
      .slice(0, leftover),
  );
  return participants.map(({ user }) => ({
    user,
    sharePaise: roundedUp.has(user) ? baseShare + 1 : baseShare,
  }));
}

function takeExactShares(amountPaise, participants) {
  return participants.map(({ user, sharePaise }) => ({ user, sharePaise }));
}

/**
 * Largest-remainder method. Everyone first gets the floor of their exact proportional share;
 * the floors fall short of the total by less than one paise per person, and those leftover
 * paise go one each to the largest fractional remainders, ties to the lower user id.
 */
function splitByBasisPoints(amountPaise, participants) {
  const proportional = participants.map(({ user, basisPoints }) => {
    const scaled = amountPaise * basisPoints;
    const remainder = scaled % TOTAL_BASIS_POINTS;
    return { user, basisPoints, floorShare: (scaled - remainder) / TOTAL_BASIS_POINTS, remainder };
  });
  const leftover = amountPaise - sum(proportional.map((share) => share.floorShare));
  const roundedUp = new Set(
    [...proportional]
      .sort(byLargestRemainder)
      .slice(0, leftover)
      .map((share) => share.user),
  );
  return proportional.map(({ user, basisPoints, floorShare }) => ({
    user,
    sharePaise: roundedUp.has(user) ? floorShare + 1 : floorShare,
    basisPoints,
  }));
}

function findRepeatedPeople(participants) {
  const seen = new Set();
  const issues = [];
  participants.forEach(({ user }, index) => {
    if (seen.has(user)) {
      issues.push(issueAt(['splits', index, 'user'], 'This person is already in the split.'));
    }
    seen.add(user);
  });
  return issues;
}

function findInvalidPortions(splitType, participants) {
  if (splitType === 'EXACT') {
    return participants.flatMap(({ sharePaise }, index) =>
      isWholeNumber(sharePaise)
        ? []
        : [issueAt(['splits', index, 'sharePaise'], 'Enter a share of zero or more.')],
    );
  }
  if (splitType === 'PERCENT') {
    return participants.flatMap(({ basisPoints }, index) =>
      isWholeNumber(basisPoints) && basisPoints <= TOTAL_BASIS_POINTS
        ? []
        : [
            issueAt(
              ['splits', index, 'basisPoints'],
              'Enter a percentage from 0 to 100 with at most two decimals.',
            ),
          ],
    );
  }
  return [];
}

function findTotalMismatch({ amountPaise, splitType, participants }) {
  if (splitType === 'EXACT') {
    const assigned = sum(participants.map((participant) => participant.sharePaise));
    if (assigned !== amountPaise) {
      const gap = amountPaise - assigned;
      return [
        issueAt(
          ['splits'],
          `Splits must sum to the total of ${formatPaise(amountPaise)}. ` +
            `They add up to ${formatPaise(assigned)}, ${formatPaise(Math.abs(gap))} ${gap > 0 ? 'short' : 'over'}.`,
        ),
      ];
    }
  }
  if (splitType === 'PERCENT') {
    const assigned = sum(participants.map((participant) => participant.basisPoints));
    if (assigned !== TOTAL_BASIS_POINTS) {
      return [
        issueAt(
          ['splits'],
          `Percentages must add up to 100%. They add up to ${formatBasisPoints(assigned)}.`,
        ),
      ];
    }
  }
  return [];
}

function byLargestRemainder(a, b) {
  if (a.remainder !== b.remainder) {
    return b.remainder - a.remainder;
  }
  return compareIds(a.user, b.user);
}

function compareIds(a, b) {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function isWholeNumber(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function issueAt(path, message) {
  return { path, message };
}
