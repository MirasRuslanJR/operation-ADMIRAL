import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { FakeServer, memoryKV } from './testing/fakeSupabase';
import type { PersistedData } from '../lib/types';

// Каждое «устройство» — отдельный экземпляр модулей (свой стор и свой движок),
// все они работают с одним фейковым сервером Supabase.

const UID = '11111111-1111-4111-8111-111111111111';
const STRANGER = '22222222-2222-4222-8222-222222222222';

interface Device {
  store: typeof import('../store/useStore').useStore;
  engine: import('./engine').SyncEngine;
  kv: ReturnType<typeof memoryKV>;
  status: typeof import('./status').useSync;
  migration: typeof import('./migration');
  data: typeof import('../lib/data');
}

const devices: Device[] = [];

async function device(server: FakeServer, opts: { uid?: string; kv?: ReturnType<typeof memoryKV>; seed?: boolean; start?: boolean } = {}): Promise<Device> {
  vi.resetModules();
  const storeMod = await import('../store/useStore');
  const engMod = await import('./engine');
  const status = await import('./status');
  const migration = await import('./migration');
  const data = await import('../lib/data');
  storeMod.useStore.setState({ ...data.emptyData(), hydrated: true });
  const kv = opts.kv ?? memoryKV();
  const uid = opts.uid ?? UID;
  const engine = new engMod.SyncEngine({
    client: server.client(uid) as unknown as SupabaseClient,
    store: storeMod.useStore,
    uid,
    kv,
    debounceMs: 0,
  });
  const d = { store: storeMod.useStore, engine, kv, status: status.useSync, migration, data };
  devices.push(d);
  if (opts.start !== false) await engine.start();
  if (opts.seed) storeMod.useStore.getState().seedIfNeeded(uid);
  return d;
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

afterEach(() => {
  while (devices.length) devices.pop()!.engine.stop();
});

describe('cloud sync between devices', () => {
  it('1–2. задача, созданная на ПК, появляется на ноутбуке после входа', async () => {
    const server = new FakeServer();
    const pc = await device(server);
    const t = pc.store.getState().addTask({ title: 'Решить две задачи C++', date: '2026-11-25', kind: 'REQUIRED', category: 'PROGRAMMING' });
    expect(await pc.engine.flush()).toBe(true);
    expect(server.rows('tasks', UID)).toHaveLength(1);

    const laptop = await device(server);
    const got = laptop.store.getState().tasks.find((x) => x.id === t.id);
    expect(got?.title).toBe('Решить две задачи C++');
    expect(got?.kind).toBe('REQUIRED');
    expect(got?.date).toBe('2026-11-25');
  });

  it('3–4. правка на ноутбуке приходит на ПК через Realtime', async () => {
    const server = new FakeServer();
    const pc = await device(server);
    const t = pc.store.getState().addTask({ title: 'Биология', date: '2026-11-25' });
    await pc.engine.flush();
    const laptop = await device(server);
    laptop.store.getState().updateTask(t.id, { title: 'Биология — параграф 12', priority: 'CRITICAL' });
    laptop.store.getState().setStatus(t.id, 'COMPLETED');
    await laptop.engine.flush();
    await settle();
    const onPc = pc.store.getState().tasks.find((x) => x.id === t.id)!;
    expect(onPc.title).toBe('Биология — параграф 12');
    expect(onPc.priority).toBe('CRITICAL');
    expect(onPc.status).toBe('COMPLETED');
    // Применённые облачные изменения не отправляются обратно
    expect(pc.engine.pendingCount()).toBe(0);
  });

  it('5. данные сохраняются после «перезагрузки» (новый экземпляр приложения)', async () => {
    const server = new FakeServer();
    const a = await device(server);
    a.store.getState().addEvent({ title: 'СОР по алгебре', date: '2026-11-27', type: 'SOR' });
    a.store.getState().saveDailyReview('2026-11-24', 'Сделал всё обязательное');
    a.store.getState().updateSettings({ timeFormat: '12h' });
    await a.engine.flush();
    const reloaded = await device(server);
    const s = reloaded.store.getState();
    expect(s.events.map((e) => e.title)).toEqual(['СОР по алгебре']);
    expect(s.dailyReviews[0].note).toBe('Сделал всё обязательное');
    expect(s.settings.timeFormat).toBe('12h');
  });

  it('6. цели, этапы, проекты и связи корректны', async () => {
    const server = new FakeServer();
    const a = await device(server, { seed: true });
    const phase = a.store.getState().goals.find((g) => g.level === 'PHASE')!;
    const goal = a.store.getState().goals.find((g) => g.parentId === phase.id)!;
    a.store.getState().addGoal({ title: 'Решить 50 задач', level: 'MILESTONE', parentId: goal.id });
    const p = a.store.getState().addProject({ name: 'Бот расписания', technologies: ['Python'] });
    a.store.getState().addTask({ title: 'Сделать MVP', projectId: p.id, goalId: goal.id });
    await a.engine.flush();
    expect(server.rows('goals')).toHaveLength(37);
    expect(server.rows('milestones')).toHaveLength(1);

    const b = await device(server);
    const s = b.store.getState();
    expect(s.goals).toHaveLength(38);
    expect(s.goals.find((g) => g.level === 'MILESTONE')?.parentId).toBe(goal.id);
    expect(s.projects[0].technologies).toEqual(['Python']);
    const task = s.tasks.find((t) => t.title === 'Сделать MVP')!;
    expect(task.projectId).toBe(p.id);
    expect(task.goalId).toBe(goal.id);
  });

  it('стартовая структура на двух новых устройствах не дублируется', async () => {
    const server = new FakeServer();
    await device(server, { seed: true });
    await devices[0].engine.flush();
    const b = await device(server, { start: false });
    b.store.getState().seedIfNeeded(UID); // устройство было офлайн и создало структуру само
    await b.engine.start();
    await b.engine.flush();
    expect(server.rows('goals')).toHaveLength(37);
  });

  it('7. экспорт и импорт резервной копии в облачном режиме', async () => {
    const server = new FakeServer();
    const a = await device(server);
    a.store.getState().addTask({ title: 'Из копии', date: '2026-11-24' });
    // Копия сделана раньше удаления (иначе обе версии могут попасть в одну миллисекунду)
    a.store.setState({ tasks: a.store.getState().tasks.map((t) => ({ ...t, updatedAt: '2026-01-01T00:00:00.000Z' })) });
    await a.engine.flush();
    const backup = JSON.stringify(a.data.buildBackup({ ...a.store.getState() } as PersistedData));
    a.store.getState().resetAll();
    await a.engine.flush();
    expect(server.rows('tasks').filter((r) => !r.deleted_at)).toHaveLength(0);
    a.store.getState().replaceAll(a.data.parseBackup(backup));
    await a.engine.flush();
    const b = await device(server);
    // Удаление новее копии — запись остаётся удалённой (защита от отката), а восстановление
    // показывает, что импорт отправлен; более новая версия в облаке не перезаписана.
    expect(b.store.getState().tasks.filter((t) => t.title === 'Из копии')).toHaveLength(0);
    // Если копия новее облака — она восстанавливается
    const restored = a.data.parseBackup(backup);
    restored.tasks = restored.tasks.map((t) => ({ ...t, updatedAt: new Date(Date.now() + 60_000).toISOString() }));
    a.store.getState().replaceAll(restored);
    await a.engine.flush();
    const c = await device(server);
    expect(c.store.getState().tasks.map((t) => t.title)).toContain('Из копии');
  });
});

describe('security (RLS)', () => {
  it('8. посторонний пользователь не видит и не может изменить чужие данные', async () => {
    const server = new FakeServer();
    const owner = await device(server);
    owner.store.getState().addTask({ title: 'Личное', date: '2026-11-24' });
    await owner.engine.flush();
    const stranger = await device(server, { uid: STRANGER });
    expect(stranger.store.getState().tasks).toHaveLength(0);
    const victim = server.rows('tasks', UID)[0];
    const res = await server.client(STRANGER).from('tasks').upsert([{ ...victim, title: 'взлом', user_id: STRANGER }]).select('id');
    expect(res.error).toBeTruthy();
    expect(server.rows('tasks', UID)[0].title).toBe('Личное');
  });
});

describe('network & conflicts', () => {
  it('9. потеря соединения: изменения ждут в очереди и отправляются после восстановления', async () => {
    const server = new FakeServer();
    const kv = memoryKV();
    const a = await device(server, { kv });
    server.offline = true;
    a.store.getState().addTask({ title: 'Офлайн задача', date: '2026-11-24' });
    expect(await a.engine.flush()).toBe(false);
    expect(a.status.getState().status).toBe('offline');
    expect(a.engine.pendingCount()).toBe(2); // задача + запись в журнале действий
    expect(kv.getItem(`admiral-outbox-${UID}`)).toContain('Офлайн задача');
    server.offline = false;
    expect(await a.engine.syncNow()).toBe(true);
    expect(a.status.getState().status).toBe('connected');
    expect(server.rows('tasks').map((r) => r.title)).toEqual(['Офлайн задача']);
  });

  it('10. повторный вход не теряет неотправленные изменения', async () => {
    const server = new FakeServer();
    const kv = memoryKV();
    const a = await device(server, { kv });
    server.offline = true;
    a.store.getState().addHabit({ name: 'Отбой до 23:00', category: 'SLEEP' });
    await a.engine.flush();
    a.engine.stop(); // выход из аккаунта
    server.offline = false;
    const again = await device(server, { kv }); // вход снова на этом устройстве
    expect(again.engine.pendingCount()).toBe(0);
    expect(server.rows('habits').map((r) => r.name)).toEqual(['Отбой до 23:00']);
  });

  it('старая версия не перезаписывает более новую', async () => {
    const server = new FakeServer();
    const pc = await device(server);
    const t = pc.store.getState().addTask({ title: 'Исходная', date: '2026-11-24' });
    await pc.engine.flush();
    const laptop = await device(server);
    // ноутбук ушёл в офлайн и изменил задачу в 10:00
    server.offline = true;
    laptop.store.setState({ tasks: laptop.store.getState().tasks.map((x) => (x.id === t.id ? { ...x, title: 'Старая правка', updatedAt: '2030-01-01T10:00:00.000Z' } : x)) });
    await laptop.engine.flush();
    server.offline = false;
    // ПК изменил её позже, в 11:00
    pc.store.setState({ tasks: pc.store.getState().tasks.map((x) => (x.id === t.id ? { ...x, title: 'Новая правка', updatedAt: '2030-01-01T11:00:00.000Z' } : x)) });
    await pc.engine.flush();
    // ноутбук вернулся в сеть
    await laptop.engine.syncNow();
    await settle();
    expect(server.rows('tasks')[0].title).toBe('Новая правка');
    expect(laptop.store.getState().tasks.find((x) => x.id === t.id)?.title).toBe('Новая правка');
  });

  it('удалённое на одном устройстве не «воскресает» из кэша другого', async () => {
    const server = new FakeServer();
    const pc = await device(server);
    const t = pc.store.getState().addTask({ title: 'Удаляемая', date: '2026-11-24' });
    await pc.engine.flush();
    const laptop = await device(server);
    server.offline = true;
    laptop.store.setState({ tasks: laptop.store.getState().tasks.map((x) => ({ ...x, notes: 'правка до удаления', updatedAt: '2020-01-01T00:00:00.000Z' })) });
    await laptop.engine.flush();
    server.offline = false;
    pc.store.getState().deleteTask(t.id);
    await pc.engine.flush();
    await laptop.engine.syncNow();
    await settle();
    expect(server.rows('tasks')[0].deleted_at).toBeTruthy();
    expect(laptop.store.getState().tasks).toHaveLength(0);
  });

  it('запоздавшее эхо старых настроек не откатывает новые', async () => {
    const server = new FakeServer();
    const a = await device(server);
    a.store.getState().updateSettings({ timeFormat: '12h' });
    await a.engine.flush();
    const stale = { ...server.rows('user_settings')[0], settings: { ...a.store.getState().settings, timeFormat: '24h' }, updated_at: '2020-01-01T00:00:00.000Z' };
    a.engine.applyRows('user_settings', [stale]);
    expect(a.store.getState().settings.timeFormat).toBe('12h');
  });

  it('битая ссылка на цель не блокирует синхронизацию', async () => {
    const server = new FakeServer();
    const a = await device(server);
    a.store.getState().addTask({ title: 'Со ссылкой в никуда', goalId: '99999999-9999-4999-8999-999999999999' });
    expect(await a.engine.flush()).toBe(true);
    expect(server.rows('tasks')[0].goal_id).toBeNull();
  });
});

describe('migration of local data', () => {
  it('переносит локальные данные, объединяет стартовые цели и проверяет записи', async () => {
    const server = new FakeServer();
    // В облаке уже есть стартовая структура с другого устройства
    const first = await device(server, { seed: true });
    await first.engine.flush();

    // Старое устройство: своя стартовая структура со случайными ID + задачи и привычки
    vi.resetModules();
    const seedMod = await import('../lib/seed');
    const dataMod = await import('../lib/data');
    const legacy = dataMod.emptyData();
    legacy.goals = seedMod.createOperationSeed('2026-11-20T10:00:00.000Z');
    legacy.seeded = true;
    const legacyGoal = legacy.goals.find((g) => g.title === 'Начать регулярные занятия C++')!;
    legacy.tasks = [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        title: 'Codeforces Div.3',
        date: '2026-11-21',
        category: 'PROGRAMMING',
        priority: 'HIGH',
        status: 'COMPLETED',
        kind: 'REQUIRED',
        required: true,
        tags: [],
        subtasks: [],
        source: 'MANUAL',
        goalId: legacyGoal.id,
        postponeCount: 0,
        history: [],
        createdAt: '2026-11-21T08:00:00.000Z',
        updatedAt: '2026-11-21T09:00:00.000Z',
        completedAt: '2026-11-21T09:00:00.000Z',
      },
    ];
    legacy.habits = [{ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', name: 'Сон 8 часов', category: 'SLEEP', frequency: { type: 'DAILY' }, paused: false, log: { '2026-11-21': true }, createdAt: '2026-11-20T10:00:00.000Z', updatedAt: '2026-11-21T10:00:00.000Z' }];

    const dev = await device(server);
    expect(dev.migration.hasMeaningfulData(legacy)).toBe(true);
    const steps: string[] = [];
    const res = await dev.migration.migrateLegacy(dev.engine, legacy, dev.store.getState().goals, true, (s) => steps.push(s));
    expect(res.ok).toBe(true);
    expect(res.mergedGoals).toBe(37);
    expect(server.rows('goals')).toHaveLength(37); // без дубликатов
    const task = server.rows('tasks')[0];
    const cloudGoal = server.rows('goals').find((g) => g.title === 'Начать регулярные занятия C++')!;
    expect(task.goal_id).toBe(cloudGoal.id); // ссылка переведена на облачную цель
    expect(server.rows('habits')[0].log).toEqual({ '2026-11-21': true });
    // Данные читаются обратно из Supabase в стор
    expect(dev.store.getState().tasks.map((t) => t.title)).toEqual(['Codeforces Div.3']);
    expect(res.rows.every((r) => r.verified === r.local)).toBe(true);
  });
});

describe('mapping round-trip', () => {
  it('сущности не теряют полей при записи и чтении', async () => {
    const m = await import('./mapping');
    const task = {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      title: 'T',
      description: 'D',
      date: '2026-11-24',
      time: '18:00',
      deadline: '2026-11-25T20:00',
      category: 'SCHOOL' as const,
      priority: 'HIGH' as const,
      status: 'POSTPONED' as const,
      kind: 'REQUIRED' as const,
      required: true,
      estimatedMinutes: 30,
      actualMinutes: 25,
      notes: 'n',
      tags: ['a'],
      subtasks: [{ id: 's', title: 'sub', done: true }],
      source: 'CHATGPT_IMPORT' as const,
      importId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      postponeCount: 2,
      history: [{ at: '2026-11-24T10:00:00.000Z', type: 'DATE' as const, from: '2026-11-23', to: '2026-11-24' }],
      createdAt: '2026-11-24T10:00:00.000Z',
      updatedAt: '2026-11-24T11:00:00.000Z',
    };
    const back = m.rowToTask(m.taskToRow(task, UID));
    expect(back).toMatchObject(task);
  });
});
