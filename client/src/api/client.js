/**
 * The one place the client talks HTTP. Every call sends the session cookie, unwraps the API's
 * envelope and turns any failure, including an unreachable server, into an ApiError carrying
 * the server's code, message and per-field details.
 */
export class ApiError extends Error {
  constructor({ status, code, message, details = [], requestId }, options) {
    super(message, options);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

const UNREACHABLE_MESSAGE = 'Could not reach FairShare. Check your connection and try again.';

export const apiClient = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  patch: (path, body) => request('PATCH', path, body),
  delete: (path) => request('DELETE', path),
};

async function request(method, path, body) {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch((cause) => {
    throw new ApiError(
      { status: 0, code: 'NETWORK_ERROR', message: UNREACHABLE_MESSAGE },
      { cause },
    );
  });

  if (response.status === 204) {
    return { data: null };
  }
  const envelope = await readEnvelope(response);
  if (!response.ok) {
    throw new ApiError({ status: response.status, ...envelope.error });
  }
  return envelope;
}

// A proxy or gateway in front of the API answers with HTML when the API itself is down, so a
// body that is not JSON is reported as an unreachable server rather than a parse failure.
async function readEnvelope(response) {
  const isJson = response.headers.get('Content-Type')?.includes('application/json');
  if (!isJson) {
    throw new ApiError({
      status: response.status,
      code: 'NETWORK_ERROR',
      message: UNREACHABLE_MESSAGE,
    });
  }
  return response.json();
}
