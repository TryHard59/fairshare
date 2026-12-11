import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';
import { logger } from '../utils/logger.js';

/**
 * Logs every request under a fresh id. The id is also returned in the X-Request-Id header and
 * in every error body, so a failure a person reports can be matched to its log line.
 */
export const requestLogger = pinoHttp({
  logger,
  genReqId(req, res) {
    const requestId = randomUUID();
    res.setHeader('X-Request-Id', requestId);
    return requestId;
  },
  customLogLevel(req, res, error) {
    if (error || res.statusCode >= 500) {
      return 'error';
    }
    if (res.statusCode >= 400) {
      return 'warn';
    }
    return 'info';
  },
});
