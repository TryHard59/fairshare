import { computeShares } from '@fairshare/shared/splits';
import { Expense } from '../models/Expense.js';
import { AppError } from '../utils/AppError.js';
import { createExpenseSchema } from '../validators/index.js';

const PEOPLE = [
  { path: 'paidBy', select: 'name' },
  { path: 'splits.user', select: 'name' },
];

const NOT_A_MEMBER = 'This person is not a member of the group.';

// The fields that decide who owes whom. A change that leaves all of them alone cannot move a
// balance, which matters because a former member may still appear on an old expense.
const BALANCE_FIELDS = ['amountPaise', 'paidBy', 'splitType', 'splits'];

/** One page of a group's live expenses, most recent first. */
export async function listGroupExpenses(group, { page, limit }) {
  const filter = { group: group._id, deletedAt: null };
  const [expenses, total] = await Promise.all([
    Expense.find(filter)
      .sort({ spentAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(PEOPLE),
    Expense.countDocuments(filter),
  ]);
  return { expenses, total };
}

/**
 * Records an expense whose body has already passed createExpenseSchema. What the schema
 * cannot know is who belongs to the group, so membership is checked here before the shares
 * are computed and stored.
 */
export async function recordExpense(group, author, input) {
  assertEveryoneIsAMember(group, input);
  const expense = await Expense.create({
    group: group._id,
    description: input.description,
    amountPaise: input.amountPaise,
    paidBy: input.paidBy,
    spentAt: input.spentAt,
    splitType: input.splitType,
    splits: sharesFor(input),
    createdBy: author._id,
  });
  return expense.populate(PEOPLE);
}

/**
 * Applies a partial change. The change is merged over the stored expense and the result is
 * validated exactly as a new expense would be, so changing the amount of an EXACT split
 * without new shares is refused rather than leaving shares that no longer add up.
 */
export async function editExpense(group, editor, expenseId, changes) {
  const expense = await findLiveExpense(group, expenseId);
  assertMayModify(group, editor, expense);

  const revised = createExpenseSchema.parse({
    ...editableFieldsOf(expense),
    ...withoutDate(changes),
  });
  if (BALANCE_FIELDS.some((field) => field in changes)) {
    assertEveryoneIsAMember(group, revised);
  }
  expense.set({
    description: revised.description,
    amountPaise: revised.amountPaise,
    paidBy: revised.paidBy,
    splitType: revised.splitType,
    splits: sharesFor(revised),
  });
  if (changes.spentAt !== undefined) {
    expense.spentAt = changes.spentAt;
  }
  await expense.save();
  return expense.populate(PEOPLE);
}

/**
 * Stamps the expense as deleted instead of removing it, so the record of what was once owed
 * stays in the database. Every read, and the balance pipeline, skips deleted expenses.
 */
export async function softDeleteExpense(group, editor, expenseId) {
  const expense = await findLiveExpense(group, expenseId);
  assertMayModify(group, editor, expense);
  expense.deletedAt = new Date();
  await expense.save();
}

async function findLiveExpense(group, expenseId) {
  const expense = await Expense.findOne({ _id: expenseId, group: group._id, deletedAt: null });
  if (expense === null) {
    throw AppError.notFound('That expense does not exist in this group.');
  }
  return expense;
}

function assertMayModify(group, person, expense) {
  const mayModify = expense.createdBy.equals(person._id) || group.createdBy.equals(person._id);
  if (!mayModify) {
    throw AppError.forbidden(
      'Only the person who added this expense or the creator of the group can change it.',
    );
  }
}

function assertEveryoneIsAMember(group, expense) {
  const isMember = (userId) => group.members.some((memberId) => memberId.equals(userId));
  const details = [];
  if (!isMember(expense.paidBy)) {
    details.push({ path: 'paidBy', message: NOT_A_MEMBER });
  }
  expense.splits.forEach(({ user }, index) => {
    if (!isMember(user)) {
      details.push({ path: `splits.${index}.user`, message: NOT_A_MEMBER });
    }
  });
  if (details.length > 0) {
    throw AppError.validation('Everyone on an expense must be a member of the group.', details);
  }
}

function sharesFor(expense) {
  return computeShares({
    amountPaise: expense.amountPaise,
    splitType: expense.splitType,
    participants: expense.splits,
  });
}

// The stored expense in the shape a request body would have, so it can be validated with the
// same schema as a new one. Each split keeps every portion it has; the schema keeps only the
// ones its split type reads.
function editableFieldsOf(expense) {
  return {
    description: expense.description,
    amountPaise: expense.amountPaise,
    paidBy: String(expense.paidBy),
    splitType: expense.splitType,
    splits: expense.splits.map(({ user, sharePaise, basisPoints }) => ({
      user: String(user),
      sharePaise,
      basisPoints,
    })),
  };
}

// spentAt arrives already parsed into a Date, which the create schema (expecting the date
// text a client sends) would refuse; it is applied separately.
function withoutDate({ spentAt, ...changes }) {
  return changes;
}
