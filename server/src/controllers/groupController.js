import {
  addMemberByEmail,
  createGroupForUser,
  listGroupsForUser,
  loadGroupDetail,
  removeMemberFromGroup,
} from '../services/groupService.js';

export async function listGroups(req, res) {
  res.json({ data: await listGroupsForUser(req.user._id) });
}

export async function createGroup(req, res) {
  const group = await createGroupForUser(req.user, req.valid.body);
  res.status(201).json({ data: group });
}

export async function getGroup(req, res) {
  res.json({ data: await loadGroupDetail(req.group) });
}

export async function addMember(req, res) {
  res.json({ data: await addMemberByEmail(req.group, req.valid.body.email) });
}

export async function removeMember(req, res) {
  const { userId } = req.valid.params;
  res.json({ data: await removeMemberFromGroup(req.group, req.user, userId) });
}
