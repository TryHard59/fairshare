import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client.js';
import { queryKeys } from './queryKeys.js';

export function useBalances(groupId) {
  return useQuery({
    queryKey: queryKeys.balances(groupId),
    queryFn: async () => (await apiClient.get(`/groups/${groupId}/balances`)).data,
  });
}

export function useSuggestedSettlements(groupId) {
  return useQuery({
    queryKey: queryKeys.suggestedSettlements(groupId),
    queryFn: async () => (await apiClient.get(`/groups/${groupId}/settlements/suggested`)).data,
  });
}

export function useRecordedSettlements(groupId) {
  return useQuery({
    queryKey: queryKeys.recordedSettlements(groupId),
    queryFn: async () => (await apiClient.get(`/groups/${groupId}/settlements`)).data,
  });
}

export function useRecordSettlement(groupId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (settlement) =>
      (await apiClient.post(`/groups/${groupId}/settlements`, settlement)).data,
    onSuccess: () =>
      Promise.all([
        discardBalances(queryClient, groupId),
        queryClient.invalidateQueries({ queryKey: queryKeys.recordedSettlements(groupId) }),
      ]),
  });
}

/**
 * Called after anything that moves money in a group. Balances and the suggested plan are
 * dropped rather than refetched in the background, because until the new figures arrive the
 * cached ones are known to be wrong: a stale total would be misleading, and a suggested
 * payment that was just recorded would still offer to be recorded again.
 */
export function discardBalances(queryClient, groupId) {
  return Promise.all([
    queryClient.resetQueries({ queryKey: queryKeys.balances(groupId) }),
    queryClient.resetQueries({ queryKey: queryKeys.suggestedSettlements(groupId) }),
  ]);
}
