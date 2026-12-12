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

// A recorded payment moves balances, which changes the suggested plan, and joins the list of
// recorded payments; the settlements key covers both of those.
export function useRecordSettlement(groupId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (settlement) =>
      (await apiClient.post(`/groups/${groupId}/settlements`, settlement)).data,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.balances(groupId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.settlements(groupId) }),
      ]),
  });
}
