import { Router } from 'express';
import { addMember, createGroup, getGroup, listGroups } from '../controllers/groupController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireGroupMember } from '../middleware/requireGroupMember.js';
import { validate } from '../middleware/validate.js';
import { addMemberSchema, createGroupSchema } from '../validators/index.js';

export function createGroupRouter() {
  const router = Router();

  router.use(requireAuth);
  router.get('/', listGroups);
  router.post('/', validate({ body: createGroupSchema }), createGroup);

  // Every route below names a group, so membership is checked once here, before any of them.
  router.use('/:groupId', requireGroupMember);
  router.get('/:groupId', getGroup);
  router.post('/:groupId/members', validate({ body: addMemberSchema }), addMember);

  return router;
}
