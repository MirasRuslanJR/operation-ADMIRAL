import type {
  ActivityLog,
  CalendarEvent,
  DailyReview,
  FocusSession,
  Goal,
  Habit,
  ImportRecord,
  PersistedData,
  Project,
  RecurringTemplate,
  Task,
  WeeklyReview,
} from '../lib/types';
import { DEFAULT_SETTINGS } from '../lib/data';

// ─────────────────────────────────────────────────────────────
// Соответствие «сущность приложения ↔ строка таблицы Supabase».
// ─────────────────────────────────────────────────────────────

export type Row = Record<string, unknown>;

export type TableName =
  | 'user_settings'
  | 'goals'
  | 'milestones'
  | 'projects'
  | 'recurring_templates'
  | 'tasks'
  | 'habits'
  | 'focus_sessions'
  | 'calendar_events'
  | 'daily_reviews'
  | 'weekly_reviews'
  | 'import_records'
  | 'activity_logs';

/** Порядок отправки: сначала родительские таблицы, затем зависимые (внешние ключи) */
export const PUSH_ORDER: TableName[] = [
  'user_settings',
  'goals',
  'milestones',
  'projects',
  'recurring_templates',
  'tasks',
  'habits',
  'focus_sessions',
  'calendar_events',
  'daily_reviews',
  'weekly_reviews',
  'import_records',
  'activity_logs',
];

/** Снимок настроек, хранящийся одной строкой */
export interface SettingsEntity {
  settings: PersistedData['settings'];
  dayMeta: PersistedData['dayMeta'];
  activeFocus: PersistedData['activeFocus'];
  notified: PersistedData['notified'];
  seeded: boolean;
}

export const SETTINGS_KEY = 'me';

/** Ключ конфликта для upsert и поле-идентификатор */
export const CONFLICT: Record<TableName, string> = {
  user_settings: 'user_id',
  daily_reviews: 'user_id,date',
  goals: 'id',
  milestones: 'id',
  projects: 'id',
  recurring_templates: 'id',
  tasks: 'id',
  habits: 'id',
  focus_sessions: 'id',
  calendar_events: 'id',
  weekly_reviews: 'id',
  import_records: 'id',
  activity_logs: 'id',
};

/** Ключ строки внутри таблицы */
export function rowKey(table: TableName, row: Row): string {
  if (table === 'user_settings') return SETTINGS_KEY;
  if (table === 'daily_reviews') return String(row.date);
  return String(row.id);
}

/** Таблицы, где локальное удаление НЕ означает удаление в облаке (локально хранится только хвост) */
export const APPEND_ONLY: TableName[] = ['activity_logs', 'import_records', 'focus_sessions'];

/** Внешние ключи, которые можно обнулить, если связанная запись отсутствует */
export const NULLABLE_FKS: Partial<Record<TableName, string[]>> = {
  goals: ['parent_id'],
  milestones: ['goal_id'],
  tasks: ['goal_id', 'project_id', 'template_id'],
  focus_sessions: ['task_id'],
};

const n = <T,>(v: T | undefined | null): T | null => (v === undefined ? null : v);
const iso = (v: unknown): string | undefined => (typeof v === 'string' && v ? new Date(v).toISOString() : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : v == null ? undefined : String(v));
const num = (v: unknown): number | undefined => (v == null ? undefined : Number(v));
const date = (v: unknown): string | undefined => (typeof v === 'string' && v ? v.slice(0, 10) : undefined);

/** Версия сущности для сравнения «что новее» (мс) */
export function versionOf(table: TableName, e: unknown): number | null {
  const o = e as Record<string, unknown>;
  const v =
    table === 'focus_sessions'
      ? o.endedAt
      : table === 'activity_logs'
        ? o.at
        : table === 'import_records' || table === 'recurring_templates' || table === 'user_settings'
          ? o.updatedAt
          : o.updatedAt;
  if (typeof v !== 'string') return null;
  const t = Date.parse(v);
  return isFinite(t) ? t : null;
}

// ───────── toRow ─────────

export function goalToRow(g: Goal, uid: string): Row {
  const base = {
    id: g.id,
    user_id: uid,
    sort_order: g.order,
    title: g.title,
    description: n(g.description),
    category: g.category,
    start_date: n(g.startDate),
    deadline: n(g.deadline),
    priority: g.priority,
    criterion: n(g.criterion),
    manual_progress: g.manualProgress,
    status: g.status,
    created_at: g.createdAt,
    updated_at: g.updatedAt,
  };
  if (g.level === 'MILESTONE') return { ...base, goal_id: n(g.parentId), done: g.done };
  return { ...base, parent_id: n(g.parentId), level: g.level };
}

export function taskToRow(t: Task, uid: string): Row {
  return {
    id: t.id,
    user_id: uid,
    title: t.title,
    description: n(t.description),
    date: t.date,
    time: n(t.time),
    deadline: n(t.deadline),
    category: t.category,
    priority: t.priority,
    status: t.status,
    kind: t.kind,
    required: t.kind === 'REQUIRED',
    estimated_minutes: n(t.estimatedMinutes),
    actual_minutes: n(t.actualMinutes),
    notes: n(t.notes),
    tags: t.tags,
    subtasks: t.subtasks,
    source: t.source,
    import_id: n(t.importId),
    template_id: n(t.templateId),
    goal_id: n(t.goalId),
    project_id: n(t.projectId),
    postpone_count: t.postponeCount,
    history: t.history,
    completed_at: n(t.completedAt),
    created_at: t.createdAt,
    updated_at: t.updatedAt,
  };
}

export function projectToRow(p: Project, uid: string): Row {
  return {
    id: p.id,
    user_id: uid,
    name: p.name,
    description: n(p.description),
    status: p.status,
    type: p.type,
    technologies: p.technologies,
    start_date: n(p.startDate),
    deadline: n(p.deadline),
    links: p.links,
    notes: n(p.notes),
    history: p.history,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  };
}

export function habitToRow(h: Habit, uid: string): Row {
  return {
    id: h.id,
    user_id: uid,
    name: h.name,
    description: n(h.description),
    category: h.category,
    frequency: h.frequency,
    reminder_time: n(h.reminderTime),
    paused: h.paused,
    log: h.log,
    created_at: h.createdAt,
    updated_at: h.updatedAt,
  };
}

export function sessionToRow(s: FocusSession, uid: string): Row {
  return {
    id: s.id,
    user_id: uid,
    task_id: n(s.taskId),
    task_title: n(s.taskTitle),
    category: s.category,
    mode: s.mode,
    planned_minutes: n(s.plannedMinutes),
    date: s.date,
    started_at: s.startedAt,
    ended_at: s.endedAt,
    work_seconds: Math.max(0, Math.round(s.workSeconds)),
    status: s.status,
    created_at: s.startedAt,
    updated_at: s.endedAt,
  };
}

export function dailyToRow(r: DailyReview, uid: string): Row {
  return { user_id: uid, date: r.date, note: r.note, updated_at: r.updatedAt };
}

export function weeklyToRow(r: WeeklyReview, uid: string): Row {
  return {
    id: r.id,
    user_id: uid,
    week_start: r.weekStart,
    week_end: r.weekEnd,
    answers: r.answers,
    stats: r.stats,
    actions: r.actions,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}

export function eventToRow(e: CalendarEvent, uid: string): Row {
  return {
    id: e.id,
    user_id: uid,
    title: e.title,
    type: e.type,
    date: e.date,
    time: n(e.time),
    category: e.category,
    notes: n(e.notes),
    done: e.done,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  };
}

export function activityToRow(a: ActivityLog, uid: string): Row {
  return { id: a.id, user_id: uid, at: a.at, type: a.type, message: a.message, entity_id: n(a.entityId), created_at: a.at, updated_at: a.at };
}

export function templateToRow(t: RecurringTemplate, uid: string, updatedAt: string): Row {
  return {
    id: t.id,
    user_id: uid,
    title: t.title,
    category: t.category,
    priority: t.priority,
    kind: t.kind,
    estimated_minutes: n(t.estimatedMinutes),
    weekdays: t.weekdays,
    enabled: t.enabled,
    created_at: t.createdAt,
    updated_at: t.updatedAt ?? updatedAt,
  };
}

export function importToRow(r: ImportRecord, uid: string, updatedAt: string): Row {
  return {
    id: r.id,
    user_id: uid,
    at: r.at,
    dates: r.dates,
    created_task_ids: r.createdTaskIds,
    removed_tasks: r.removedTasks,
    previous_notes: r.previousNotes,
    undone: r.undone,
    summary: r.summary,
    created_at: r.at,
    updated_at: r.updatedAt ?? updatedAt,
  };
}

export function settingsToRow(s: SettingsEntity, uid: string, updatedAt: string): Row {
  return {
    user_id: uid,
    settings: s.settings,
    day_meta: s.dayMeta,
    active_focus: s.activeFocus,
    notified: s.notified,
    seeded: s.seeded,
    updated_at: updatedAt,
  };
}

// ───────── fromRow ─────────

export function rowToGoal(r: Row, table: 'goals' | 'milestones'): Goal {
  const common = {
    id: String(r.id),
    order: num(r.sort_order) ?? 0,
    title: String(r.title ?? ''),
    description: str(r.description),
    category: (r.category as Goal['category']) ?? 'OTHER',
    startDate: date(r.start_date),
    deadline: date(r.deadline),
    priority: (r.priority as Goal['priority']) ?? 'NORMAL',
    criterion: str(r.criterion),
    manualProgress: r.manual_progress == null ? null : Number(r.manual_progress),
    status: (r.status as Goal['status']) ?? 'ACTIVE',
    createdAt: iso(r.created_at) ?? new Date().toISOString(),
    updatedAt: iso(r.updated_at) ?? new Date().toISOString(),
  };
  if (table === 'milestones') return { ...common, level: 'MILESTONE', parentId: str(r.goal_id), done: !!r.done };
  return { ...common, level: (r.level as Goal['level']) ?? 'GOAL', parentId: str(r.parent_id), done: false };
}

export function rowToTask(r: Row): Task {
  const kind = (r.kind as Task['kind']) ?? 'OPTIONAL';
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    description: str(r.description),
    date: date(r.date) ?? '',
    time: str(r.time),
    deadline: str(r.deadline)?.slice(0, 16),
    category: (r.category as Task['category']) ?? 'OTHER',
    priority: (r.priority as Task['priority']) ?? 'NORMAL',
    status: (r.status as Task['status']) ?? 'NOT_STARTED',
    kind,
    required: kind === 'REQUIRED',
    estimatedMinutes: num(r.estimated_minutes),
    actualMinutes: num(r.actual_minutes),
    notes: str(r.notes),
    tags: (r.tags as string[]) ?? [],
    subtasks: (r.subtasks as Task['subtasks']) ?? [],
    source: (r.source as Task['source']) ?? 'MANUAL',
    importId: str(r.import_id),
    templateId: str(r.template_id),
    goalId: str(r.goal_id),
    projectId: str(r.project_id),
    postponeCount: num(r.postpone_count) ?? 0,
    history: (r.history as Task['history']) ?? [],
    createdAt: iso(r.created_at) ?? new Date().toISOString(),
    updatedAt: iso(r.updated_at) ?? new Date().toISOString(),
    completedAt: iso(r.completed_at),
  };
}

export function rowToProject(r: Row): Project {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    description: str(r.description),
    status: (r.status as Project['status']) ?? 'IDEA',
    type: (r.type as Project['type']) ?? 'OTHER',
    technologies: (r.technologies as string[]) ?? [],
    startDate: date(r.start_date),
    deadline: date(r.deadline),
    links: (r.links as Project['links']) ?? [],
    notes: str(r.notes),
    history: (r.history as Project['history']) ?? [],
    createdAt: iso(r.created_at) ?? new Date().toISOString(),
    updatedAt: iso(r.updated_at) ?? new Date().toISOString(),
  };
}

export function rowToHabit(r: Row): Habit {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    description: str(r.description),
    category: (r.category as Habit['category']) ?? 'PERSONAL',
    frequency: (r.frequency as Habit['frequency']) ?? { type: 'DAILY' },
    reminderTime: str(r.reminder_time),
    paused: !!r.paused,
    log: (r.log as Habit['log']) ?? {},
    createdAt: iso(r.created_at) ?? new Date().toISOString(),
    updatedAt: iso(r.updated_at) ?? new Date().toISOString(),
  };
}

export function rowToSession(r: Row): FocusSession {
  return {
    id: String(r.id),
    taskId: str(r.task_id),
    taskTitle: str(r.task_title),
    category: (r.category as FocusSession['category']) ?? 'OTHER',
    mode: (r.mode as FocusSession['mode']) ?? 'FREE',
    plannedMinutes: num(r.planned_minutes),
    date: date(r.date) ?? '',
    startedAt: iso(r.started_at) ?? '',
    endedAt: iso(r.ended_at) ?? '',
    workSeconds: num(r.work_seconds) ?? 0,
    status: (r.status as FocusSession['status']) ?? 'COMPLETED',
  };
}

export function rowToDaily(r: Row): DailyReview {
  return { date: date(r.date) ?? '', note: String(r.note ?? ''), updatedAt: iso(r.updated_at) ?? new Date().toISOString() };
}

export function rowToWeekly(r: Row): WeeklyReview {
  return {
    id: String(r.id),
    weekStart: date(r.week_start) ?? '',
    weekEnd: date(r.week_end) ?? '',
    answers: (r.answers as string[]) ?? [],
    stats: r.stats as WeeklyReview['stats'],
    actions: (r.actions as string[]) ?? [],
    createdAt: iso(r.created_at) ?? new Date().toISOString(),
    updatedAt: iso(r.updated_at) ?? new Date().toISOString(),
  };
}

export function rowToEvent(r: Row): CalendarEvent {
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    type: (r.type as CalendarEvent['type']) ?? 'EVENT',
    date: date(r.date) ?? '',
    time: str(r.time),
    category: (r.category as CalendarEvent['category']) ?? 'OTHER',
    notes: str(r.notes),
    done: !!r.done,
    createdAt: iso(r.created_at) ?? new Date().toISOString(),
    updatedAt: iso(r.updated_at) ?? new Date().toISOString(),
  };
}

export function rowToActivity(r: Row): ActivityLog {
  return { id: String(r.id), at: iso(r.at) ?? '', type: r.type as ActivityLog['type'], message: String(r.message ?? ''), entityId: str(r.entity_id) };
}

export function rowToTemplate(r: Row): RecurringTemplate {
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    category: (r.category as RecurringTemplate['category']) ?? 'OTHER',
    priority: (r.priority as RecurringTemplate['priority']) ?? 'NORMAL',
    kind: (r.kind as RecurringTemplate['kind']) ?? 'OPTIONAL',
    estimatedMinutes: num(r.estimated_minutes),
    weekdays: ((r.weekdays as number[]) ?? []).map(Number),
    enabled: !!r.enabled,
    createdAt: iso(r.created_at) ?? new Date().toISOString(),
    updatedAt: iso(r.updated_at),
  };
}

export function rowToImport(r: Row): ImportRecord {
  return {
    id: String(r.id),
    at: iso(r.at) ?? '',
    dates: (r.dates as string[]) ?? [],
    createdTaskIds: (r.created_task_ids as string[]) ?? [],
    removedTasks: (r.removed_tasks as Task[]) ?? [],
    previousNotes: (r.previous_notes as ImportRecord['previousNotes']) ?? {},
    undone: !!r.undone,
    summary: String(r.summary ?? ''),
    updatedAt: iso(r.updated_at),
  };
}

export function rowToSettings(r: Row): SettingsEntity & { updatedAt?: string } {
  return {
    settings: { ...DEFAULT_SETTINGS, ...((r.settings as object) ?? {}) } as SettingsEntity['settings'],
    dayMeta: (r.day_meta as SettingsEntity['dayMeta']) ?? {},
    activeFocus: (r.active_focus as SettingsEntity['activeFocus']) ?? null,
    notified: (r.notified as SettingsEntity['notified']) ?? {},
    seeded: !!r.seeded,
    updatedAt: iso(r.updated_at),
  };
}
