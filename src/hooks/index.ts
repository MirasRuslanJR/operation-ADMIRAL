import { useEffect, useState, useSyncExternalStore } from 'react';
import { nowParts, type NowParts } from '../lib/time';
import { useStore } from '../store/useStore';

// ───────── Shared clock ─────────
type Listener = () => void;
const listeners = new Set<Listener>();
let current: NowParts = nowParts();
let timer: number | null = null;

function ensureClock() {
  if (timer != null) return;
  const tick = () => {
    const next = nowParts();
    if (next.dateTime !== current.dateTime || next.seconds !== current.seconds) {
      current = next;
      listeners.forEach((l) => l());
    }
  };
  timer = window.setInterval(tick, 1000);
}

function subscribe(l: Listener) {
  listeners.add(l);
  ensureClock();
  return () => listeners.delete(l);
}

/** Текущее время в часовом поясе приложения (обновляется каждую секунду) */
export function useNow(): NowParts {
  return useSyncExternalStore(subscribe, () => current);
}

/** Минутная точность — меньше перерисовок */
export function useMinute(): NowParts {
  const n = useNow();
  const [m, setM] = useState(n);
  useEffect(() => {
    if (n.dateTime !== m.dateTime) setM(n);
  }, [n, m.dateTime]);
  return m;
}

export function useToday(): string {
  return useMinute().date;
}

/** Нужно ли снижать анимации (системная настройка + настройки приложения) */
export function useReducedMotion(): boolean {
  const pref = useStore((s) => s.settings.reducedMotion);
  const animations = useStore((s) => s.settings.animations);
  const [system, setSystem] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setSystem(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  if (pref === 'ON') return true;
  if (pref === 'OFF') return animations === 'REDUCED';
  return system || animations === 'REDUCED';
}

export function useMediaQuery(q: string): boolean {
  const [m, setM] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(q).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [q]);
  return m;
}

// ───────── Hash router ─────────
export type Route =
  | 'command'
  | 'today'
  | 'progress'
  | 'tasks'
  | 'calendar'
  | 'goals'
  | 'projects'
  | 'analytics'
  | 'review'
  | 'habits'
  | 'import'
  | 'settings';

const ROUTES: Route[] = ['command', 'today', 'progress', 'tasks', 'calendar', 'goals', 'projects', 'analytics', 'review', 'habits', 'import', 'settings'];

function readRoute(): { route: Route; query: URLSearchParams } {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const route = (ROUTES.includes(path as Route) ? path : 'command') as Route;
  return { route, query: new URLSearchParams(qs ?? '') };
}

const routeListeners = new Set<Listener>();
let routeState = typeof window !== 'undefined' ? readRoute() : { route: 'command' as Route, query: new URLSearchParams() };
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    routeState = readRoute();
    routeListeners.forEach((l) => l());
  });
}

export function useRoute() {
  return useSyncExternalStore(
    (l) => {
      routeListeners.add(l);
      return () => routeListeners.delete(l);
    },
    () => routeState,
  );
}

export function navigate(route: Route, query?: Record<string, string>) {
  const qs = query ? '?' + new URLSearchParams(query).toString() : '';
  const next = `#/${route === 'command' ? '' : route}${qs}`;
  if (window.location.hash !== next) window.location.hash = next;
}

/** Включён ли стиль «Арена» */
export function useArena(): boolean {
  return useStore((s) => s.settings.style === 'ARENA');
}
