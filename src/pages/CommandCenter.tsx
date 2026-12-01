import { useMemo } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, CalendarClock, ClipboardPaste, Crosshair, Flag, Plus, ShieldCheck } from 'lucide-react';
import { useStore, getFocusElapsed } from '../store/useStore';
import { useUI } from '../store/ui';
import { navigate, useMinute, useNow } from '../hooks';
import { AnimatedNumber, Button, EASE, EmptyState, NoData, Panel, PanelHeader, ProgressBar, ProgressRing, Tag, cx } from '../components/ui';
import { TaskRow } from '../components/tasks/TaskRow';
import { ProgressStrip } from '../components/progress/ProgressStrip';
import { SceneHost } from '../three/SceneHost';
import { Marquee, Scramble, SectionHead, SplitText, Typewriter } from '../components/fx';
import { useReducedMotion } from '../hooks';
import type { SceneState } from '../three/CommandScene';
import { computeGoalProgress, currentPhase, dayStats, daysLeft, isOpen, isOverdue, rangeStats, sortTasks, upcomingEvents } from '../lib/stats';
import { addDaysKey, diffDays, fmtDate, fmtDuration, fmtIso, fmtMinutes, fmtShort, fmtWeekday, plural, weekEndKey, weekStartKey } from '../lib/time';
import { EVENT_META } from '../lib/meta';
import type { ActivityType } from '../lib/types';

const ACTIVITY_COLOR: Partial<Record<ActivityType, string>> = {
  TASK_COMPLETED: 'var(--color-ok)',
  TASK_POSTPONED: 'var(--color-warn)',
  TASK_DELETED: 'var(--color-err)',
  IMPORT: 'var(--color-cyan)',
  GOAL_CREATED: 'var(--color-blue)',
  GOAL_UPDATED: 'var(--color-blue)',
  FOCUS_COMPLETED: 'var(--color-cyan)',
};

export default function CommandCenter() {
  const now = useMinute();
  const tasks = useStore((s) => s.tasks);
  const goals = useStore((s) => s.goals);
  const events = useStore((s) => s.events);
  const sessions = useStore((s) => s.focusSessions);
  const activity = useStore((s) => s.activity);
  const settings = useStore((s) => s.settings);
  const dayMeta = useStore((s) => s.dayMeta[now.date]);
  const openEditor = useUI((s) => s.openEditor);
  const openFocus = useUI((s) => s.openFocus);
  const openEventEditor = useUI((s) => s.openEventEditor);

  const today = now.date;
  const st = dayStats(tasks, today);
  const required = useMemo(() => tasks.filter((t) => t.date === today && t.kind === 'REQUIRED').sort(sortTasks), [tasks, today]);
  const overdue = useMemo(() => tasks.filter((t) => isOverdue(t, now)), [tasks, now]);
  const ws = weekStartKey(today, settings.weekStartsOn);
  const we = weekEndKey(today, settings.weekStartsOn);
  const week = useMemo(() => rangeStats(tasks, sessions, ws, we), [tasks, sessions, ws, we]);
  const focusToday = Math.round(sessions.filter((s) => s.date === today).reduce((a, s) => a + s.workSeconds, 0) / 60);
  const manualToday = tasks.filter((t) => t.date === today).reduce((a, t) => a + (t.actualMinutes ?? 0), 0);
  const spentToday = Math.max(focusToday, manualToday);

  const progress = useMemo(() => computeGoalProgress(goals, tasks), [goals, tasks]);
  const operation = goals.find((g) => g.level === 'OPERATION');
  const phase = currentPhase(goals, today);
  const opProgress = operation ? progress.get(operation.id)?.value ?? null : null;
  const phaseProgress = phase ? progress.get(phase.id)?.value ?? null : null;
  const opStart = settings.operationStart;
  const opEnd = settings.operationEnd;
  const totalDays = Math.max(1, diffDays(opEnd, opStart));
  const elapsedDays = Math.min(totalDays, Math.max(0, diffDays(today, opStart)));
  const left = daysLeft(today, opEnd);

  const sceneState: SceneState = overdue.length
    ? 'WARNING'
    : st.requiredTotal === 0
      ? 'NEUTRAL'
      : st.requiredDone === st.requiredTotal
        ? 'COMPLETE'
        : 'ACTIVE';
  const dayPct = st.requiredTotal ? st.requiredDone / st.requiredTotal : 0;

  const stateLabel: Record<SceneState, { code: string; text: string; color: string }> = {
    ACTIVE: { code: 'ACTIVE MODE', text: `${st.remaining} ${plural(st.remaining, ['обязательная задача', 'обязательные задачи', 'обязательных задач'])} в работе`, color: 'var(--color-cyan)' },
    COMPLETE: { code: 'DAY SECURED', text: 'Все обязательные задачи дня выполнены', color: 'var(--color-ok)' },
    NEUTRAL: { code: 'STANDBY', text: 'Нет обязательных задач на сегодня', color: 'var(--color-mute)' },
    WARNING: { code: 'ATTENTION', text: `${overdue.length} ${plural(overdue.length, ['просроченная задача', 'просроченные задачи', 'просроченных задач'])}`, color: 'var(--color-warn)' },
  };
  const sl = stateLabel[sceneState];

  // Ближайшие дедлайны: события, дедлайны задач, этапы целей, дедлайны проектов
  const projects = useStore((s) => s.projects);
  const upcoming = useMemo(() => {
    const until = addDaysKey(today, 14);
    const list: { id: string; date: string; title: string; kind: string; color: string; onClick: () => void }[] = [];
    for (const e of upcomingEvents(events, today, 14))
      list.push({ id: e.id, date: e.date + (e.time ? 'T' + e.time : ''), title: e.title, kind: EVENT_META[e.type].label, color: EVENT_META[e.type].color, onClick: () => openEventEditor({ event: e }) });
    for (const t of tasks)
      if (t.deadline && isOpen(t) && t.deadline.slice(0, 10) >= today && t.deadline.slice(0, 10) <= until)
        list.push({ id: t.id, date: t.deadline, title: t.title, kind: 'ДЕДЛАЙН', color: 'var(--color-err)', onClick: () => useUI.getState().openTask(t.id) });
    for (const g of goals)
      if ((g.level === 'MILESTONE' || g.level === 'GOAL') && !g.done && g.status === 'ACTIVE' && g.deadline && g.deadline >= today && g.deadline <= until)
        list.push({ id: g.id, date: g.deadline, title: g.title, kind: 'КОНТР. ТОЧКА', color: 'var(--color-blue)', onClick: () => navigate('goals', { focus: g.id }) });
    for (const p of projects)
      if (p.deadline && p.status !== 'COMPLETED' && p.status !== 'ARCHIVED' && p.deadline >= today && p.deadline <= until)
        list.push({ id: p.id, date: p.deadline, title: p.name, kind: 'ПРОЕКТ', color: 'var(--color-ok)', onClick: () => navigate('projects', { open: p.id }) });
    return list.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 7);
  }, [events, tasks, goals, projects, today, openEventEditor]);

  return (
    <div>
      <Hero
        sceneState={sceneState}
        dayPct={dayPct}
        left={left}
        opEnd={opEnd}
        today={today}
        projectName={settings.projectName}
        phaseTitle={phase?.title}
        phaseId={phase?.id}
        phaseProgress={phaseProgress}
        opProgress={opProgress}
        done={st.requiredDone}
        total={st.requiredTotal}
        stateLabel={sl}
        elapsedPct={elapsedDays / totalDays}
        dayNo={elapsedDays + 1}
        location={settings.timezone === 'Asia/Aqtobe' ? 'Актобе, Казахстан' : settings.timezone}
      />
      <div className="-mx-4 sm:-mx-6 lg:-mx-8">
        <Marquee items={['Discipline', 'Execution', 'Progress', 'No excuses', 'Clear objectives', 'Measurable progress']} />
      </div>

      <div className="mt-8 sm:mt-10">
        <ProgressStrip />
      </div>

      <section className="mt-16 sm:mt-24">
        <SectionHead
          index="01"
          kicker="DAILY ORDERS"
          title="Приказы на сегодня"
          right={
            <Button size="sm" variant="ghost" icon={<ArrowRight className="size-3.5" />} onClick={() => navigate('today')}>
              TODAY
            </Button>
          }
        />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
      {/* B. Daily orders */}
      <Panel className="flex flex-col lg:col-span-7" delay={0.05}>
        <PanelHeader
          code="B"
          title="Daily Orders"
          right={
            <span className="num text-xs text-mute">
              {st.requiredDone}/{st.requiredTotal}
            </span>
          }
        />
        <div className="px-4 sm:px-5">
          <ProgressBar value={st.requiredTotal ? dayPct * 100 : 0} color={dayPct === 1 ? 'var(--color-ok)' : 'var(--color-cyan)'} />
        </div>
        {overdue.length > 0 && (
          <button onClick={() => navigate('tasks', { filter: 'overdue' })} className="mx-4 mt-3 flex items-center justify-between rounded-lg border border-warn/30 bg-warn/[0.05] px-3 py-2 text-left sm:mx-5">
            <span className="text-xs text-warn">
              Просрочено: <span className="num">{overdue.length}</span> — перенесите или завершите
            </span>
            <ArrowRight className="size-3.5 text-warn" />
          </button>
        )}
        <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
          <AnimatePresence initial={false}>
            {required.map((t, i) => (
              <TaskRow key={t.id} task={t} index={i} compact />
            ))}
          </AnimatePresence>
          {required.length === 0 && (
            <EmptyState
              code="NO MANDATORY TASKS"
              title="Нет обязательных задач на сегодня"
              body={dayMeta?.explicitNoRequired ? 'План на сегодня явно не содержит обязательных задач.' : 'Обязательные задачи появятся после импорта нового плана или ручного добавления.'}
              icon={<ShieldCheck className="size-6" />}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="sm" icon={<ClipboardPaste className="size-3.5" />} onClick={() => navigate('import')}>
                    Импорт плана
                  </Button>
                  <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => openEditor({ defaults: { date: today, kind: 'REQUIRED' } })}>
                    Добавить
                  </Button>
                </div>
              }
            />
          )}
        </div>
        <div className="border-t border-line2 px-4 py-3 sm:px-5">
          <button onClick={() => navigate('today')} className="flex w-full items-center justify-between text-xs font-semibold tracking-[0.1em] text-mute uppercase hover:text-ink">
            Открыть TODAY
            <ArrowRight className="size-4" />
          </button>
        </div>
      </Panel>

      <div className="flex flex-col gap-4 lg:col-span-5 lg:gap-5">
      {/* C. Progress overview */}
      <Panel delay={0.1}>
        <PanelHeader code="C" title="Progress Overview" />
        <div className="flex items-center gap-5 px-4 pb-5 sm:px-5">
          <ProgressRing value={st.requiredTotal ? dayPct * 100 : null} size={124} color={dayPct === 1 ? 'var(--color-ok)' : 'var(--color-cyan)'}>
            {st.requiredTotal ? (
              <>
                <AnimatedNumber value={Math.round(dayPct * 100)} suffix="%" className="text-2xl" />
                <span className="label text-[9px]">день</span>
              </>
            ) : (
              <span className="label text-[9px]">нет плана</span>
            )}
          </ProgressRing>
          <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-3">
            <MiniStat label="Выполнено" value={<AnimatedNumber value={st.requiredDone} />} />
            <MiniStat label="Осталось" value={<AnimatedNumber value={st.remaining} />} />
            <MiniStat label="Время сегодня" value={<span className="num">{spentToday ? fmtMinutes(spentToday) : '—'}</span>} />
            <MiniStat label="За неделю" value={<AnimatedNumber value={week.completed} />} />
          </dl>
        </div>
        <div className="border-t border-line2 px-4 py-3 sm:px-5">
          <div className="mb-1.5 flex justify-between">
            <span className="label">Недельный план</span>
            <span className="num text-xs text-mute">{week.planned ? `${week.completed}/${week.planned} · ${Math.round((week.completed / week.planned) * 100)}%` : 'нет плана'}</span>
          </div>
          <ProgressBar value={week.planned ? (week.completed / week.planned) * 100 : null} color="var(--color-blue)" />
        </div>
      </Panel>

      {/* D. Focus status */}
      <FocusStatus onOpen={() => openFocus()} />
      </div>
        </div>
      </section>

      <section className="mt-16 sm:mt-24">
        <SectionHead index="02" kicker="RADAR" title="Сроки и активность" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">

      {/* E. Upcoming deadlines */}
      <Panel className="lg:col-span-6" delay={0.15}>
        <PanelHeader
          code="E"
          title="Upcoming Deadlines"
          right={
            <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => openEventEditor({ date: today })}>
              Событие
            </Button>
          }
        />
        <div className="px-4 pb-4 sm:px-5">
          {upcoming.length ? (
            <ul className="flex flex-col">
              {upcoming.map((u, i) => {
                const d = u.date.slice(0, 10);
                const inDays = diffDays(d, today);
                return (
                  <motion.li key={u.kind + u.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04, ease: EASE }}>
                    <button onClick={u.onClick} className="flex w-full items-center gap-3 border-b border-line2 py-2.5 text-left last:border-0 hover:bg-white/[0.02]">
                      <div className="num w-12 shrink-0 text-center">
                        <div className="text-lg leading-5">{d.slice(8, 10)}</div>
                        <div className="text-[10px] text-mute uppercase">{fmtDate(d, 'MMM').replace('.', '')}</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{u.title}</div>
                        <Tag color={u.color} className="mt-1">
                          {u.kind}
                        </Tag>
                      </div>
                      <span className={cx('num shrink-0 text-xs', inDays <= 1 ? 'text-warn' : 'text-mute')}>
                        {inDays === 0 ? 'сегодня' : inDays === 1 ? 'завтра' : `через ${inDays} дн.`}
                      </span>
                    </button>
                  </motion.li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="Ближайших событий нет" body="СОР, контрольные, экзамены и дедлайны на 14 дней вперёд появятся здесь." icon={<CalendarClock className="size-6" />} />
          )}
        </div>
      </Panel>

      {/* F. Recent activity */}
      <Panel className="lg:col-span-6" delay={0.2}>
        <PanelHeader code="F" title="Recent Activity" />
        <div className="px-4 pb-4 sm:px-5">
          {activity.length ? (
            <ol className="relative ml-1 border-l border-line2">
              {activity.slice(0, 8).map((a, i) => (
                <motion.li key={a.id} className="relative py-2 pl-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}>
                  <span className="absolute top-[14px] -left-[4px] size-[7px] rounded-full border bg-bg" style={{ borderColor: ACTIVITY_COLOR[a.type] ?? 'var(--color-mute)' }} />
                  <div className="text-sm leading-5 break-words">{a.message}</div>
                  <div className="num text-[11px] text-dim">{fmtIso(a.at)}</div>
                </motion.li>
              ))}
            </ol>
          ) : (
            <NoData label="Действий пока нет" />
          )}
        </div>
      </Panel>

        </div>
      </section>

      <section className="mt-16 mb-8 sm:mt-24">
        <SectionHead
          index="03"
          kicker="OPERATION PHASES"
          title="Траектория операции"
          right={
            <Button size="sm" variant="ghost" icon={<Flag className="size-3.5" />} onClick={() => navigate('goals')}>
              Цели
            </Button>
          }
        />
        <Panel delay={0.1}>
          <div className="pt-5">
            <PhaseTimeline today={today} progress={progress} />
          </div>
        </Panel>
      </section>
    </div>
  );
}

interface HeroProps {
  sceneState: SceneState;
  dayPct: number;
  left: number;
  opEnd: string;
  today: string;
  projectName: string;
  phaseTitle?: string;
  phaseId?: string;
  phaseProgress: number | null;
  opProgress: number | null;
  done: number;
  total: number;
  stateLabel: { code: string; text: string; color: string };
  elapsedPct: number;
  dayNo: number;
  location: string;
}

function Hero(p: HeroProps) {
  const reduced = useReducedMotion();
  const { scrollY } = useScroll();
  const textY = useTransform(scrollY, [0, 700], [0, reduced ? 0 : -140]);
  const textOpacity = useTransform(scrollY, [0, 520], [1, reduced ? 1 : 0]);
  const sceneY = useTransform(scrollY, [0, 900], [0, reduced ? 0 : 260]);
  const sceneScale = useTransform(scrollY, [0, 900], [1, reduced ? 1 : 1.18]);
  const words = p.projectName.trim().split(/\s+/);
  const phaseShort = p.phaseTitle?.match(/PHASE [IVX]+/)?.[0] ?? p.phaseTitle ?? '—';
  const phaseName = p.phaseTitle?.replace(/^PHASE [IVX]+ — /, '') ?? '';
  const stats: { label: string; value: React.ReactNode; sub: string; onClick?: () => void }[] = [
    { label: 'До конца операции', value: <AnimatedNumber value={p.left} />, sub: `${plural(p.left, ['день', 'дня', 'дней'])} · до ${fmtDate(p.opEnd, 'd MMM yyyy')}` },
    { label: 'Приказы дня', value: <span className="num">{p.total ? `${p.done}/${p.total}` : '—'}</span>, sub: p.stateLabel.text, onClick: () => navigate('today') },
    {
      label: 'Текущая фаза',
      value: <span>{phaseShort}</span>,
      sub: `${phaseName}${p.phaseProgress == null ? '' : ` · ${Math.round(p.phaseProgress)}%`}`,
      onClick: () => navigate('goals', p.phaseId ? { focus: p.phaseId } : undefined),
    },
    { label: 'Прогресс целей', value: p.opProgress == null ? <span className="text-mute">—</span> : <AnimatedNumber value={p.opProgress} suffix="%" />, sub: p.opProgress == null ? 'нет измеримых данных' : 'по измеримым данным', onClick: () => navigate('goals') },
  ];

  return (
    <section className="relative -mx-4 -mt-6 h-[calc(100svh-64px)] min-h-[620px] max-h-[1040px] overflow-hidden sm:-mx-6 lg:-mx-8">
      <motion.div className="absolute inset-0" style={{ y: sceneY, scale: sceneScale }} data-cursor="drag">
        <SceneHost state={p.sceneState} progress={p.dayPct} variant="hero" />
      </motion.div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,var(--color-bg)_0%,rgb(8_10_7/0.78)_28%,transparent_60%)] max-lg:bg-[linear-gradient(180deg,transparent_0%,rgb(8_10_7/0.55)_45%,rgb(8_10_7/0.9)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-bg to-transparent" />

      <motion.div style={{ y: textY, opacity: textOpacity }} className="pointer-events-none relative z-10 flex h-full flex-col justify-between px-5 pt-6 pb-6 sm:px-10 sm:pt-10 sm:pb-8 lg:px-14">
        <div className="flex items-start justify-between gap-4">
          <div className="label flex items-center gap-3 text-cyan/80">
            <motion.span className="h-px w-10 bg-cyan/60" style={{ transformOrigin: 'left' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.2, ease: EASE, delay: 0.3 }} />
            <Scramble text="MISSION OVERVIEW" delay={0.3} />
          </div>
          <motion.div
            key={p.sceneState}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE, delay: 0.6 }}
            className="pointer-events-auto flex items-center gap-2.5 rounded-full border px-3 py-1.5 backdrop-blur"
            style={{ borderColor: `color-mix(in srgb, ${p.stateLabel.color} 40%, transparent)`, background: 'rgb(8 10 7 / 0.6)' }}
          >
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full opacity-50" style={{ background: p.stateLabel.color }} />
              <span className="relative inline-flex size-2 rounded-full" style={{ background: p.stateLabel.color }} />
            </span>
            <span className="font-mono text-[10px] tracking-[0.18em]" style={{ color: p.stateLabel.color }}>
              {p.stateLabel.code}
            </span>
          </motion.div>
        </div>

        <div className="max-w-[920px]">
          <div className="mb-5 flex flex-col gap-1 font-mono text-[12px] tracking-[0.18em] uppercase sm:text-[13px]">
            <Typewriter text={`ДЕНЬ ${String(p.dayNo).padStart(3, '0')} — ${fmtWeekday(p.today)}, ${fmtDate(p.today, 'd MMMM yyyy')}`} delay={0.4} speed={24} className="text-cyan" />
            <Typewriter text={p.location} delay={1.4} speed={28} className="text-ink/80" caret />
          </div>
          <h1 className="text-[clamp(56px,11.5vw,190px)] leading-[0.86] font-semibold tracking-[0.01em] uppercase" aria-label={p.projectName}>
            {words.map((w, i) => (
              <SplitText key={i} text={w} className={cx('block', i === words.length - 1 && /\d/.test(w) && 'text-outline')} delay={0.25 + i * 0.12} stagger={0.035} duration={1.1} />
            ))}
          </h1>
          <div className="mt-5 flex items-center gap-4">
            <span className="h-px w-12 bg-line" />
            <Scramble text="DISCIPLINE. EXECUTION. PROGRESS." delay={0.9} className="font-mono text-[11px] tracking-[0.24em] text-ink/80 sm:text-xs" />
          </div>
        </div>

        <div>
          <div className="mb-3 h-px w-full overflow-hidden bg-line2">
            <motion.div className="h-full bg-cyan/70" initial={{ width: 0 }} animate={{ width: `${p.elapsedPct * 100}%` }} transition={{ duration: 2, ease: EASE, delay: 1 }} />
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
            {stats.map((x, i) => (
              <motion.button
                key={x.label}
                type="button"
                onClick={x.onClick}
                disabled={!x.onClick}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, ease: EASE, delay: 0.9 + i * 0.08 }}
                className={cx('group pointer-events-auto min-w-0 text-left', !x.onClick && 'cursor-default')}
              >
                <div className="label text-[10px]">{x.label}</div>
                <div className="font-display mt-1 text-[36px] leading-none font-normal tracking-[0.02em] sm:text-[52px]">{x.value}</div>
                <div className="mt-1.5 truncate text-xs text-mute transition-colors group-hover:text-ink">{x.sub}</div>
              </motion.button>
            ))}
          </div>
        </div>
      </motion.div>

      <div className="pointer-events-none absolute right-6 bottom-8 z-10 hidden flex-col items-center gap-3 lg:flex">
        <span className="label text-[9px] [writing-mode:vertical-rl]">SCROLL</span>
        <span className="relative h-14 w-px overflow-hidden bg-line2">
          <span className="scroll-cue absolute inset-0 bg-cyan" />
        </span>
      </div>
    </section>
  );
}

function MiniStat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="label truncate text-[10px]">{label}</dt>
      <dd className="text-xl leading-7">{value}</dd>
    </div>
  );
}

function FocusStatus({ onOpen }: { onOpen: () => void }) {
  const f = useStore((s) => s.activeFocus);
  const task = useStore((s) => (f?.taskId ? s.tasks.find((t) => t.id === f.taskId) : undefined));
  const now = useNow();
  const sessions = useStore((s) => s.focusSessions);
  const today = now.date;
  const todaySessions = sessions.filter((s) => s.date === today);
  const elapsed = f ? getFocusElapsed(f, now.epoch) : 0;
  return (
    <Panel className="lg:col-span-4" delay={0.12}>
      <PanelHeader code="D" title="Focus Status" />
      <div className="px-4 pb-5 sm:px-5">
        {f ? (
          <button onClick={onOpen} className="w-full rounded-lg border border-cyan/30 bg-cyan/[0.05] p-4 text-left">
            <div className="flex items-center gap-2">
              <span className={cx('size-2 rounded-full bg-cyan', f.runningSince && 'animate-pulse')} />
              <span className="label text-cyan">{f.runningSince ? (f.phase === 'WORK' ? 'В РАБОТЕ' : 'ПЕРЕРЫВ') : 'ПАУЗА'}</span>
            </div>
            <div className="mt-2 truncate text-sm font-semibold">{task?.title ?? f.taskTitle ?? 'Свободная работа'}</div>
            <div className="num mt-1 text-3xl">{fmtDuration(f.workMinutes && f.phase === 'WORK' ? Math.max(0, f.workMinutes * 60 - elapsed) : elapsed)}</div>
          </button>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="text-sm text-mute">Активной сессии нет.</div>
            <div className="num text-xs text-dim">
              Сегодня: {todaySessions.length} {plural(todaySessions.length, ['сессия', 'сессии', 'сессий'])} ·{' '}
              {fmtMinutes(Math.round(todaySessions.reduce((a, s) => a + s.workSeconds, 0) / 60))}
            </div>
            <Button variant="primary" icon={<Crosshair className="size-4" />} onClick={onOpen}>
              Начать фокус-сессию
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}

function PhaseTimeline({ today, progress }: { today: string; progress: Map<string, { value: number | null }> }) {
  const goals = useStore((s) => s.goals);
  const phases = goals.filter((g) => g.level === 'PHASE').sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));
  if (!phases.length) return <div className="px-5 pb-5"><NoData label="Фазы не заданы" /></div>;
  return (
    <div className="overflow-x-auto px-4 pb-5 sm:px-5">
      <div className="grid min-w-[720px] gap-2" style={{ gridTemplateColumns: `repeat(${phases.length}, minmax(0, 1fr))` }}>
        {phases.map((p, i) => {
          const current = (p.startDate ?? '') <= today && today <= (p.deadline ?? '');
          const past = (p.deadline ?? '') < today;
          const v = progress.get(p.id)?.value ?? null;
          const tasksDone = goals.filter((g) => g.parentId === p.id && (g.status === 'COMPLETED' || g.done)).length;
          const total = goals.filter((g) => g.parentId === p.id).length;
          return (
            <motion.button
              key={p.id}
              onClick={() => navigate('goals', { focus: p.id })}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 + i * 0.05, ease: EASE }}
              className={cx('rounded-lg border p-3 text-left transition-colors', current ? 'border-cyan/40 bg-cyan/[0.06]' : 'border-line2 hover:border-line', past && 'opacity-70')}
            >
              <div className="flex items-center justify-between">
                <span className={cx('label text-[10px]', current && 'text-cyan')}>{current ? 'CURRENT' : past ? 'PAST' : 'NEXT'}</span>
                <span className="num text-[10px] text-dim">{String(i + 1).padStart(2, '0')}</span>
              </div>
              <div className="mt-1 truncate text-xs font-bold tracking-wide">{p.title.replace(/^PHASE [IVX]+ — /, '')}</div>
              <div className="num mt-0.5 text-[10px] text-mute">
                {fmtShort(p.startDate!)} — {fmtShort(p.deadline!)}
              </div>
              <ProgressBar value={v} className="mt-2" color={current ? 'var(--color-cyan)' : 'var(--color-blue)'} height={3} />
              <div className="num mt-1 text-[10px] text-mute">
                {v == null ? 'нет данных' : `${Math.round(v)}%`} · {tasksDone}/{total} целей
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

