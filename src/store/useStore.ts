import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  ActiveFocus,
  ActivityLog,
  ActivityType,
  AppSettings,
  CalendarEvent,
  DateKey,
  FocusSession,
  Goal,
  Habit,
  ImportRecord,
  PersistedData,
  Project,
  RecurringTemplate,
  Task,
  TaskHistoryEntry,
  TaskStatus,
  WeeklyReview,
} from '../lib/types';
import { idbStorage } from '../lib/storage';
import { emptyData, normalizeData, SCHEMA_VERSION } from '../lib/data';
import { stableUuid, uid } from '../lib/uid';
import { isoNow, nowParts, setActiveTimezone, todayKey } from '../lib/time';
import { createOperationSeed } from '../lib/seed';
import { normalizeTitle, type ParsedDay } from '../lib/parser';
import { STATUS_META, PRIORITY_META } from '../lib/meta';

export type TaskInput = Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'history'>> & { title: string };

export interface ImportOutcome {
  record: ImportRecord;
  created: number;
  skipped: number;
  replaced: number;
}

interface Actions {
  // tasks
  addTask: (input: TaskInput) => Task;
  updateTask: (id: string, patch: Partial<Task>, comment?: string) => void;
  setStatus: (id: string, status: TaskStatus, comment?: string) => void;
  toggleComplete: (id: string) => void;
  postponeTask: (id: string, newDate: DateKey, reason?: string) => void;
  moveTaskDate: (id: string, newDate: DateKey) => void;
  deleteTask: (id: string) => void;
  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (taskId: string, subId: string) => void;
  removeSubtask: (taskId: string, subId: string) => void;
  appendTaskNote: (taskId: string, text: string) => void;
  // import
  applyImport: (days: ParsedDay[], mode: 'MERGE' | 'REPLACE', raw: string) => ImportOutcome;
  undoImport: (importId: string) => boolean;
  // goals
  addGoal: (g: Partial<Goal> & { title: string; level: Goal['level'] }) => Goal;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;
  // projects
  addProject: (p: Partial<Project> & { name: string }) => Project;
  updateProject: (id: string, patch: Partial<Project>, message?: string) => void;
  deleteProject: (id: string) => void;
  // habits
  addHabit: (h: Partial<Habit> & { name: string }) => Habit;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  toggleHabitDay: (id: string, date: DateKey) => void;
  deleteHabit: (id: string) => void;
  // events
  addEvent: (e: Partial<CalendarEvent> & { title: string; date: DateKey }) => CalendarEvent;
  updateEvent: (id: string, patch: Partial<CalendarEvent>) => void;
  deleteEvent: (id: string) => void;
  // focus
  startFocus: (cfg: Omit<ActiveFocus, 'phase' | 'accumulated' | 'runningSince' | 'workBanked' | 'startedAt'>) => void;
  pauseFocus: () => void;
  resumeFocus: () => void;
  startBreak: () => void;
  nextCycle: () => void;
  finishFocus: () => FocusSession | null;
  cancelFocus: () => void;
  // reviews
  saveDailyReview: (date: DateKey, note: string) => void;
  saveWeeklyReview: (r: Omit<WeeklyReview, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => WeeklyReview;
  deleteWeeklyReview: (id: string) => void;
  // templates
  addTemplate: (t: Omit<RecurringTemplate, 'id' | 'createdAt'>) => void;
  updateTemplate: (id: string, patch: Partial<RecurringTemplate>) => void;
  deleteTemplate: (id: string) => void;
  runTemplates: (date: DateKey) => number;
  // misc
  updateSettings: (patch: Partial<AppSettings>) => void;
  log: (type: ActivityType, message: string, entityId?: string) => void;
  markNotified: (key: string) => void;
  replaceAll: (data: PersistedData) => void;
  resetAll: () => void;
  seedIfNeeded: (salt?: string) => void;
  setDayMeta: (date: DateKey, meta: Partial<PersistedData['dayMeta'][string]>) => void;
}

export interface UIState {
  hydrated: boolean;
}

export type Store = PersistedData & Actions & UIState;

const MAX_ACTIVITY = 600;

/** Ключ локального хранилища до перехода в облако (и в локальном режиме) */
export const LOCAL_STATE_KEY = 'admiral-state';

let autoSeed = true;
/** В облачном режиме стартовая структура создаётся только после загрузки данных из облака */
export function setAutoSeed(v: boolean) {
  autoSeed = v;
}


function hist(type: TaskHistoryEntry['type'], from?: string, to?: string, comment?: string): TaskHistoryEntry {
  return { at: isoNow(), type, from, to, comment };
}

function focusElapsed(f: ActiveFocus, at = Date.now()): number {
  return f.accumulated + (f.runningSince ? Math.max(0, (at - f.runningSince) / 1000) : 0);
}

export function getFocusElapsed(f: ActiveFocus, at = Date.now()) {
  return focusElapsed(f, at);
}

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const log = (type: ActivityType, message: string, entityId?: string) => {
        const entry: ActivityLog = { id: uid(), at: isoNow(), type, message, entityId };
        set((s) => ({ activity: [entry, ...s.activity].slice(0, MAX_ACTIVITY) }));
      };

      const buildTask = (input: TaskInput, fixedId?: string): Task => {
        const now = isoNow();
        const kind = input.kind ?? (input.required ? 'REQUIRED' : 'OPTIONAL');
        return {
          id: fixedId ?? uid(),
          title: input.title.trim(),
          description: input.description,
          date: input.date ?? todayKey(),
          time: input.time,
          deadline: input.deadline,
          category: input.category ?? 'OTHER',
          priority: input.priority ?? 'NORMAL',
          status: input.status ?? 'NOT_STARTED',
          kind,
          required: kind === 'REQUIRED',
          estimatedMinutes: input.estimatedMinutes,
          actualMinutes: input.actualMinutes,
          notes: input.notes,
          tags: input.tags ?? [],
          subtasks: input.subtasks ?? [],
          source: input.source ?? 'MANUAL',
          importId: input.importId,
          templateId: input.templateId,
          goalId: input.goalId,
          projectId: input.projectId,
          postponeCount: 0,
          history: [hist('CREATED', undefined, undefined, input.source === 'CHATGPT_IMPORT' ? 'Импорт плана' : undefined)],
          createdAt: now,
          updatedAt: now,
          completedAt: input.status === 'COMPLETED' ? now : undefined,
        };
      };

      const patchTask = (id: string, fn: (t: Task) => Task) =>
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? fn(t) : t)) }));

      return {
        ...emptyData(),
        hydrated: false,

        log,

        addTask: (input) => {
          const task = buildTask(input);
          set((s) => ({ tasks: [...s.tasks, task] }));
          log('TASK_CREATED', `Создана задача «${task.title}»`, task.id);
          return task;
        },

        updateTask: (id, patch, comment) => {
          const t = get().tasks.find((x) => x.id === id);
          if (!t) return;
          const entries: TaskHistoryEntry[] = [];
          if (patch.date && patch.date !== t.date) entries.push(hist('DATE', t.date, patch.date, comment));
          if ('deadline' in patch && patch.deadline !== t.deadline)
            entries.push(hist('DEADLINE', t.deadline ?? '—', patch.deadline ?? '—', comment));
          if (patch.priority && patch.priority !== t.priority)
            entries.push(hist('PRIORITY', PRIORITY_META[t.priority].label, PRIORITY_META[patch.priority].label));
          if (patch.status && patch.status !== t.status)
            entries.push(hist('STATUS', STATUS_META[t.status].label, STATUS_META[patch.status].label, comment));
          if ('notes' in patch && patch.notes !== t.notes) entries.push(hist('NOTE', undefined, undefined, 'Заметка изменена'));
          const otherKeys = Object.keys(patch).filter((k) => !['date', 'deadline', 'priority', 'status', 'notes', 'updatedAt'].includes(k));
          if (otherKeys.some((k) => JSON.stringify((patch as Record<string, unknown>)[k]) !== JSON.stringify((t as unknown as Record<string, unknown>)[k])))
            entries.push(hist('EDIT', undefined, undefined, 'Параметры задачи изменены'));
          const kind = patch.kind ?? t.kind;
          let completedAt = t.completedAt;
          if (patch.status === 'COMPLETED' && t.status !== 'COMPLETED') completedAt = isoNow();
          if (patch.status && patch.status !== 'COMPLETED') completedAt = undefined;
          patchTask(id, (x) => ({
            ...x,
            ...patch,
            kind,
            required: kind === 'REQUIRED',
            completedAt,
            history: [...x.history, ...entries],
            updatedAt: isoNow(),
          }));
          if (entries.length) log('TASK_UPDATED', `Изменена задача «${t.title}»`, id);
        },

        setStatus: (id, status, comment) => {
          const t = get().tasks.find((x) => x.id === id);
          if (!t || t.status === status) return;
          get().updateTask(id, { status }, comment);
          if (status === 'COMPLETED') log('TASK_COMPLETED', `Выполнена задача «${t.title}»`, id);
          else if (t.status === 'COMPLETED') log('TASK_REOPENED', `Задача «${t.title}» снова открыта`, id);
        },

        toggleComplete: (id) => {
          const t = get().tasks.find((x) => x.id === id);
          if (!t) return;
          get().setStatus(id, t.status === 'COMPLETED' ? 'NOT_STARTED' : 'COMPLETED');
        },

        postponeTask: (id, newDate, reason) => {
          const t = get().tasks.find((x) => x.id === id);
          if (!t || newDate === t.date) return;
          patchTask(id, (x) => ({
            ...x,
            date: newDate,
            status: 'POSTPONED',
            completedAt: undefined,
            postponeCount: x.postponeCount + 1,
            history: [
              ...x.history,
              hist('DATE', x.date, newDate, reason || 'Перенос'),
              ...(x.status !== 'POSTPONED' ? [hist('STATUS', STATUS_META[x.status].label, 'POSTPONED')] : []),
            ],
            updatedAt: isoNow(),
          }));
          log('TASK_POSTPONED', `Задача «${t.title}» перенесена на ${newDate}${reason ? ` — ${reason}` : ''}`, id);
        },

        moveTaskDate: (id, newDate) => {
          const t = get().tasks.find((x) => x.id === id);
          if (!t || newDate === t.date) return;
          const isLater = newDate > t.date;
          patchTask(id, (x) => ({
            ...x,
            date: newDate,
            postponeCount: isLater && x.status !== 'COMPLETED' ? x.postponeCount + 1 : x.postponeCount,
            status: isLater && (x.status === 'NOT_STARTED' || x.status === 'IN_PROGRESS') ? 'POSTPONED' : x.status,
            history: [...x.history, hist('DATE', x.date, newDate, 'Перемещение в календаре')],
            updatedAt: isoNow(),
          }));
          log(isLater ? 'TASK_POSTPONED' : 'TASK_UPDATED', `Задача «${t.title}» перемещена: ${t.date} → ${newDate}`, id);
        },

        deleteTask: (id) => {
          const t = get().tasks.find((x) => x.id === id);
          if (!t) return;
          set((s) => ({ tasks: s.tasks.filter((x) => x.id !== id) }));
          log('TASK_DELETED', `Удалена задача «${t.title}»`, id);
        },

        addSubtask: (taskId, title) => {
          if (!title.trim()) return;
          patchTask(taskId, (t) => ({ ...t, subtasks: [...t.subtasks, { id: uid(), title: title.trim(), done: false }], updatedAt: isoNow() }));
        },
        toggleSubtask: (taskId, subId) =>
          patchTask(taskId, (t) => ({ ...t, subtasks: t.subtasks.map((s) => (s.id === subId ? { ...s, done: !s.done } : s)), updatedAt: isoNow() })),
        removeSubtask: (taskId, subId) =>
          patchTask(taskId, (t) => ({ ...t, subtasks: t.subtasks.filter((s) => s.id !== subId), updatedAt: isoNow() })),

        appendTaskNote: (taskId, text) => {
          if (!text.trim()) return;
          const stamp = nowParts();
          patchTask(taskId, (t) => ({
            ...t,
            notes: `${t.notes ? t.notes + '\n' : ''}[${stamp.date} ${stamp.time}] ${text.trim()}`,
            history: [...t.history, hist('NOTE', undefined, undefined, text.trim().slice(0, 80))],
            updatedAt: isoNow(),
          }));
        },

        // ───────── IMPORT ─────────
        applyImport: (days, mode, _raw) => {
          const importId = uid();
          const state = get();
          const created: Task[] = [];
          const removed: Task[] = [];
          const previousNotes: Record<string, string | null> = {};
          let skipped = 0;
          let tasks = [...state.tasks];
          const dayMeta = { ...state.dayMeta };

          for (const day of days) {
            if (mode === 'REPLACE') {
              // Заменяем только невыполненные импортированные задачи этой даты.
              const toRemove = tasks.filter(
                (t) => t.date === day.date && t.source === 'CHATGPT_IMPORT' && t.status !== 'COMPLETED' && t.status !== 'CANCELLED',
              );
              removed.push(...toRemove);
              const ids = new Set(toRemove.map((t) => t.id));
              tasks = tasks.filter((t) => !ids.has(t.id));
            }
            const existing = new Set(
              tasks.filter((t) => t.date === day.date).map((t) => `${t.kind}|${normalizeTitle(t.title)}`),
            );
            for (const p of [...day.required, ...day.optional]) {
              const key = `${p.kind}|${normalizeTitle(p.title)}`;
              if (existing.has(key)) {
                skipped++;
                continue;
              }
              existing.add(key);
              const t = buildTask({
                title: p.title,
                date: day.date,
                time: p.time,
                category: p.category,
                priority: p.priority,
                kind: p.kind,
                estimatedMinutes: p.estimatedMinutes,
                status: p.checked ? 'COMPLETED' : 'NOT_STARTED',
                source: 'CHATGPT_IMPORT',
                importId,
              });
              created.push(t);
            }
            const prevMeta = dayMeta[day.date];
            previousNotes[day.date] = prevMeta ? JSON.stringify(prevMeta) : null;
            dayMeta[day.date] = {
              ...prevMeta,
              explicitNoRequired: day.explicitNoRequired || undefined,
              note: day.note ?? prevMeta?.note,
            };
          }

          const record: ImportRecord = {
            id: importId,
            at: isoNow(),
            dates: days.map((d) => d.date),
            createdTaskIds: created.map((t) => t.id),
            removedTasks: removed,
            previousNotes,
            undone: false,
            summary: `${created.length} задач на ${days.map((d) => d.date).join(', ')}`,
            updatedAt: isoNow(),
          };
          set((s) => ({
            tasks: [...tasks, ...created],
            dayMeta,
            imports: [record, ...s.imports].slice(0, 50),
          }));
          log('IMPORT', `Импортирован план: ${record.summary}${skipped ? `, пропущено дубликатов: ${skipped}` : ''}`, importId);
          return { record, created: created.length, skipped, replaced: removed.length };
        },

        undoImport: (importId) => {
          const rec = get().imports.find((r) => r.id === importId);
          if (!rec || rec.undone) return false;
          const createdIds = new Set(rec.createdTaskIds);
          set((s) => {
            const dayMeta = { ...s.dayMeta };
            for (const [date, prev] of Object.entries(rec.previousNotes)) {
              if (prev == null) delete dayMeta[date];
              else dayMeta[date] = JSON.parse(prev);
            }
            // Задачи, которые уже были выполнены после импорта, сохраняем.
            const keep = s.tasks.filter((t) => !createdIds.has(t.id) || t.status === 'COMPLETED');
            return {
              tasks: [...keep, ...rec.removedTasks.filter((r) => !keep.some((k) => k.id === r.id))],
              dayMeta,
              imports: s.imports.map((r) => (r.id === importId ? { ...r, undone: true, updatedAt: isoNow() } : r)),
            };
          });
          log('IMPORT_UNDONE', `Импорт отменён: ${rec.summary}`, importId);
          return true;
        },

        // ───────── GOALS ─────────
        addGoal: (g) => {
          const now = isoNow();
          const siblings = get().goals.filter((x) => x.parentId === g.parentId);
          const goal: Goal = {
            id: uid(),
            order: siblings.length,
            category: 'OTHER',
            priority: 'NORMAL',
            manualProgress: null,
            status: 'ACTIVE',
            done: false,
            ...g,
            createdAt: now,
            updatedAt: now,
          };
          set((s) => ({ goals: [...s.goals, goal] }));
          log('GOAL_CREATED', `Добавлено: ${goal.level === 'MILESTONE' ? 'этап' : 'цель'} «${goal.title}»`, goal.id);
          return goal;
        },
        updateGoal: (id, patch) => {
          const g = get().goals.find((x) => x.id === id);
          if (!g) return;
          set((s) => ({ goals: s.goals.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: isoNow() } : x)) }));
          if (patch.done !== undefined && patch.done !== g.done)
            log('GOAL_UPDATED', `Этап «${g.title}» ${patch.done ? 'выполнен' : 'снова открыт'}`, id);
          else if (patch.status && patch.status !== g.status) log('GOAL_UPDATED', `Цель «${g.title}»: статус изменён`, id);
          else if (patch.manualProgress !== undefined && patch.manualProgress !== g.manualProgress)
            log('GOAL_UPDATED', `Цель «${g.title}»: прогресс ${patch.manualProgress ?? '—'}%`, id);
        },
        deleteGoal: (id) => {
          const all = get().goals;
          const ids = new Set<string>([id]);
          let grew = true;
          while (grew) {
            grew = false;
            for (const g of all) if (g.parentId && ids.has(g.parentId) && !ids.has(g.id)) {
              ids.add(g.id);
              grew = true;
            }
          }
          set((s) => ({
            goals: s.goals.filter((g) => !ids.has(g.id)),
            tasks: s.tasks.map((t) => (t.goalId && ids.has(t.goalId) ? { ...t, goalId: undefined } : t)),
          }));
        },

        // ───────── PROJECTS ─────────
        addProject: (p) => {
          const now = isoNow();
          const project: Project = {
            id: uid(),
            status: 'IDEA',
            type: 'OTHER',
            technologies: [],
            links: [],
            ...p,
            history: [{ at: now, message: 'Проект создан' }],
            createdAt: now,
            updatedAt: now,
          };
          set((s) => ({ projects: [...s.projects, project] }));
          log('PROJECT_CREATED', `Создан проект «${project.name}»`, project.id);
          return project;
        },
        updateProject: (id, patch, message) => {
          const p = get().projects.find((x) => x.id === id);
          if (!p) return;
          const msgs: string[] = [];
          if (patch.status && patch.status !== p.status) msgs.push(`Статус: ${p.status} → ${patch.status}`);
          if (patch.deadline !== undefined && patch.deadline !== p.deadline) msgs.push(`Дедлайн: ${p.deadline ?? '—'} → ${patch.deadline || '—'}`);
          if (message) msgs.push(message);
          const now = isoNow();
          set((s) => ({
            projects: s.projects.map((x) =>
              x.id === id ? { ...x, ...patch, history: [...x.history, ...msgs.map((m) => ({ at: now, message: m }))], updatedAt: now } : x,
            ),
          }));
          if (msgs.length) log('PROJECT_UPDATED', `Проект «${p.name}»: ${msgs.join('; ')}`, id);
        },
        deleteProject: (id) =>
          set((s) => ({
            projects: s.projects.filter((p) => p.id !== id),
            tasks: s.tasks.map((t) => (t.projectId === id ? { ...t, projectId: undefined } : t)),
          })),

        // ───────── HABITS ─────────
        addHabit: (h) => {
          const now = isoNow();
          const habit: Habit = {
            id: uid(),
            category: 'PERSONAL',
            frequency: { type: 'DAILY' },
            paused: false,
            log: {},
            ...h,
            createdAt: now,
            updatedAt: now,
          };
          set((s) => ({ habits: [...s.habits, habit] }));
          log('HABIT', `Создана привычка «${habit.name}»`, habit.id);
          return habit;
        },
        updateHabit: (id, patch) =>
          set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch, updatedAt: isoNow() } : h)) })),
        toggleHabitDay: (id, date) =>
          set((s) => ({
            habits: s.habits.map((h) => {
              if (h.id !== id) return h;
              const log = { ...h.log };
              if (log[date]) delete log[date];
              else log[date] = true;
              return { ...h, log, updatedAt: isoNow() };
            }),
          })),
        deleteHabit: (id) => set((s) => ({ habits: s.habits.filter((h) => h.id !== id) })),

        // ───────── EVENTS ─────────
        addEvent: (e) => {
          const now = isoNow();
          const ev: CalendarEvent = { id: uid(), type: 'EVENT', category: 'SCHOOL', done: false, ...e, createdAt: now, updatedAt: now };
          set((s) => ({ events: [...s.events, ev] }));
          log('EVENT_CREATED', `Добавлено событие «${ev.title}» на ${ev.date}`, ev.id);
          return ev;
        },
        updateEvent: (id, patch) =>
          set((s) => ({ events: s.events.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: isoNow() } : e)) })),
        deleteEvent: (id) => set((s) => ({ events: s.events.filter((e) => e.id !== id) })),

        // ───────── FOCUS ─────────
        startFocus: (cfg) => {
          set({
            activeFocus: {
              ...cfg,
              phase: 'WORK',
              accumulated: 0,
              runningSince: Date.now(),
              workBanked: 0,
              startedAt: isoNow(),
            },
          });
          if (cfg.taskId) {
            const t = get().tasks.find((x) => x.id === cfg.taskId);
            if (t && (t.status === 'NOT_STARTED' || t.status === 'POSTPONED')) get().setStatus(t.id, 'IN_PROGRESS');
          }
        },
        pauseFocus: () => {
          const f = get().activeFocus;
          if (!f || !f.runningSince) return;
          set({ activeFocus: { ...f, accumulated: focusElapsed(f), runningSince: null } });
        },
        resumeFocus: () => {
          const f = get().activeFocus;
          if (!f || f.runningSince) return;
          set({ activeFocus: { ...f, runningSince: Date.now() } });
        },
        startBreak: () => {
          const f = get().activeFocus;
          if (!f || f.phase !== 'WORK') return;
          const worked = Math.min(focusElapsed(f), f.workMinutes > 0 ? f.workMinutes * 60 : Infinity);
          set({ activeFocus: { ...f, phase: 'BREAK', workBanked: f.workBanked + worked, accumulated: 0, runningSince: Date.now() } });
        },
        nextCycle: () => {
          const f = get().activeFocus;
          if (!f) return;
          let banked = f.workBanked;
          if (f.phase === 'WORK') banked += Math.min(focusElapsed(f), f.workMinutes > 0 ? f.workMinutes * 60 : Infinity);
          set({ activeFocus: { ...f, phase: 'WORK', workBanked: banked, accumulated: 0, runningSince: Date.now() } });
        },
        finishFocus: () => {
          const f = get().activeFocus;
          if (!f) return null;
          let work = f.workBanked;
          if (f.phase === 'WORK') {
            const e = focusElapsed(f);
            work += f.workMinutes > 0 ? Math.min(e, f.workMinutes * 60) : e;
          }
          work = Math.round(work);
          const session: FocusSession = {
            id: uid(),
            taskId: f.taskId,
            taskTitle: f.taskTitle,
            category: f.category,
            mode: f.mode,
            plannedMinutes: f.workMinutes || undefined,
            date: todayKey(),
            startedAt: f.startedAt,
            endedAt: isoNow(),
            workSeconds: work,
            status: 'COMPLETED',
          };
          set((s) => ({ activeFocus: null, focusSessions: work >= 30 ? [...s.focusSessions, session] : s.focusSessions }));
          if (work >= 30 && f.taskId) {
            const t = get().tasks.find((x) => x.id === f.taskId);
            if (t) {
              const add = Math.round(work / 60);
              set((s) => ({
                tasks: s.tasks.map((x) =>
                  x.id === t.id
                    ? {
                        ...x,
                        actualMinutes: (x.actualMinutes ?? 0) + add,
                        history: [...x.history, hist('TIME', undefined, `+${add} мин`, 'Фокус-сессия')],
                        updatedAt: isoNow(),
                      }
                    : x,
                ),
              }));
            }
          }
          if (work >= 30) log('FOCUS_COMPLETED', `Фокус-сессия: ${Math.round(work / 60)} мин${f.taskTitle ? ` — «${f.taskTitle}»` : ''}`, session.id);
          return work >= 30 ? session : null;
        },
        cancelFocus: () => set({ activeFocus: null }),

        // ───────── REVIEWS ─────────
        saveDailyReview: (date, note) =>
          set((s) => {
            const others = s.dailyReviews.filter((r) => r.date !== date);
            return { dailyReviews: note.trim() ? [...others, { date, note, updatedAt: isoNow() }] : others };
          }),
        saveWeeklyReview: (r) => {
          const now = isoNow();
          const existing = r.id ? get().weeklyReviews.find((x) => x.id === r.id) : get().weeklyReviews.find((x) => x.weekStart === r.weekStart);
          const review: WeeklyReview = existing
            ? { ...existing, ...r, id: existing.id, updatedAt: now }
            : { ...r, id: uid(), createdAt: now, updatedAt: now };
          set((s) => ({ weeklyReviews: [...s.weeklyReviews.filter((x) => x.id !== review.id), review] }));
          log('REVIEW_SAVED', `Сохранён обзор недели ${review.weekStart} — ${review.weekEnd}`, review.id);
          return review;
        },
        deleteWeeklyReview: (id) => set((s) => ({ weeklyReviews: s.weeklyReviews.filter((r) => r.id !== id) })),

        // ───────── TEMPLATES ─────────
        addTemplate: (t) => set((s) => ({ templates: [...s.templates, { ...t, id: uid(), createdAt: isoNow(), updatedAt: isoNow() }] })),
        updateTemplate: (id, patch) => set((s) => ({ templates: s.templates.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: isoNow() } : t)) })),
        deleteTemplate: (id) => set((s) => ({ templates: s.templates.filter((t) => t.id !== id) })),
        runTemplates: (date) => {
          const s = get();
          const weekday = new Date(date + 'T12:00:00').getDay();
          let n = 0;
          for (const tpl of s.templates) {
            if (!tpl.enabled || !tpl.weekdays.includes(weekday)) continue;
            if (tpl.createdAt.slice(0, 10) > date) continue;
            const exists = get().tasks.some((t) => t.templateId === tpl.id && t.date === date);
            if (exists) continue;
            // ID зависит от шаблона и даты — разные устройства создадут одну и ту же задачу, а не дубликаты
            const task = buildTask(
              {
                title: tpl.title,
                date,
                category: tpl.category,
                priority: tpl.priority,
                kind: tpl.kind,
                estimatedMinutes: tpl.estimatedMinutes,
                source: 'TEMPLATE',
                templateId: tpl.id,
              },
              stableUuid(`tpl:${tpl.id}:${date}`),
            );
            set((st) => ({ tasks: [...st.tasks, task] }));
            n++;
          }
          return n;
        },

        // ───────── MISC ─────────
        updateSettings: (patch) =>
          set((s) => {
            const settings = { ...s.settings, ...patch, notifications: { ...s.settings.notifications, ...(patch.notifications ?? {}) } };
            setActiveTimezone(settings.timezone);
            return { settings };
          }),
        markNotified: (key) =>
          set((s) => {
            const notified = { ...s.notified, [key]: isoNow() };
            const keys = Object.keys(notified);
            if (keys.length > 800) for (const k of keys.slice(0, keys.length - 800)) delete notified[k];
            return { notified };
          }),
        replaceAll: (data) => {
          setActiveTimezone(data.settings.timezone);
          set({ ...data });
          log('SYSTEM', 'Данные восстановлены из резервной копии');
        },
        resetAll: () => {
          set({ ...emptyData() });
          setActiveTimezone(emptyData().settings.timezone);
          get().seedIfNeeded();
          log('SYSTEM', 'Все пользовательские данные удалены');
        },
        seedIfNeeded: (salt) => {
          if (get().seeded) return;
          const goals = get().goals.length ? get().goals : createOperationSeed(isoNow(), salt);
          set({ goals, seeded: true });
        },
        setDayMeta: (date, meta) => set((s) => ({ dayMeta: { ...s.dayMeta, [date]: { ...s.dayMeta[date], ...meta } } })),
      };
    },
    {
      name: LOCAL_STATE_KEY,
      version: SCHEMA_VERSION,
      // Загрузка кэша управляется вручную (sync/session.ts): у каждого пользователя свой кэш
      skipHydration: true,
      storage: createJSONStorage(() => idbStorage),
      partialize: (s): PersistedData => ({
        tasks: s.tasks,
        goals: s.goals,
        projects: s.projects,
        habits: s.habits,
        focusSessions: s.focusSessions,
        activeFocus: s.activeFocus,
        dailyReviews: s.dailyReviews,
        weeklyReviews: s.weeklyReviews,
        events: s.events,
        activity: s.activity,
        templates: s.templates,
        imports: s.imports,
        dayMeta: s.dayMeta,
        settings: s.settings,
        notified: s.notified,
        seeded: s.seeded,
      }),
      migrate: (persisted, version) => normalizeData(persisted, version) as unknown as Store,
      merge: (persisted, current) => ({ ...current, ...normalizeData(persisted) }),
      onRehydrateStorage: () => (state) => {
        if (state) setActiveTimezone(state.settings.timezone);
        useStore.setState({ hydrated: true });
        if (autoSeed) useStore.getState().seedIfNeeded();
      },
    },
  ),
);

export function snapshotData(): PersistedData {
  const s = useStore.getState();
  return {
    tasks: s.tasks,
    goals: s.goals,
    projects: s.projects,
    habits: s.habits,
    focusSessions: s.focusSessions,
    activeFocus: s.activeFocus,
    dailyReviews: s.dailyReviews,
    weeklyReviews: s.weeklyReviews,
    events: s.events,
    activity: s.activity,
    templates: s.templates,
    imports: s.imports,
    dayMeta: s.dayMeta,
    settings: s.settings,
    notified: s.notified,
    seeded: s.seeded,
  };
}
