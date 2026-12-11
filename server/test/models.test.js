import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Expense } from '../src/models/Expense.js';
import { Group } from '../src/models/Group.js';
import { Settlement } from '../src/models/Settlement.js';
import { User } from '../src/models/User.js';
import { useTestDatabase } from './support/database.js';

useTestDatabase();

function expenseFields(overrides = {}) {
  const [alice, bob] = [new Types.ObjectId(), new Types.ObjectId()];
  return {
    group: new Types.ObjectId(),
    description: 'Groceries',
    amountPaise: 1000,
    paidBy: alice,
    splitType: 'EQUAL',
    splits: [
      { user: alice, sharePaise: 500 },
      { user: bob, sharePaise: 500 },
    ],
    createdBy: alice,
    ...overrides,
  };
}

function settlementFields(overrides = {}) {
  const [alice, bob] = [new Types.ObjectId(), new Types.ObjectId()];
  return {
    group: new Types.ObjectId(),
    from: alice,
    to: bob,
    amountPaise: 500,
    createdBy: alice,
    idempotencyKey: 'payment-0001',
    ...overrides,
  };
}

describe('User', () => {
  it('never serialises the password hash, even when a query selected it', async () => {
    const created = await User.create({
      name: 'Asha',
      email: ' Asha@Example.com ',
      passwordHash: 'not-a-real-hash',
    });
    const reloaded = await User.findById(created.id).select('+passwordHash');

    expect(reloaded.passwordHash).toBe('not-a-real-hash');
    expect(reloaded.toJSON()).toEqual({
      id: created.id,
      name: 'Asha',
      email: 'asha@example.com',
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
    });
  });

  it('leaves the password hash out of ordinary queries', async () => {
    await User.create({ name: 'Asha', email: 'asha@example.com', passwordHash: 'hash' });

    const found = await User.findOne({ email: 'asha@example.com' });

    expect(found.passwordHash).toBeUndefined();
  });

  it('refuses a second account for the same email in any letter case', async () => {
    await User.create({ name: 'Asha', email: 'asha@example.com', passwordHash: 'hash' });

    await expect(
      User.create({ name: 'Asha Again', email: 'ASHA@example.com', passwordHash: 'hash' }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});

describe('Group', () => {
  it('requires at least one member', async () => {
    const group = new Group({ name: 'Flat 4B', createdBy: new Types.ObjectId(), members: [] });

    await expect(group.validate()).rejects.toMatchObject({
      errors: { members: { message: 'A group needs at least one member.' } },
    });
  });
});

describe('Expense', () => {
  it('serialises splits without their own ids and defaults to not deleted', async () => {
    const expense = await Expense.create(expenseFields());
    const json = JSON.parse(JSON.stringify(expense));

    expect(json.id).toBe(expense.id);
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
    expect(json.deletedAt).toBeNull();
    expect(json.splits).toEqual([
      { user: String(expense.splits[0].user), sharePaise: 500 },
      { user: String(expense.splits[1].user), sharePaise: 500 },
    ]);
  });

  it('refuses shares that do not add up to the amount', async () => {
    const fields = expenseFields();
    fields.splits[1].sharePaise = 499;

    await expect(new Expense(fields).validate()).rejects.toMatchObject({
      errors: { splits: { message: 'Split shares must add up to the expense amount.' } },
    });
  });

  it('refuses a fractional amount and an unknown split type', async () => {
    const expense = new Expense(expenseFields({ amountPaise: 1000.5, splitType: 'SHARES' }));

    await expect(expense.validate()).rejects.toMatchObject({
      errors: {
        amountPaise: { message: 'amountPaise must be a whole number.' },
        splitType: { kind: 'enum' },
      },
    });
  });
});

describe('Settlement', () => {
  it('refuses a replayed idempotency key within the same group', async () => {
    const first = await Settlement.create(settlementFields());

    await expect(Settlement.create(settlementFields({ group: first.group }))).rejects.toMatchObject(
      { code: 11000 },
    );
  });

  it('allows the same key in a different group', async () => {
    await Settlement.create(settlementFields());

    await expect(Settlement.create(settlementFields())).resolves.toBeInstanceOf(Settlement);
  });
});

describe('indexes', () => {
  async function indexesOf(model) {
    const indexes = await model.listIndexes();
    return indexes.map(({ key, unique }) => ({ key, unique: unique === true }));
  }

  it('builds the indexes that the queries and constraints rely on', async () => {
    expect(await indexesOf(User)).toContainEqual({ key: { email: 1 }, unique: true });
    expect(await indexesOf(Group)).toContainEqual({ key: { members: 1 }, unique: false });
    expect(await indexesOf(Expense)).toContainEqual({
      key: { group: 1, deletedAt: 1, spentAt: -1 },
      unique: false,
    });
    expect(await indexesOf(Settlement)).toContainEqual({
      key: { group: 1, idempotencyKey: 1 },
      unique: true,
    });
  });
});
