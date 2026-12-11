import { Router } from 'express';
import { createAuthRouter } from './auth.js';

export function createApiRouter() {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ data: { status: 'ok' } });
  });
  router.use('/auth', createAuthRouter());

  return router;
}
