import { Group } from '../models/Group.js';
import { AppError } from '../utils/AppError.js';
import { groupParamsSchema, parseIdParams } from '../validators/params.js';

/**
 * Loads the group named in the URL and admits the request only if the signed-in user belongs
 * to it, exposing the group as req.group. A group that does not exist is a 404; one that exists
 * but does not include the caller is a 403 that reveals nothing about it.
 */
export async function requireGroupMember(req, res, next) {
  const { groupId } = parseIdParams(groupParamsSchema, req.params);
  const group = await Group.findById(groupId);
  if (group === null) {
    throw AppError.notFound('That group does not exist.');
  }
  if (!group.members.some((memberId) => memberId.equals(req.user._id))) {
    throw AppError.forbidden('You are not a member of this group.');
  }
  req.group = group;
  next();
}
