import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient } from './client.js';
import { queryKeys } from './queryKeys.js';

export function useSessionQuery() {
  return useQuery({
    queryKey: queryKeys.session,
    queryFn: fetchSessionUser,
    staleTime: Infinity,
  });
}

export function useLogin() {
  return useSessionMutation((credentials) => apiClient.post('/auth/login', credentials));
}

export function useRegister() {
  return useSessionMutation((account) => apiClient.post('/auth/register', account));
}

// Signing out ends with a full page load of the sign-in page. That discards every cached query
// and request in flight, so nothing of this account survives in memory for whoever signs in
// next, and it leaves no "return to" destination behind for them either.
export function useLogout() {
  return useMutation({
    mutationFn: () => apiClient.post('/auth/logout'),
    onSuccess: () => window.location.assign('/login'),
  });
}

// Not being signed in is an expected answer to "who am I", not a failure, so a 401 here
// resolves to no user. Anything else is a real error and propagates.
async function fetchSessionUser() {
  try {
    const { data } = await apiClient.get('/auth/me');
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

function useSessionMutation(send) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body) => (await send(body)).data,
    onSuccess: (user) => startSession(queryClient, user),
  });
}

// Signing in discards every other cached query, so nothing fetched for one account is ever
// shown to the next. The session query itself is updated in place rather than removed:
// the auth context is subscribed to it, and a removed query would leave that subscription
// watching a query the cache no longer holds.
function startSession(queryClient, user) {
  queryClient.setQueryData(queryKeys.session, user);
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== queryKeys.session[0] });
}
