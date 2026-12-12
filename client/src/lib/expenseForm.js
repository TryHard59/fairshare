import { paiseToRupees, rupeesToPaise } from '@fairshare/shared/money';
import { basisPointsToPercent, percentToBasisPoints } from '@fairshare/shared/splits';
import { toDateInput, todayAsDateInput } from './dates.js';

/**
 * The expense form keeps every amount as the text a person typed. Shares and percentages are
 * kept per person even when the split type changes, so switching back and forth loses nothing.
 */
export function blankExpenseForm(members, user) {
  return {
    description: '',
    amount: '',
    paidBy: user.id,
    spentAt: todayAsDateInput(),
    splitType: 'EQUAL',
    included: members.map((member) => member.id),
    exactShares: {},
    percentages: {},
  };
}

export function expenseFormFrom(expense) {
  const withPercentages = expense.splits.filter((split) => split.basisPoints !== undefined);
  return {
    description: expense.description,
    amount: paiseToRupees(expense.amountPaise),
    paidBy: expense.paidBy.id,
    spentAt: toDateInput(expense.spentAt),
    splitType: expense.splitType,
    included: expense.splits.map((split) => split.user.id),
    exactShares: Object.fromEntries(
      expense.splits.map(({ user, sharePaise }) => [user.id, paiseToRupees(sharePaise)]),
    ),
    percentages: Object.fromEntries(
      withPercentages.map(({ user, basisPoints }) => [user.id, basisPointsToPercent(basisPoints)]),
    ),
  };
}

/**
 * The people an expense form offers: the group's members, then anyone on the expense being
 * edited who has since left the group, marked as such so the form can still show their row.
 */
export function peopleOnExpense(members, expense) {
  const memberIds = new Set(members.map((member) => member.id));
  const formerMembers = new Map();
  for (const person of [expense.paidBy, ...expense.splits.map((split) => split.user)]) {
    if (!memberIds.has(person.id)) {
      formerMembers.set(person.id, { ...person, hasLeft: true });
    }
  }
  return [...members, ...formerMembers.values()];
}

// The fields that decide who owes whom.
const BALANCE_FIELDS = ['amountPaise', 'paidBy', 'splitType', 'splits'];

/**
 * What an edit sends: the fields that differ from the expense as it was loaded. A change to
 * any field that decides who owes whom sends all of those fields, so the server checks the
 * split exactly as the form shows it and an error at splits.2 still names the third row.
 */
export function changesToSave(body, original) {
  const changed = Object.keys(body).filter(
    (field) => JSON.stringify(body[field]) !== JSON.stringify(original[field]),
  );
  const movesMoney = changed.some((field) => BALANCE_FIELDS.includes(field));
  const fields = movesMoney ? new Set([...changed, ...BALANCE_FIELDS]) : changed;
  return Object.fromEntries([...fields].map((field) => [field, body[field]]));
}

/**
 * The form boundary: the one place typed rupees and percentages become integer paise and
 * basis points. Text that is not a valid amount becomes null, which the shared schema reports
 * against the field it came from. Participants follow the order people are listed in, so an
 * error at splits.2 belongs to the third person shown.
 */
export function toExpenseBody(form, people) {
  const participants = people.filter((person) => form.included.includes(person.id));
  return {
    description: form.description,
    amountPaise: rupeesToPaise(form.amount),
    paidBy: form.paidBy,
    spentAt: form.spentAt,
    splitType: form.splitType,
    splits: participants.map(({ id }) => splitEntry(form, id)),
  };
}

function splitEntry(form, userId) {
  if (form.splitType === 'EXACT') {
    return { user: userId, sharePaise: rupeesToPaise(form.exactShares[userId] ?? '') };
  }
  if (form.splitType === 'PERCENT') {
    return { user: userId, basisPoints: percentToBasisPoints(form.percentages[userId] ?? '') };
  }
  return { user: userId };
}
