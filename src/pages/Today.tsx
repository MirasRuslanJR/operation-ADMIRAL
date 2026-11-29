import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownToLine, CalendarClock, ChevronLeft, ChevronRight, ClipboardPaste, FileText, Plus, ShieldCheck, Crosshair } from 'lucide-react';
import { MissionIntro } from '../components/fx/MissionIntro';
import { briefingLines, dayNumber } from '../lib/briefing';
import { useStore } from '../store/useStore';
import { useUI, toast } from '../store/ui';
import { navigate, useMinute, useRoute } from '../hooks';
import { AnimatedNumber, Button, CheckCircle, EASE, EmptyState, Input, PageHeader, Panel, PanelHeader, ProgressRing, Segmented, Tag, Textarea, cx } from '../components/ui';
import { TaskRow } from '../components/tasks/TaskRow';
import { dayStats, habitDue, isOverdue, sortTasks } from '../lib/stats';
import { addDaysKey, fmtDate, fmtMinutes, fmtWeekday, plural } from '../lib/time';
import { EVENT_META, HABIT_CATEGORY_META } from '../lib/meta';
import { inferCategory } from '../lib/parser';
import type { TaskKind } from '../lib/types';

export default function Today() {
  const now = useMinute();
  const { query } = useRoute();
  const [date, setDate] = useState(query.get('date') ?? now.date);
  useEffect(() => {
    const q = query.get('date');
    if (q) setDate(q);
  }, [query]);

  const tasks = useStore((s) => s.tasks);
  const events = useStore((s) => s.events);
  const habits = useStore((s) => s.habits);
  const meta = useStore((s) => s.dayMeta[date]);
  const review = useStore((s) => s.dailyReviews.find((r) => r.date === date));
  const { addTask, toggleHabitDay, saveDailyReview, moveTaskDate } = useStore.getState();
  const openEditor = useUI((s) => s.openEditor);
  const openEventEditor = useUI((s) => s.openEventEditor);

  const isToday = date === now.date;
  const st = dayStats(tasks, date);
  const dayTasks = useMemo(() => tasks.filter((t) => t.date === date && t.kind !== 'LONG_TERM').sort(sortTasks), [tasks, date]);
  const required = dayTasks.filter((t) => t.kind === 'REQUIRED');
  const optional = dayTasks.filter((t) => t.kind === 'OPTIONAL');
  const overdue = useMemo(() => (isToday ? tasks.filter((t) => t.date < date && isOverdue(t, now)).sort(sortTasks) : []), [tasks, date, isToday, now]);
  const dayEvents = events.filter((e) => e.date === date).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const dueHabits = habits.filter((h) => habitDue(h, date));
  const pct = st.requiredTotal ? (st.requiredDone / st.requiredTotal) * 100 : null;

  // Брифинг дня: интро со списком обязательных задач — автоматически один раз в день
  const settings = useStore((s) => s.settings);
  const [briefing, setBriefing] = useState<{ lines: string[]; objectives: string[] } | null>(null);
  const [briefOpen, setBriefOpen] = useState(false);
  const openBriefing = () => {
    setBriefing({ lines: briefingLines(settings), objectives: required.filter((t) => t.status !== 'COMPLETED' && t.status !== 'CANCELLED').map((t) => t.title) });
    setBriefOpen(true);
  };
  useEffect(() => {
    if (!settings.cinematics || !isToday || !required.some((t) => t.status !== 'COMPLETED' && t.status !== 'CANCELLED')) return;
    const key = `admiral.briefing.${date}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      return;
    }
    const t = window.setTimeout(openBriefing, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isToday, date, required.length]);

  const [quick, setQuick] = useState('');
  const [quickKind, setQuickKind] = useState<TaskKind>('REQUIRED');
  const [note, setNote] = useState(review?.note ?? '');
  useEffect(() => setNote(review?.note ?? ''), [review?.note, date]);

  const quickAdd = () => {
    const title = quick.trim();
    if (!title) return;
    addTask({ title, date, kind: quickKind, category: inferCategory(title), priority: quickKind === 'REQUIRED' ? 'HIGH' : 'NORMAL', source: 'MANUAL' });
    setQuick('');
  };

  return (
    <div>
      {briefing && (
        <MissionIntro
          open={briefOpen}
          onDone={() => setBriefOpen(false)}
          sound={settings.sounds}
          kicker="Daily orders"
          code={`Операция ${String(dayNumber(settings)).padStart(3, '0')} · приказы дня`}
          title={`День ${String(dayNumber(settings)).padStart(3, '0')}`}
          subtitle={`${fmtWeekday(now.date)}, ${fmtDate(now.date, 'd MMMM')}`}
          lines={briefing.lines}
          objectives={briefing.objectives.length ? briefing.objectives : ['Все обязательные задачи выполнены']}
        />
      )}
      <PageHeader
        code="02 · TODAY"
        title="Today's Orders"
        subtitle={
          <span className="num">
            {fmtWeekday(date)}, {fmtDate(date)}
            {!isToday && <span className="ml-2 text-warn">· не сегодня</span>}
          </span>
        }
        right={
          <>
            <div className="flex items-center rounded-lg border border-line">
              <button className="flex size-10 items-center justify-center text-mute hover:text-ink" onClick={() => setDate(addDaysKey(date, -1))} aria-label="Предыдущий день">
                <ChevronLeft className="size-4" />
              </button>
              <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="num h-10 w-[140px] bg-transparent text-center text-sm outline-none" />
              <button className="flex size-10 items-center justify-center text-mute hover:text-ink" onClick={() => setDate(addDaysKey(date, 1))} aria-label="Следующий день">
                <ChevronRight className="size-4" />
              </button>
            </div>
            {!isToday && <Button onClick={() => setDate(now.date)}>Сегодня</Button>}
            {isToday && required.length > 0 && (
              <Button icon={<Crosshair className="size-4" />} onClick={openBriefing}>
                Брифинг
              </Button>
            )}
            <Button icon={<ClipboardPaste className="size-4" />} onClick={() => navigate('import')}>
              Импорт
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="flex flex-col gap-4 lg:col-span-8 lg:gap-5">
          {/* Summary */}
          <Panel className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-5 sm:gap-8">
              <ProgressRing value={pct} size={96} stroke={5} color={pct === 100 ? 'var(--color-ok)' : 'var(--color-cyan)'}>
                {pct == null ? <span className="label text-[9px]">—</span> : <AnimatedNumber value={Math.round(pct)} suffix="%" className="text-lg" />}
              </ProgressRing>
              <Summary label="Обязательные" value={`${st.requiredDone}/${st.requiredTotal}`} />
              <Summary label="Дополнительные" value={`${st.optionalDone}/${st.optionalTotal}`} />
              <Summary label="План по времени" value={st.estimated ? fmtMinutes(st.estimated) : '—'} />
              <Summary label="Фактически" value={st.actual ? fmtMinutes(st.actual) : '—'} />
            </div>
          </Panel>

          {/* Quick add */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              quickAdd();
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Plus className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
              <Input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="Быстро добавить задачу на этот день — Enter" className="h-11 pl-9" />
            </div>
            <div className="flex gap-2">
              <Segmented
                value={quickKind}
                onChange={setQuickKind}
                options={[
                  { value: 'REQUIRED', label: 'Обяз.' },
                  { value: 'OPTIONAL', label: 'Доп.' },
                ]}
              />
              <Button type="submit" variant="primary" disabled={!quick.trim()} className="h-11">
                Добавить
              </Button>
            </div>
          </form>

          {/* Overdue */}
          <AnimatePresence>
            {overdue.length > 0 && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ ease: EASE }} className="overflow-hidden">
                <Panel className="border-warn/30">
                  <PanelHeader
                    code="!"
                    title={`Просрочено · ${overdue.length}`}
                    right={
                      <Button
                        size="sm"
                        icon={<ArrowDownToLine className="size-3.5" />}
                        onClick={() => {
                          overdue.forEach((t) => moveTaskDate(t.id, date));
                          toast({ title: `Перенесено на сегодня: ${overdue.length}`, tone: 'warning' });
                        }}
                      >
                        Все на сегодня
                      </Button>
                    }
                  />
                  <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
                    <AnimatePresence initial={false}>
                      {overdue.map((t, i) => (
                        <TaskRow key={t.id} task={t} index={i} showDate />
                      ))}
                    </AnimatePresence>
                  </div>
                </Panel>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Required */}
          <Panel brackets>
            <PanelHeader
              code="MANDATORY"
              title="Обязательные задачи"
              right={
                <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => openEditor({ defaults: { date, kind: 'REQUIRED' } })}>
                  Задача
                </Button>
              }
            />
            <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
              <AnimatePresence initial={false}>
                {required.map((t, i) => (
                  <TaskRow key={t.id} task={t} index={i} />
                ))}
              </AnimatePresence>
              {required.length === 0 && (
                <EmptyState
                  code="NO MANDATORY TASKS"
                  title={meta?.explicitNoRequired ? 'Нет обязательных задач на выбранную дату' : isToday ? 'Нет обязательных задач на сегодня' : 'Нет обязательных задач на выбранную дату'}
                  body="Обязательные задачи появятся после импорта нового плана или ручного добавления."
                  icon={<ShieldCheck className="size-6" />}
                  action={
                    <Button size="sm" icon={<ClipboardPaste className="size-3.5" />} onClick={() => navigate('import')}>
                      Импортировать план
                    </Button>
                  }
                />
              )}
              {required.length > 0 && st.requiredDone === st.requiredTotal && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-2 rounded-lg border border-ok/30 bg-ok/[0.06] px-4 py-3 text-sm text-ok">
                  <span className="label mr-2 text-ok">DAY SECURED</span>
                  Все обязательные задачи выполнены.
                </motion.div>
              )}
            </div>
          </Panel>

          {meta?.note && (
            <Panel className="p-4 sm:p-5">
              <div className="label mb-2 flex items-center gap-2 text-cyan/80">
                <FileText className="size-3.5" />
                Примечание к плану
              </div>
              <p className="text-sm whitespace-pre-wrap text-ink/90">{meta.note}</p>
            </Panel>
          )}

          {/* Optional */}
          <Panel>
            <PanelHeader
              code="OPTIONAL"
              title="Дополнительные задачи"
              right={
                <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => openEditor({ defaults: { date, kind: 'OPTIONAL' } })}>
                  Задача
                </Button>
              }
            />
            <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
              <AnimatePresence initial={false}>
                {optional.map((t, i) => (
                  <TaskRow key={t.id} task={t} index={i} />
                ))}
              </AnimatePresence>
              {optional.length === 0 && <p className="py-4 text-center text-sm text-dim">Дополнительных задач нет.</p>}
            </div>
          </Panel>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4 lg:gap-5">
          {/* Events */}
          <Panel delay={0.05}>
            <PanelHeader
              code="EVENTS"
              title="События дня"
              right={
                <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => openEventEditor({ date })}>
                  Событие
                </Button>
              }
            />
            <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
              {dayEvents.map((e) => (
                <button key={e.id} onClick={() => openEventEditor({ event: e })} className={cx('flex items-center gap-3 rounded-lg border border-line2 px-3 py-2.5 text-left hover:border-line', e.done && 'opacity-60')}>
                  <span className="h-8 w-[2px] rounded-full" style={{ background: EVENT_META[e.type].color }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{e.title}</div>
                    <Tag color={EVENT_META[e.type].color} className="mt-1">
                      {EVENT_META[e.type].label}
                    </Tag>
                  </div>
                  {e.time && <span className="num text-xs text-mute">{e.time}</span>}
                </button>
              ))}
              {!dayEvents.length && (
                <div className="flex items-center gap-2 py-3 text-sm text-dim">
                  <CalendarClock className="size-4" />
                  СОР, контрольных и экзаменов нет.
                </div>
              )}
            </div>
          </Panel>

          {/* Habits */}
          <Panel delay={0.1}>
            <PanelHeader
              code="HABITS"
              title="Привычки"
              right={
                <Button size="sm" variant="ghost" onClick={() => navigate('habits')}>
                  Все
                </Button>
              }
            />
            <div className="flex flex-col gap-1 px-4 pb-4 sm:px-5">
              {dueHabits.map((h) => (
                <div key={h.id} className="flex items-center gap-3 rounded-md px-1 py-2">
                  <CheckCircle checked={!!h.log[date]} onToggle={() => toggleHabitDay(h.id, date)} size={20} label={h.name} color={HABIT_CATEGORY_META[h.category].color} />
                  <span className={cx('min-w-0 flex-1 truncate text-sm', h.log[date] && 'text-mute')}>{h.name}</span>
                  <span className="label text-[9px]" style={{ color: HABIT_CATEGORY_META[h.category].color }}>
                    {HABIT_CATEGORY_META[h.category].label}
                  </span>
                </div>
              ))}
              {!dueHabits.length && <p className="py-3 text-sm text-dim">{habits.length ? 'На эту дату привычек нет.' : 'Привычки создаются вручную в разделе HABITS.'}</p>}
            </div>
          </Panel>

          {/* Daily debrief */}
          <Panel delay={0.15}>
            <PanelHeader code="DEBRIEF" title="Рапорт дня" />
            <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
              <Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Что сделано, что помешало, что перенести. Коротко и по фактам." />
              <div className="flex items-center justify-between">
                <span className="text-xs text-dim">{review ? 'Сохранено' : ' '}</span>
                <Button
                  size="sm"
                  disabled={note === (review?.note ?? '')}
                  onClick={() => {
                    saveDailyReview(date, note);
                    toast({ title: 'Рапорт сохранён', tone: 'success' });
                  }}
                >
                  Сохранить
                </Button>
              </div>
            </div>
          </Panel>

          {isToday && st.remaining > 0 && now.hour >= 20 && (
            <Panel className="p-4 sm:p-5">
              <div className="label mb-1 text-warn">ВЕЧЕРНЯЯ ПРОВЕРКА</div>
              <p className="text-sm text-mute">
                Осталось {st.remaining} {plural(st.remaining, ['обязательная задача', 'обязательные задачи', 'обязательных задач'])}. Решите по каждой: выполнить, перенести с новой датой или отменить. Сон важнее
                задачи, которую можно перенести.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="label text-[10px]">{label}</div>
      <div className="num text-xl leading-7">{value}</div>
    </div>
  );
}
