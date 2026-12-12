import {
  editExpense,
  listGroupExpenses,
  recordExpense,
  softDeleteExpense,
} from '../services/expenseService.js';

export async function listExpenses(req, res) {
  const { page, limit } = req.valid.query;
  const { expenses, total } = await listGroupExpenses(req.group, { page, limit });
  res.json({ data: expenses, meta: { page, limit, total } });
}

export async function createExpense(req, res) {
  const expense = await recordExpense(req.group, req.user, req.valid.body);
  res.status(201).json({ data: expense });
}

export async function updateExpense(req, res) {
  const { expenseId } = req.valid.params;
  res.json({ data: await editExpense(req.group, req.user, expenseId, req.valid.body) });
}

export async function deleteExpense(req, res) {
  await softDeleteExpense(req.group, req.user, req.valid.params.expenseId);
  res.status(204).end();
}
