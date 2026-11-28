import type { SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';
import type { PersistedData } from '../lib/types';
import type { Store } from '../store/useStore';
import { setActiveTimezone } from '../lib/time';
import {
  APPEND_ONLY,
  CONFLICT,
  NULLABLE_FKS,
  PUSH_ORDER,
  SETTINGS_KEY,
  activityToRow,
  dailyToRow,
  eventToRow,
  goalToRow,
  habitToRow,
  importToRow,
  projectToRow,
  rowKey,
  rowToActivity,
  rowToDaily,
  rowToEvent,
  rowToGoal,
  rowToHabit,
  rowToImport,
  rowToProject,
  rowToSession,
  rowToSettings,
  rowToTask,
  rowToTemplate,
  rowToWeekly,
  sessionToRow,
  settingsToRow,
  taskToRow,
  templateToRow,
  versionOf,
  weeklyToRow,
  type Row,
  type TableName,
} from './mapping';
import { pushSyncError, useSync } from './status';

// ═════════════════════════════════════════════════════════════
// Движок синхронизации
//
//  • Каждое изменение стора превращается в операцию в очереди (outbox).
//    Очередь хранится в localStorage и переживает перезагрузку и офлайн.
//  • Отправка: upsert с updated_at = момент изменения. Если в базе строка
//    новее, триггер её не перезапишет — клиент забирает серверную версию.
//  • Удаление мягкое (deleted_at), поэтому удалённое не «воскресает».
//  • Загрузка: по server_updated_at (курсор на таблицу) + Realtime.
// ═════════════════════════════════════════════════════════════

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const safeLocalStorage: KV = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* quota / private mode */
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

export interface StoreApi {
  getState(): Store;
  setState(partial: Partial<Store>): void;
  subscribe(listener: (state: Store, prev: Store) => void): () => void;
}

export interface Op {
  table: TableName;
  key: string;
  row: Row;
  seq: number;
  attempts: number;
  error?: string;
}

export interface EngineOptions {
  client: SupabaseClient;
  store: StoreApi;
  uid: string;
  kv?: KV;
  onError?: (message: string) => void;
  /** Задержка перед отправкой накопленных изменений, мс */
  debounceMs?: number;
}

type Snap = Pick<
  PersistedData,
  'tasks' | 'goals' | 'projects' | 'habits' | 'focusSessions' | 'dailyReviews' | 'weeklyReviews' | 'events' | 'activity' | 'templates' | 'imports' | 'settings' | 'dayMeta' | 'activeFocus' | 'notified' | 'seeded'
>;

interface Coll {
  table: TableName;
  /** Ссылка на массив в сторе: если не изменилась — коллекцию не сравниваем */
  source: (s: Snap) => unknown;
  pick: (s: Snap) => { [k: string]: unknown }[];
  key: (e: never) => string;
  toRow: (e: never, uid: string, now: string) => Row;
}

const COLLS: Coll[] = [
  { table: 'goals', source: (s) => s.goals, pick: (s) => s.goals.filter((g) => g.level !== 'MILESTONE') as never, key: (e: { id: string }) => e.id, toRow: (e, uid) => goalToRow(e, uid) },
  { table: 'milestones', source: (s) => s.goals, pick: (s) => s.goals.filter((g) => g.level === 'MILESTONE') as never, key: (e: { id: string }) => e.id, toRow: (e, uid) => goalToRow(e, uid) },
  { table: 'projects', source: (s) => s.projects, pick: (s) => s.projects as never, key: (e: { id: string }) => e.id, toRow: (e, uid) => projectToRow(e, uid) },
  { table: 'recurring_templates', source: (s) => s.templates, pick: (s) => s.templates as never, key: (e: { id: string }) => e.id, toRow: (e, uid, now) => templateToRow(e, uid, now) },
  { table: 'tasks', source: (s) => s.tasks, pick: (s) => s.tasks as never, key: (e: { id: string }) => e.id, toRow: (e, uid) => taskToRow(e, uid) },
  { table: 'habits', source: (s) => s.habits, pick: (s) => s.habits as never, key: (e: { id: string }) => e.id, toRow: (e, uid) => habitToRow(e, uid) },
  { table: 'focus_sessions', source: (s) => s.focusSessions, pick: (s) => s.focusSessions as never, key: (e: { id: string }) => e.id, toRow: (e, uid) => sessionToRow(e, uid) },
  { table: 'calendar_events', source: (s) => s.events, pick: (s) => s.events as never, key: (e: { id: string }) => e.id, toRow: (e, uid) => eventToRow(e, uid) },
  { table: 'daily_reviews', source: (s) => s.dailyReviews, pick: (s) => s.dailyReviews as never, key: (e: { date: string }) => e.date, toRow: (e, uid) => dailyToRow(e, uid) },
  { table: 'weekly_reviews', source: (s) => s.weeklyReviews, pick: (s) => s.weeklyReviews as never, key: (e: { id: string }) => e.id, toRow: (e, uid) => weeklyToRow(e, uid) },
  { table: 'import_records', source: (s) => s.imports, pick: (s) => s.imports as never, key: (e: { id: string }) => e.id, toRow: (e, uid, now) => importToRow(e, uid, now) },
  { table: 'activity_logs', source: (s) => s.activity, pick: (s) => s.activity as never, key: (e: { id: string }) => e.id, toRow: (e, uid) => activityToRow(e, uid) },
];

/** Изменения между двумя состояниями стора → строки для отправки */
export function diffState(prev: Snap, next: Snap, uid: string, now: string): Omit<Op, 'seq' | 'attempts'>[] {
  const ops: Omit<Op, 'seq' | 'attempts'>[] = [];
  if (
    prev.settings !== next.settings ||
    prev.dayMeta !== next.dayMeta ||
    prev.activeFocus !== next.activeFocus ||
    prev.notified !== next.notified ||
    prev.seeded !== next.seeded
  ) {
    ops.push({
      table: 'user_settings',
      key: SETTINGS_KEY,
      row: settingsToRow({ settings: next.settings, dayMeta: next.dayMeta, activeFocus: next.activeFocus, notified: next.notified, seeded: next.seeded }, uid, now),
    });
  }
  for (const c of COLLS) {
    if (c.source(prev) === c.source(next)) continue;
    const before = new Map<string, unknown>();
    for (const e of c.pick(prev)) before.set(c.key(e as never), e);
    for (const e of c.pick(next)) {
      const k = c.key(e as never);
      const old = before.get(k);
      before.delete(k);
      if (old !== e) ops.push({ table: c.table, key: k, row: c.toRow(e as never, uid, now) });
    }
    if (APPEND_ONLY.includes(c.table)) continue;
    for (const [k, old] of before) {
      ops.push({ table: c.table, key: k, row: { ...c.toRow(old as never, uid, now), updated_at: now, deleted_at: now } });
    }
  }
  return ops;
}

const FROM_ROW: Record<Exclude<TableName, 'user_settings'>, (r: Row) => unknown> = {
  goals: (r) => rowToGoal(r, 'goals'),
  milestones: (r) => rowToGoal(r, 'milestones'),
  projects: rowToProject,
  recurring_templates: rowToTemplate,
  tasks: rowToTask,
  habits: rowToHabit,
  focus_sessions: rowToSession,
  calendar_events: rowToEvent,
  daily_reviews: rowToDaily,
  weekly_reviews: rowToWeekly,
  import_records: rowToImport,
  activity_logs: rowToActivity,
};

const STORE_FIELD: Record<Exclude<TableName, 'user_settings'>, keyof Snap> = {
  goals: 'goals',
  milestones: 'goals',
  projects: 'projects',
  recurring_templates: 'templates',
  tasks: 'tasks',
  habits: 'habits',
  focus_sessions: 'focusSessions',
  calendar_events: 'events',
  daily_reviews: 'dailyReviews',
  weekly_reviews: 'weeklyReviews',
  import_records: 'imports',
  activity_logs: 'activity',
};

export function isNetworkError(e: { message?: string; code?: string; status?: number } | null | undefined): boolean {
  if (!e) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const m = `${e.message ?? ''}`;
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|ECONN|ENOTFOUND/i.test(m) || e.status === 0;
}

const PAGE = 1000;
const OVERLAP_MS = 10_000;

export class SyncEngine {
  private outbox = new Map<string, Op>();
  private cursors: Partial<Record<TableName, string>> = {};
  private applying = false;
  private stopped = false;
  private unsub?: () => void;
  private channel?: RealtimeChannel;
  private flushTimer?: ReturnType<typeof setTimeout>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private interval?: ReturnType<typeof setInterval>;
  private retryDelay = 2000;
  private flushing: Promise<boolean> | null = null;
  private seq = 0;
  private tick = 0;
  /** Время последней локальной правки настроек: более старые облачные версии игнорируются */
  private settingsLocalAt = 0;
  private kv: KV;
  private listeners: [string, EventListener][] = [];

  constructor(private o: EngineOptions) {
    this.kv = o.kv ?? safeLocalStorage;
  }

  get uid() {
    return this.o.uid;
  }
  private get outboxKey() {
    return `admiral-outbox-${this.o.uid}`;
  }
  private get metaKey() {
    return `admiral-sync-meta-${this.o.uid}`;
  }

  // ───────── persistence of queue & cursors ─────────
  private load() {
    try {
      const ops = JSON.parse(this.kv.getItem(this.outboxKey) ?? '[]') as Op[];
      for (const op of ops) {
        this.outbox.set(`${op.table}:${op.key}`, op);
        this.seq = Math.max(this.seq, op.seq);
      }
      const meta = JSON.parse(this.kv.getItem(this.metaKey) ?? '{}');
      this.cursors = meta.cursors ?? {};
      if (meta.lastSyncedAt) useSync.setState({ lastSyncedAt: meta.lastSyncedAt });
    } catch {
      this.outbox.clear();
      this.cursors = {};
    }
    this.updatePending();
  }

  private saveOutbox() {
    this.kv.setItem(this.outboxKey, JSON.stringify([...this.outbox.values()]));
    this.updatePending();
  }

  private saveMeta() {
    this.kv.setItem(this.metaKey, JSON.stringify({ cursors: this.cursors, lastSyncedAt: useSync.getState().lastSyncedAt }));
  }

  private updatePending() {
    useSync.setState({ pending: this.outbox.size });
  }

  pendingCount() {
    return this.outbox.size;
  }

  // ───────── lifecycle ─────────
  async start(opts: { realtime?: boolean } = {}) {
    this.stopped = false;
    this.load();
    this.attach();
    if (typeof window !== 'undefined') {
      this.on('online', () => {
        this.retryDelay = 2000;
        void this.syncNow();
      });
      this.on('offline', () => useSync.setState({ status: 'offline' }));
      this.on('visibilitychange', () => {
        if (document.visibilityState === 'visible') void this.syncNow();
      });
    }
    const ok = await this.syncNow();
    if (opts.realtime !== false) this.subscribeRealtime();
    this.interval = setInterval(() => {
      this.tick++;
      if (this.outbox.size) void this.flush();
      // Без Realtime — каждую минуту, с Realtime — раз в 5 минут как страховка
      if (!useSync.getState().realtime || this.tick % 5 === 0) void this.pull();
    }, 60_000);
    return ok;
  }

  stop() {
    this.stopped = true;
    this.unsub?.();
    this.unsub = undefined;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.interval) clearInterval(this.interval);
    for (const [ev, fn] of this.listeners) (ev === 'visibilitychange' ? document : window).removeEventListener(ev, fn);
    this.listeners = [];
    if (this.channel) void this.o.client.removeChannel(this.channel);
    this.channel = undefined;
    useSync.setState({ realtime: false });
  }

  private on(ev: string, fn: () => void) {
    const target = ev === 'visibilitychange' ? document : window;
    target.addEventListener(ev, fn);
    this.listeners.push([ev, fn]);
  }

  /** Следим за изменениями стора */
  private attach() {
    this.unsub?.();
    this.unsub = this.o.store.subscribe((state, prev) => {
      if (this.applying || this.stopped) return;
      const ops = diffState(prev, state, this.o.uid, new Date().toISOString());
      if (ops.length) this.enqueue(ops);
    });
  }

  enqueue(ops: Omit<Op, 'seq' | 'attempts'>[]) {
    for (const op of ops) {
      const k = `${op.table}:${op.key}`;
      this.outbox.set(k, { ...op, seq: ++this.seq, attempts: 0 });
      if (op.table === 'user_settings') this.settingsLocalAt = Math.max(this.settingsLocalAt, Date.parse(String(op.row.updated_at)) || 0);
    }
    this.saveOutbox();
    this.scheduleFlush(this.o.debounceMs ?? 700);
  }

  private scheduleFlush(ms: number) {
    if (this.stopped) return;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => void this.flush(), ms);
  }

  private scheduleRetry() {
    if (this.stopped) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => void this.syncNow(), this.retryDelay);
    this.retryDelay = Math.min(60_000, this.retryDelay * 2);
  }

  async syncNow(): Promise<boolean> {
    const pushed = await this.flush();
    if (!pushed && useSync.getState().status === 'offline') return false;
    return this.pull();
  }

  // ───────── push ─────────
  flush(opts: { force?: boolean } = {}): Promise<boolean> {
    if (this.flushing) return this.flushing.then(() => (this.outbox.size ? this.flush(opts) : true));
    this.flushing = this.doFlush(opts).finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async doFlush({ force = false }: { force?: boolean }): Promise<boolean> {
    if (!this.outbox.size) return true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      useSync.setState({ status: 'offline' });
      return false;
    }
    useSync.setState({ status: 'syncing' });
    const snapshot = [...this.outbox.values()].filter((op) => force || op.attempts < 5);
    if (!snapshot.length) {
      // Остались только операции, которые не удалось сохранить 5 раз — ждём ручного повтора
      useSync.setState({ status: 'error' });
      return false;
    }
    let hadError = false;
    for (const table of PUSH_ORDER) {
      const ops = snapshot.filter((o) => o.table === table);
      if (!ops.length) continue;
      const res = await this.pushRows(table, ops.map((o) => o.row));
      if (res.network) {
        useSync.setState({ status: 'offline' });
        this.scheduleRetry();
        return false;
      }
      if (!res.ok) {
        hadError = true;
        for (const op of ops) {
          const cur = this.outbox.get(`${op.table}:${op.key}`);
          if (cur && cur.seq === op.seq) {
            cur.attempts++;
            cur.error = res.error;
          }
        }
        const msg = `Не удалось сохранить (${table}): ${res.error}`;
        pushSyncError(msg);
        this.o.onError?.(msg);
        continue;
      }
      for (const op of ops) {
        const k = `${op.table}:${op.key}`;
        if (this.outbox.get(k)?.seq === op.seq) this.outbox.delete(k);
      }
      // Сервер отклонил устаревшие версии — забираем актуальные
      if (res.rejected.length) {
        const rows = await this.fetchKeys(table, res.rejected);
        this.applyRows(table, rows);
      }
    }
    this.saveOutbox();
    if (hadError) {
      useSync.setState({ status: 'error' });
      this.scheduleRetry();
      return false;
    }
    this.retryDelay = 2000;
    useSync.setState({ status: 'connected', lastSyncedAt: new Date().toISOString() });
    this.saveMeta();
    if (this.outbox.size) this.scheduleFlush(300);
    return true;
  }

  /** Отправить строки в таблицу. Используется очередью и миграцией. */
  async pushRows(
    table: TableName,
    rows: Row[],
  ): Promise<{ ok: boolean; network?: boolean; error?: string; accepted: Set<string>; rejected: string[] }> {
    const accepted = new Set<string>();
    const keyCol = table === 'user_settings' ? 'user_id' : table === 'daily_reviews' ? 'date' : 'id';
    // deleted_at отправляется всегда: иначе восстановленная запись осталась бы помеченной удалённой
    const full = rows.map((r) => ('deleted_at' in r ? r : { ...r, deleted_at: null }));
    const ordered = table === 'goals' ? [...full].sort((a, b) => levelRank(a.level) - levelRank(b.level)) : full;
    for (let i = 0; i < ordered.length; i += 250) {
      const chunk = ordered.slice(i, i + 250);
      const { data, error } = await this.o.client.from(table).upsert(chunk, { onConflict: CONFLICT[table] }).select(keyCol);
      if (error) {
        if (isNetworkError(error)) return { ok: false, network: true, accepted, rejected: [] };
        // Нарушение внешнего ключа: отправляем по одной, при необходимости обнуляя ссылку
        if (error.code === '23503' && NULLABLE_FKS[table]) {
          for (const row of chunk) {
            let r = await this.o.client.from(table).upsert([row], { onConflict: CONFLICT[table] }).select(keyCol);
            if (r.error?.code === '23503') {
              const fixed = { ...row };
              for (const fk of NULLABLE_FKS[table]!) fixed[fk] = null;
              r = await this.o.client.from(table).upsert([fixed], { onConflict: CONFLICT[table] }).select(keyCol);
            }
            if (r.error) {
              if (isNetworkError(r.error)) return { ok: false, network: true, accepted, rejected: [] };
              return { ok: false, error: r.error.message, accepted, rejected: [] };
            }
            for (const d of (r.data ?? []) as Row[]) accepted.add(table === 'user_settings' ? SETTINGS_KEY : String(d[keyCol]).slice(0, keyCol === 'date' ? 10 : undefined));
          }
          continue;
        }
        return { ok: false, error: error.message, accepted, rejected: [] };
      }
      for (const d of (data ?? []) as Row[]) accepted.add(table === 'user_settings' ? SETTINGS_KEY : String(d[keyCol]).slice(0, keyCol === 'date' ? 10 : undefined));
    }
    const rejected = rows.map((r) => rowKey(table, r)).filter((k) => !accepted.has(k));
    return { ok: true, accepted, rejected };
  }

  async fetchKeys(table: TableName, keys: string[]): Promise<Row[]> {
    if (!keys.length) return [];
    if (table === 'user_settings') {
      const { data } = await this.o.client.from(table).select('*');
      return (data ?? []) as Row[];
    }
    const col = table === 'daily_reviews' ? 'date' : 'id';
    const out: Row[] = [];
    for (let i = 0; i < keys.length; i += 200) {
      const { data, error } = await this.o.client.from(table).select('*').in(col, keys.slice(i, i + 200));
      if (error) break;
      out.push(...((data ?? []) as Row[]));
    }
    return out;
  }

  /** Сколько из перечисленных записей есть в облаке (не удалённых) */
  async countKeys(table: TableName, keys: string[]): Promise<number> {
    const rows = await this.fetchKeys(table, keys);
    return rows.filter((r) => !r.deleted_at).length;
  }

  // ───────── pull ─────────
  async pull(opts: { full?: boolean } = {}): Promise<boolean> {
    if (this.stopped) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      useSync.setState({ status: 'offline' });
      return false;
    }
    if (!this.flushing) useSync.setState({ status: 'syncing' });
    if (opts.full) this.cursors = {};
    for (const table of PUSH_ORDER) {
      const since = this.cursors[table];
      const rows: Row[] = [];
      if (!since && table === 'activity_logs') {
        const { data, error } = await this.o.client.from(table).select('*').order('at', { ascending: false }).limit(600);
        if (error) return this.pullFailed(error);
        rows.push(...((data ?? []) as Row[]));
      } else {
        for (let from = 0; ; from += PAGE) {
          let q = this.o.client.from(table).select('*');
          if (since) q = q.gt('server_updated_at', new Date(Date.parse(since) - OVERLAP_MS).toISOString());
          const { data, error } = await q.order('server_updated_at', { ascending: true }).range(from, from + PAGE - 1);
          if (error) return this.pullFailed(error);
          rows.push(...((data ?? []) as Row[]));
          if (!data || data.length < PAGE) break;
        }
      }
      this.applyRows(table, rows);
      let max = since ? Date.parse(since) : 0;
      for (const r of rows) {
        const t = Date.parse(String(r.server_updated_at ?? ''));
        if (isFinite(t) && t > max) max = t;
      }
      if (max > 0) this.cursors[table] = new Date(max).toISOString();
    }
    useSync.setState({ status: this.outbox.size ? 'syncing' : 'connected', lastSyncedAt: new Date().toISOString() });
    this.saveMeta();
    return true;
  }

  private pullFailed(error: { message?: string; code?: string }): false {
    if (isNetworkError(error)) {
      useSync.setState({ status: 'offline' });
      this.scheduleRetry();
    } else {
      useSync.setState({ status: 'error' });
      pushSyncError(`Ошибка загрузки: ${error.message}`);
    }
    return false;
  }

  /** Применить строки из облака к стору (без повторной отправки) */
  applyRows(table: TableName, rows: Row[]) {
    if (!rows.length) return;
    const st = this.o.store.getState();
    const pending = new Set([...this.outbox.values()].filter((o) => o.table === table).map((o) => o.key));

    if (table === 'user_settings') {
      const row = rows[rows.length - 1];
      if (row.deleted_at || pending.has(SETTINGS_KEY)) return;
      // Запоздавшее эхо собственной старой записи не должно откатывать более новые настройки
      if ((Date.parse(String(row.updated_at)) || 0) < this.settingsLocalAt) return;
      const s = rowToSettings(row);
      this.applying = true;
      try {
        setActiveTimezone(s.settings.timezone);
        this.o.store.setState({ settings: s.settings, dayMeta: s.dayMeta, activeFocus: s.activeFocus, notified: s.notified, seeded: s.seeded || st.seeded });
      } finally {
        this.applying = false;
      }
      return;
    }

    const field = STORE_FIELD[table];
    const arr = st[field] as unknown as Record<string, unknown>[];
    const keyOf = (e: Record<string, unknown>) => (table === 'daily_reviews' ? String(e.date) : String(e.id));
    const map = new Map(arr.map((e) => [keyOf(e), e]));
    let changed = false;
    for (const row of rows) {
      const k = rowKey(table, row);
      if (pending.has(k)) continue;
      const local = map.get(k);
      const remoteVer = Date.parse(String(row.updated_at ?? ''));
      const localVer = local ? versionOf(table, local) : null;
      if (row.deleted_at) {
        if (local && !(localVer != null && isFinite(remoteVer) && localVer > remoteVer)) {
          map.delete(k);
          changed = true;
        }
        continue;
      }
      if (local && localVer != null && isFinite(remoteVer) && localVer > remoteVer) continue;
      const ent = FROM_ROW[table](row) as Record<string, unknown>;
      if (local && JSON.stringify(local) === JSON.stringify(ent)) continue;
      map.set(k, ent);
      changed = true;
    }
    if (!changed) return;
    let next = [...map.values()];
    if (table === 'activity_logs') next = next.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 600);
    if (table === 'import_records') next = next.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 50);
    this.applying = true;
    try {
      this.o.store.setState({ [field]: next } as Partial<Store>);
    } finally {
      this.applying = false;
    }
  }

  // ───────── realtime ─────────
  private subscribeRealtime() {
    const ch = this.o.client.channel(`admiral-${this.o.uid}`);
    for (const table of PUSH_ORDER) {
      ch.on('postgres_changes' as never, { event: '*', schema: 'public', table, filter: `user_id=eq.${this.o.uid}` } as never, (payload: { new?: Row }) => {
        if (payload.new && Object.keys(payload.new).length) this.applyRows(table, [payload.new]);
      });
    }
    ch.subscribe((status: string) => {
      const live = status === 'SUBSCRIBED';
      useSync.setState({ realtime: live });
      // После переподключения догоняем пропущенное
      if (live) void this.pull();
    });
    this.channel = ch;
  }

  /** Выполнить операцию без постановки в очередь (применение облачных данных) */
  withoutTracking(fn: () => void) {
    this.applying = true;
    try {
      fn();
    } finally {
      this.applying = false;
    }
  }
}

function levelRank(l: unknown) {
  return l === 'OPERATION' ? 0 : l === 'PHASE' ? 1 : 2;
}
