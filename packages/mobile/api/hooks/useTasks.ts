import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiClient } from '../client';
import type { CreateTaskPayload, Task } from '../../types';

export const taskKeys = {
  all: ['tasks'] as const,
  byPatient: (patientId: string) => [...taskKeys.all, patientId] as const,
};

interface MutationVariablesBase {
  patientId: string;
}

export interface MarkTaskDoneVariables extends MutationVariablesBase {
  taskId: string;
}

export interface DeleteTaskVariables extends MutationVariablesBase {
  taskId: string;
}

interface TaskMutationContext {
  previousTasks?: Task[];
  queryKey: readonly unknown[];
}

export function useTasks(patientId: string | undefined) {
  return useQuery<Task[], Error>({
    queryKey: taskKeys.byPatient(patientId ?? ''),
    queryFn: async () => {
      if (!patientId) {
        throw new Error('patientId is required');
      }
      const { data } = await apiClient.get<Task[]>(`/tasks/${patientId}`);
      return data;
    },
    enabled: patientId !== undefined && patientId.length > 0,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();

  return useMutation<Task, Error, CreateTaskPayload>({
    mutationFn: async (payload) => {
      const { data } = await apiClient.post<Task>('/tasks', payload);
      return data;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({
        queryKey: taskKeys.byPatient(created.patientId),
      });
    },
  });
}

export function useMarkTaskDone() {
  const queryClient = useQueryClient();

  return useMutation<Task, Error, MarkTaskDoneVariables, TaskMutationContext>({
    mutationFn: async ({ taskId }) => {
      const { data } = await apiClient.patch<Task>(`/tasks/${taskId}/done`);
      return data;
    },
    onMutate: async ({ patientId, taskId }) => {
      const queryKey = taskKeys.byPatient(patientId);
      await queryClient.cancelQueries({ queryKey });
      const previousTasks = queryClient.getQueryData<Task[]>(queryKey);
      queryClient.setQueryData<Task[]>(
        queryKey,
        (current: Task[] | undefined) =>
          current?.map((task: Task) =>
            task.id === taskId
              ? { ...task, isDone: true, doneAt: new Date().toISOString() }
              : task,
          ),
      );
      return { previousTasks, queryKey };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(context.queryKey, context.previousTasks);
      }
    },
    onSettled: (_data, _error, variables) => {
      void queryClient.invalidateQueries({
        queryKey: taskKeys.byPatient(variables.patientId),
      });
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, DeleteTaskVariables, TaskMutationContext>({
    mutationFn: async ({ taskId }) => {
      await apiClient.delete<void>(`/tasks/${taskId}`);
    },
    onMutate: async ({ patientId, taskId }) => {
      const queryKey = taskKeys.byPatient(patientId);
      await queryClient.cancelQueries({ queryKey });
      const previousTasks = queryClient.getQueryData<Task[]>(queryKey);
      queryClient.setQueryData<Task[]>(
        queryKey,
        (current: Task[] | undefined) =>
          current?.filter((task: Task) => task.id !== taskId),
      );
      return { previousTasks, queryKey };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(context.queryKey, context.previousTasks);
      }
    },
    onSettled: (_data, _error, variables) => {
      void queryClient.invalidateQueries({
        queryKey: taskKeys.byPatient(variables.patientId),
      });
    },
  });
}
