import { describe, expect, it } from 'vitest';
import {
  createExpenseSchema,
  createSettlementSchema,
  registerSchema,
  updateExpenseSchema,
} from '../src/schemas.js';
import { fakeId } from './support/scenarios.js';

const [alice, bob] = [fakeId(1), fakeId(2)];

function issuesOf(schema, input) {
  const result = schema.safeParse(input);
  expect(result.success).toBe(false);
  return result.error.issues.map(({ path, message }) => ({ path, message }));
}

describe('registerSchema', () => {
  it('trims the name and normalises the email', () => {
    const parsed = registerSchema.parse({
      name: '  Asha Rao ',
      email: ' Asha@Example.COM ',
      password: 'correct horse',
    });

    expect(parsed).toEqual({
      name: 'Asha Rao',
      email: 'asha@example.com',
      password: 'correct horse',
    });
  });

  it('rejects passwords that are too short, or longer than bcrypt reads', () => {
    const base = { name: 'Asha', email: 'asha@example.com' };

    expect(issuesOf(registerSchema, { ...base, password: 'short' })).toEqual([
      { path: ['password'], message: 'Use at least 8 characters.' },
    ]);
    expect(issuesOf(registerSchema, { ...base, password: 'ä'.repeat(40) })).toEqual([
      { path: ['password'], message: 'That password is too long.' },
    ]);
  });
});

describe('createExpenseSchema', () => {
  const expense = {
    description: '  Groceries ',
    amountPaise: 1000,
    paidBy: alice,
    splitType: 'EQUAL',
    splits: [{ user: alice }, { user: bob }],
  };

  it('accepts a valid expense and reads the date as midnight UTC', () => {
    const parsed = createExpenseSchema.parse({ ...expense, spentAt: '2026-12-01' });

    expect(parsed.description).toBe('Groceries');
    expect(parsed.spentAt).toEqual(new Date('2026-12-01T00:00:00.000Z'));
  });

  it('reports exact splits that miss the total at the splits path', () => {
    const issues = issuesOf(createExpenseSchema, {
      ...expense,
      splitType: 'EXACT',
      splits: [
        { user: alice, sharePaise: 500 },
        { user: bob, sharePaise: 499 },
      ],
    });

    expect(issues).toHaveLength(1);
    expect(issues[0].path).toEqual(['splits']);
    expect(issues[0].message).toMatch(/^Splits must sum to the total/);
  });

  it('requires the fields that each split type needs', () => {
    const issues = issuesOf(createExpenseSchema, {
      ...expense,
      splitType: 'PERCENT',
      splits: [{ user: alice }, { user: bob, basisPoints: 10000 }],
    });

    expect(issues).toEqual([
      { path: ['splits', 0, 'basisPoints'], message: 'Enter a percentage.' },
    ]);
  });

  it('rejects an unknown split type and a malformed person id', () => {
    expect(issuesOf(createExpenseSchema, { ...expense, splitType: 'SHARES' })).toEqual([
      { path: ['splitType'], message: 'Choose how to split this expense.' },
    ]);
    expect(issuesOf(createExpenseSchema, { ...expense, splits: [{ user: 'ALICE' }] })).toEqual([
      { path: ['splits', 0, 'user'], message: 'Not a valid user id.' },
    ]);
  });
});

describe('updateExpenseSchema', () => {
  it('accepts a partial change', () => {
    expect(updateExpenseSchema.parse({ description: 'Dinner' })).toEqual({ description: 'Dinner' });
  });

  it('rejects an empty change', () => {
    expect(issuesOf(updateExpenseSchema, {})).toEqual([
      { path: [], message: 'Change at least one field.' },
    ]);
  });
});

describe('createSettlementSchema', () => {
  const settlement = { from: alice, to: bob, amountPaise: 500, idempotencyKey: 'key-00000001' };

  it('accepts a payment between two people', () => {
    expect(createSettlementSchema.parse(settlement)).toEqual(settlement);
  });

  it('rejects a payment to oneself', () => {
    expect(issuesOf(createSettlementSchema, { ...settlement, to: alice })).toEqual([
      { path: ['to'], message: 'Choose two different people.' },
    ]);
  });
});
