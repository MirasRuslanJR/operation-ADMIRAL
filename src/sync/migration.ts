import type { Goal, PersistedData } from '../lib/types';
import { normalizeData } from '../lib/data';
import { idbStorage } from '../lib/storage';
import { LOCAL_STATE_KEY } from '../store/useStore';
import type { KV, SyncEngine } from './engine';
import { safeLocalStorage } from './engine';
import {
  PUSH_ORDER,
  activityToRow,
  dailyToRow,
  eventToRow,
  goalToRow,
  habitToRow,
  importToRow,
  projectToRow,
  rowKey,
  sessionToRow,
  settingsToRow,
  taskToRow,
  templateToRow,
  weeklyToRow,
  type Row,
  type TableName,
} from './mapping';

// ═════════════════════════════════════════════════════════════
// Однократный перенос данных, накопленных в браузере до перехода в облако.
// Локальные данные НЕ удаляются: удалить их можно только вручную после проверки.
// ═════════════════════════════════════════════════════════════

const SEED_GOAL_COUNT = 37;

export const TABLE_LABEL: Record<TableName, string> = {
  user_settings: 'Настройки',
  goals: 'Цели и фазы',
  milestones: 'Этапы целей',
  projects: 'Проекты',
  recurring_templates: 'Шаблоны',
  tasks: 'Задачи',
  habits: 'Привычки',
  focus_sessions: 'Фокус-сессии',
  calendar_events: 'События',
  daily_reviews: 'Рапорты дня',
  weekly_reviews: 'Обзоры недели',
  import_records: 'История импорта',
  activity_logs: 'Журнал действий',
};

/** Прочитать данные, сохранённые этим браузером до перехода в облако */
export async function readLegacy(): Promise<PersistedData | null> {
  const raw = await idbStorage.getItem(LOCAL_STATE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw as string) as { state?: unknown; version?: number };
    if (!parsed || typeof parsed !== 'object' || !parsed.state) return null;
    return normalizeData(parsed.state, parsed.version ?? 1);
  } catch {
    return null;
  }
}

/** Есть ли в локальных данных что-то, созданное пользователем (а не только стартовая структура) */
export function hasMeaningfulData(d: PersistedData): boolean {
  if (
    d.tasks.length ||
    d.projects.length ||
    d.habits.length ||
    d.focusSessions.length ||
    d.dailyReviews.length ||
    d.weeklyReviews.length ||
    d.events.length ||
    d.templates.length ||
    d.imports.length
  )
    return true;
  if (d.goals.length && d.goals.length !== SEED_GOAL_COUNT) return true;
  return d.goals.some((g) => g.updatedAt !== g.createdAt);
}

function flagKey(uid: string) {
  return `admiral-migration-${uid}`;
}

export function migrationFlag(uid: string, kv: KV = safeLocalStorage): 'done' | 'skipped' | null {
  const v = kv.getItem(flagKey(uid));
  return v === 'done' || v === 'skipped' ? v : null;
}

export function setMigrationFlag(uid: string, v: 'done' | 'skipped', kv: KV = safeLocalStorage) {
  kv.setItem(flagKey(uid), v);
}

export function legacyCounts(d: PersistedData): Record<string, number> {
  return {
    tasks: d.tasks.length,
    goals: d.goals.filter((g) => g.level !== 'MILESTONE').length,
    milestones: d.goals.filter((g) => g.level === 'MILESTONE').length,
    projects: d.projects.length,
    habits: d.habits.length,
    focus_sessions: d.focusSessions.length,
    calendar_events: d.events.length,
    daily_reviews: d.dailyReviews.length,
    weekly_reviews: d.weeklyReviews.length,
    recurring_templates: d.templates.length,
    import_records: d.imports.length,
    activity_logs: d.activity.length,
  };
}

/** Путь цели в иерархии («уровень/название» до корня) — для сопоставления одинаковых стартовых целей с разных устройств */
function goalPath(g: Goal, byId: Map<string, Goal>): string {
  const parts: string[] = [];
  let cur: Goal | undefined = g;
  let guard = 0;
  while (cur && guard++ < 10) {
    parts.unshift(`${cur.level}:${cur.title.trim().toLowerCase()}`);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return parts.join('/');
}

/**
 * Совмещение с данными, уже находящимися в облаке.
 * Одинаковые по месту в иерархии цели (например, стартовая структура, созданная на двух устройствах)
 * сводятся к одной записи; ссылки задач и этапов переводятся на неё.
 */
export function reconcileGoals(local: PersistedData, cloudGoals: Goal[]): { data: PersistedData; merged: number } {
  const cloudById = new Map(cloudGoals.map((g) => [g.id, g]));
  const cloudByPath = new Map(cloudGoals.map((g) => [goalPath(g, cloudById), g]));
  const localById = new Map(local.goals.map((g) => [g.id, g]));
  const remap = new Map<string, string>();
  for (const g of local.goals) {
    if (cloudById.has(g.id)) continue;
    const twin = cloudByPath.get(goalPath(g, localById));
    if (twin) remap.set(g.id, twin.id);
  }
  if (!remap.size) return { data: local, merged: 0 };
  const map = (id?: string) => (id && remap.has(id) ? remap.get(id) : id);
  const goals: Goal[] = [];
  for (const g of local.goals) {
    const target = remap.get(g.id);
    if (target) {
      const twin = cloudById.get(target)!;
      // Берём локальную версию только если она изменялась позже облачной
      if (Date.parse(g.updatedAt) > Date.parse(twin.updatedAt)) goals.push({ ...g, id: target, parentId: map(g.parentId) });
      continue;
    }
    goals.push({ ...g, parentId: map(g.parentId) });
  }
  return {
    data: { ...local, goals, tasks: local.tasks.map((t) => (t.goalId && remap.has(t.goalId) ? { ...t, goalId: remap.get(t.goalId) } : t)) },
    merged: remap.size,
  };
}

/** Строки для загрузки по таблицам */
export function legacyRows(d: PersistedData, uid: string, now: string): Record<TableName, Row[]> {
  return {
    user_settings: [settingsToRow({ settings: d.settings, dayMeta: d.dayMeta, activeFocus: d.activeFocus, notified: d.notified, seeded: true }, uid, now)],
    goals: d.goals.filter((g) => g.level !== 'MILESTONE').map((g) => goalToRow(g, uid)),
    milestones: d.goals.filter((g) => g.level === 'MILESTONE').map((g) => goalToRow(g, uid)),
    projects: d.projects.map((p) => projectToRow(p, uid)),
    recurring_templates: d.templates.map((t) => templateToRow(t, uid, t.createdAt)),
    tasks: d.tasks.map((t) => taskToRow(t, uid)),
    habits: d.habits.map((h) => habitToRow(h, uid)),
    focus_sessions: d.focusSessions.map((s) => sessionToRow(s, uid)),
    calendar_events: d.events.map((e) => eventToRow(e, uid)),
    daily_reviews: d.dailyReviews.map((r) => dailyToRow(r, uid)),
    weekly_reviews: d.weeklyReviews.map((r) => weeklyToRow(r, uid)),
    import_records: d.imports.map((r) => importToRow(r, uid, r.at)),
    activity_logs: d.activity.map((a) => activityToRow(a, uid)),
  };
}

export interface MigrationRow {
  table: TableName;
  local: number;
  uploaded: number;
  keptNewer: number;
  verified: number;
}

export interface MigrationResult {
  ok: boolean;
  rows: MigrationRow[];
  mergedGoals: number;
  error?: string;
}

/**
 * Загрузка в облако + проверка.
 * Настройки: если в облаке они уже есть, облачные сохраняются (добавляются только заметки дней).
 */
export async function migrateLegacy(
  engine: SyncEngine,
  legacy: PersistedData,
  cloudGoals: Goal[],
  cloudHasSettings: boolean,
  onStep: (label: string) => void,
): Promise<MigrationResult> {
  const uid = engine.uid;
  onStep('Сопоставление с данными в облаке');
  const { data, merged } = reconcileGoals(legacy, cloudGoals);
  const rows = legacyRows(data, uid, new Date().toISOString());
  if (cloudHasSettings) {
    // Облачные настройки главнее: не перетираем их старой копией с этого устройства
    rows.user_settings = [{ ...rows.user_settings[0], updated_at: new Date(0).toISOString() }];
  }
  const result: MigrationRow[] = [];
  for (const table of PUSH_ORDER) {
    const list = rows[table];
    if (!list.length) continue;
    onStep(`Загрузка: ${TABLE_LABEL[table]} (${list.length})`);
    const res = await engine.pushRows(table, list);
    if (!res.ok) {
      return {
        ok: false,
        rows: result,
        mergedGoals: merged,
        error: res.network ? 'Нет соединения с сервером. Локальные данные не изменены — повторите позже.' : `${TABLE_LABEL[table]}: ${res.error}`,
      };
    }
    result.push({ table, local: list.length, uploaded: res.accepted.size, keptNewer: res.rejected.length, verified: 0 });
  }
  // Проверка: каждая запись читается обратно из Supabase
  for (const r of result) {
    onStep(`Проверка: ${TABLE_LABEL[r.table]}`);
    const keys = rows[r.table].map((row) => rowKey(r.table, row));
    // Запись считается перенесённой, если она есть в базе (в т.ч. если там лежит более новая версия)
    r.verified = (await engine.fetchKeys(r.table, keys)).length;
  }
  onStep('Загрузка актуальных данных из облака');
  const readBack = await engine.pull({ full: true });
  const ok = readBack && result.every((r) => r.verified === r.local);
  return { ok, rows: result, mergedGoals: merged, error: ok ? undefined : 'Часть записей не подтверждена. Локальные данные сохранены — повторите перенос.' };
}
