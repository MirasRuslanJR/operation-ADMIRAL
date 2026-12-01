import type { AppSettings, PersistedData, Task, Goal, Project, Habit, CalendarEvent } from './types';
import { CATEGORIES, PRIORITIES, STATUSES } from './meta';
import { DEFAULT_TZ } from './time';

export const SCHEMA_VERSION = 2;
export const BACKUP_FORMAT = 'admiral-command-center-backup';

export const DEFAULT_SETTINGS: AppSettings = {
  projectName: 'OPERATION ADMIRAL 2029',
  timezone: DEFAULT_TZ,
  language: 'ru',
  theme: 'TACTICAL',
  style: 'OPS',
  accent: 'DEFAULT',
  emblem: 'DEFAULT',
  musicTheme: 'DEFAULT',
  animations: 'FULL',
  reducedMotion: 'SYSTEM',
  scene3d: 'AUTO',
  timeFormat: '24h',
  weekStartsOn: 1,
  dailyStudyTargetMinutes: 180,
  focusWork: 45,
  focusBreak: 10,
  notifications: {
    enabled: true,
    browser: false,
    deadlines: true,
    unfinished: true,
    sessions: true,
    weeklyReview: true,
    events: true,
  },
  operationStart: '2026-11-24',
  operationEnd: '2029-05-31',
  callsign: 'Адмирал',
  sounds: true,
  cinematics: true,
  music: true,
  musicVolume: 45,
};

export function emptyData(): PersistedData {
  return {
    tasks: [],
    goals: [],
    projects: [],
    habits: [],
    focusSessions: [],
    activeFocus: null,
    dailyReviews: [],
    weeklyReviews: [],
    events: [],
    activity: [],
    templates: [],
    imports: [],
    dayMeta: {},
    settings: DEFAULT_SETTINGS,
    notified: {},
    seeded: false,
  };
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function normalizeTask(t: Partial<Task> & Record<string, unknown>): Task | null {
  if (!t || typeof t.id !== 'string' || typeof t.title !== 'string') return null;
  const now = new Date().toISOString();
  const kind = t.kind === 'REQUIRED' || t.kind === 'OPTIONAL' || t.kind === 'LONG_TERM' ? t.kind : t.required ? 'REQUIRED' : 'OPTIONAL';
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    date: str(t.date, now.slice(0, 10)).slice(0, 10),
    time: typeof t.time === 'string' && /^\d{2}:\d{2}$/.test(t.time) ? t.time : undefined,
    deadline: typeof t.deadline === 'string' && t.deadline ? t.deadline.slice(0, 16) : undefined,
    category: CATEGORIES.includes(t.category as never) ? (t.category as Task['category']) : 'OTHER',
    priority: PRIORITIES.includes(t.priority as never) ? (t.priority as Task['priority']) : 'NORMAL',
    status: STATUSES.includes(t.status as never) ? (t.status as Task['status']) : 'NOT_STARTED',
    kind,
    required: kind === 'REQUIRED',
    estimatedMinutes: typeof t.estimatedMinutes === 'number' ? t.estimatedMinutes : undefined,
    actualMinutes: typeof t.actualMinutes === 'number' ? t.actualMinutes : undefined,
    notes: t.notes,
    tags: arr<string>(t.tags).filter((x) => typeof x === 'string'),
    subtasks: arr<Task['subtasks'][number]>(t.subtasks).filter((s) => s && typeof s.id === 'string'),
    source: t.source === 'CHATGPT_IMPORT' || t.source === 'TEMPLATE' ? t.source : 'MANUAL',
    importId: t.importId,
    templateId: t.templateId,
    goalId: t.goalId,
    projectId: t.projectId,
    postponeCount: typeof t.postponeCount === 'number' ? t.postponeCount : 0,
    history: arr<Task['history'][number]>(t.history),
    createdAt: str(t.createdAt, now),
    updatedAt: str(t.updatedAt, now),
    completedAt: t.completedAt,
  };
}

function normalizeGoal(g: Partial<Goal>): Goal | null {
  if (!g || typeof g.id !== 'string' || typeof g.title !== 'string') return null;
  const now = new Date().toISOString();
  return {
    id: g.id,
    level: g.level ?? 'GOAL',
    parentId: g.parentId,
    order: typeof g.order === 'number' ? g.order : 0,
    title: g.title,
    description: g.description,
    category: g.category ?? 'OTHER',
    startDate: g.startDate,
    deadline: g.deadline,
    priority: g.priority ?? 'NORMAL',
    criterion: g.criterion,
    manualProgress: typeof g.manualProgress === 'number' ? Math.max(0, Math.min(100, g.manualProgress)) : null,
    status: g.status ?? 'ACTIVE',
    done: !!g.done,
    createdAt: g.createdAt ?? now,
    updatedAt: g.updatedAt ?? now,
  };
}

/**
 * Приводит любые сохранённые/импортированные данные к текущей схеме.
 * Используется в миграциях persist и при восстановлении из JSON.
 */
export function normalizeData(input: unknown, fromVersion = SCHEMA_VERSION): PersistedData {
  const base = emptyData();
  if (!isObj(input)) return base;
  const d = input as Record<string, unknown>;

  // Миграции по версиям схемы. При изменении схемы добавлять шаги сюда.

  const settingsIn = isObj(d.settings) ? (d.settings as Partial<AppSettings>) : {};
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...settingsIn,
    notifications: { ...DEFAULT_SETTINGS.notifications, ...(isObj(settingsIn.notifications) ? settingsIn.notifications : {}) },
    language: 'ru',
  };
  // v2: новый визуальный стиль TACTICAL по умолчанию
  if (fromVersion < 2 || !['TACTICAL', 'NIGHT', 'NAVAL'].includes(settings.theme)) settings.theme = 'TACTICAL';
  if (settings.style !== 'OPS' && settings.style !== 'ARENA') settings.style = 'OPS';
  for (const k of ['accent', 'emblem', 'musicTheme'] as const) if (typeof settings[k] !== 'string' || !settings[k]) settings[k] = 'DEFAULT';

  return {
    tasks: arr<Task>(d.tasks).map((t) => normalizeTask(t as never)).filter((t): t is Task => !!t),
    goals: arr<Goal>(d.goals).map(normalizeGoal).filter((g): g is Goal => !!g),
    projects: arr<Project>(d.projects)
      .filter((p) => p && typeof p.id === 'string')
      .map((p) => ({ ...p, technologies: p.technologies ?? [], links: p.links ?? [], history: p.history ?? [], type: p.type ?? 'OTHER', status: p.status ?? 'IDEA' })),
    habits: arr<Habit>(d.habits)
      .filter((h) => h && typeof h.id === 'string')
      .map((h) => ({ ...h, log: h.log ?? {}, paused: !!h.paused, frequency: h.frequency ?? { type: 'DAILY' as const }, category: h.category ?? 'PERSONAL' })),
    focusSessions: arr(d.focusSessions),
    activeFocus: isObj(d.activeFocus) ? (d.activeFocus as unknown as PersistedData['activeFocus']) : null,
    dailyReviews: arr(d.dailyReviews),
    weeklyReviews: arr(d.weeklyReviews),
    events: arr<CalendarEvent>(d.events)
      .filter((e) => e && typeof e.id === 'string')
      .map((e) => ({ ...e, done: !!e.done, category: e.category ?? 'OTHER', type: e.type ?? 'EVENT' })),
    activity: arr(d.activity),
    templates: arr(d.templates),
    imports: arr(d.imports),
    dayMeta: isObj(d.dayMeta) ? (d.dayMeta as PersistedData['dayMeta']) : {},
    settings,
    notified: isObj(d.notified) ? (d.notified as Record<string, string>) : {},
    seeded: !!d.seeded,
  };
}

export function buildBackup(data: PersistedData) {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function parseBackup(text: string): PersistedData {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Файл не является корректным JSON.');
  }
  if (!isObj(json)) throw new Error('Неверная структура резервной копии.');
  if (json.format === BACKUP_FORMAT && isObj(json.data)) {
    const v = typeof json.schemaVersion === 'number' ? json.schemaVersion : 1;
    if (v > SCHEMA_VERSION) throw new Error('Резервная копия создана более новой версией приложения.');
    return normalizeData(json.data, v);
  }
  if (Array.isArray((json as Record<string, unknown>).tasks)) return normalizeData(json);
  throw new Error('Это не резервная копия ADMIRAL COMMAND CENTER.');
}

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function tasksToCsv(tasks: Task[]): string {
  const header = [
    'id', 'title', 'date', 'time', 'deadline', 'kind', 'category', 'priority', 'status',
    'estimatedMinutes', 'actualMinutes', 'source', 'postponeCount', 'createdAt', 'completedAt', 'notes', 'history',
  ];
  const rows = tasks.map((t) =>
    [
      t.id, t.title, t.date, t.time ?? '', t.deadline ?? '', t.kind, t.category, t.priority, t.status,
      t.estimatedMinutes ?? '', t.actualMinutes ?? '', t.source, t.postponeCount, t.createdAt, t.completedAt ?? '',
      t.notes ?? '',
      t.history.map((h) => `${h.at} ${h.type}${h.from ? ' ' + h.from : ''}${h.to ? ' → ' + h.to : ''}${h.comment ? ' (' + h.comment + ')' : ''}`).join(' | '),
    ].map(csvCell).join(','),
  );
  return '﻿' + [header.join(','), ...rows].join('\n');
}

export function downloadFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
