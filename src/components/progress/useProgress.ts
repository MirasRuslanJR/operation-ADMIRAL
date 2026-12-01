import { useMemo } from 'react';
import { computeProgress, type ProgressSummary } from '../../lib/progress';
import type { DateKey, FocusSession, Habit, Task } from '../../lib/types';
import { useToday } from '../../hooks';
import { useStore } from '../../store/useStore';

// Одна сводка на все компоненты: пересчёт только при изменении данных
let cache: { key: unknown[]; value: ProgressSummary } | null = null;

function cached(tasks: Task[], sessions: FocusSession[], habits: Habit[], today: DateKey, weekStartsOn: 0 | 1, operationStart: DateKey) {
  const key = [tasks, sessions, habits, today, weekStartsOn, operationStart];
  if (cache && cache.key.every((v, i) => v === key[i])) return cache.value;
  const value = computeProgress({ tasks, focusSessions: sessions, habits, today, weekStartsOn, operationStart });
  cache = { key, value };
  return value;
}

export function useProgress(): ProgressSummary {
  const tasks = useStore((s) => s.tasks);
  const sessions = useStore((s) => s.focusSessions);
  const habits = useStore((s) => s.habits);
  const weekStartsOn = useStore((s) => s.settings.weekStartsOn);
  const operationStart = useStore((s) => s.settings.operationStart);
  const today = useToday();
  return useMemo(() => cached(tasks, sessions, habits, today, weekStartsOn, operationStart), [tasks, sessions, habits, today, weekStartsOn, operationStart]);
}

/** Сводка вне React (для наблюдателя событий) */
export function progressNow(today: DateKey): ProgressSummary {
  const s = useStore.getState();
  return cached(s.tasks, s.focusSessions, s.habits, today, s.settings.weekStartsOn, s.settings.operationStart);
}
