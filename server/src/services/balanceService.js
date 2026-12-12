import { Expense } from '../models/Expense.js';
import { Settlement } from '../models/Settlement.js';
import { User } from '../models/User.js';

/**
 * Every member's net position in the group, in paise:
 *
 *   net = expenses they paid + settlements they paid
 *       - their shares of expenses - settlements they received
 *
 * A positive net is owed to them, a negative net is what they owe. Every expense and
 * settlement adds exactly as much as it subtracts, so the nets of a group always sum to zero.
 * Members with no activity are reported with a net of zero, in the group's member order.
 */
export async function computeBalances(group) {
  const [members, totals] = await Promise.all([
    User.find({ _id: { $in: group.members } }).select('name'),
    Expense.aggregate(ledgerPipeline(group._id)),
  ]);
  const membersById = new Map(members.map((member) => [member.id, member]));
  const netByUserId = new Map(totals.map(({ _id, netPaise }) => [String(_id), netPaise]));
  return group.members.map((memberId) => ({
    user: membersById.get(String(memberId)),
    netPaise: netByUserId.get(String(memberId)) ?? 0,
  }));
}

/**
 * One pipeline over both collections. Each live expense and each settlement is turned into
 * signed ledger entries, one per person it touches, and the entries are summed per person.
 * The database does the arithmetic next to the data, so the cost of a balance read does not
 * grow with the number of documents shipped to Node.
 */
function ledgerPipeline(groupId) {
  return [
    { $match: { group: groupId, deletedAt: null } },
    {
      $project: {
        _id: 0,
        entries: {
          $concatArrays: [
            [{ user: '$paidBy', amountPaise: '$amountPaise' }],
            {
              $map: {
                input: '$splits',
                as: 'split',
                in: { user: '$$split.user', amountPaise: { $subtract: [0, '$$split.sharePaise'] } },
              },
            },
          ],
        },
      },
    },
    {
      $unionWith: {
        coll: Settlement.collection.name,
        pipeline: [
          { $match: { group: groupId } },
          {
            $project: {
              _id: 0,
              entries: [
                { user: '$from', amountPaise: '$amountPaise' },
                { user: '$to', amountPaise: { $subtract: [0, '$amountPaise'] } },
              ],
            },
          },
        ],
      },
    },
    { $unwind: '$entries' },
    { $group: { _id: '$entries.user', netPaise: { $sum: '$entries.amountPaise' } } },
  ];
}
