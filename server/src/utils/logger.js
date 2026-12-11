import { pino } from 'pino';
import { env } from '../config/env.js';

const levelByEnvironment = {
  development: 'debug',
  test: 'silent',
  production: 'info',
};

export const logger = pino({
  level: levelByEnvironment[env.NODE_ENV],
  // The session cookie is a bearer credential and must never be written to a log.
  redact: ['req.headers.cookie', 'res.headers["set-cookie"]'],
});
