import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { Cursor, Grain, HudBanner, Preloader, RouteCurtain, type HudMessage } from './components/fx';
import { nowParts, fmtDate } from './lib/time';
import { briefingLines, dayNumber } from './lib/briefing';
import { DebriefIntro, MissionIntro } from './components/fx/MissionIntro';
import { ArenaBanner, ArenaCurtain, ArenaHud } from './components/fx/arena';
import { fmtMinutes } from './lib/time';
import { installSoundUnlock, installUiSounds, setSfxStyle, setSoundEnabled, sfx } from './lib/sfx';
import { configureMusic, installMusicUnlock, setMusicMode, setMusicStyle, setMusicTheme } from './lib/music';
import { rewardById, taskXp, XP_RULES } from './lib/progress';
import { useProgress } from './components/progress/useProgress';
import { focusSecondsOn, isOpen } from './lib/stats';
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
import { useArena, useReducedMotion, useRoute } from './hooks';
import { useStore } from './store/useStore';
import { playCinematic, toast, useCinema, useUI } from './store/ui';
import { requestPersistentStorage } from './lib/storage';
import CommandCenter from './pages/CommandCenter';
import Today from './pages/Today';
import Progress from './pages/Progress';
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
  progress: Progress,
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
  progress: 'Progress',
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
  const cinematics = useStore((s) => s.settings.cinematics);
  const style = useStore((s) => s.settings.style);
  const arena = style === 'ARENA';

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
    const coverMs = cinematics ? 1250 : 640;
    const t1 = window.setTimeout(() => {
      shownRef.current = route;
      setShown(route);
      scrollToTop();
      setPhase('reveal');
    }, coverMs);
    const t2 = window.setTimeout(() => setPhase('idle'), coverMs + 800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, reduced]);
  const Page = PAGES[shown];
  const navIndex = NAV.findIndex((n) => n.route === route);
  const navItem = NAV[navIndex];

  // Приложение монтируется в момент, когда шторки прелоадера начинают подниматься
  const [lifting, setLifting] = useState(false);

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

  // После входа в аккаунт — снова полноэкранная загрузка операции
  const prevAuth = useRef(authStatus);
  useEffect(() => {
    const prev = prevAuth.current;
    prevAuth.current = authStatus;
    if (authStatus === 'signedIn' && (prev === 'signedOut' || prev === 'recovery') && !reduced) {
      setLifting(false);
      setBooting(true);
    }
  }, [authStatus, reduced]);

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
    document.documentElement.dataset.style = style;
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
    setSfxStyle(style);
    setMusicStyle(style);
  }, [theme, style, reduced]);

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

  // Награды сезонов: цвет акцента и музыкальная тема
  useEffect(() => {
    const el = document.documentElement;
    for (const v of ['--color-cyan', '--accent-rgb', '--color-on-accent']) el.style.removeProperty(v);
    el.style.setProperty('--style-accent', getComputedStyle(el).getPropertyValue('--color-cyan').trim());
    const r = rewardById(settings.accent);
    if (r?.kind === 'accent' && r.hex && r.rgb) {
      el.style.setProperty('--color-cyan', r.hex);
      el.style.setProperty('--accent-rgb', r.rgb);
      if (r.onAccent) el.style.setProperty('--color-on-accent', r.onAccent);
    }
  }, [settings.accent, theme, style]);
  useEffect(() => {
    setMusicTheme(settings.musicTheme);
  }, [settings.musicTheme]);

  // Звуки интерфейса
  useEffect(() => {
    setSoundEnabled(settings.sounds && !reduced);
  }, [settings.sounds, reduced]);
  useEffect(() => {
    installSoundUnlock();
    installUiSounds();
    installMusicUnlock();
  }, []);

  // Саундтрек: включение, громкость, режим (в фокусе — тише и без ударных)
  const focusRunning = useStore((s) => !!s.activeFocus);
  useEffect(() => {
    configureMusic(settings.music && authStatus === 'signedIn', settings.musicVolume / 100);
  }, [settings.music, settings.musicVolume, authStatus]);
  useEffect(() => {
    setMusicMode(focusRunning ? 'focus' : 'ambient');
  }, [focusRunning]);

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
          {arena ? (
            <ArenaCurtain phase={phase} num={navIndex + 1} total={NAV.length} title={navItem?.ru ?? ''} ru={navItem?.label} brief={navItem?.brief} full={cinematics} />
          ) : (
            <RouteCurtain phase={phase} num={navIndex + 1} total={NAV.length} title={navItem?.label ?? ''} ru={navItem?.ru} brief={navItem?.brief} full={cinematics} />
          )}
        </>
      )}
      {showApp && <ObjectiveWatcher />}
      {showApp && <ProgressWatcher />}
      {showApp && !booting && <CinemaHost />}
      {showApp && <HudFrame />}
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

/** Показывает баннер OBJECTIVE COMPLETE и запускает заставки на события операции */
function ObjectiveWatcher() {
  const arena = useArena();
  const activity = useStore((s) => s.activity);
  const lastSeen = useRef<string | null>(activity[0]?.id ?? null);
  const [queue, setQueue] = useState<HudMessage[]>([]);
  const [current, setCurrent] = useState<HudMessage | null>(null);

  useEffect(() => {
    const fresh: HudMessage[] = [];
    const st = useStore.getState();
    const cine = st.settings.cinematics;
    const items = [];
    for (const a of activity) {
      if (a.id === lastSeen.current) break;
      items.unshift(a);
    }
    lastSeen.current = activity[0]?.id ?? null;
    for (const a of items) {
      // Только свежие события этого устройства — без заставок на старые записи из синхронизации
      const recent = Date.now() - new Date(a.at).getTime() < 15_000;
      if (a.type === 'TASK_COMPLETED') {
        const t = st.tasks.find((x) => x.id === a.entityId);
        fresh.push({ id: a.id, kicker: t ? `ЗАДАЧА ВЫПОЛНЕНА · +${taskXp(t)} XP` : 'ЗАДАЧА ВЫПОЛНЕНА', title: 'Objective complete', sub: t?.title });
        if (t && t.kind === 'REQUIRED') {
          const day = st.tasks.filter((x) => x.date === t.date && x.kind === 'REQUIRED' && x.status !== 'CANCELLED');
          if (day.length > 0 && day.every((x) => x.status === 'COMPLETED')) {
            if (cine && recent) {
              const all = st.tasks.filter((x) => x.date === t.date && x.status === 'COMPLETED').length;
              playCinematic({
                kind: 'debrief',
                kicker: `День ${String(dayNumber(st.settings)).padStart(3, '0')} // все обязательные задачи`,
                title: 'Миссия выполнена',
                subtitle: fmtDate(t.date, 'd MMMM yyyy'),
                stats: [
                  ['Обязательные', `${day.length}/${day.length}`],
                  ['Выполнено за день', String(all)],
                  ['Фокус', fmtMinutes(Math.round(focusSecondsOn(st.focusSessions, t.date) / 60)) || '0 мин'],
                  ['Статус', 'День взят'],
                ],
                objectives: day.map((x) => ({ text: x.title, done: true })),
              });
            } else fresh.push({ id: a.id + '-day', kicker: 'ВСЕ ОБЯЗАТЕЛЬНЫЕ ЗАДАЧИ ВЫПОЛНЕНЫ', title: 'Day secured', sub: fmtDate(t.date, 'd MMMM yyyy') });
          }
        }
      } else if (a.type === 'GOAL_UPDATED' && a.entityId) {
        const g = st.goals.find((x) => x.id === a.entityId);
        if (!g) continue;
        const milestoneDone = g.level === 'MILESTONE' && g.done && /выполнен/.test(a.message);
        const goalDone = g.level !== 'MILESTONE' && g.status === 'COMPLETED' && /статус/.test(a.message);
        if (!milestoneDone && !goalDone) continue;
        const parent = g.parentId ? st.goals.find((x) => x.id === g.parentId) : undefined;
        const siblings = st.goals.filter((x) => x.parentId === g.parentId && x.level === g.level && x.status !== 'DROPPED');
        const doneCount = siblings.filter((x) => (g.level === 'MILESTONE' ? x.done : x.status === 'COMPLETED')).length;
        if (cine && recent) {
          playCinematic({
            kind: 'debrief',
            kicker: milestoneDone ? 'Этап операции // подтверждён' : 'Стратегическая цель // подтверждена',
            title: milestoneDone ? 'Этап взят' : 'Цель достигнута',
            subtitle: g.title,
            stats: [
              [milestoneDone ? 'Этапов взято' : 'Целей достигнуто', `${doneCount}/${siblings.length}`],
              ['Направление', parent?.title ?? 'Operation Admiral'],
              ...(g.deadline ? ([['Срок', fmtDate(g.deadline, 'd MMM yyyy')]] as [string, string][]) : []),
              ['Статус', 'Подтверждено'],
            ],
            objectives: siblings.slice(0, 6).map((x) => ({ text: x.title, done: g.level === 'MILESTONE' ? x.done : x.status === 'COMPLETED' })),
          });
        } else fresh.push({ id: a.id, kicker: milestoneDone ? 'ЭТАП ВЫПОЛНЕН' : 'ЦЕЛЬ ДОСТИГНУТА', title: milestoneDone ? 'Milestone secured' : 'Goal achieved', sub: g.title });
      } else if (a.type === 'IMPORT' && a.entityId && cine && recent) {
        const rec = st.imports.find((r) => r.id === a.entityId);
        if (!rec) continue;
        const ids = new Set(rec.createdTaskIds);
        const created = st.tasks.filter((x) => ids.has(x.id));
        const required = created.filter((x) => x.kind === 'REQUIRED').length;
        const dates = [...rec.dates].sort();
        playCinematic({
          kind: 'mission',
          kicker: 'Incoming orders',
          code: `Пакет приказов · ${rec.createdTaskIds.length} задач`,
          title: 'Приказы приняты',
          subtitle: dates.length ? (dates.length === 1 ? fmtDate(dates[0], 'd MMMM') : `${fmtDate(dates[0], 'd MMM')} — ${fmtDate(dates[dates.length - 1], 'd MMM')}`) : undefined,
          lines: [`Пакет расшифрован: ${rec.createdTaskIds.length} задач`, `Обязательных: ${required}`, `Дней в плане: ${rec.dates.length}`, 'Приказы внесены в журнал'],
          objectives: created.slice(0, 6).map((x) => x.title),
        });
      } else if (a.type === 'REVIEW_SAVED' && a.entityId && cine && recent) {
        const r = st.weeklyReviews.find((x) => x.id === a.entityId);
        if (!r) continue;
        const pct = r.stats.planned ? Math.round((r.stats.completed / r.stats.planned) * 100) : 0;
        playCinematic({
          kind: 'debrief',
          kicker: `Дебрифинг недели // ${fmtDate(r.weekStart, 'd MMM')} — ${fmtDate(r.weekEnd, 'd MMM')}`,
          title: 'Неделя закрыта',
          subtitle: `Выполнение ${pct}%`,
          tone: pct >= 60 ? 'ok' : 'warn',
          stats: [
            ['Выполнено', `${r.stats.completed}/${r.stats.planned}`],
            ['Обязательные', `${r.stats.requiredCompleted}/${r.stats.requiredPlanned}`],
            ['Фокус', fmtMinutes(r.stats.focusMinutes) || '0 мин'],
            ['Перенесено', String(r.stats.postponed)],
          ],
          objectives: r.actions.slice(0, 5).map((x) => ({ text: x, done: false })),
        });
      }
    }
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

  return arena ? <ArenaBanner message={current} /> : <HudBanner message={current} />;
}

interface ProgressSnap {
  rank: number;
  badges: number[];
  challenges: string[];
  seasons: string[];
}

/** Празднует новое звание, жетон серии, испытание недели и пройденный сезон */
function ProgressWatcher() {
  const p = useProgress();
  const uid = useAuth((s) => s.uid);
  useEffect(() => {
    const key = 'admiral.progress.seen.' + (uid ?? 'local');
    const cur: ProgressSnap = {
      rank: p.rank.index,
      badges: p.badges.filter((b) => b.earned).map((b) => b.days),
      challenges: p.challenges.filter((c) => c.done).map((c) => c.id),
      seasons: p.seasons.filter((s) => s.complete).map((s) => s.key),
    };
    let prev: ProgressSnap | null = null;
    try {
      prev = JSON.parse(localStorage.getItem(key) ?? 'null') as ProgressSnap | null;
    } catch {
      prev = null;
    }
    // Запоминаем максимум: если снять и снова поставить отметку, второго праздника не будет
    const merged: ProgressSnap = prev
      ? {
          rank: Math.max(prev.rank, cur.rank),
          badges: [...new Set([...prev.badges, ...cur.badges])],
          challenges: [...new Set([...prev.challenges.filter((id) => id.startsWith(p.weekStart)), ...cur.challenges])],
          seasons: [...new Set([...prev.seasons, ...cur.seasons])].slice(-24),
        }
      : cur;
    try {
      localStorage.setItem(key, JSON.stringify(merged));
    } catch {
      /* ignore */
    }
    if (!prev) return;
    const before = prev;

    // Только в ответ на свежее действие — не на загрузку данных из синхронизации
    const a = useStore.getState().activity[0];
    const fresh = !!a && Date.now() - new Date(a.at).getTime() < 20_000 && ['TASK_COMPLETED', 'FOCUS_COMPLETED', 'HABIT'].includes(a.type);
    if (!fresh) return;

    const cine = useStore.getState().settings.cinematics;
    const shows: { cine: Parameters<typeof playCinematic>[0]; toast: string }[] = [];
    const rankLine: [string, string] = ['Звание', p.rank.name];

    if (cur.rank > before.rank) {
      shows.push({
        toast: `Новое звание: ${p.rank.name}`,
        cine: {
          kind: 'debrief',
          kicker: 'Повышение // новое звание',
          title: p.rank.name,
          subtitle: `Ступень ${p.rank.index + 1} из 14`,
          tone: 'warn',
          stats: [
            ['Опыт', `${p.totalXp} XP`],
            ['Следующее', p.nextRank ? p.nextRank.name : 'Высшее'],
            ['До него', p.nextRank ? `${p.nextRank.xp - p.totalXp} XP` : '—'],
            ['Серия', `${p.streak} дн.`],
          ],
          objectives: [],
        },
      });
    }
    const newSeason = p.seasons.find((s) => s.complete && !before.seasons.includes(s.key));
    if (newSeason) {
      shows.push({
        toast: `Сезон пройден! Награда: ${newSeason.reward.name}`,
        cine: {
          kind: 'debrief',
          kicker: `Сезон ${newSeason.number} // пройден`,
          title: 'Сезон взят',
          subtitle: `Награда: ${newSeason.reward.name}`,
          tone: 'warn',
          stats: [['Опыт сезона', `${newSeason.xp} XP`], ['Уровень', '10/10'], ['Награда', newSeason.reward.name], rankLine],
          objectives: [{ text: 'Награду можно выбрать: «Прогресс» → «Арсенал наград»', done: true }],
        },
      });
    }
    const newBadge = cur.badges.find((d) => !before.badges.includes(d));
    if (newBadge) {
      shows.push({
        toast: `Жетон серии: ${newBadge} дней подряд`,
        cine: {
          kind: 'debrief',
          kicker: 'Серия // жетон получен',
          title: `${newBadge} дней подряд`,
          subtitle: 'Без отговорок',
          tone: 'warn',
          stats: [['Серия', `${p.streak} дн.`], ['Рекорд', `${p.bestStreak} дн.`], ['Жетонов', `${cur.badges.length}/3`], rankLine],
          objectives: p.badges.map((b) => ({ text: `Жетон «${b.days} дней»`, done: b.earned })),
        },
      });
    }
    const newChallenges = p.challenges.filter((c) => c.done && !before.challenges.includes(c.id));
    if (newChallenges.length) {
      const done = p.challenges.filter((c) => c.done).length;
      const sweep = p.weekSweep;
      shows.push({
        toast: sweep ? 'Все испытания недели выполнены!' : `Испытание недели: ${newChallenges[0].title}`,
        cine: {
          kind: 'debrief',
          kicker: sweep ? 'Испытания недели // все три' : 'Испытание недели // выполнено',
          title: sweep ? 'Неделя взята' : 'Испытание взято',
          subtitle: sweep ? `${fmtDate(p.weekStart, 'd MMM')} — ${fmtDate(p.weekEnd, 'd MMM')}` : newChallenges[0].title,
          stats: [
            ['Награда', `+${newChallenges.length * XP_RULES.CHALLENGE + (sweep ? XP_RULES.WEEK_SWEEP : 0)} XP`],
            ['Испытаний', `${done}/3`],
            ['Опыт', `${p.totalXp} XP`],
            rankLine,
          ],
          objectives: p.challenges.map((c) => ({ text: c.title, done: c.done })),
        },
      });
    }

    // Не больше двух заставок подряд, чтобы не вытеснить «Миссия выполнена»
    for (const s of shows.slice(0, 2)) {
      if (cine) playCinematic(s.cine);
      else toast({ title: s.toast, tone: 'success' });
    }
  }, [p, uid]);
  return null;
}

/** Проигрывает очередь заставок (интро / дебрифинги) по одной */
function CinemaHost() {
  const current = useCinema((s) => s.queue[0]);
  const next = useCinema((s) => s.next);
  const sounds = useStore((s) => s.settings.sounds);
  const cinematics = useStore((s) => s.settings.cinematics);
  const [open, setOpen] = useState(false);
  const id = current?.id;

  useEffect(() => {
    if (!id) return;
    if (!cinematics) {
      next();
      return;
    }
    setOpen(true);
  }, [id, cinematics, next]);

  const done = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => useCinema.getState().next(), 750);
  }, []);

  if (!current || !cinematics) return null;
  if (current.kind === 'mission') {
    const { kind: _k, id: _id, holdMs, ...scene } = current;
    return <MissionIntro key={current.id} open={open} onDone={done} holdMs={holdMs} sound={sounds} {...scene} />;
  }
  const { kind: _k, id: _id, holdMs, ...scene } = current;
  return <DebriefIntro key={current.id} open={open} onDone={done} holdMs={holdMs} sound={sounds} seed={current.id.length * 131 + 7} {...scene} />;
}

/** HUD-рамка поверх всего экрана: уголки визира, сканирующая линия, служебные метки */
function HudFrame() {
  const cinematics = useStore((s) => s.settings.cinematics);
  const arena = useArena();
  const stamp = () => {
    const n = nowParts();
    return `${n.time}:${String(n.seconds).padStart(2, '0')}`;
  };
  const [clock, setClock] = useState(stamp);
  useEffect(() => {
    const iv = window.setInterval(() => setClock(stamp()), 1000);
    return () => window.clearInterval(iv);
  }, []);
  if (!cinematics) return null;
  if (arena) return <ArenaHud />;
  const corner = 'absolute size-5 border-cyan/50';
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[95] hidden md:block">
      <div className="scan-sweep" />
      <span className={`${corner} top-2 left-2 border-t border-l`} />
      <span className={`${corner} top-2 right-2 border-t border-r`} />
      <span className={`${corner} bottom-2 left-2 border-b border-l`} />
      <span className={`${corner} right-2 bottom-2 border-r border-b`} />
      <div className="absolute right-9 bottom-2.5 flex items-center gap-3 font-mono text-[9px] tracking-[0.22em] text-mute/70 uppercase">
        <span className="flex items-center gap-1.5 text-err/80">
          <span className="size-1 animate-pulse rounded-full bg-err" /> REC
        </span>
        <span className="tabular-nums">{clock}</span>
        <span className="hud-tick">AQT +05</span>
      </div>
    </div>
  );
}
