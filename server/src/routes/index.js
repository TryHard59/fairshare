import { Router } from 'express';
import { createAuthRouter } from './auth.js';
import { createGroupRouter } from './groups.js';

export function createApiRouter() {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ data: { status: 'ok' } });
  });
  router.use('/auth', createAuthRouter());
  router.use('/groups', createGroupRouter());

  return router;
}
