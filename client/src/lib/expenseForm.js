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
 * The form boundary: the one place typed rupees and percentages become integer paise and
 * basis points. Text that is not a valid amount becomes null, which the shared schema reports
 * against the field it came from. Participants follow the order members are listed in, so an
 * error at splits.2 belongs to the third person shown.
 */
export function toExpenseBody(form, members) {
  const participants = members.filter((member) => form.included.includes(member.id));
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
