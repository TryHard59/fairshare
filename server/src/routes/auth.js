import { Router } from 'express';
import { getCurrentUser, login, logout, register } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { createCredentialRateLimit } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validators/index.js';

export function createAuthRouter() {
  const router = Router();
  const credentialRateLimit = createCredentialRateLimit();

  router.post('/register', credentialRateLimit, validate({ body: registerSchema }), register);
  router.post('/login', credentialRateLimit, validate({ body: loginSchema }), login);
  router.post('/logout', logout);
  router.get('/me', requireAuth, getCurrentUser);

  return router;
}
