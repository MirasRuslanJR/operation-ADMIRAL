// Фейковый Supabase для тестов синхронизации.
// Повторяет поведение схемы из supabase/migrations: RLS по user_id, триггер
// admiral_guard_write (отклонение устаревших записей + server_updated_at),
// внешние ключи, Realtime и обрыв сети.

type Row = Record<string, unknown>;

const CONFLICT: Record<string, string[]> = { user_settings: ['user_id'], daily_reviews: ['user_id', 'date'] };
const FKS: Record<string, [string, string][]> = {
  goals: [['parent_id', 'goals']],
  milestones: [['goal_id', 'goals']],
  tasks: [
    ['goal_id', 'goals'],
    ['project_id', 'projects'],
    ['template_id', 'recurring_templates'],
  ],
  focus_sessions: [['task_id', 'tasks']],
};

interface Listener {
  table: string;
  uid: string;
  cb: (p: { new: Row }) => void;
}

export class FakeServer {
  tables = new Map<string, Map<string, Row>>();
  offline = false;
  listeners: Listener[] = [];
  private clock = Date.parse('2026-11-24T00:00:00.000Z');
  writes = 0;

  table(name: string) {
    let t = this.tables.get(name);
    if (!t) {
      t = new Map();
      this.tables.set(name, t);
    }
    return t;
  }

  now() {
    this.clock += 1000;
    return new Date(this.clock).toISOString();
  }

  rows(name: string, uid?: string) {
    return [...this.table(name).values()].filter((r) => !uid || r.user_id === uid);
  }

  keyOf(name: string, r: Row) {
    return (CONFLICT[name] ?? ['id']).map((c) => String(r[c])).join('|');
  }

  client(uid: string) {
    return new FakeClient(this, uid);
  }
}

const NET_ERR = { message: 'TypeError: Failed to fetch', code: '' };

class Query implements PromiseLike<{ data: unknown; error: unknown }> {
  private filters: ((r: Row) => boolean)[] = [];
  private sort?: { col: string; asc: boolean };
  private from_ = 0;
  private to_ = Infinity;
  private upsertRows?: Row[];
  constructor(
    private server: FakeServer,
    private uid: string,
    private name: string,
  ) {}

  select(_cols?: string) {
    return this;
  }
  upsert(rows: Row[], _opts?: unknown) {
    this.upsertRows = rows;
    return this;
  }
  gt(col: string, v: string) {
    this.filters.push((r) => Date.parse(String(r[col])) > Date.parse(v));
    return this;
  }
  in(col: string, vals: string[]) {
    const set = new Set(vals.map(String));
    this.filters.push((r) => set.has(String(r[col])));
    return this;
  }
  order(col: string, o?: { ascending?: boolean }) {
    this.sort = { col, asc: o?.ascending !== false };
    return this;
  }
  range(a: number, b: number) {
    this.from_ = a;
    this.to_ = b;
    return this;
  }
  limit(n: number) {
    this.to_ = this.from_ + n - 1;
    return this;
  }

  then<A, B>(onF?: ((v: { data: unknown; error: unknown }) => A | PromiseLike<A>) | null, onR?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve()
      .then(() => this.exec())
      .then(onF, onR);
  }

  private exec(): { data: unknown; error: unknown } {
    if (this.server.offline) return { data: null, error: NET_ERR };
    return this.upsertRows ? this.doUpsert(this.upsertRows) : this.doSelect();
  }

  private doSelect() {
    // RLS: только строки владельца
    let rows = this.server.rows(this.name, this.uid).filter((r) => this.filters.every((f) => f(r)));
    if (this.sort) {
      const { col, asc } = this.sort;
      rows = rows.sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (asc ? 1 : -1));
    }
    rows = rows.slice(this.from_, this.to_ === Infinity ? undefined : this.to_ + 1);
    return { data: rows.map((r) => ({ ...r })), error: null };
  }

  private doUpsert(input: Row[]) {
    const t = this.server.table(this.name);
    // RLS with check
    for (const r of input) {
      if (r.user_id !== this.uid) return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
      const existing = t.get(this.server.keyOf(this.name, r));
      if (existing && existing.user_id !== this.uid) return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
    }
    // Внешние ключи (проверка в конце оператора, с учётом строк этого же оператора)
    const batchIds = new Map<string, Set<string>>();
    batchIds.set(this.name, new Set(input.map((r) => String(r.id))));
    for (const r of input) {
      for (const [col, ref] of FKS[this.name] ?? []) {
        const v = r[col];
        if (v == null) continue;
        const exists = this.server.table(ref).has(String(v)) || (ref === this.name && batchIds.get(this.name)!.has(String(v)));
        if (!exists) return { data: null, error: { message: `insert or update on table "${this.name}" violates foreign key constraint`, code: '23503' } };
      }
    }
    const accepted: Row[] = [];
    for (const r of input) {
      const key = this.server.keyOf(this.name, r);
      const existing = t.get(key);
      if (existing && Date.parse(String(r.updated_at)) < Date.parse(String(existing.updated_at))) continue; // trigger: stale write skipped
      const next = { deleted_at: null, ...(existing ?? {}), ...r, user_id: existing?.user_id ?? r.user_id, server_updated_at: this.server.now() };
      t.set(key, next);
      this.server.writes++;
      accepted.push(next);
      for (const l of this.server.listeners) {
        if (l.table === this.name && l.uid === next.user_id) {
          const payload = { new: { ...next } };
          queueMicrotask(() => l.cb(payload));
        }
      }
    }
    return { data: accepted.map((r) => ({ ...r })), error: null };
  }
}

class FakeChannel {
  private subs: Listener[] = [];
  constructor(
    private server: FakeServer,
    private uid: string,
  ) {}
  on(_ev: string, opts: { table: string }, cb: (p: { new: Row }) => void) {
    this.subs.push({ table: opts.table, uid: this.uid, cb });
    return this;
  }
  subscribe(cb?: (s: string) => void) {
    this.server.listeners.push(...this.subs);
    cb?.('SUBSCRIBED');
    return this;
  }
  unsubscribe() {
    this.server.listeners = this.server.listeners.filter((l) => !this.subs.includes(l));
  }
}

export class FakeClient {
  constructor(
    private server: FakeServer,
    private uid: string,
  ) {}
  from(name: string) {
    return new Query(this.server, this.uid, name);
  }
  channel(_name: string) {
    return new FakeChannel(this.server, this.uid);
  }
  removeChannel(ch: FakeChannel) {
    ch.unsubscribe();
    return Promise.resolve('ok');
  }
}

export function memoryKV() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    dump: () => m,
  };
}
