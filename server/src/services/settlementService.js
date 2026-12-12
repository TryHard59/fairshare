import { Settlement } from '../models/Settlement.js';
import { AppError } from '../utils/AppError.js';
import { conflictOnDuplicateKey } from '../utils/mongoErrors.js';
import { computeBalances } from './balanceService.js';

const PEOPLE = [
  { path: 'from', select: 'name' },
  { path: 'to', select: 'name' },
];

const NOT_A_MEMBER = 'This person is not a member of the group.';

/**
 * Reduces a set of net balances to a short list of payments that clears all of them.
 *
 * Greedy: repeatedly take the person owed the most and the person who owes the most, have the
 * debtor pay the creditor min(debt, credit), and drop whoever that settles. Every payment
 * settles at least one person and the last one settles two, so n people with a non-zero
 * balance need at most n - 1 payments. Each round scans the remaining people once, so the
 * whole plan costs O(n^2), which is nothing at the size of a household or a trip.
 *
 * This is a heuristic, not a proven minimum. The fewest payments possible is n minus the
 * largest number of groups the balances can be split into that each sum to zero, and finding
 * that split is NP-hard (it contains the subset-sum problem). Greedy finds the optimum in the
 * common cases, but not always: for nets of +8, +6, -6, -5 and -3 it makes four payments,
 * where three would do (-6 pays +6, and -5 and -3 pay +8). It is never worse than n - 1.
 *
 * balances is [{ userId, netPaise }] with nets summing to zero. Ties go to the lower user id,
 * so the same balances always produce the same plan.
 */
export function simplifyDebts(balances) {
  const total = balances.reduce((sum, { netPaise }) => sum + netPaise, 0);
  if (total !== 0) {
    throw new Error(`Balances must sum to zero to be settled, but they sum to ${total}.`);
  }
  const creditors = outstanding(balances, (netPaise) => netPaise);
  const debtors = outstanding(balances, (netPaise) => -netPaise);
  const payments = [];

  while (creditors.length > 0 && debtors.length > 0) {
    const creditor = largest(creditors);
    const debtor = largest(debtors);
    const amountPaise = Math.min(creditor.remainingPaise, debtor.remainingPaise);
    payments.push({ from: debtor.userId, to: creditor.userId, amountPaise });
    settle(creditors, creditor, amountPaise);
    settle(debtors, debtor, amountPaise);
  }
  return payments;
}

/** The payment plan for a group's current balances, with each person's name. */
export async function suggestSettlements(group) {
  const balances = await computeBalances(group);
  const usersById = new Map(balances.map(({ user }) => [user.id, user]));
  const plan = simplifyDebts(balances.map(({ user, netPaise }) => ({ userId: user.id, netPaise })));
  return plan.map(({ from, to, amountPaise }) => ({
    from: usersById.get(from),
    to: usersById.get(to),
    amountPaise,
  }));
}

/**
 * Records a payment between two members. The idempotency key is unique per group, so a
 * resubmitted payment fails on the index with E11000 and is answered 409. Checking for the key
 * first would leave a window in which two identical requests both pass the check.
 */
export async function recordSettlement(group, author, input) {
  assertBothAreMembers(group, input);
  const settlement = await Settlement.create({
    group: group._id,
    from: input.from,
    to: input.to,
    amountPaise: input.amountPaise,
    idempotencyKey: input.idempotencyKey,
    createdBy: author._id,
  }).catch(conflictOnDuplicateKey('This payment has already been recorded.'));
  return settlement.populate(PEOPLE);
}

export async function listGroupSettlements(group) {
  return Settlement.find({ group: group._id })
    .sort({ settledAt: -1, createdAt: -1 })
    .populate(PEOPLE);
}

function outstanding(balances, amountOwedOrDue) {
  return balances
    .map(({ userId, netPaise }) => ({ userId, remainingPaise: amountOwedOrDue(netPaise) }))
    .filter(({ remainingPaise }) => remainingPaise > 0);
}

function largest(people) {
  return people.reduce((best, person) => {
    if (person.remainingPaise !== best.remainingPaise) {
      return person.remainingPaise > best.remainingPaise ? person : best;
    }
    return person.userId < best.userId ? person : best;
  });
}

function settle(people, person, amountPaise) {
  person.remainingPaise -= amountPaise;
  if (person.remainingPaise === 0) {
    people.splice(people.indexOf(person), 1);
  }
}

function assertBothAreMembers(group, { from, to }) {
  const details = [];
  if (!group.hasMember(from)) {
    details.push({ path: 'from', message: NOT_A_MEMBER });
  }
  if (!group.hasMember(to)) {
    details.push({ path: 'to', message: NOT_A_MEMBER });
  }
  if (details.length > 0) {
    throw AppError.validation('Both people in a payment must be members of the group.', details);
  }
}
