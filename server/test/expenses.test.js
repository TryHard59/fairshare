import { Types } from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Expense } from '../src/models/Expense.js';
import { signUp } from './support/accounts.js';
import { useTestDatabase } from './support/database.js';
import { createGroupWith, sharesByUser } from './support/groups.js';

useTestDatabase();

let app;
let asha;
let rohan;
let meera;
let group;

beforeEach(async () => {
  app = createApp();
  [asha, rohan, meera] = await Promise.all([
    signUp(app, 'Asha Rao'),
    signUp(app, 'Rohan Mehta'),
    signUp(app, 'Meera Iyer'),
  ]);
  group = await createGroupWith(asha, [rohan, meera]);
});

function expensesUrl(path = '') {
  return `/api/groups/${group.id}/expenses${path}`;
}

function equalSplit(overrides = {}) {
  return {
    description: 'Groceries',
    amountPaise: 100,
    paidBy: asha.user.id,
    spentAt: '2026-12-01',
    splitType: 'EQUAL',
    splits: [{ user: asha.user.id }, { user: rohan.user.id }, { user: meera.user.id }],
    ...overrides,
  };
}

async function addExpense(person, body) {
  const response = await person.agent.post(expensesUrl()).send(body);
  expect(response.status).toBe(201);
  return response.body.data;
}

describe('POST /api/groups/:groupId/expenses', () => {
  it('splits an indivisible total equally, giving the leftover paise to the lowest id', async () => {
    const response = await asha.agent.post(expensesUrl()).send(equalSplit());

    expect(response.status).toBe(201);
    const expense = response.body.data;
    expect(expense).toMatchObject({
      description: 'Groceries',
      amountPaise: 100,
      paidBy: { id: asha.user.id, name: 'Asha Rao' },
      splitType: 'EQUAL',
      spentAt: '2026-12-01T00:00:00.000Z',
      createdBy: asha.user.id,
      deletedAt: null,
    });
    const [lowest, ...rest] = [asha, rohan, meera].map(({ user }) => user.id).sort();
    expect(sharesByUser(expense)).toEqual({
      [lowest]: 34,
      [rest[0]]: 33,
      [rest[1]]: 33,
    });
  });

  it('stores exact shares as given', async () => {
    const expense = await addExpense(
      asha,
      equalSplit({
        splitType: 'EXACT',
        amountPaise: 1000,
        splits: [
          { user: asha.user.id, sharePaise: 700 },
          { user: rohan.user.id, sharePaise: 300 },
        ],
      }),
    );

    expect(sharesByUser(expense)).toEqual({ [asha.user.id]: 700, [rohan.user.id]: 300 });
  });

  it('refuses exact shares one paise short of the total, saying where and by how much', async () => {
    const response = await asha.agent.post(expensesUrl()).send(
      equalSplit({
        splitType: 'EXACT',
        amountPaise: 1000,
        splits: [
          { user: asha.user.id, sharePaise: 500 },
          { user: rohan.user.id, sharePaise: 499 },
        ],
      }),
    );

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(response.body.error.details).toEqual([
      {
        path: 'splits',
        message: 'Splits must sum to the total of ₹10.00. They add up to ₹9.99, ₹0.01 short.',
      },
    ]);
    expect(await Expense.countDocuments()).toBe(0);
  });

  it('converts percentages to paise with the largest-remainder method', async () => {
    const expense = await addExpense(
      asha,
      equalSplit({
        splitType: 'PERCENT',
        amountPaise: 1001,
        splits: [
          { user: asha.user.id, basisPoints: 5000 },
          { user: rohan.user.id, basisPoints: 2500 },
          { user: meera.user.id, basisPoints: 2500 },
        ],
      }),
    );

    expect(sharesByUser(expense)).toEqual({
      [asha.user.id]: 501,
      [rohan.user.id]: 250,
      [meera.user.id]: 250,
    });
    expect(expense.splits.map((split) => split.basisPoints)).toEqual([5000, 2500, 2500]);
  });

  it('refuses a payer or participant who is not in the group, at their own path', async () => {
    const outsider = await signUp(app, 'Kabir Shah');

    const response = await asha.agent.post(expensesUrl()).send(
      equalSplit({
        paidBy: outsider.user.id,
        splits: [{ user: asha.user.id }, { user: outsider.user.id }],
      }),
    );

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { path: 'paidBy', message: 'This person is not a member of the group.' },
      { path: 'splits.1.user', message: 'This person is not a member of the group.' },
    ]);
  });

  it('refuses someone outside the group with 403', async () => {
    const outsider = await signUp(app, 'Kabir Shah');

    const response = await outsider.agent.post(expensesUrl()).send(equalSplit());

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});

describe('GET /api/groups/:groupId/expenses', () => {
  it('pages through live expenses, most recent first, with the total in meta', async () => {
    for (const [description, spentAt] of [
      ['Rent', '2026-11-01'],
      ['Groceries', '2026-11-20'],
      ['Internet', '2026-11-10'],
    ]) {
      await addExpense(asha, equalSplit({ description, spentAt }));
    }

    const first = await rohan.agent.get(expensesUrl('?page=1&limit=2'));
    const second = await rohan.agent.get(expensesUrl('?page=2&limit=2'));

    expect(first.status).toBe(200);
    expect(first.body.data.map((expense) => expense.description)).toEqual([
      'Groceries',
      'Internet',
    ]);
    expect(first.body.meta).toEqual({ page: 1, limit: 2, total: 3 });
    expect(second.body.data.map((expense) => expense.description)).toEqual(['Rent']);
  });

  it('defaults to the first twenty and refuses a page below one', async () => {
    const defaults = await asha.agent.get(expensesUrl());
    const invalid = await asha.agent.get(expensesUrl('?page=0'));

    expect(defaults.body).toEqual({ data: [], meta: { page: 1, limit: 20, total: 0 } });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details).toEqual([{ path: 'page', message: 'Pages start at 1.' }]);
  });
});

describe('PATCH /api/groups/:groupId/expenses/:expenseId', () => {
  it('recomputes the shares when the amount of an equal split changes', async () => {
    const expense = await addExpense(asha, equalSplit());

    const response = await asha.agent.patch(expensesUrl(`/${expense.id}`)).send({
      amountPaise: 300,
      description: 'Groceries and milk',
    });

    expect(response.status).toBe(200);
    expect(response.body.data.description).toBe('Groceries and milk');
    expect(Object.values(sharesByUser(response.body.data))).toEqual([100, 100, 100]);
  });

  it('refuses a new amount for an exact split that no longer matches its shares', async () => {
    const expense = await addExpense(
      asha,
      equalSplit({
        splitType: 'EXACT',
        amountPaise: 1000,
        splits: [
          { user: asha.user.id, sharePaise: 600 },
          { user: rohan.user.id, sharePaise: 400 },
        ],
      }),
    );

    const response = await asha.agent
      .patch(expensesUrl(`/${expense.id}`))
      .send({ amountPaise: 1200 });

    expect(response.status).toBe(400);
    expect(response.body.error.details[0]).toMatchObject({ path: 'splits' });
    const stored = await Expense.findById(expense.id);
    expect(stored.amountPaise).toBe(1000);
  });

  it('lets the creator of the group edit an expense someone else added', async () => {
    const expense = await addExpense(rohan, equalSplit({ paidBy: rohan.user.id }));

    const response = await asha.agent
      .patch(expensesUrl(`/${expense.id}`))
      .send({ spentAt: '2026-12-05' });

    expect(response.status).toBe(200);
    expect(response.body.data.spentAt).toBe('2026-12-05T00:00:00.000Z');
  });

  it('refuses a member who neither added the expense nor created the group', async () => {
    const expense = await addExpense(asha, equalSplit());

    const response = await meera.agent
      .patch(expensesUrl(`/${expense.id}`))
      .send({ description: 'Mine now' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('answers 400 INVALID_ID for a malformed id and 404 for an unknown one', async () => {
    const malformed = await asha.agent.patch(expensesUrl('/nope')).send({ description: 'x' });
    const unknown = await asha.agent
      .patch(expensesUrl(`/${new Types.ObjectId()}`))
      .send({ description: 'x' });

    expect(malformed.status).toBe(400);
    expect(malformed.body.error).toMatchObject({
      code: 'INVALID_ID',
      message: 'The expenseId in the URL is not a valid id.',
    });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('NOT_FOUND');
  });
});

describe('DELETE /api/groups/:groupId/expenses/:expenseId', () => {
  it('soft-deletes: the expense leaves every list but stays in the database', async () => {
    const expense = await addExpense(asha, equalSplit());

    const response = await asha.agent.delete(expensesUrl(`/${expense.id}`));

    expect(response.status).toBe(204);
    expect((await asha.agent.get(expensesUrl())).body.meta.total).toBe(0);
    const stored = await Expense.findById(expense.id);
    expect(stored.deletedAt).toBeInstanceOf(Date);
    expect((await asha.agent.delete(expensesUrl(`/${expense.id}`))).status).toBe(404);
  });

  it('refuses a member who neither added the expense nor created the group', async () => {
    const expense = await addExpense(rohan, equalSplit({ paidBy: rohan.user.id }));

    const response = await meera.agent.delete(expensesUrl(`/${expense.id}`));

    expect(response.status).toBe(403);
    expect((await Expense.findById(expense.id)).deletedAt).toBeNull();
  });
});

describe('an expense that names someone who has left the group', () => {
  async function expenseWithFormerMember() {
    const expense = await addExpense(
      asha,
      equalSplit({ splits: [{ user: asha.user.id }, { user: meera.user.id }] }),
    );
    const settled = await meera.agent.post(`/api/groups/${group.id}/settlements`).send({
      from: meera.user.id,
      to: asha.user.id,
      amountPaise: 50,
      idempotencyKey: 'meera-settles-up',
    });
    expect(settled.status).toBe(201);
    const removed = await asha.agent.delete(`/api/groups/${group.id}/members/${meera.user.id}`);
    expect(removed.status).toBe(200);
    return expense;
  }

  it('can still be renamed and redated', async () => {
    const expense = await expenseWithFormerMember();

    const response = await asha.agent
      .patch(expensesUrl(`/${expense.id}`))
      .send({ description: 'Groceries, split with Meera', spentAt: '2026-12-02' });

    expect(response.status).toBe(200);
    expect(response.body.data.description).toBe('Groceries, split with Meera');
  });

  it('refuses a change to its amount or split, and its deletion, with 409', async () => {
    const expense = await expenseWithFormerMember();

    const repriced = await asha.agent
      .patch(expensesUrl(`/${expense.id}`))
      .send({ amountPaise: 300 });
    const resplit = await asha.agent
      .patch(expensesUrl(`/${expense.id}`))
      .send({ splits: [{ user: asha.user.id }] });
    const deleted = await asha.agent.delete(expensesUrl(`/${expense.id}`));

    expect(repriced.status).toBe(409);
    expect(repriced.body.error.message).toBe(
      'Meera Iyer has left the group, so the amount, payer and split of this expense can no ' +
        'longer change. Its description and date still can.',
    );
    expect(resplit.status).toBe(409);
    expect(deleted.status).toBe(409);
    expect(deleted.body.error.message).toBe(
      'Meera Iyer has left the group, so this expense can no longer be deleted.',
    );
    const stored = await Expense.findById(expense.id);
    expect([stored.amountPaise, stored.splits.length, stored.deletedAt]).toEqual([100, 2, null]);
  });
});
