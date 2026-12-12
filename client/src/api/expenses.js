import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { discardBalances } from './balances.js';
import { apiClient } from './client.js';
import { queryKeys } from './queryKeys.js';

export const EXPENSES_PER_PAGE = 10;

export function useExpensePage(groupId, page) {
  return useQuery({
    queryKey: queryKeys.expensePage(groupId, page),
    queryFn: () =>
      apiClient.get(`/groups/${groupId}/expenses?page=${page}&limit=${EXPENSES_PER_PAGE}`),
    // The current page stays on screen while the next one loads, instead of a spinner.
    placeholderData: keepPreviousData,
  });
}

export function useCreateExpense(groupId) {
  return useExpenseMutation(
    groupId,
    async (expense) => (await apiClient.post(`/groups/${groupId}/expenses`, expense)).data,
  );
}

export function useUpdateExpense(groupId, expenseId) {
  return useExpenseMutation(
    groupId,
    async (changes) =>
      (await apiClient.patch(`/groups/${groupId}/expenses/${expenseId}`, changes)).data,
  );
}

export function useDeleteExpense(groupId) {
  return useExpenseMutation(groupId, (expenseId) =>
    apiClient.delete(`/groups/${groupId}/expenses/${expenseId}`),
  );
}

// Any change to an expense moves balances, and so the suggested payments too. The expense list
// itself refetches in place, keeping the current page visible while it does.
function useExpenseMutation(groupId, mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.expenses(groupId) }),
        discardBalances(queryClient, groupId),
      ]),
  });
}
