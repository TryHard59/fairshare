/**
 * An error whose status, code and message are safe to show to the client. The error handler
 * sends these as they are; anything else becomes a generic 500.
 */
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static validation(message, details) {
    return new AppError(400, 'VALIDATION_FAILED', message, details);
  }

  static invalidId(message) {
    return new AppError(400, 'INVALID_ID', message);
  }

  static unauthenticated(message = 'Sign in to continue.') {
    return new AppError(401, 'UNAUTHENTICATED', message);
  }

  static forbidden(message = 'You do not have access to this.') {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static notFound(message, details) {
    return new AppError(404, 'NOT_FOUND', message, details);
  }

  static conflict(message, details) {
    return new AppError(409, 'CONFLICT', message, details);
  }

  static payloadTooLarge(message) {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', message);
  }

  static tooManyRequests(message) {
    return new AppError(429, 'TOO_MANY_REQUESTS', message);
  }

  static internal() {
    return new AppError(
      500,
      'INTERNAL_ERROR',
      'Something went wrong on our side. Please try again.',
    );
  }
}
