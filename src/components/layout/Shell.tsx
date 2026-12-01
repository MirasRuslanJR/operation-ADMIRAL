import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Crosshair, Menu, Plus, Search, VolumeX, X } from 'lucide-react';
import { useMusic } from '../../lib/music';
import { NAV, MOBILE_PRIMARY } from './nav';
import { navigate, useArena, useNow, useRoute, type Route } from '../../hooks';
import { ArenaBackground, ArenaEmblem } from '../fx/arena';
import { useStore, getFocusElapsed } from '../../store/useStore';
import { useUI } from '../../store/ui';
import { EASE, cx } from '../ui';
import { Scramble } from '../fx';
import { SyncIndicator } from '../sync/SyncUI';
import { ProgressChip } from '../progress/ProgressStrip';
import { RewardEmblem } from '../progress/Insignia';
import { dayStats } from '../../lib/stats';
import { fmtDate, fmtDuration, fmtTime, fmtWeekday } from '../../lib/time';

export function Background() {
  const arena = useArena();
  if (arena) return <ArenaBackground />;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-bg">
      <div className="drift-a absolute -top-[30%] right-[-10%] h-[80vh] w-[70vw] rounded-full bg-[radial-gradient(closest-side,rgb(var(--blue-rgb)/0.13),transparent)] blur-2xl" />
      <div className="drift-b absolute -bottom-[30%] -left-[15%] h-[70vh] w-[60vw] rounded-full bg-[radial-gradient(closest-side,rgb(var(--accent-rgb)/0.08),transparent)] blur-2xl" />
      <div className="bg-grid absolute inset-0" />
      <div className="absolute top-0 right-0 left-0 h-px bg-gradient-to-r from-transparent via-cyan/30 to-transparent" />
    </div>
  );
}

function Brand({ collapsed }: { collapsed?: boolean }) {
  const arena = useArena();
  const emblem = useStore((s) => s.settings.emblem);
  return (
    <button onClick={() => navigate('command')} className="flex items-center gap-3 text-left" aria-label="На главную">
      {emblem !== 'DEFAULT' ? (
        <RewardEmblem id={emblem} className="size-9 shrink-0" />
      ) : arena ? (
        <ArenaEmblem className="size-9 shrink-0" />
      ) : (
      <svg viewBox="0 0 40 40" className="size-9 shrink-0">
        <circle cx="20" cy="20" r="18" fill="none" stroke="var(--color-line)" strokeWidth="1.5" />
        <circle cx="20" cy="20" r="12" fill="none" stroke="var(--color-cyan)" strokeWidth="1" strokeDasharray="2 3" opacity="0.8" />
        <path d="M20 5 L23.5 20 L20 35 L16.5 20 Z" fill="var(--color-cyan)" />
        <path d="M20 20 L23.5 20 L20 35 L16.5 20 Z" fill="var(--color-blue)" />
      </svg>
      )}
      {!collapsed && (
        <div className="min-w-0">
          <div className="font-display text-[17px] leading-4 font-semibold tracking-[0.22em]">ADMIRAL</div>
          <div className="label text-[9px] leading-3 tracking-[0.22em]">COMMAND CENTER</div>
        </div>
      )}
    </button>
  );
}

export function Sidebar() {
  const { route } = useRoute();
  const openFocus = useUI((s) => s.openFocus);
  const active = useStore((s) => s.activeFocus);
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[76px] flex-col border-r border-line2 bg-bg/80 backdrop-blur-xl md:flex xl:w-[232px]">
      <div className="flex h-16 items-center px-5 xl:px-5">
        <div className="hidden xl:block">
          <Brand />
        </div>
        <div className="xl:hidden">
          <Brand collapsed />
        </div>
      </div>
      <div className="hairline mx-4" />
      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-4">
        {NAV.map((item, i) => {
          const isActive = route === item.route;
          const Icon = item.icon;
          return (
            <button
              key={item.route}
              onClick={() => navigate(item.route)}
              title={item.ru}
              aria-current={isActive ? 'page' : undefined}
              className={cx(
                'group relative flex h-10 items-center gap-3 overflow-hidden px-3 text-left transition-colors',
                isActive ? 'text-on-accent' : 'text-mute hover:text-ink',
                i === 9 && 'mt-3',
              )}
            >
              <span className="absolute inset-y-0 left-0 w-full origin-left scale-x-0 bg-gradient-to-r from-cyan/[0.16] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100" />
              {isActive && (
                <motion.span
                  layoutId="nav-active"
                  className="nav-active absolute inset-0 bg-cyan shadow-[0_0_24px_rgb(var(--accent-rgb)/0.35)]"
                  transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                />
              )}
              <Icon className="relative size-[18px] shrink-0" strokeWidth={isActive ? 2.25 : 1.75} />
              <Scramble text={item.label} hover className="font-display relative hidden min-w-0 flex-1 truncate text-[14px] font-medium tracking-[0.1em] xl:block" />
              <span className={cx('num relative hidden text-[10px] xl:block', isActive ? 'text-on-accent/70' : 'text-dim')}>{String(i + 1).padStart(2, '0')}</span>
            </button>
          );
        })}
      </nav>
      <div className="p-3">
        <button
          onClick={() => openFocus()}
          className={cx(
            'font-display flex h-11 w-full items-center justify-center gap-2 border text-[13px] font-medium tracking-[0.14em] transition-colors xl:justify-start xl:px-3',
            active ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-line text-mute hover:border-cyan/40 hover:text-ink',
          )}
          title="Focus Mode"
        >
          <Crosshair className="size-[18px] shrink-0" strokeWidth={1.75} />
          <span className="hidden xl:block">FOCUS MODE</span>
          {active && <span className="ml-auto hidden size-2 animate-pulse rounded-full bg-cyan xl:block" />}
        </button>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const { route } = useRoute();
  const [more, setMore] = useState(false);
  const openFocus = useUI((s) => s.openFocus);
  const items = NAV.filter((n) => MOBILE_PRIMARY.includes(n.route));
  const secondary = NAV.filter((n) => !MOBILE_PRIMARY.includes(n.route));
  const go = (r: Route) => {
    setMore(false);
    navigate(r);
  };
  return (
    <>
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-50 border-t border-line2 bg-bg/90 backdrop-blur-xl md:hidden">
        <div className="grid h-16 grid-cols-5">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = route === item.route;
            return (
              <button key={item.route} onClick={() => go(item.route)} className={cx('relative flex flex-col items-center justify-center gap-1', isActive ? 'text-cyan' : 'text-mute')}>
                {isActive && <motion.span layoutId="mnav" className="absolute top-0 h-[2px] w-10 rounded-full bg-cyan" />}
                <Icon className="size-5" strokeWidth={1.75} />
                <span className="font-display text-[11px] tracking-[0.06em] uppercase">{item.route === 'command' ? 'Центр' : item.ru}</span>
              </button>
            );
          })}
          <button onClick={() => setMore(true)} className={cx('flex flex-col items-center justify-center gap-1', secondary.some((s) => s.route === route) ? 'text-cyan' : 'text-mute')}>
            <Menu className="size-5" strokeWidth={1.75} />
            <span className="text-[10px] font-semibold">Ещё</span>
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {more && (
          <div className="fixed inset-0 z-[55] md:hidden">
            <motion.div className="absolute inset-0 bg-[#020302]/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)} />
            <motion.div
              className="safe-bottom absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-line bg-bg2 p-4 pb-6"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.35, ease: EASE }}
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="label">Разделы</span>
                <button onClick={() => setMore(false)} className="p-2 text-mute" aria-label="Закрыть">
                  <X className="size-5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {secondary.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.route}
                      onClick={() => go(item.route)}
                      className={cx('flex h-20 flex-col items-center justify-center gap-2 rounded-lg border', route === item.route ? 'border-cyan/40 bg-cyan/10 text-cyan' : 'border-line2 text-ink')}
                    >
                      <Icon className="size-5" strokeWidth={1.75} />
                      <span className="text-xs font-semibold">{item.ru}</span>
                    </button>
                  );
                })}
                <button
                  onClick={() => {
                    setMore(false);
                    openFocus();
                  }}
                  className="flex h-20 flex-col items-center justify-center gap-2 rounded-lg border border-line2 text-ink"
                >
                  <Crosshair className="size-5" strokeWidth={1.75} />
                  <span className="text-xs font-semibold">Фокус</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

export function TopBar() {
  const now = useNow();
  const tasks = useStore((s) => s.tasks);
  const projectName = useStore((s) => s.settings.projectName);
  const timeFormat = useStore((s) => s.settings.timeFormat);
  const active = useStore((s) => s.activeFocus);
  const openEditor = useUI((s) => s.openEditor);
  const openFocus = useUI((s) => s.openFocus);
  const setSearchOpen = useUI((s) => s.setSearchOpen);
  const st = dayStats(tasks, now.date);
  const pct = st.requiredTotal ? Math.round((st.requiredDone / st.requiredTotal) * 100) : null;
  const focusSec = active ? getFocusElapsed(active, now.epoch) : 0;

  return (
    <header className="sticky top-0 z-30 border-b border-line2 bg-bg/85 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-4 px-4 sm:px-6 lg:px-8">
        <div className="md:hidden">
          <Brand collapsed />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="font-display truncate text-[13px] font-medium tracking-[0.2em] text-ink sm:text-[15px]">{projectName}</span>
          <span className="num truncate text-[11px] text-mute">
            {fmtWeekday(now.date)}, {fmtDate(now.date, 'd MMMM yyyy')}
          </span>
        </div>
        <div className="num ml-1 hidden text-xl font-medium tracking-wider text-ink sm:block">
          {fmtTime(now.time, timeFormat)}
          <span className="text-mute">:{String(now.seconds).padStart(2, '0')}</span>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-4 rounded-lg border border-line2 px-3 py-1.5 lg:flex">
            <div className="flex flex-col">
              <span className="label text-[9px] leading-3">Обязательные</span>
              <span className="num text-sm">
                {st.requiredDone}/{st.requiredTotal}
              </span>
            </div>
            <div className="h-6 w-px bg-line2" />
            <div className="flex flex-col">
              <span className="label text-[9px] leading-3">Прогресс дня</span>
              <span className="num text-sm" style={{ color: pct === 100 ? 'var(--color-ok)' : undefined }}>
                {pct == null ? '—' : `${pct}%`}
              </span>
            </div>
          </div>
          {active && (
            <button onClick={() => openFocus()} className="flex h-9 items-center gap-2 rounded-lg border border-cyan/40 bg-cyan/10 px-3 text-cyan">
              <span className={cx('size-1.5 rounded-full bg-cyan', active.runningSince && 'animate-pulse')} />
              <span className="num text-sm">{fmtDuration(focusSec)}</span>
            </button>
          )}
          <ProgressChip />
          <SyncIndicator />
          <MusicButton />
          <button onClick={() => setSearchOpen(true)} className="flex size-9 items-center justify-center rounded-lg border border-line2 text-mute hover:border-line hover:text-ink" aria-label="Поиск" title="Поиск (Ctrl+K)">
            <Search className="size-4" />
          </button>
          <button onClick={() => openEditor()} className="flex h-9 items-center gap-2 rounded-lg border border-cyan bg-cyan px-3 text-on-accent hover:brightness-110" title="Добавить задачу (N)">
            <Plus className="size-4" strokeWidth={2.5} />
            <span className="font-display hidden text-[13px] font-medium tracking-[0.1em] sm:block">ЗАДАЧА</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export function PageTransition({ children, routeKey }: { children: ReactNode; routeKey: string }) {
  const arena = useArena();
  return (
    <motion.div
      key={routeKey}
      initial={arena ? { opacity: 0, x: 90, skewX: -4 } : { opacity: 0, y: 80, scale: 0.985 }}
      animate={arena ? { opacity: 1, x: 0, skewX: 0 } : { opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.01 } }}
      transition={{ duration: arena ? 0.7 : 1.1, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/** Кнопка музыки в шапке: эквалайзер, пока играет; клик — вкл/выкл */
function MusicButton() {
  const on = useStore((s) => s.settings.music);
  const playing = useMusic((s) => s.playing);
  const label = on ? 'Выключить музыку' : 'Включить музыку';
  return (
    <button
      onClick={() => useStore.getState().updateSettings({ music: !on })}
      className={cx('flex size-9 items-center justify-center rounded-lg border', on ? 'border-cyan/40 text-cyan' : 'border-line2 text-mute hover:border-line hover:text-ink')}
      aria-label={label}
      title={on && !playing ? 'Музыка начнётся после первого клика' : label}
      aria-pressed={on}
    >
      {on ? (
        <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={cx('w-[2px] bg-current', playing ? 'eq-bar' : 'h-1')} style={{ animationDelay: `${i * 0.17}s` }} />
          ))}
        </span>
      ) : (
        <VolumeX className="size-4" />
      )}
    </button>
  );
}
