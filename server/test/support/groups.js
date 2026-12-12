import { expect } from 'vitest';

/**
 * Creates a group as `owner` and adds each of `others` to it through the API, returning the
 * group as the API describes it.
 */
export async function createGroupWith(owner, others = [], name = 'Flat 4B') {
  const created = await owner.agent.post('/api/groups').send({ name });
  expect(created.status).toBe(201);
  for (const other of others) {
    const added = await owner.agent
      .post(`/api/groups/${created.body.data.id}/members`)
      .send({ email: other.user.email });
    expect(added.status).toBe(200);
  }
  return created.body.data;
}

/** Each person's share of an expense from the API, keyed by user id. */
export function sharesByUser(expense) {
  return Object.fromEntries(expense.splits.map(({ user, sharePaise }) => [user.id, sharePaise]));
}
