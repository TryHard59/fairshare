import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client.js';
import { queryKeys } from './queryKeys.js';

export function useGroups() {
  return useQuery({
    queryKey: queryKeys.groups,
    queryFn: async () => (await apiClient.get('/groups')).data,
  });
}

export function useGroup(groupId) {
  return useQuery({
    queryKey: queryKeys.group(groupId),
    queryFn: async () => (await apiClient.get(`/groups/${groupId}`)).data,
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (group) => (await apiClient.post('/groups', group)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.groups, exact: true }),
  });
}

export function useAddMember(groupId) {
  return useMembershipMutation(
    groupId,
    async ({ email }) => (await apiClient.post(`/groups/${groupId}/members`, { email })).data,
  );
}

export function useRemoveMember(groupId) {
  return useMembershipMutation(
    groupId,
    async (userId) => (await apiClient.delete(`/groups/${groupId}/members/${userId}`)).data,
  );
}

// A change of membership changes the group, its place in the groups list and who appears in
// its balances.
function useMembershipMutation(groupId, mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (group) => {
      queryClient.setQueryData(queryKeys.group(groupId), group);
      queryClient.invalidateQueries({ queryKey: queryKeys.groups, exact: true });
      queryClient.invalidateQueries({ queryKey: queryKeys.balances(groupId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.suggestedSettlements(groupId) });
    },
  });
}
