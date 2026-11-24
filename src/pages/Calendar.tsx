import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarPlus, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useUI } from '../store/ui';
import { useMinute, useRoute } from '../hooks';
import { Button, EASE, IconButton, PageHeader, Panel, PanelHeader, Segmented, Tag, cx } from '../components/ui';
import { TaskRow } from '../components/tasks/TaskRow';
import { CATEGORY_META, EVENT_META, WEEKDAYS_SHORT } from '../lib/meta';
import type { CalendarEvent, Task } from '../lib/types';
import { sortTasks, isOverdue } from '../lib/stats';
import { addDaysKey, addMonthsKey, fmtDate, fmtShort, fmtWeekday, monthEndKey, monthStartKey, rangeKeys, weekEndKey, weekStartKey } from '../lib/time';

type Mode = 'DAY' | 'WEEK' | 'MONTH';

export default function CalendarPage() {
  const now = useMinute();
  const { query } = useRoute();
  const tasks = useStore((s) => s.tasks);
  const events = useStore((s) => s.events);
  const goals = useStore((s) => s.goals);
  const projects = useStore((s) => s.projects);
  const weekStartsOn = useStore((s) => s.settings.weekStartsOn);
  const moveTaskDate = useStore((s) => s.moveTaskDate);
  const updateEvent = useStore((s) => s.updateEvent);
  const openEditor = useUI((s) => s.openEditor);
  const openEventEditor = useUI((s) => s.openEventEditor);

  const [mode, setMode] = useState<Mode>('MONTH');
  const [selected, setSelected] = useState(query.get('date') ?? now.date);
  const [dir, setDir] = useState(0);
  useEffect(() => {
    const d = query.get('date');
    if (d) setSelected(d);
  }, [query]);

  const tasksByDate = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of tasks) {
      if (t.kind === 'LONG_TERM' && !t.deadline) continue;
      const d = t.kind === 'LONG_TERM' ? t.deadline!.slice(0, 10) : t.date;
      const l = m.get(d) ?? [];
      l.push(t);
      m.set(d, l);
    }
    return m;
  }, [tasks]);

  const eventsByDate = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    for (const e of events) {
      const l = m.get(e.date) ?? [];
      l.push(e);
      m.set(e.date, l);
    }
    return m;
  }, [events]);

  // Контрольные точки целей и дедлайны проектов
  const markers = useMemo(() => {
    const m = new Map<string, { id: string; title: string; kind: 'GOAL' | 'PROJECT' }[]>();
    const add = (d: string, v: { id: string; title: string; kind: 'GOAL' | 'PROJECT' }) => {
      const l = m.get(d) ?? [];
      l.push(v);
      m.set(d, l);
    };
    for (const g of goals) if ((g.level === 'MILESTONE' || g.level === 'PHASE') && g.deadline && !g.done) add(g.deadline, { id: g.id, title: g.title, kind: 'GOAL' });
    for (const p of projects) if (p.deadline && p.status !== 'ARCHIVED') add(p.deadline, { id: p.id, title: `Проект: ${p.name}`, kind: 'PROJECT' });
    return m;
  }, [goals, projects]);

  const shift = (n: number) => {
    setDir(n);
    if (mode === 'MONTH') setSelected(addMonthsKey(selected, n));
    else if (mode === 'WEEK') setSelected(addDaysKey(selected, 7 * n));
    else setSelected(addDaysKey(selected, n));
  };

  const onDropDate = (date: string, e: React.DragEvent) => {
    e.preventDefault();
    const tid = e.dataTransfer.getData('text/task-id');
    const eid = e.dataTransfer.getData('text/event-id');
    if (tid) moveTaskDate(tid, date);
    if (eid) updateEvent(eid, { date });
  };

  const title =
    mode === 'MONTH'
      ? fmtDate(selected, 'LLLL yyyy')
      : mode === 'WEEK'
        ? `${fmtShort(weekStartKey(selected, weekStartsOn))} — ${fmtShort(weekEndKey(selected, weekStartsOn))}`
        : `${fmtWeekday(selected)}, ${fmtDate(selected, 'd MMMM')}`;

  const dayTasks = (tasksByDate.get(selected) ?? []).slice().sort(sortTasks);
  const dayEvents = (eventsByDate.get(selected) ?? []).slice().sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const dayMarkers = markers.get(selected) ?? [];

  return (
    <div>
      <PageHeader
        code="04 · CALENDAR"
        title="Calendar"
        right={
          <>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: 'DAY', label: 'День' },
                { value: 'WEEK', label: 'Неделя' },
                { value: 'MONTH', label: 'Месяц' },
              ]}
            />
            <Button icon={<CalendarPlus className="size-4" />} onClick={() => openEventEditor({ date: selected })}>
              Событие
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5">
        <Panel className="overflow-hidden xl:col-span-8">
          <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3 sm:px-5">
            <div className="flex items-center gap-1">
              <IconButton label="Назад" onClick={() => shift(-1)}>
                <ChevronLeft className="size-4" />
              </IconButton>
              <IconButton label="Вперёд" onClick={() => shift(1)}>
                <ChevronRight className="size-4" />
              </IconButton>
              <h2 className="ml-2 text-base font-bold capitalize">{title}</h2>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setSelected(now.date)}>
              Сегодня
            </Button>
          </div>
          <div className="relative overflow-hidden px-2 pb-3 sm:px-4">
            <AnimatePresence mode="popLayout" initial={false} custom={dir}>
              <motion.div
                key={mode + (mode === 'MONTH' ? selected.slice(0, 7) : mode === 'WEEK' ? weekStartKey(selected, weekStartsOn) : selected)}
                custom={dir}
                initial={{ opacity: 0, x: dir * 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -40 }}
                transition={{ duration: 0.35, ease: EASE }}
              >
                {mode === 'MONTH' && (
                  <MonthGrid
                    anchor={selected}
                    today={now.date}
                    weekStartsOn={weekStartsOn}
                    selected={selected}
                    onSelect={setSelected}
                    tasksByDate={tasksByDate}
                    eventsByDate={eventsByDate}
                    markers={markers}
                    onDrop={onDropDate}
                  />
                )}
                {mode === 'WEEK' && (
                  <WeekGrid
                    anchor={selected}
                    today={now.date}
                    weekStartsOn={weekStartsOn}
                    selected={selected}
                    onSelect={setSelected}
                    tasksByDate={tasksByDate}
                    eventsByDate={eventsByDate}
                    onDrop={onDropDate}
                  />
                )}
                {mode === 'DAY' && <DayTimeline tasks={dayTasks} events={dayEvents} />}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line2 px-4 py-3 sm:px-5">
            {[
              ['Обязательная', 'var(--color-cyan)'],
              ['Дополнительная', 'var(--color-mute)'],
              ['СОР / контрольная', 'var(--color-warn)'],
              ['Экзамен / дедлайн', 'var(--color-err)'],
              ['Контрольная точка', 'var(--color-blue)'],
              ['Проект', 'var(--color-ok)'],
            ].map(([l, c]) => (
              <span key={l} className="flex items-center gap-1.5 text-[11px] text-mute">
                <span className="size-1.5 rounded-full" style={{ background: c }} />
                {l}
              </span>
            ))}
          </div>
        </Panel>

        {/* Day plan */}
        <Panel className="xl:col-span-4" delay={0.05}>
          <PanelHeader
            code="DAY PLAN"
            title={`${fmtWeekday(selected)}, ${fmtDate(selected, 'd MMM')}`}
            right={
              <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => openEditor({ defaults: { date: selected, kind: 'REQUIRED' } })}>
                Задача
              </Button>
            }
          />
          <AnimatePresence mode="wait">
            <motion.div key={selected} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: EASE }} className="flex flex-col gap-4 px-4 pb-5 sm:px-5">
              {(dayEvents.length > 0 || dayMarkers.length > 0) && (
                <div className="flex flex-col gap-2">
                  {dayEvents.map((e) => (
                    <button key={e.id} onClick={() => openEventEditor({ event: e })} className={cx('flex items-center gap-3 rounded-lg border border-line2 px-3 py-2 text-left hover:border-line', e.done && 'opacity-60')}>
                      <span className="h-7 w-[2px] rounded-full" style={{ background: EVENT_META[e.type].color }} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{e.title}</span>
                      <Tag color={EVENT_META[e.type].color}>{EVENT_META[e.type].label}</Tag>
                      {e.time && <span className="num text-xs text-mute">{e.time}</span>}
                    </button>
                  ))}
                  {dayMarkers.map((m) => (
                    <div key={m.id} className="flex items-center gap-3 rounded-lg border border-line2 px-3 py-2">
                      <span className="h-7 w-[2px] rounded-full" style={{ background: m.kind === 'GOAL' ? 'var(--color-blue)' : 'var(--color-ok)' }} />
                      <span className="min-w-0 flex-1 truncate text-sm">{m.title}</span>
                      <Tag color={m.kind === 'GOAL' ? 'var(--color-blue)' : 'var(--color-ok)'}>{m.kind === 'GOAL' ? 'КОНТР. ТОЧКА' : 'ПРОЕКТ'}</Tag>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-col gap-2">
                <div className="label text-[10px] text-cyan/70">Обязательные</div>
                <AnimatePresence initial={false}>
                  {dayTasks.filter((t) => t.kind === 'REQUIRED').map((t, i) => (
                    <TaskRow key={t.id} task={t} index={i} compact draggable />
                  ))}
                </AnimatePresence>
                {!dayTasks.some((t) => t.kind === 'REQUIRED') && <p className="text-sm text-dim">Нет обязательных задач.</p>}
              </div>
              <div className="flex flex-col gap-2">
                <div className="label text-[10px]">Дополнительные и долгосрочные</div>
                <AnimatePresence initial={false}>
                  {dayTasks.filter((t) => t.kind !== 'REQUIRED').map((t, i) => (
                    <TaskRow key={t.id} task={t} index={i} compact draggable />
                  ))}
                </AnimatePresence>
                {!dayTasks.some((t) => t.kind !== 'REQUIRED') && <p className="text-sm text-dim">Нет.</p>}
              </div>
              <p className="text-xs text-dim">Перетащите задачу на другую дату в календаре. История переноса сохраняется.</p>
            </motion.div>
          </AnimatePresence>
        </Panel>
      </div>
    </div>
  );
}

interface GridProps {
  anchor: string;
  today: string;
  weekStartsOn: 0 | 1;
  selected: string;
  onSelect: (d: string) => void;
  tasksByDate: Map<string, Task[]>;
  eventsByDate: Map<string, CalendarEvent[]>;
  onDrop: (d: string, e: React.DragEvent) => void;
}

function DropCell({ date, onDrop, className, children, onClick }: { date: string; onDrop: GridProps['onDrop']; className?: string; children: React.ReactNode; onClick?: () => void }) {
  const [over, setOver] = useState(false);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => e.key === 'Enter' && onClick?.()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        onDrop(date, e);
      }}
      className={cx(className, over && 'ring-1 ring-cyan/60 ring-inset bg-cyan/[0.06]')}
    >
      {children}
    </div>
  );
}

function MonthGrid({ anchor, today, weekStartsOn, selected, onSelect, tasksByDate, eventsByDate, markers, onDrop }: GridProps & { markers: Map<string, { id: string; title: string; kind: 'GOAL' | 'PROJECT' }[]> }) {
  const ms = monthStartKey(anchor);
  const me = monthEndKey(anchor);
  const days = rangeKeys(weekStartKey(ms, weekStartsOn), weekEndKey(me, weekStartsOn));
  const order = weekStartsOn === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  const now = useMinute();
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 pb-1">
        {order.map((d) => (
          <div key={d} className="label py-1 text-center text-[10px]">
            {WEEKDAYS_SHORT[d]}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d, i) => {
          const inMonth = d >= ms && d <= me;
          const ts = tasksByDate.get(d) ?? [];
          const es = eventsByDate.get(d) ?? [];
          const mk = markers.get(d) ?? [];
          const req = ts.filter((t) => t.kind === 'REQUIRED' && t.status !== 'CANCELLED');
          const reqDone = req.filter((t) => t.status === 'COMPLETED').length;
          const hasOverdue = ts.some((t) => isOverdue(t, now));
          const isSel = d === selected;
          return (
            <motion.div key={d} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i * 0.008, 0.3), duration: 0.3, ease: EASE }}>
              <DropCell
                date={d}
                onDrop={onDrop}
                onClick={() => onSelect(d)}
                className={cx(
                  'relative flex h-[64px] cursor-pointer flex-col gap-1 overflow-hidden rounded-md border p-1.5 transition-colors sm:h-[96px] sm:p-2',
                  isSel ? 'border-cyan/60 bg-cyan/[0.07]' : 'border-line2 hover:border-line',
                  !inMonth && 'opacity-40',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className={cx('num text-xs', d === today ? 'flex size-5 items-center justify-center rounded-full bg-cyan font-bold text-on-accent' : 'text-mute')}>{Number(d.slice(8))}</span>
                  {req.length > 0 && (
                    <span className={cx('num hidden text-[10px] sm:block', reqDone === req.length ? 'text-ok' : hasOverdue ? 'text-warn' : 'text-mute')}>
                      {reqDone}/{req.length}
                    </span>
                  )}
                </div>
                <div className="hidden min-h-0 flex-1 flex-col gap-0.5 sm:flex">
                  {es.slice(0, 2).map((e) => (
                    <div
                      key={e.id}
                      draggable
                      onDragStart={(ev) => ev.dataTransfer.setData('text/event-id', e.id)}
                      className="truncate rounded-sm px-1 text-[10px] leading-4 font-semibold"
                      style={{ background: `color-mix(in srgb, ${EVENT_META[e.type].color} 16%, transparent)`, color: EVENT_META[e.type].color }}
                    >
                      {EVENT_META[e.type].label} {e.title}
                    </div>
                  ))}
                  {ts
                    .filter((t) => t.status !== 'CANCELLED')
                    .slice(0, Math.max(0, 3 - Math.min(es.length, 2)))
                    .map((t) => (
                      <div
                        key={t.id}
                        draggable
                        onDragStart={(ev) => {
                          ev.stopPropagation();
                          ev.dataTransfer.setData('text/task-id', t.id);
                        }}
                        className={cx('flex items-center gap-1 truncate text-[10px] leading-4', t.status === 'COMPLETED' ? 'text-dim line-through' : 'text-ink/85')}
                      >
                        <span className="size-1 shrink-0 rounded-full" style={{ background: t.kind === 'REQUIRED' ? 'var(--color-cyan)' : CATEGORY_META[t.category].color, opacity: t.kind === 'REQUIRED' ? 1 : 0.6 }} />
                        <span className="truncate">{t.title}</span>
                      </div>
                    ))}
                  {ts.length + es.length > 3 && <div className="num text-[10px] text-dim">+{ts.length + es.length - 3}</div>}
                </div>
                {/* mobile dots */}
                <div className="flex flex-wrap gap-0.5 sm:hidden">
                  {es.slice(0, 3).map((e) => (
                    <span key={e.id} className="size-1.5 rounded-full" style={{ background: EVENT_META[e.type].color }} />
                  ))}
                  {req.slice(0, 4).map((t) => (
                    <span key={t.id} className="size-1.5 rounded-full" style={{ background: t.status === 'COMPLETED' ? 'var(--color-ok)' : 'var(--color-cyan)' }} />
                  ))}
                </div>
                {mk.length > 0 && <span className="absolute right-1 bottom-1 size-1.5 rotate-45" style={{ background: mk[0].kind === 'GOAL' ? 'var(--color-blue)' : 'var(--color-ok)' }} />}
              </DropCell>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function WeekGrid({ anchor, today, weekStartsOn, selected, onSelect, tasksByDate, eventsByDate, onDrop }: GridProps) {
  const start = weekStartKey(anchor, weekStartsOn);
  const days = rangeKeys(start, addDaysKey(start, 6));
  return (
    <div className="-mx-2 overflow-x-auto px-2 sm:mx-0 sm:px-0">
      <div className="grid min-w-[840px] grid-cols-7 gap-2">
        {days.map((d) => {
          const ts = (tasksByDate.get(d) ?? []).slice().sort(sortTasks);
          const es = eventsByDate.get(d) ?? [];
          return (
            <DropCell key={d} date={d} onDrop={onDrop} onClick={() => onSelect(d)} className={cx('flex min-h-[360px] flex-col gap-1.5 rounded-lg border p-2', d === selected ? 'border-cyan/50 bg-cyan/[0.04]' : 'border-line2')}>
              <div className="mb-1 flex items-baseline justify-between px-1">
                <span className={cx('label text-[10px]', d === today && 'text-cyan')}>{WEEKDAYS_SHORT[new Date(d + 'T12:00:00').getDay()]}</span>
                <span className={cx('num text-lg', d === today ? 'text-cyan' : 'text-ink')}>{d.slice(8)}</span>
              </div>
              {es.map((e) => (
                <div key={e.id} className="truncate rounded-md px-2 py-1 text-[11px] font-semibold" style={{ background: `color-mix(in srgb, ${EVENT_META[e.type].color} 14%, transparent)`, color: EVENT_META[e.type].color }}>
                  {e.time ? e.time + ' ' : ''}
                  {e.title}
                </div>
              ))}
              {ts.map((t) => (
                <div
                  key={t.id}
                  draggable
                  onDragStart={(ev) => ev.dataTransfer.setData('text/task-id', t.id)}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    useUI.getState().openTask(t.id);
                  }}
                  className={cx(
                    'cursor-grab rounded-md border-l-2 bg-bg2 px-2 py-1.5 text-[11px] leading-4 hover:bg-card2 active:cursor-grabbing',
                    t.status === 'COMPLETED' && 'text-dim line-through',
                  )}
                  style={{ borderColor: t.kind === 'REQUIRED' ? 'var(--color-cyan)' : CATEGORY_META[t.category].color }}
                >
                  {t.time && <span className="num mr-1 text-mute">{t.time}</span>}
                  {t.title}
                </div>
              ))}
            </DropCell>
          );
        })}
      </div>
    </div>
  );
}

function DayTimeline({ tasks, events }: { tasks: Task[]; events: CalendarEvent[] }) {
  const timed = [
    ...events.filter((e) => e.time).map((e) => ({ time: e.time!, kind: 'event' as const, e })),
    ...tasks.filter((t) => t.time).map((t) => ({ time: t.time!, kind: 'task' as const, t })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const untimed = tasks.filter((t) => !t.time);
  return (
    <div className="flex flex-col gap-4 px-2 py-2">
      <div>
        <div className="label mb-2">По времени</div>
        {timed.length === 0 && <p className="text-sm text-dim">Нет задач и событий с указанным временем.</p>}
        <ol className="relative ml-12 border-l border-line2">
          {timed.map((x, i) => (
            <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="relative py-2 pl-4">
              <span className="num absolute top-3 -left-12 w-10 text-right text-xs text-mute">{x.time}</span>
              <span className="absolute top-[18px] -left-[4px] size-[7px] rounded-full bg-cyan" />
              {x.kind === 'task' ? (
                <TaskRow task={x.t} compact />
              ) : (
                <div className="rounded-lg border border-line2 px-3 py-2">
                  <Tag color={EVENT_META[x.e.type].color}>{EVENT_META[x.e.type].label}</Tag>
                  <div className="mt-1 text-sm font-semibold">{x.e.title}</div>
                </div>
              )}
            </motion.li>
          ))}
        </ol>
      </div>
      <div>
        <div className="label mb-2">Без времени</div>
        <div className="flex flex-col gap-2">
          {untimed.map((t, i) => (
            <TaskRow key={t.id} task={t} index={i} compact />
          ))}
          {!untimed.length && <p className="text-sm text-dim">Нет.</p>}
        </div>
      </div>
    </div>
  );
}
