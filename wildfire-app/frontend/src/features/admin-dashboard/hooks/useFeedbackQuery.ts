import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  feedbackService,
  type FeedbackFilters,
  type UpdateFeedbackData,
} from "@/features/admin-dashboard/services/feedback";

// query keys
const feedbackKeys = {
  all: ["feedback"] as const,
  lists: () => [...feedbackKeys.all, "list"] as const,
  list: (filters: FeedbackFilters) => [...feedbackKeys.lists(), filters] as const,
  details: () => [...feedbackKeys.all, "detail"] as const,
  detail: (id: number) => [...feedbackKeys.details(), id] as const,
  user: () => [...feedbackKeys.all, "user"] as const,
};

// hooks

/** fetch all feedback */
export const useFeedbackList = (filters: FeedbackFilters = {}) => {
  return useQuery({
    queryKey: feedbackKeys.list(filters),
    queryFn: async () => {
      return feedbackService.list(filters);
    },
    staleTime: 30000, // 30 seconds
  });
};

/** update feedback */
export const useUpdateFeedback = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: UpdateFeedbackData }) => {
      return feedbackService.update(id, updates);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: feedbackKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: feedbackKeys.lists() });
    },
  });
};

/** delete feedback */
export const useDeleteFeedback = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      return feedbackService.remove(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: feedbackKeys.lists() });
    },
  });
};
