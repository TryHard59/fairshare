import { TOTAL_BASIS_POINTS, computeShares, findSplitIssues } from '@fairshare/shared/splits';

/**
 * What the expense form shows beneath the split as it is typed: the exact shares the server
 * will store, from the same computeShares, each marked when it carries a paise of remainder.
 * When the split cannot be computed yet, the reasons come from the same findSplitIssues the
 * server's schema uses, so the preview and a rejected request describe a problem identically.
 */
export function previewSplit({ amountPaise, splitType, splits }) {
  const input = { amountPaise, splitType, participants: splits };
  const issues = findSplitIssues(input);
  if (issues.length > 0) {
    return { shares: [], issues };
  }
  const shares = computeShares(input).map((share) => ({
    ...share,
    carriesRemainder: carriesRemainder(share, input),
  }));
  return { shares, issues: [] };
}

// A share carries remainder when it is larger than the exact proportional amount, which can
// only happen through rounding up. Compared in whole numbers, so no fraction is ever formed.
function carriesRemainder({ sharePaise, basisPoints }, { amountPaise, splitType, participants }) {
  if (splitType === 'EQUAL') {
    return sharePaise * participants.length > amountPaise;
  }
  if (splitType === 'PERCENT') {
    return sharePaise * TOTAL_BASIS_POINTS > amountPaise * basisPoints;
  }
  return false;
}
