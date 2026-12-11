import { z } from 'zod';
import { AMOUNT_RULE, isAmountPaise } from './money.js';
import { SPLIT_TYPES, findSplitIssues } from './splits.js';

// Only the lowercase form the API itself emits, so one person can never appear under two
// spellings of the same id in a split.
export const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/;

// bcrypt only reads the first 72 bytes of a password, so anything longer would be silently
// truncated rather than rejected.
const BCRYPT_MAX_BYTES = 72;

const userIdSchema = z.string('Choose a person.').regex(OBJECT_ID_PATTERN, 'Not a valid user id.');

const nameSchema = z
  .string('Enter a name.')
  .trim()
  .min(2, 'Use at least 2 characters.')
  .max(60, 'Use at most 60 characters.');

const emailSchema = z
  .string('Enter an email address.')
  .trim()
  .toLowerCase()
  .max(254, 'That email address is too long.')
  .pipe(z.email('Enter a valid email address.'));

const newPasswordSchema = z
  .string('Enter a password.')
  .min(8, 'Use at least 8 characters.')
  .refine(
    (password) => new TextEncoder().encode(password).length <= BCRYPT_MAX_BYTES,
    'That password is too long.',
  );

const amountPaiseSchema = z.number('Enter an amount.').refine(isAmountPaise, AMOUNT_RULE);

// A calendar day, stored as midnight UTC so that it reads as the same day wherever it is
// formatted in UTC.
const calendarDateSchema = z.iso
  .date('Use a date like 2026-12-31.')
  .transform((day) => new Date(`${day}T00:00:00.000Z`));

const descriptionSchema = z
  .string('Describe the expense.')
  .trim()
  .min(1, 'Describe the expense.')
  .max(140, 'Use at most 140 characters.');

const splitEntrySchemas = {
  EQUAL: z.object({ user: userIdSchema }),
  EXACT: z.object({ user: userIdSchema, sharePaise: z.number('Enter a share.') }),
  PERCENT: z.object({ user: userIdSchema, basisPoints: z.number('Enter a percentage.') }),
};

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string('Enter your password.').min(1, 'Enter your password.'),
});

export const createGroupSchema = z.object({ name: nameSchema });

export const addMemberSchema = z.object({ email: emailSchema });

export const createExpenseSchema = z
  .discriminatedUnion('splitType', SPLIT_TYPES.map(expenseVariant), {
    error: 'Choose how to split this expense.',
  })
  .superRefine(reportSplitIssues);

/**
 * Any subset of an expense's fields. The service merges these over the stored expense and
 * validates the result with createExpenseSchema, so a change to the amount or the split is
 * checked exactly as a new expense would be.
 */
export const updateExpenseSchema = z
  .object({
    description: descriptionSchema,
    amountPaise: amountPaiseSchema,
    paidBy: userIdSchema,
    spentAt: calendarDateSchema,
    splitType: z.enum(SPLIT_TYPES, 'Choose how to split this expense.'),
    splits: z.array(
      z.object({
        user: userIdSchema,
        sharePaise: z.number('Enter a share.').optional(),
        basisPoints: z.number('Enter a percentage.').optional(),
      }),
      'Choose who shares this expense.',
    ),
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Change at least one field.');

export const createSettlementSchema = z
  .object({
    from: userIdSchema,
    to: userIdSchema,
    amountPaise: amountPaiseSchema,
    idempotencyKey: z
      .string('Missing idempotency key.')
      .min(8, 'Idempotency keys are 8 to 128 characters.')
      .max(128, 'Idempotency keys are 8 to 128 characters.'),
  })
  .refine((settlement) => settlement.from !== settlement.to, {
    message: 'Choose two different people.',
    path: ['to'],
    when: (payload) => payload.issues.length === 0,
  });

function expenseVariant(splitType) {
  return z.object({
    description: descriptionSchema,
    amountPaise: amountPaiseSchema,
    paidBy: userIdSchema,
    spentAt: calendarDateSchema.optional(),
    splitType: z.literal(splitType),
    splits: z.array(splitEntrySchemas[splitType], 'Choose who shares this expense.'),
  });
}

function reportSplitIssues(expense, context) {
  const issues = findSplitIssues({
    amountPaise: expense.amountPaise,
    splitType: expense.splitType,
    participants: expense.splits,
  });
  for (const { path, message } of issues) {
    context.addIssue({ code: 'custom', path, message });
  }
}
