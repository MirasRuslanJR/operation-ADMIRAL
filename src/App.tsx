import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { Cursor, Grain, HudBanner, Preloader, RouteCurtain, type HudMessage } from './components/fx';
import { nowParts, fmtDate } from './lib/time';
import { briefingLines } from './lib/briefing';
import { installSoundUnlock, installUiSounds, setSoundEnabled, sfx } from './lib/sfx';
import { isOpen } from './lib/stats';
import { initSmoothScroll, destroySmoothScroll, scrollToTop } from './components/fx/scroll';
import { NAV } from './components/layout/nav';
import { ConnectingScreen, LoginScreen, MisconfiguredScreen, RecoveryScreen } from './components/auth/AuthScreens';
import { MigrationWizard, SyncPanel } from './components/sync/SyncUI';
import { useAuth } from './sync/session';
import { Background, MobileNav, PageTransition, Sidebar, TopBar } from './components/layout/Shell';
import { Toasts, ConfirmDialog, EventEditor, SearchPalette } from './components/Overlays';
import { TaskEditor } from './components/tasks/TaskEditor';
import { TaskDetail } from './components/tasks/TaskDetail';
import { FocusMode } from './components/FocusMode';
import { NotificationCenter } from './components/NotificationCenter';
import { useReducedMotion, useRoute } from './hooks';
import { useStore } from './store/useStore';
import { useUI } from './store/ui';
import { requestPersistentStorage } from './lib/storage';
import CommandCenter from './pages/CommandCenter';
import Today from './pages/Today';
import Tasks from './pages/Tasks';
import CalendarPage from './pages/Calendar';
import Goals from './pages/Goals';
import Projects from './pages/Projects';
import Analytics from './pages/Analytics';
import Review from './pages/Review';
import Habits from './pages/Habits';
import ImportOrders from './pages/Import';
import SettingsPage from './pages/Settings';

const PAGES = {
  command: CommandCenter,
  today: Today,
  tasks: Tasks,
  calendar: CalendarPage,
  goals: Goals,
  projects: Projects,
  analytics: Analytics,
  review: Review,
  habits: Habits,
  import: ImportOrders,
  settings: SettingsPage,
};

const TITLES: Record<string, string> = {
  command: 'Command Center',
  today: 'Today',
  tasks: 'Tasks',
  calendar: 'Calendar',
  goals: 'Goals',
  projects: 'Projects',
  analytics: 'Analytics',
  review: 'Weekly Review',
  habits: 'Habits',
  import: 'Import Orders',
  settings: 'Settings',
};

export default function App() {
  const { route } = useRoute();
  const authStatus = useAuth((s) => s.status);
  const hydrated = useStore((s) => s.hydrated);
  const theme = useStore((s) => s.settings.theme);
  const reduced = useReducedMotion();

  // ───────── Переходы между разделами: шторка закрывает экран, страница меняется, шторка открывается
  const [shown, setShown] = useState(route);
  const [phase, setPhase] = useState<'idle' | 'cover' | 'reveal'>('idle');
  const shownRef = useRef(route);
  useEffect(() => {
    if (route === shownRef.current) return;
    if (reduced) {
      shownRef.current = route;
      setShown(route);
      scrollToTop();
      return;
    }
    setPhase('cover');
    const t1 = window.setTimeout(() => {
      shownRef.current = route;
      setShown(route);
      scrollToTop();
      setPhase('reveal');
    }, 640);
    const t2 = window.setTimeout(() => setPhase('idle'), 640 + 800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [route, reduced]);
  const Page = PAGES[shown];
  const navIndex = NAV.findIndex((n) => n.route === route);
  const navItem = NAV[navIndex];

  // ───────── Прелоадер (один раз за сессию браузера)
  const [booting, setBooting] = useState(() => {
    try {
      return !reduced && sessionStorage.getItem('admiral.booted') !== '1';
    } catch {
      return !reduced;
    }
  });
  const finishBoot = useCallback(() => {
    try {
      sessionStorage.setItem('admiral.booted', '1');
    } catch {
      /* ignore */
    }
    setBooting(false);
  }, []);

  // ───────── Плавный скролл
  useEffect(() => {
    initSmoothScroll(!reduced);
    return () => destroySmoothScroll();
  }, [reduced]);

  useEffect(() => {
    document.title = `${TITLES[shown]} · Admiral Command Center`;
  }, [shown]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
  }, [theme, reduced]);

  useEffect(() => {
    requestPersistentStorage();
  }, []);

  // Горячие клавиши: N — новая задача, F — фокус
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const ui = useUI.getState();
      if (ui.editor || ui.confirm || ui.focusOpen || ui.eventEditor || ui.searchOpen) return;
      if (e.key === 'n' || e.key === 'т') {
        e.preventDefault();
        ui.openEditor();
      } else if (e.key === 'f' || e.key === 'а') {
        e.preventDefault();
        ui.openFocus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Строки брифинга для экрана загрузки
  const settings = useStore((s) => s.settings);
  const tasks = useStore((s) => s.tasks);
  const np = nowParts();
  const briefing = briefingLines(settings);
  // Приказы дня — задачи брифинга
  const orders = tasks.filter((t) => t.date === np.date && t.kind === 'REQUIRED' && isOpen(t)).map((t) => t.title);
  const preloaderObjectives = hydrated ? (orders.length ? orders : ['Обязательных задач на сегодня нет', 'Импортировать план или добавить задачи']) : [];

  // Звуки интерфейса
  useEffect(() => {
    setSoundEnabled(settings.sounds && !reduced);
  }, [settings.sounds, reduced]);
  useEffect(() => {
    installSoundUnlock();
    installUiSounds();
  }, []);

  // Приложение монтируется в момент, когда шторки прелоадера начинают подниматься
  const [lifting, setLifting] = useState(false);
  const showApp = hydrated && (!booting || lifting);

  // Облачный режим: без входа интерфейс и данные недоступны
  if (authStatus !== 'signedIn') {
    return (
      <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
        <Background />
        {authStatus === 'loading' ? <ConnectingScreen /> : authStatus === 'recovery' ? <RecoveryScreen /> : authStatus === 'misconfigured' ? <MisconfiguredScreen /> : <LoginScreen />}
        <Toasts />
        <ConfirmDialog />
        <Grain />
        <Cursor />
      </MotionConfig>
    );
  }

  if (!hydrated && !booting) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg">
        <Background />
        <div className="flex flex-col items-center gap-3">
          <div className="size-10 animate-spin rounded-full border-2 border-line border-t-cyan" />
          <span className="label">Загрузка данных операции…</span>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <Background />
      {showApp && (
        <>
          <AppBody Page={Page} shown={shown} />
          <MobileNav />
          <TaskDetail />
          <TaskEditor />
          <EventEditor />
          <FocusMode />
          <SearchPalette />
          <ConfirmDialog />
          <Toasts />
          <NotificationCenter />
          <SyncPanel />
          <MigrationWizard />
          <RouteCurtain phase={phase} index={`${String(navIndex + 1).padStart(2, '0')} / ${String(NAV.length).padStart(2, '0')}`} title={navItem?.label ?? ''} />
        </>
      )}
      {showApp && <ObjectiveWatcher />}
      {booting && <Preloader ready={hydrated} onLeave={() => setLifting(true)} onDone={finishBoot} briefing={briefing} objectives={preloaderObjectives} sound={settings.sounds} />}
      <Grain />
      <Cursor />
    </MotionConfig>
  );
}

function AppBody({ Page, shown }: { Page: () => JSX.Element; shown: string }) {
  return (
    <>
      <Sidebar />
      <div className="min-h-dvh md:pl-[76px] xl:pl-[232px]">
        <TopBar />
        <main className="mx-auto w-full max-w-[1480px] px-4 pt-6 pb-28 sm:px-6 md:pb-12 lg:px-8">
          <AnimatePresence mode="wait" initial={false}>
            <PageTransition key={shown} routeKey={shown}>
              <Page />
            </PageTransition>
          </AnimatePresence>
        </main>
      </div>
    </>
  );
}

/** Показывает баннер OBJECTIVE COMPLETE при выполнении задачи и DAY SECURED при закрытии всех обязательных */
function ObjectiveWatcher() {
  const activity = useStore((s) => s.activity);
  const lastSeen = useRef<string | null>(activity[0]?.id ?? null);
  const [queue, setQueue] = useState<HudMessage[]>([]);
  const [current, setCurrent] = useState<HudMessage | null>(null);

  useEffect(() => {
    const fresh: HudMessage[] = [];
    for (const a of activity) {
      if (a.id === lastSeen.current) break;
      if (a.type === 'TASK_COMPLETED') {
        const st = useStore.getState();
        const t = st.tasks.find((x) => x.id === a.entityId);
        fresh.unshift({ id: a.id, kicker: 'ЗАДАЧА ВЫПОЛНЕНА', title: 'Objective complete', sub: t?.title });
        if (t && t.kind === 'REQUIRED') {
          const day = st.tasks.filter((x) => x.date === t.date && x.kind === 'REQUIRED' && x.status !== 'CANCELLED');
          if (day.length > 0 && day.every((x) => x.status === 'COMPLETED')) {
            fresh.push({ id: a.id + '-day', kicker: 'ВСЕ ОБЯЗАТЕЛЬНЫЕ ЗАДАЧИ ВЫПОЛНЕНЫ', title: 'Day secured', sub: fmtDate(t.date, 'd MMMM yyyy') });
          }
        }
      }
    }
    lastSeen.current = activity[0]?.id ?? null;
    if (fresh.length) setQueue((q) => [...q, ...fresh].slice(-4));
  }, [activity]);

  useEffect(() => {
    if (current || !queue.length) return;
    setCurrent(queue[0]);
    sfx.objective();
    setQueue((q) => q.slice(1));
  }, [queue, current]);

  useEffect(() => {
    if (!current) return;
    const t = window.setTimeout(() => setCurrent(null), 2600);
    return () => window.clearTimeout(t);
  }, [current]);

  return <HudBanner message={current} />;
}
