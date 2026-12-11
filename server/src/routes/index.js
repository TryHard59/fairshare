import { Router } from 'express';

export function createApiRouter() {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  return router;
}
