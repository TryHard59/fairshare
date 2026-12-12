import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { showToast } from '../lib/toasts.js';
import { ApiError } from './client.js';
import { queryKeys } from './queryKeys.js';

const MAX_RETRIES = 2;

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: endSessionWhenUnauthenticated }),
  mutationCache: new MutationCache({ onError: reportMutationFailure }),
  defaultOptions: {
    queries: { retry: retryServerFailures, staleTime: 30_000 },
    mutations: { retry: false },
  },
});

// A 4xx answer will not change on a retry; retrying it only keeps a spinner on screen longer.
function retryServerFailures(failureCount, error) {
  const isClientError = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return !isClientError && failureCount < MAX_RETRIES;
}

// A session that expires mid-use surfaces as a 401 on whatever query ran next. Clearing the
// session sends the route guard back to the sign-in page, remembering where the person was.
function endSessionWhenUnauthenticated(error) {
  if (error instanceof ApiError && error.status === 401) {
    queryClient.setQueryData(queryKeys.session, null);
  }
}

// Errors that name a field are shown next to that field by the form that sent them; every
// other mutation failure is announced as a toast.
function reportMutationFailure(error) {
  const belongsToAField = error instanceof ApiError && error.details.length > 0;
  if (!belongsToAField) {
    showToast(error.message);
  }
}
