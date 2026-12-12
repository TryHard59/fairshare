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

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.post('/auth/logout'),
    onSuccess: () => startSession(queryClient, null),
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

// Signing in or out discards every cached query, so nothing fetched for one account is ever
// shown to the next.
function startSession(queryClient, user) {
  queryClient.removeQueries();
  queryClient.setQueryData(queryKeys.session, user);
}
