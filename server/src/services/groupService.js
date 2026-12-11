import { Group } from '../models/Group.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

const MEMBER_FIELDS = 'name email';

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
