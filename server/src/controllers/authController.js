import { authenticate, issueSessionToken, registerUser } from '../services/authService.js';
import { clearSessionCookie, setSessionCookie } from '../utils/sessionCookie.js';

export async function register(req, res) {
  const user = await registerUser(req.valid.body);
  setSessionCookie(res, issueSessionToken(user));
  res.status(201).json({ data: user });
}

export async function login(req, res) {
  const user = await authenticate(req.valid.body);
  setSessionCookie(res, issueSessionToken(user));
  res.json({ data: user });
}

export function logout(req, res) {
  clearSessionCookie(res);
  res.status(204).end();
}

export function getCurrentUser(req, res) {
  res.json({ data: req.user });
}
