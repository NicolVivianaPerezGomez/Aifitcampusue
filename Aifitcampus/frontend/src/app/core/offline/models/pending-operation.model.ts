export type PendingOperationType = 'ROUTINE_EXECUTE';

export interface PendingRoutineExecutePayload {
  routineId: number;
  durationSeconds: number;
  completed?: boolean;
  completionPercentage?: number;
}

export interface PendingOperation {
  id: string;
  type: PendingOperationType;
  payload: PendingRoutineExecutePayload;
  createdAt: string;
  attempts: number;
}

export interface OfflineCacheEntry<T> {
  key: string;
  data: T;
  updatedAt: string;
}
