import { formatPaise } from '@fairshare/shared/money';
import { Group } from '../models/Group.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { computeBalances } from './balanceService.js';

const MEMBER_FIELDS = 'name email';
const NOT_A_MEMBER = 'That person is not a member of this group.';

export async function listGroupsForUser(userId) {
  return Group.find({ members: userId }).sort({ updatedAt: -1 }).populate('members', MEMBER_FIELDS);
}

export async function createGroupForUser(user, { name }) {
  const group = await Group.create({ name, createdBy: user._id, members: [user._id] });
  return group.populate('members', MEMBER_FIELDS);
}

export async function loadGroupDetail(group) {
  return group.populate('members', MEMBER_FIELDS);
}

/**
 * Adds a registered person to the group. The update only matches while they are not yet a
 * member, so two simultaneous requests to add the same person cannot both succeed.
 */
export async function addMemberByEmail(group, email) {
  const user = await User.findOne({ email });
  if (user === null) {
    const message = 'No FairShare account uses that email. Ask them to sign up first.';
    throw AppError.notFound(message, [{ path: 'email', message }]);
  }
  const updated = await Group.findOneAndUpdate(
    { _id: group._id, members: { $ne: user._id } },
    { $push: { members: user._id } },
    { returnDocument: 'after' },
  ).populate('members', MEMBER_FIELDS);
  if (updated === null) {
    const message = `${user.name} is already a member of this group.`;
    throw AppError.conflict(message, [{ path: 'email', message }]);
  }
  return updated;
}

/**
 * Removes someone from the group. The group's creator may remove anyone else and any member
 * may leave; the creator stays, so a group is never left without a member who can manage it.
 * Nobody leaves while money is owed to or by them, because their balance would then vanish
 * from the group while everyone else's still counted it.
 */
export async function removeMemberFromGroup(group, actor, userId) {
  assertMayRemove(group, actor, userId);
  const balance = (await computeBalances(group)).find(({ user }) => user._id.equals(userId));
  if (balance.netPaise !== 0) {
    throw AppError.conflict(outstandingBalanceMessage(balance));
  }
  const updated = await Group.findOneAndUpdate(
    { _id: group._id, members: userId },
    { $pull: { members: userId } },
    { returnDocument: 'after' },
  ).populate('members', MEMBER_FIELDS);
  if (updated === null) {
    throw AppError.notFound(NOT_A_MEMBER);
  }
  return updated;
}

function assertMayRemove(group, actor, userId) {
  if (!group.hasMember(userId)) {
    throw AppError.notFound(NOT_A_MEMBER);
  }
  if (group.createdBy.equals(userId)) {
    throw AppError.conflict('The creator of a group cannot be removed from it.');
  }
  const isCreator = group.createdBy.equals(actor._id);
  const isLeaving = actor._id.equals(userId);
  if (!isCreator && !isLeaving) {
    throw AppError.forbidden('Only the creator of the group can remove other members.');
  }
}

function outstandingBalanceMessage({ user, netPaise }) {
  const amount = formatPaise(Math.abs(netPaise));
  const position = netPaise > 0 ? `is still owed ${amount}` : `still owes ${amount}`;
  return `${user.name} ${position}. Settle up before removing them from the group.`;
}
