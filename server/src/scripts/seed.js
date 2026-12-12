/**
 * Replaces the database's contents with a small, realistic demo: four people, a flat and a
 * trip, every split type, a remainder that has to be distributed and one recorded payment.
 * Everything goes through the same schemas and services as the API, so the demo data obeys
 * every rule a real request would.
 */
import { randomUUID } from 'node:crypto';
import { rupeesToPaise } from '@fairshare/shared/money';
import { percentToBasisPoints } from '@fairshare/shared/splits';
import mongoose from 'mongoose';
import { connectToDatabase, disconnectFromDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { Group } from '../models/Group.js';
import { registerUser } from '../services/authService.js';
import { recordExpense } from '../services/expenseService.js';
import { addMemberByEmail, createGroupForUser } from '../services/groupService.js';
import { recordSettlement } from '../services/settlementService.js';
import { logger } from '../utils/logger.js';
import { createExpenseSchema, createSettlementSchema } from '../validators/index.js';

const DEMO_PASSWORD = 'fairshare-demo';

const PEOPLE = {
  asha: { name: 'Asha Rao', email: 'asha@example.com' },
  rohan: { name: 'Rohan Mehta', email: 'rohan@example.com' },
  meera: { name: 'Meera Iyer', email: 'meera@example.com' },
  kabir: { name: 'Kabir Shah', email: 'kabir@example.com' },
};

const FLAT_EXPENSES = [
  ['Rent for December', '36,000', 'asha', '2026-12-01', equally('asha', 'rohan', 'meera')],
  ['Electricity bill', '2,317.45', 'rohan', '2026-12-03', equally('asha', 'rohan', 'meera')],
  [
    'Groceries',
    '1,840',
    'meera',
    '2026-12-05',
    exactly({ asha: '600', rohan: '540', meera: '700' }),
  ],
  [
    'Wi-Fi annual plan',
    '7,999',
    'asha',
    '2026-12-06',
    byPercent({ asha: '33.33', rohan: '33.33', meera: '33.34' }),
  ],
  ['Cleaning supplies', '645.50', 'rohan', '2026-12-09', equally('asha', 'rohan', 'meera')],
  ['House-warming dinner', '4,200', 'meera', '2026-12-10', equally('asha', 'rohan', 'meera')],
  ['Water purifier service', '1,250', 'asha', '2026-12-11', equally('asha', 'rohan')],
];

const TRIP_EXPENSES = [
  ['Flights to Goa', '18,600', 'rohan', '2026-11-14', equally('rohan', 'asha', 'kabir')],
  [
    'Villa, three nights',
    '21,000',
    'kabir',
    '2026-11-14',
    byPercent({ rohan: '40', asha: '30', kabir: '30' }),
  ],
  [
    'Scooter rental',
    '2,400',
    'asha',
    '2026-11-15',
    exactly({ asha: '600', rohan: '900', kabir: '900' }),
  ],
  ['Seafood dinner', '3,350', 'kabir', '2026-11-15', equally('rohan', 'asha', 'kabir')],
  ['Fuel', '515', 'rohan', '2026-11-16', equally('rohan', 'kabir')],
];

if (env.NODE_ENV === 'production') {
  throw new Error(
    'Refusing to seed: the seed script replaces all data and never runs in production.',
  );
}

await connectToDatabase(env.MONGODB_URI);
try {
  await seed();
} finally {
  await disconnectFromDatabase();
}

async function seed() {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.syncIndexes();

  const users = await registerEveryone();
  const flat = await createGroup('Flat 4B', users.asha, [users.rohan, users.meera]);
  await addExpenses(flat, users, FLAT_EXPENSES);
  await recordSettlement(
    flat,
    users.rohan,
    createSettlementSchema.parse({
      from: users.rohan.id,
      to: users.asha.id,
      amountPaise: rupeesToPaise('10,000'),
      idempotencyKey: randomUUID(),
    }),
  );

  const trip = await createGroup('Goa trip', users.rohan, [users.asha, users.kabir]);
  await addExpenses(trip, users, TRIP_EXPENSES);

  logger.info(
    { accounts: Object.values(PEOPLE).map(({ email }) => email), password: DEMO_PASSWORD },
    'Seeded demo data',
  );
}

async function registerEveryone() {
  const entries = await Promise.all(
    Object.entries(PEOPLE).map(async ([key, person]) => [
      key,
      await registerUser({ ...person, password: DEMO_PASSWORD }),
    ]),
  );
  return Object.fromEntries(entries);
}

// Members are added by email exactly as the API does it; the group is then read back so its
// member list holds plain ids, which is the shape the services check membership against.
async function createGroup(name, creator, others) {
  const group = await createGroupForUser(creator, { name });
  for (const other of others) {
    await addMemberByEmail(group, other.email);
  }
  return Group.findById(group._id);
}

async function addExpenses(group, users, expenses) {
  for (const [description, rupees, payer, spentAt, splitBy] of expenses) {
    const { splitType, splits } = splitBy(users);
    const body = createExpenseSchema.parse({
      description,
      amountPaise: rupeesToPaise(rupees),
      paidBy: users[payer].id,
      spentAt,
      splitType,
      splits,
    });
    await recordExpense(group, users[payer], body);
  }
}

function equally(...people) {
  return (users) => ({
    splitType: 'EQUAL',
    splits: people.map((person) => ({ user: users[person].id })),
  });
}

function exactly(sharesInRupees) {
  return (users) => ({
    splitType: 'EXACT',
    splits: Object.entries(sharesInRupees).map(([person, rupees]) => ({
      user: users[person].id,
      sharePaise: rupeesToPaise(rupees),
    })),
  });
}

function byPercent(percentages) {
  return (users) => ({
    splitType: 'PERCENT',
    splits: Object.entries(percentages).map(([person, percent]) => ({
      user: users[person].id,
      basisPoints: percentToBasisPoints(percent),
    })),
  });
}
