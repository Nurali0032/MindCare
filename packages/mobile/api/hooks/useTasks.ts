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

/**
 * Raw task row as returned by the backend (Prisma field names:
 * `done`, `repeat`). Normalized below into the mobile `Task` contract.
 */
interface BackendTask {
  id: string;
  patientId: string;
  title: string;
  category: Task['category'];
  repeat: Task['repeatType'];
  scheduledAt: string;
  done: boolean;
  doneAt?: string | null;
  createdById: string;
  createdAt: string;
}

function normalizeTask(raw: BackendTask): Task {
  return {
    ...raw,
    isDone: raw.done,
    repeatType: raw.repeat,
  };
}

function toCreateTaskBody(payload: CreateTaskPayload): Record<string, unknown> {
  return {
    patientId: payload.patientId,
    title: payload.title,
    category: payload.category,
    repeatType: payload.repeatType,
    scheduledAt: payload.scheduledAt,
  };
}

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

export function useTasks(patientId: string | null | undefined) {
  return useQuery<Task[], Error>({
    queryKey: taskKeys.byPatient(patientId ?? ''),
    queryFn: async () => {
      if (!patientId) {
        throw new Error('patientId is required');
      }
      const { data } = await apiClient.get<BackendTask[]>(`/tasks/${patientId}`);
      return data.map(normalizeTask);
    },
    enabled: typeof patientId === 'string' && patientId.length > 0,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();

  return useMutation<Task, Error, CreateTaskPayload>({
    mutationFn: async (payload) => {
      // Backend field names differ (`repeatType` accepted, `description`
      // not modelled) — send exactly what CreateTaskDto validates.
      const { data } = await apiClient.post<Task>('/tasks', toCreateTaskBody(payload));
      return normalizeTask(data as unknown as BackendTask);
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
      const { data } = await apiClient.patch<BackendTask>(`/tasks/${taskId}/done`);
      return normalizeTask(data);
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
