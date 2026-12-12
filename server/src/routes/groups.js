import { Router } from 'express';
import {
  createExpense,
  deleteExpense,
  listExpenses,
  updateExpense,
} from '../controllers/expenseController.js';
import { addMember, createGroup, getGroup, listGroups } from '../controllers/groupController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireGroupMember } from '../middleware/requireGroupMember.js';
import { validate, validateIds } from '../middleware/validate.js';
import {
  addMemberSchema,
  createExpenseSchema,
  createGroupSchema,
  updateExpenseSchema,
} from '../validators/index.js';
import { expenseParamsSchema } from '../validators/params.js';
import { paginationQuerySchema } from '../validators/query.js';

export function createGroupRouter() {
  const router = Router();

  router.use(requireAuth);
  router.get('/', listGroups);
  router.post('/', validate({ body: createGroupSchema }), createGroup);

  // Every route below names a group, so membership is checked once here, before any of them.
  router.use('/:groupId', requireGroupMember);
  router.get('/:groupId', getGroup);
  router.post('/:groupId/members', validate({ body: addMemberSchema }), addMember);

  router.get('/:groupId/expenses', validate({ query: paginationQuerySchema }), listExpenses);
  router.post('/:groupId/expenses', validate({ body: createExpenseSchema }), createExpense);
  router.patch(
    '/:groupId/expenses/:expenseId',
    validateIds(expenseParamsSchema),
    validate({ body: updateExpenseSchema }),
    updateExpense,
  );
  router.delete('/:groupId/expenses/:expenseId', validateIds(expenseParamsSchema), deleteExpense);

  return router;
}
