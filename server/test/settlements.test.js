import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Settlement } from '../src/models/Settlement.js';
import { signUp } from './support/accounts.js';
import { useTestDatabase } from './support/database.js';
import { createGroupWith } from './support/groups.js';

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

function groupUrl(path) {
  return `/api/groups/${group.id}${path}`;
}

async function addExpense(person, body) {
  const response = await person.agent.post(groupUrl('/expenses')).send(body);
  expect(response.status).toBe(201);
  return response.body.data;
}

async function netsByName(person = asha) {
  const response = await person.agent.get(groupUrl('/balances'));
  expect(response.status).toBe(200);
  return Object.fromEntries(response.body.data.map(({ user, netPaise }) => [user.name, netPaise]));
}

function payment(overrides = {}) {
  return {
    from: rohan.user.id,
    to: asha.user.id,
    amountPaise: 70000,
    idempotencyKey: 'payment-rohan-asha-0001',
    ...overrides,
  };
}

// Rohan ends up owing Asha 700 rupees: Asha pays 3000 rent split three ways, and her own
// share of the other two expenses brings her credit down.
async function addThreeExpenses() {
  await addExpense(asha, {
    description: 'Rent',
    amountPaise: 300000,
    paidBy: asha.user.id,
    splitType: 'EQUAL',
    splits: [{ user: asha.user.id }, { user: rohan.user.id }, { user: meera.user.id }],
  });
  await addExpense(rohan, {
    description: 'Groceries',
    amountPaise: 90000,
    paidBy: rohan.user.id,
    splitType: 'EXACT',
    splits: [
      { user: asha.user.id, sharePaise: 20000 },
      { user: rohan.user.id, sharePaise: 30000 },
      { user: meera.user.id, sharePaise: 40000 },
    ],
  });
  await addExpense(meera, {
    description: 'Dinner',
    amountPaise: 120000,
    paidBy: meera.user.id,
    splitType: 'PERCENT',
    splits: [
      { user: asha.user.id, basisPoints: 5000 },
      { user: rohan.user.id, basisPoints: 2500 },
      { user: meera.user.id, basisPoints: 2500 },
    ],
  });
}

describe('balances and settling up', () => {
  it('computes exact balances, suggests a plan, and reaches zero once it is recorded', async () => {
    await addThreeExpenses();

    expect(await netsByName()).toEqual({
      'Asha Rao': 120000,
      'Rohan Mehta': -70000,
      'Meera Iyer': -50000,
    });

    const suggested = await meera.agent.get(groupUrl('/settlements/suggested'));
    expect(suggested.status).toBe(200);
    expect(suggested.body.data).toEqual([
      {
        from: { id: rohan.user.id, name: 'Rohan Mehta' },
        to: { id: asha.user.id, name: 'Asha Rao' },
        amountPaise: 70000,
      },
      {
        from: { id: meera.user.id, name: 'Meera Iyer' },
        to: { id: asha.user.id, name: 'Asha Rao' },
        amountPaise: 50000,
      },
    ]);

    for (const [index, { from, to, amountPaise }] of suggested.body.data.entries()) {
      const recorded = await meera.agent.post(groupUrl('/settlements')).send({
        from: from.id,
        to: to.id,
        amountPaise,
        idempotencyKey: `settle-up-${index}`,
      });
      expect(recorded.status).toBe(201);
    }

    expect(await netsByName()).toEqual({ 'Asha Rao': 0, 'Rohan Mehta': 0, 'Meera Iyer': 0 });
    expect((await asha.agent.get(groupUrl('/settlements/suggested'))).body.data).toEqual([]);
    const history = await asha.agent.get(groupUrl('/settlements'));
    expect(history.body.data).toHaveLength(2);
    expect(history.body.data[0]).toMatchObject({
      from: { name: expect.any(String) },
      to: { id: asha.user.id, name: 'Asha Rao' },
      createdBy: meera.user.id,
    });
  });

  it('leaves a deleted expense out of the balances', async () => {
    const expense = await addExpense(asha, {
      description: 'Cancelled booking',
      amountPaise: 9000,
      paidBy: asha.user.id,
      splitType: 'EQUAL',
      splits: [{ user: asha.user.id }, { user: rohan.user.id }],
    });
    expect((await netsByName())['Rohan Mehta']).toBe(-4500);

    await asha.agent.delete(groupUrl(`/expenses/${expense.id}`));

    expect(await netsByName()).toEqual({ 'Asha Rao': 0, 'Rohan Mehta': 0, 'Meera Iyer': 0 });
  });

  it('refuses a non-member with 403 and an anonymous caller with 401', async () => {
    const outsider = await signUp(app, 'Kabir Shah');

    const forbidden = await outsider.agent.get(groupUrl('/balances'));
    const anonymous = await request(app).get(groupUrl('/balances'));

    expect(forbidden.status).toBe(403);
    expect(anonymous.status).toBe(401);
  });
});

describe('POST /api/groups/:groupId/settlements', () => {
  it('refuses a replayed idempotency key with 409 and records the payment once', async () => {
    const first = await rohan.agent.post(groupUrl('/settlements')).send(payment());
    const replay = await rohan.agent.post(groupUrl('/settlements')).send(payment());

    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({
      from: { id: rohan.user.id, name: 'Rohan Mehta' },
      to: { id: asha.user.id, name: 'Asha Rao' },
      amountPaise: 70000,
    });
    expect(replay.status).toBe(409);
    expect(replay.body.error).toMatchObject({
      code: 'CONFLICT',
      message: 'This payment has already been recorded.',
    });
    expect(await Settlement.countDocuments()).toBe(1);
  });

  it('records a payment once even when both submissions arrive together', async () => {
    const responses = await Promise.all([
      rohan.agent.post(groupUrl('/settlements')).send(payment()),
      rohan.agent.post(groupUrl('/settlements')).send(payment()),
    ]);

    expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409]);
    expect(await Settlement.countDocuments()).toBe(1);
  });

  it('refuses a payment to someone outside the group, at the to path', async () => {
    const outsider = await signUp(app, 'Kabir Shah');

    const response = await rohan.agent
      .post(groupUrl('/settlements'))
      .send(payment({ to: outsider.user.id }));

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { path: 'to', message: 'This person is not a member of the group.' },
    ]);
  });
});

describe('DELETE /api/groups/:groupId/members/:userId', () => {
  it('refuses with 409 while the member still owes money, and says how much', async () => {
    await addThreeExpenses();

    const response = await asha.agent.delete(groupUrl(`/members/${rohan.user.id}`));

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'CONFLICT',
      message: 'Rohan Mehta still owes ₹700.00. Settle up before removing them from the group.',
    });
  });

  it('removes a settled member, who then loses access to the group', async () => {
    await addThreeExpenses();
    await rohan.agent.post(groupUrl('/settlements')).send(payment());

    const response = await asha.agent.delete(groupUrl(`/members/${rohan.user.id}`));

    expect(response.status).toBe(200);
    expect(response.body.data.members.map(({ name }) => name)).toEqual(['Asha Rao', 'Meera Iyer']);
    expect((await rohan.agent.get(groupUrl(''))).status).toBe(403);
  });

  it('lets a member leave, but not remove someone else', async () => {
    const removeOther = await meera.agent.delete(groupUrl(`/members/${rohan.user.id}`));
    const leave = await meera.agent.delete(groupUrl(`/members/${meera.user.id}`));

    expect(removeOther.status).toBe(403);
    expect(leave.status).toBe(200);
  });

  it('keeps the creator of the group in it', async () => {
    const response = await asha.agent.delete(groupUrl(`/members/${asha.user.id}`));

    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('The creator of a group cannot be removed from it.');
  });

  it('answers 404 for someone not in the group and 400 for a malformed id', async () => {
    const unknown = await asha.agent.delete(groupUrl(`/members/${new Types.ObjectId()}`));
    const malformed = await asha.agent.delete(groupUrl('/members/nobody'));

    expect(unknown.status).toBe(404);
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_ID');
  });
});
