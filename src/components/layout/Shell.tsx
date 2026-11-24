import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Crosshair, Menu, Plus, Search, X } from 'lucide-react';
import { NAV, MOBILE_PRIMARY } from './nav';
import { navigate, useNow, useRoute, type Route } from '../../hooks';
import { useStore, getFocusElapsed } from '../../store/useStore';
import { useUI } from '../../store/ui';
import { EASE, cx } from '../ui';
import { Scramble } from '../fx';
import { dayStats } from '../../lib/stats';
import { fmtDate, fmtDuration, fmtTime, fmtWeekday } from '../../lib/time';

export function Background() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-bg">
      <div className="drift-a absolute -top-[30%] right-[-10%] h-[80vh] w-[70vw] rounded-full bg-[radial-gradient(closest-side,rgba(76,131,245,0.13),transparent)] blur-2xl" />
      <div className="drift-b absolute -bottom-[30%] -left-[15%] h-[70vh] w-[60vw] rounded-full bg-[radial-gradient(closest-side,rgba(85,214,232,0.08),transparent)] blur-2xl" />
      <div className="bg-grid absolute inset-0" />
      <div className="absolute top-0 right-0 left-0 h-px bg-gradient-to-r from-transparent via-cyan/30 to-transparent" />
    </div>
  );
}

function Brand({ collapsed }: { collapsed?: boolean }) {
  return (
    <button onClick={() => navigate('command')} className="flex items-center gap-3 text-left" aria-label="На главную">
      <svg viewBox="0 0 40 40" className="size-9 shrink-0">
        <circle cx="20" cy="20" r="18" fill="none" stroke="#243346" strokeWidth="1.5" />
        <circle cx="20" cy="20" r="12" fill="none" stroke="#55D6E8" strokeWidth="1" strokeDasharray="2 3" opacity="0.8" />
        <path d="M20 5 L23.5 20 L20 35 L16.5 20 Z" fill="#55D6E8" />
        <path d="M20 20 L23.5 20 L20 35 L16.5 20 Z" fill="#4C83F5" />
      </svg>
      {!collapsed && (
        <div className="min-w-0">
          <div className="text-[13px] leading-4 font-extrabold tracking-[0.18em]">ADMIRAL</div>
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
                'group relative flex h-10 items-center gap-3 rounded-lg px-3 text-left transition-colors',
                isActive ? 'text-ink' : 'text-mute hover:bg-white/[0.03] hover:text-ink',
                i === 9 && 'mt-3',
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-0 rounded-lg border border-cyan/25 bg-gradient-to-r from-cyan/[0.12] to-cyan/[0.02]"
                  transition={{ type: 'spring', stiffness: 400, damping: 34 }}
                />
              )}
              {isActive && <motion.span layoutId="nav-bar" className="absolute top-2 bottom-2 -left-3 w-[2px] rounded-full bg-cyan" />}
              <Icon className={cx('relative size-[18px] shrink-0', isActive && 'text-cyan')} strokeWidth={1.75} />
              <Scramble text={item.label} hover className="relative hidden min-w-0 flex-1 truncate text-[11px] font-bold tracking-[0.12em] xl:block" />
              <span className="num relative hidden text-[10px] text-dim xl:block">{String(i + 1).padStart(2, '0')}</span>
            </button>
          );
        })}
      </nav>
      <div className="p-3">
        <button
          onClick={() => openFocus()}
          className={cx(
            'flex h-11 w-full items-center justify-center gap-2 rounded-lg border text-[11px] font-bold tracking-[0.14em] transition-colors xl:justify-start xl:px-3',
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
                <span className="text-[10px] font-semibold">{item.route === 'command' ? 'Центр' : item.ru}</span>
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
            <motion.div className="absolute inset-0 bg-[#02050a]/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)} />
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
          <span className="truncate text-[11px] font-extrabold tracking-[0.2em] text-ink sm:text-xs">{projectName}</span>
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
          <button onClick={() => setSearchOpen(true)} className="flex size-9 items-center justify-center rounded-lg border border-line2 text-mute hover:border-line hover:text-ink" aria-label="Поиск" title="Поиск (Ctrl+K)">
            <Search className="size-4" />
          </button>
          <button onClick={() => openEditor()} className="flex h-9 items-center gap-2 rounded-lg border border-cyan bg-cyan px-3 text-[#04121a] hover:bg-[#6fe0ef]" title="Добавить задачу (N)">
            <Plus className="size-4" strokeWidth={2.5} />
            <span className="hidden text-xs font-bold tracking-[0.08em] sm:block">ЗАДАЧА</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export function PageTransition({ children, routeKey }: { children: ReactNode; routeKey: string }) {
  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 80, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.01 } }}
      transition={{ duration: 1.1, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}
