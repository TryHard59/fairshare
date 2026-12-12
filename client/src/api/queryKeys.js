/**
 * Every query key in the app, so a mutation invalidates exactly the data it changed and no
 * component spells a key by hand. Keys nest under the group they belong to, so invalidating
 * one group's expenses also covers every page of them.
 */
export const queryKeys = {
  session: ['session'],
  groups: ['groups'],
  group: (groupId) => ['groups', groupId],
  expenses: (groupId) => ['groups', groupId, 'expenses'],
  expensePage: (groupId, page) => ['groups', groupId, 'expenses', { page }],
  balances: (groupId) => ['groups', groupId, 'balances'],
  settlements: (groupId) => ['groups', groupId, 'settlements'],
  suggestedSettlements: (groupId) => ['groups', groupId, 'settlements', 'suggested'],
  recordedSettlements: (groupId) => ['groups', groupId, 'settlements', 'recorded'],
};
