import {
  listGroupSettlements,
  recordSettlement,
  suggestSettlements,
} from '../services/settlementService.js';

export async function getSuggestedSettlements(req, res) {
  res.json({ data: await suggestSettlements(req.group) });
}

export async function createSettlement(req, res) {
  const settlement = await recordSettlement(req.group, req.user, req.valid.body);
  res.status(201).json({ data: settlement });
}

export async function listSettlements(req, res) {
  res.json({ data: await listGroupSettlements(req.group) });
}
