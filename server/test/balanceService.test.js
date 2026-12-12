import { computeShares } from '@fairshare/shared/splits';
import { describe, expect, it } from 'vitest';
import { Expense } from '../src/models/Expense.js';
import { Group } from '../src/models/Group.js';
import { Settlement } from '../src/models/Settlement.js';
import { User } from '../src/models/User.js';
import { computeBalances } from '../src/services/balanceService.js';
import { useTestDatabase } from './support/database.js';

useTestDatabase();

const SPLIT_TYPES = ['EQUAL', 'EXACT', 'PERCENT'];

async function createPeople(count) {
  return User.insertMany(
    Array.from({ length: count }, (_, index) => ({
      name: `Person ${index + 1}`,
      email: `person${index + 1}@example.com`,
      passwordHash: 'not-a-real-hash',
    })),
  );
}

// Portions for EXACT and PERCENT splits: an even division with the remainder on the last
// participant, which is enough to give computeShares something uneven to round.
function evenPortions(total, count) {
  const base = Math.floor(total / count);
  return Array.from({ length: count }, (_, index) =>
    index === count - 1 ? total - base * (count - 1) : base,
  );
}

function participantsFor(splitType, users, amountPaise) {
  if (splitType === 'EQUAL') {
    return users.map((user) => ({ user }));
  }
  if (splitType === 'EXACT') {
    const portions = evenPortions(amountPaise, users.length);
    return users.map((user, index) => ({ user, sharePaise: portions[index] }));
  }
  const portions = evenPortions(10_000, users.length);
  return users.map((user, index) => ({ user, basisPoints: portions[index] }));
}

/**
 * The n-th of a fixed series of group histories: a handful of expenses of every split type
 * among varying subsets of the members, every fourth one deleted, and a few settlements.
 */
function historyScenario(n, groupId, members) {
  const ids = members.map((member) => member.id);
  const expenses = Array.from({ length: 3 + (n % 5) }, (_, e) => {
    const included = ids.filter((_, index) => (index + e + n) % 3 !== 0);
    const users = included.length > 0 ? included : ids;
    const splitType = SPLIT_TYPES[(n + e) % 3];
    const amountPaise = 1 + ((n * 7919 + e * 104_729) % 500_000);
    return {
      group: groupId,
      description: `Expense ${e}`,
      amountPaise,
      paidBy: ids[(n + e) % ids.length],
      splitType,
      splits: computeShares({
        amountPaise,
        splitType,
        participants: participantsFor(splitType, users, amountPaise),
      }),
      createdBy: ids[0],
      deletedAt: e % 4 === 3 ? new Date() : null,
    };
  });
  const settlements = Array.from({ length: n % 4 }, (_, s) => ({
    group: groupId,
    from: ids[(n + s) % ids.length],
    to: ids[(n + s + 1) % ids.length],
    amountPaise: 1 + ((n * 31 + s * 977) % 50_000),
    createdBy: ids[0],
    idempotencyKey: `scenario-${n}-payment-${s}`,
  }));
  return { expenses, settlements };
}

// An independent, deliberately plain calculation to check the pipeline against.
function expectedNets({ expenses, settlements }) {
  const nets = new Map();
  const add = (userId, amount) =>
    nets.set(String(userId), (nets.get(String(userId)) ?? 0) + amount);
  for (const expense of expenses.filter(({ deletedAt }) => deletedAt === null)) {
    add(expense.paidBy, expense.amountPaise);
    for (const { user, sharePaise } of expense.splits) {
      add(user, -sharePaise);
    }
  }
  for (const { from, to, amountPaise } of settlements) {
    add(from, amountPaise);
    add(to, -amountPaise);
  }
  return nets;
}

describe('computeBalances', () => {
  it('reports every member, with zero for someone who has no activity', async () => {
    const [asha, rohan] = await createPeople(2);
    const group = await Group.create({
      name: 'Flat 4B',
      createdBy: asha._id,
      members: [asha._id, rohan._id],
    });

    const balances = await computeBalances(group);

    expect(JSON.parse(JSON.stringify(balances))).toEqual([
      { user: { id: asha.id, name: 'Person 1' }, netPaise: 0 },
      { user: { id: rohan.id, name: 'Person 2' }, netPaise: 0 },
    ]);
  });

  it('matches a plain recomputation and sums to zero across 25 generated histories', async () => {
    const people = await createPeople(6);
    for (let n = 0; n < 25; n += 1) {
      const members = people.slice(0, 2 + (n % 5));
      const group = await Group.create({
        name: `Group ${n}`,
        createdBy: members[0]._id,
        members: members.map((member) => member._id),
      });
      const history = historyScenario(n, group._id, members);
      await Expense.insertMany(history.expenses);
      await Settlement.insertMany(history.settlements);

      const balances = await computeBalances(group);
      const expected = expectedNets(history);

      const total = balances.reduce((sum, { netPaise }) => sum + netPaise, 0);
      expect(total, `history ${n}`).toBe(0);
      for (const { user, netPaise } of balances) {
        expect(netPaise, `history ${n}, ${user.name}`).toBe(expected.get(user.id) ?? 0);
      }
    }
  });
});
