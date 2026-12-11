import { env } from '../config/env.js';

export const SESSION_COOKIE = 'fairshare_session';
export const SESSION_LIFETIME_SECONDS = 7 * 24 * 60 * 60;

// httpOnly keeps the token away from page scripts; SameSite=Lax keeps it off cross-site
// form posts and subresource requests.
const cookieOptions = Object.freeze({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/',
});

export function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions,
    maxAge: SESSION_LIFETIME_SECONDS * 1000,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}

export function readSessionToken(req) {
  return req.cookies[SESSION_COOKIE];
}
