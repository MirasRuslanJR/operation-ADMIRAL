import { create } from 'zustand';

export type SyncStatus = 'local' | 'connecting' | 'connected' | 'syncing' | 'offline' | 'error';

export interface SyncError {
  at: string;
  message: string;
}

export interface MigrationInfo {
  counts: Record<string, number>;
  total: number;
}

interface SyncState {
  mode: 'local' | 'cloud';
  status: SyncStatus;
  realtime: boolean;
  lastSyncedAt: string | null;
  pending: number;
  errors: SyncError[];
  /** Начальная загрузка из облака завершена — можно запускать шаблоны и стартовую структуру */
  ready: boolean;
  /** На устройстве найдены данные до перехода в облако */
  migration: MigrationInfo | null;
  panelOpen: boolean;
}

export const useSync = create<SyncState>()(() => ({
  mode: 'local',
  status: 'local',
  realtime: false,
  lastSyncedAt: null,
  pending: 0,
  errors: [],
  ready: false,
  migration: null,
  panelOpen: false,
}));

export function pushSyncError(message: string) {
  useSync.setState((s) => ({ errors: [{ at: new Date().toISOString(), message }, ...s.errors].slice(0, 20) }));
}
