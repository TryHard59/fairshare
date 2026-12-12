import { computeBalances } from '../services/balanceService.js';

export async function getBalances(req, res) {
  res.json({ data: await computeBalances(req.group) });
}
