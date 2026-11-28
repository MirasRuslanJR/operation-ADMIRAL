import { create } from 'zustand';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { cloudEnabled, configError, siteUrl, supabase } from '../lib/supabase';
import { idbStorage } from '../lib/storage';
import { emptyData } from '../lib/data';
import type { PersistedData } from '../lib/types';
import { LOCAL_STATE_KEY, setAutoSeed, useStore } from '../store/useStore';
import { toast } from '../store/ui';
import { SyncEngine, safeLocalStorage } from './engine';
import { useSync } from './status';
import { hasMeaningfulData, legacyCounts, migrateLegacy, migrationFlag, readLegacy, setMigrationFlag, type MigrationResult } from './migration';

// ═════════════════════════════════════════════════════════════
// Сессия: вход, загрузка кэша пользователя, синхронизация, выход.
// Без переменных окружения Supabase приложение работает локально, как раньше.
// ═════════════════════════════════════════════════════════════

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'recovery' | 'misconfigured';

interface AuthState {
  status: AuthStatus;
  email: string | null;
  uid: string | null;
}

export const useAuth = create<AuthState>()(() => ({
  status: cloudEnabled ? 'loading' : configError ? 'misconfigured' : 'signedIn',
  email: null,
  uid: null,
}));

let engine: SyncEngine | null = null;
let currentUid: string | null = null;
let legacyCache: PersistedData | null = null;
let seedWatcher: (() => void) | null = null;
const recoveryRequested = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('reset');

const cacheKey = (uid: string) => `admiral-cache-${uid}`;

export function getEngine() {
  return engine;
}

export async function bootstrap() {
  if (!cloudEnabled || !supabase) {
    useSync.setState({ mode: 'local', status: 'local' });
    setAutoSeed(true);
    useStore.persist.setOptions({ name: LOCAL_STATE_KEY });
    await useStore.persist.rehydrate();
    useSync.setState({ ready: true });
    return;
  }
  useSync.setState({ mode: 'cloud', status: 'connecting' });
  setAutoSeed(false);
  // До входа стор не привязан ни к какому хранилищу: старые локальные данные (admiral-state)
  // остаются нетронутыми до явного переноса в облако
  useStore.persist.setOptions({ name: 'admiral-signed-out' });
  supabase.auth.onAuthStateChange((event, session) => {
    // Внутри колбэка нельзя ждать других вызовов Supabase — переносим обработку в следующий тик
    setTimeout(() => void handleAuth(event, session), 0);
  });
}

async function handleAuth(event: AuthChangeEvent, session: Session | null) {
  if (event === 'PASSWORD_RECOVERY') useAuth.setState({ status: 'recovery' });
  const user = session?.user;
  if (user) {
    if (currentUid !== user.id) await startForUser(user);
    else if (event === 'USER_UPDATED') useAuth.setState({ email: user.email ?? null });
    return;
  }
  if (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') {
    stopEngine();
    currentUid = null;
    useAuth.setState({ status: 'signedOut', email: null, uid: null });
  }
}

async function startForUser(user: User) {
  stopEngine();
  currentUid = user.id;
  useAuth.setState({
    status: recoveryRequested || useAuth.getState().status === 'recovery' ? 'recovery' : 'signedIn',
    email: user.email ?? null,
    uid: user.id,
  });
  useSync.setState({ ready: false, status: 'connecting', errors: [], migration: null, lastSyncedAt: null });

  // 1. Кэш этого пользователя на устройстве — интерфейс открывается сразу, даже офлайн
  useStore.persist.setOptions({ name: cacheKey(user.id) });
  await useStore.persist.rehydrate();

  // 2. Синхронизация: отправка очереди → загрузка из облака → Realtime
  engine = new SyncEngine({
    client: supabase!,
    store: useStore,
    uid: user.id,
    onError: (message) => toast({ title: 'Ошибка сохранения в облако', body: message, tone: 'error' }),
  });
  const ok = await engine.start();

  // 3. Данные, созданные в браузере до перехода в облако
  if (!migrationFlag(user.id)) {
    const legacy = await readLegacy();
    if (legacy && hasMeaningfulData(legacy)) {
      legacyCache = legacy;
      const counts = legacyCounts(legacy);
      useSync.setState({ migration: { counts, total: Object.values(counts).reduce((a, b) => a + b, 0) } });
      return;
    }
  }
  finishInit(ok);
}

/** Стартовая структура операции создаётся только после успешной загрузки из облака */
function finishInit(pulledOk: boolean) {
  useSync.setState({ ready: true });
  const seed = () => {
    const s = useStore.getState();
    if (!s.seeded && currentUid) s.seedIfNeeded(currentUid);
  };
  if (pulledOk) {
    seed();
    return;
  }
  seedWatcher?.();
  seedWatcher = useSync.subscribe((st) => {
    if (st.status === 'connected') {
      seedWatcher?.();
      seedWatcher = null;
      seed();
    }
  });
}

function stopEngine() {
  seedWatcher?.();
  seedWatcher = null;
  engine?.stop();
  engine = null;
}

// ───────── Auth actions ─────────

const AUTH_ERRORS: [RegExp, string][] = [
  [/invalid login credentials/i, 'Неверный email или пароль.'],
  [/email not confirmed/i, 'Email не подтверждён. Подтвердите его в Supabase Dashboard.'],
  [/rate limit|too many/i, 'Слишком много попыток. Подождите несколько минут.'],
  [/password should be at least|weak password/i, 'Пароль слишком простой: минимум 8 символов.'],
  [/failed to fetch|network/i, 'Нет соединения с сервером. Проверьте интернет.'],
  [/signups? not allowed/i, 'Регистрация отключена. Аккаунт создаёт владелец в Supabase Dashboard.'],
];

export function authErrorText(e: unknown): string {
  const m = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  for (const [re, text] of AUTH_ERRORS) if (re.test(m)) return text;
  return m || 'Неизвестная ошибка.';
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(authErrorText(error));
}

export async function requestPasswordReset(email: string) {
  const { error } = await supabase!.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${siteUrl()}?reset=1` });
  if (error) throw new Error(authErrorText(error));
}

export async function updatePassword(password: string) {
  const { error } = await supabase!.auth.updateUser({ password });
  if (error) throw new Error(authErrorText(error));
  if (typeof window !== 'undefined' && window.location.search) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
  }
  useAuth.setState({ status: 'signedIn' });
}

/** Выход. Несинхронизированные изменения остаются в очереди этого устройства и уйдут при следующем входе. */
export async function signOut(opts: { wipeDevice?: boolean } = {}) {
  const uid = currentUid;
  let pending = 0;
  if (engine) {
    await engine.flush().catch(() => false);
    pending = engine.pendingCount();
  }
  stopEngine();
  currentUid = null;
  // Сначала отвязываем стор от кэша пользователя, затем очищаем память
  useStore.persist.setOptions({ name: 'admiral-signed-out' });
  useStore.setState({ ...emptyData(), hydrated: false });
  await idbStorage.removeItem('admiral-signed-out');
  if (opts.wipeDevice && uid && pending === 0) {
    await idbStorage.removeItem(cacheKey(uid));
    safeLocalStorage.removeItem(`admiral-outbox-${uid}`);
    safeLocalStorage.removeItem(`admiral-sync-meta-${uid}`);
  }
  useSync.setState({ ready: false, status: 'connecting', lastSyncedAt: null, pending: 0, migration: null, realtime: false });
  await supabase?.auth.signOut();
  useAuth.setState({ status: 'signedOut', email: null, uid: null });
}

// ───────── Sync actions ─────────

export async function syncNow(opts: { retryFailed?: boolean } = {}) {
  if (!engine) return false;
  if (opts.retryFailed) await engine.flush({ force: true });
  return engine.syncNow();
}

// ───────── Legacy migration ─────────

export function legacySnapshot(): PersistedData | null {
  return legacyCache;
}

export async function runMigration(onStep: (label: string) => void): Promise<MigrationResult> {
  if (!engine || !legacyCache || !currentUid) return { ok: false, rows: [], mergedGoals: 0, error: 'Сессия не готова.' };
  const cloudSettings = await engine.fetchKeys('user_settings', ['me']);
  const cloudGoals = useStore.getState().goals;
  const res = await migrateLegacy(engine, legacyCache, cloudGoals, cloudSettings.length > 0, onStep);
  if (res.ok) setMigrationFlag(currentUid, 'done');
  return res;
}

export function closeMigration(decision: 'done' | 'later' | 'skip') {
  if (currentUid && decision === 'skip') setMigrationFlag(currentUid, 'skipped');
  useSync.setState({ migration: null });
  finishInit(useSync.getState().status === 'connected');
}

/** Удалить копию данных, сохранённую браузером до перехода в облако (только после успешного переноса) */
export async function deleteLegacyData() {
  await idbStorage.removeItem(LOCAL_STATE_KEY);
  legacyCache = null;
}
