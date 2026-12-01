import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, ClipboardCheck, Info } from 'lucide-react';
import { useStore } from '../store/useStore';
import { navigate, useMinute } from '../hooks';
import { Button, EASE, IconButton, Input, NoData, PageHeader, Panel, PanelHeader, ProgressRing, Segmented, Stat, cx } from '../components/ui';
import { BarChart, DataTable, Donut, HBars, Heatmap, LineChart } from '../components/charts';
import { TaskRow } from '../components/tasks/TaskRow';
import { CATEGORIES, CATEGORY_META } from '../lib/meta';
import type { Task } from '../lib/types';
import { dayStats, disciplineMetrics, isDone, isOpen, rangeStats, sortTasks } from '../lib/stats';
import { addDaysKey, addMonthsKey, fmtDate, fmtIso, fmtMinutes, fmtShort, monthEndKey, monthStartKey, rangeKeys, weekEndKey, weekStartKey } from '../lib/time';

type Tab = 'DAY' | 'WEEK' | 'MONTH' | 'DISCIPLINE';

const C_DONE = 'var(--color-cyan)';
const C_OPEN = 'var(--color-line)';

export default function Analytics() {
  const [tab, setTab] = useState<Tab>('WEEK');
  return (
    <div>
      <PageHeader
        code="08 · ANALYTICS"
        title="Analytics"
        subtitle="Только реальные данные. При нехватке данных показатели не рассчитываются."
        right={
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'DAY', label: 'День' },
              { value: 'WEEK', label: 'Неделя' },
              { value: 'MONTH', label: 'Месяц' },
              { value: 'DISCIPLINE', label: 'Дисциплина' },
            ]}
          />
        }
      />
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}>
          {tab === 'DAY' && <DayTab />}
          {tab === 'WEEK' && <WeekTab />}
          {tab === 'MONTH' && <MonthTab />}
          {tab === 'DISCIPLINE' && <DisciplineTab />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function minutesByDay(tasks: Task[], sessions: { date: string; workSeconds: number; status: string }[], days: string[]) {
  return days.map((d) => {
    const focus = sessions.filter((s) => s.date === d && s.status === 'COMPLETED').reduce((a, s) => a + s.workSeconds, 0) / 60;
    const manual = tasks.filter((t) => t.date === d).reduce((a, t) => a + (t.actualMinutes ?? 0), 0);
    return Math.round(Math.max(focus, manual));
  });
}

function DayTab() {
  const now = useMinute();
  const [date, setDate] = useState(now.date);
  const tasks = useStore((s) => s.tasks);
  const sessions = useStore((s) => s.focusSessions);
  const st = dayStats(tasks, date);
  const day = tasks.filter((t) => t.date === date && t.kind !== 'LONG_TERM').sort(sortTasks);
  const daySessions = sessions.filter((s) => s.date === date);
  const spent = minutesByDay(tasks, sessions, [date])[0];
  const pct = st.requiredTotal ? (st.requiredDone / st.requiredTotal) * 100 : null;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
      <Panel className="lg:col-span-12">
        <div className="flex flex-wrap items-center gap-6 p-4 sm:p-5">
          <div className="flex items-center gap-1">
            <IconButton label="Предыдущий день" onClick={() => setDate(addDaysKey(date, -1))}>
              <ChevronLeft className="size-4" />
            </IconButton>
            <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-40" />
            <IconButton label="Следующий день" onClick={() => setDate(addDaysKey(date, 1))}>
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
          <ProgressRing value={pct} size={84} stroke={5}>
            <span className="num text-base">{pct == null ? '—' : `${Math.round(pct)}%`}</span>
          </ProgressRing>
          <Stat label="Обязательных" value={st.requiredTotal} />
          <Stat label="Выполнено" value={st.requiredDone + st.optionalDone} sub={`обяз. ${st.requiredDone} · доп. ${st.optionalDone}`} />
          <Stat label="Не завершено" value={day.filter(isOpen).length} />
          <Stat label="Время" value={spent ? fmtMinutes(spent) : '—'} sub={st.estimated ? `план ${fmtMinutes(st.estimated)}` : undefined} />
        </div>
      </Panel>
      <Panel className="lg:col-span-7">
        <PanelHeader code="TASKS" title={`Задачи · ${fmtDate(date, 'd MMMM')}`} />
        <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
          {day.map((t, i) => (
            <TaskRow key={t.id} task={t} index={i} compact />
          ))}
          {!day.length && <NoData label="Нет задач на эту дату" />}
        </div>
      </Panel>
      <Panel className="lg:col-span-5">
        <PanelHeader code="FOCUS" title="Фокус-сессии" />
        <div className="px-4 pb-4 sm:px-5">
          {daySessions.length ? (
            <ul className="flex flex-col">
              {daySessions.map((s) => (
                <li key={s.id} className="flex items-center gap-3 border-b border-line2 py-2 last:border-0">
                  <span className="size-2 rounded-[2px]" style={{ background: CATEGORY_META[s.category].color }} />
                  <span className="min-w-0 flex-1 truncate text-sm">{s.taskTitle ?? CATEGORY_META[s.category].ru}</span>
                  <span className="num text-xs text-mute">{fmtIso(s.startedAt).split(', ')[1]}</span>
                  <span className="num w-16 text-right text-sm">{fmtMinutes(Math.round(s.workSeconds / 60))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <NoData label="Сессий не было" />
          )}
        </div>
      </Panel>
    </div>
  );
}

function WeekTab() {
  const now = useMinute();
  const weekStartsOn = useStore((s) => s.settings.weekStartsOn);
  const tasks = useStore((s) => s.tasks);
  const sessions = useStore((s) => s.focusSessions);
  const [anchor, setAnchor] = useState(now.date);
  const ws = weekStartKey(anchor, weekStartsOn);
  const we = weekEndKey(anchor, weekStartsOn);
  const days = rangeKeys(ws, we);
  const stats = useMemo(() => rangeStats(tasks, sessions, ws, we), [tasks, sessions, ws, we]);
  const labels = days.map((d) => fmtShort(d));
  const done = days.map((d) => tasks.filter((t) => t.date === d && t.kind !== 'LONG_TERM' && isDone(t)).length);
  const open = days.map((d) => tasks.filter((t) => t.date === d && t.kind !== 'LONG_TERM' && t.status !== 'CANCELLED' && !isDone(t)).length);
  const donutItems = CATEGORIES.map((c) => ({ label: CATEGORY_META[c].ru, value: stats.minutesByCategory[c] ?? 0, color: CATEGORY_META[c].color }));
  const totalMin = donutItems.reduce((a, i) => a + i.value, 0);

  // Динамика концентрации: минуты фокуса за 28 дней
  const last28 = rangeKeys(addDaysKey(we, -27), we);
  const focus28 = last28.map((d) => Math.round(sessions.filter((s) => s.date === d && s.status === 'COMPLETED').reduce((a, s) => a + s.workSeconds, 0) / 60));
  const hasFocus = focus28.some((v) => v > 0);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
      <Panel className="lg:col-span-12">
        <div className="flex flex-wrap items-center gap-6 p-4 sm:p-5">
          <div className="flex items-center gap-1">
            <IconButton label="Предыдущая неделя" onClick={() => setAnchor(addDaysKey(anchor, -7))}>
              <ChevronLeft className="size-4" />
            </IconButton>
            <span className="num w-36 text-center text-sm">
              {fmtShort(ws)} — {fmtShort(we)}
            </span>
            <IconButton label="Следующая неделя" onClick={() => setAnchor(addDaysKey(anchor, 7))}>
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
          <Stat label="Запланировано" value={stats.planned} />
          <Stat label="Завершено" value={stats.completed} sub={stats.planned ? `${Math.round((stats.completed / stats.planned) * 100)}%` : 'нет плана'} />
          <Stat label="Перенесено" value={stats.postponed} />
          <Stat label="Обязательные" value={`${stats.requiredCompleted}/${stats.requiredPlanned}`} />
          <Stat label="Время" value={totalMin ? fmtMinutes(totalMin) : '—'} />
        </div>
      </Panel>
      <Panel className="lg:col-span-7">
        <PanelHeader code="W1" title="Выполнение по дням" />
        <div className="px-4 pb-4 sm:px-5">
          <BarChart
            labels={labels}
            series={[
              { name: 'Выполнено', color: C_DONE, values: done },
              { name: 'Не выполнено', color: C_OPEN, values: open },
            ]}
            highlight={days.indexOf(now.date) >= 0 ? days.indexOf(now.date) : undefined}
          />
          <DataTable head={['День', 'Выполнено', 'Не выполнено']} rows={days.map((d, i) => [fmtShort(d), done[i], open[i]])} />
        </div>
      </Panel>
      <Panel className="lg:col-span-5">
        <PanelHeader code="W2" title="Время по категориям" />
        <div className="px-4 pb-4 sm:px-5">
          <Donut items={donutItems} format={(v) => fmtMinutes(v)} center={<><span className="num text-lg">{fmtMinutes(totalMin)}</span><span className="label text-[9px]">всего</span></>} />
        </div>
      </Panel>
      <Panel className="lg:col-span-12">
        <PanelHeader code="W3" title="Динамика концентрации · 28 дней" right={<span className="text-xs text-mute">минуты фокус-сессий в день</span>} />
        <div className="px-4 pb-4 sm:px-5">
          {hasFocus ? (
            <>
              <LineChart labels={last28.map(fmtShort)} series={[{ name: 'Фокус, мин', color: C_DONE, values: focus28 }]} />
              <DataTable head={['День', 'Минуты']} rows={last28.map((d, i) => [fmtShort(d), focus28[i]])} />
            </>
          ) : (
            <NoData label="Недостаточно данных — проведите фокус-сессии" />
          )}
        </div>
      </Panel>
    </div>
  );
}

function MonthTab() {
  const now = useMinute();
  const tasks = useStore((s) => s.tasks);
  const sessions = useStore((s) => s.focusSessions);
  const goals = useStore((s) => s.goals);
  const weekStartsOn = useStore((s) => s.settings.weekStartsOn);
  const [anchor, setAnchor] = useState(now.date);
  const ms = monthStartKey(anchor);
  const me = monthEndKey(anchor);
  const stats = useMemo(() => rangeStats(tasks, sessions, ms, me), [tasks, sessions, ms, me]);
  const prev = useMemo(() => rangeStats(tasks, sessions, monthStartKey(addMonthsKey(ms, -1)), monthEndKey(addMonthsKey(ms, -1))), [tasks, sessions, ms]);

  // Продуктивность по неделям: % выполнения за последние 12 недель
  const weeks = useMemo(() => {
    const out: { label: string; rate: number | null; done: number }[] = [];
    let s = weekStartKey(addDaysKey(me > now.date ? now.date : me, -7 * 11), weekStartsOn);
    for (let i = 0; i < 12; i++) {
      const e = addDaysKey(s, 6);
      const r = rangeStats(tasks, sessions, s, e);
      out.push({ label: fmtShort(s), rate: r.planned ? Math.round((r.completed / r.planned) * 100) : null, done: r.completed });
      s = addDaysKey(s, 7);
    }
    return out;
  }, [tasks, sessions, me, now.date, weekStartsOn]);

  const heatDays = rangeKeys(addDaysKey(now.date, -181), now.date);
  const heatValues = useMemo(() => {
    const m: Record<string, number> = {};
    for (const t of tasks) if (t.status === 'COMPLETED' && t.completedAt) {
      const d = t.date;
      m[d] = (m[d] ?? 0) + 1;
    }
    return m;
  }, [tasks]);

  const postponed = tasks.filter((t) => t.postponeCount > 0).sort((a, b) => b.postponeCount - a.postponeCount).slice(0, 6);
  const catItems = CATEGORIES.map((c) => ({ label: CATEGORY_META[c].ru, value: stats.completedByCategory[c] ?? 0, color: CATEGORY_META[c].color })).sort((a, b) => b.value - a.value);
  const goalEvents = goals
    .filter((g) => (g.level === 'MILESTONE' && g.done) || (g.level !== 'MILESTONE' && g.status === 'COMPLETED'))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 8);
  const rate = stats.planned ? stats.completed / stats.planned : null;
  const prevRate = prev.planned ? prev.completed / prev.planned : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
      <Panel className="lg:col-span-12">
        <div className="flex flex-wrap items-center gap-6 p-4 sm:p-5">
          <div className="flex items-center gap-1">
            <IconButton label="Предыдущий месяц" onClick={() => setAnchor(addMonthsKey(anchor, -1))}>
              <ChevronLeft className="size-4" />
            </IconButton>
            <span className="w-36 text-center text-sm font-semibold capitalize">{fmtDate(ms, 'LLLL yyyy')}</span>
            <IconButton label="Следующий месяц" onClick={() => setAnchor(addMonthsKey(anchor, 1))}>
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
          <Stat label="Завершено" value={stats.completed} sub={`из ${stats.planned}`} />
          <Stat
            label="Выполнение"
            value={rate == null ? '—' : `${Math.round(rate * 100)}%`}
            sub={rate != null && prevRate != null ? `${rate >= prevRate ? '+' : ''}${Math.round((rate - prevRate) * 100)} п.п. к прошлому месяцу` : 'нет данных для сравнения'}
          />
          <Stat label="Перенесено" value={stats.postponed} />
          <Stat label="Фокус" value={stats.focusMinutes ? fmtMinutes(stats.focusMinutes) : '—'} />
        </div>
      </Panel>
      <Panel className="lg:col-span-7">
        <PanelHeader code="M1" title="Изменение продуктивности · 12 недель" right={<span className="text-xs text-mute">% выполненных задач</span>} />
        <div className="px-4 pb-4 sm:px-5">
          {weeks.filter((w) => w.rate != null).length >= 2 ? (
            <>
              <LineChart labels={weeks.map((w) => w.label)} series={[{ name: 'Выполнение, %', color: C_DONE, values: weeks.map((w) => w.rate) }]} yMax={100} format={(v) => `${Math.round(v)}%`} />
              <DataTable head={['Неделя', '%', 'Завершено']} rows={weeks.map((w) => [w.label, w.rate == null ? '—' : w.rate, w.done])} />
            </>
          ) : (
            <NoData label="Недостаточно данных — нужно минимум 2 недели с планом" className="h-[200px]" />
          )}
        </div>
      </Panel>
      <Panel className="lg:col-span-5">
        <PanelHeader code="M2" title="Самые активные направления" />
        <div className="px-4 pb-4 sm:px-5">
          <HBars items={catItems} />
        </div>
      </Panel>
      <Panel className="lg:col-span-7">
        <PanelHeader code="M3" title="Карта активности · 6 месяцев" right={<span className="text-xs text-mute">выполненные задачи</span>} />
        <div className="px-4 pb-4 sm:px-5">
          <Heatmap days={heatDays} values={heatValues} weekStartsOn={weekStartsOn} format={(d, v) => `${fmtDate(d, 'd MMM yyyy')}: ${v} задач`} />
        </div>
      </Panel>
      <Panel className="lg:col-span-5">
        <PanelHeader code="M4" title="Чаще всего откладываются" />
        <div className="px-4 pb-4 sm:px-5">
          {postponed.length ? (
            <ul className="flex flex-col">
              {postponed.map((t) => (
                <li key={t.id} className="flex items-center gap-3 border-b border-line2 py-2 last:border-0">
                  <span className="num flex size-7 shrink-0 items-center justify-center rounded-md border border-warn/40 text-xs text-warn">{t.postponeCount}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                  <span className="num text-xs text-mute">{fmtShort(t.date)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <NoData label="Переносов не было" />
          )}
        </div>
      </Panel>
      <Panel className="lg:col-span-12">
        <PanelHeader code="M5" title="Динамика выполнения целей" />
        <div className="px-4 pb-4 sm:px-5">
          {goalEvents.length ? (
            <ol className="relative ml-1 flex flex-col border-l border-line2">
              {goalEvents.map((g) => (
                <li key={g.id} className="relative py-2 pl-4">
                  <span className="absolute top-[14px] -left-[4px] size-[7px] rounded-full bg-ok" />
                  <div className="text-sm">
                    <span className="label mr-2 text-[10px]">{g.level === 'MILESTONE' ? 'ЭТАП' : 'ЦЕЛЬ'}</span>
                    {g.title}
                  </div>
                  <div className="num text-[11px] text-dim">{fmtIso(g.updatedAt)}</div>
                </li>
              ))}
            </ol>
          ) : (
            <NoData label="Пока нет выполненных этапов и целей" />
          )}
        </div>
      </Panel>
    </div>
  );
}

function DisciplineTab() {
  const now = useMinute();
  const tasks = useStore((s) => s.tasks);
  const sessions = useStore((s) => s.focusSessions);
  const metrics = useMemo(() => disciplineMetrics(tasks, sessions, now.date), [tasks, sessions, now.date]);
  const commitment = metrics.find((m) => m.key === 'commitment')?.value;
  const color = (v: number | null) => (v == null ? 'var(--color-mute)' : v >= 0.75 ? 'var(--color-ok)' : v >= 0.5 ? 'var(--color-cyan)' : 'var(--color-warn)');

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <Panel className="p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 size-4 shrink-0 text-cyan" />
          <p className="text-sm text-mute">
            Показатели дисциплины считаются за последние 28 дней и описывают работу, а не человека. Здесь нет наказаний и серий «провалов». Если план срывается — это сигнал пересмотреть нагрузку,
            а не увеличивать её.
          </p>
        </div>
      </Panel>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 lg:gap-5">
        {metrics.map((m, i) => (
          <Panel key={m.key} delay={i * 0.04} className="p-4 sm:p-5">
            <div className="flex items-center gap-4">
              <ProgressRing value={m.value == null ? null : m.value * 100} size={88} stroke={5} color={color(m.value)} ticks={false}>
                <span className="num text-base">{m.value == null ? '—' : `${Math.round(m.value * 100)}%`}</span>
              </ProgressRing>
              <div className="min-w-0">
                <div className="text-sm font-bold">{m.title}</div>
                <div className="text-xs text-mute">{m.description}</div>
                <div className={cx('num mt-1 text-xs', m.value == null ? 'text-dim' : 'text-ink')}>{m.detail}</div>
              </div>
            </div>
          </Panel>
        ))}
      </div>
      {commitment != null && commitment < 0.6 && (
        <Panel className="border-warn/30 p-4 sm:p-5">
          <div className="label mb-2 text-warn">АНАЛИЗ: ПЛАН ВЫПОЛНЯЕТСЯ МЕНЕЕ ЧЕМ НА 60%</div>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-ink/90">
            <li>Проверьте, не превышает ли дневной план реально доступное время (школа, дорога, отдых, сон).</li>
            <li>Сократите количество обязательных задач и оставьте 2–4 главных на день.</li>
            <li>Задачи, которые переносятся повторно, разбейте на шаги по 20–30 минут.</li>
            <li>Отметьте причины переносов в еженедельном обзоре — так видно, что именно мешает.</li>
          </ul>
          <Button className="mt-4" icon={<ClipboardCheck className="size-4" />} onClick={() => navigate('review')}>
            Перейти к обзору недели
          </Button>
        </Panel>
      )}
    </div>
  );
}
