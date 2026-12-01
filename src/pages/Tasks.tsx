import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Download, Filter, Plus, Repeat, Search, Trash2, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useUI, toast, confirmAction } from '../store/ui';
import { useMinute, useRoute } from '../hooks';
import { Button, EASE, EmptyState, Field, IconButton, Input, PageHeader, Panel, PanelHeader, Segmented, Select, Tag, Toggle, cx } from '../components/ui';
import { TaskRow } from '../components/tasks/TaskRow';
import { CATEGORIES, CATEGORY_META, KIND_META, PRIORITIES, PRIORITY_META, SOURCE_META, STATUSES, STATUS_META, WEEKDAYS_SHORT } from '../lib/meta';
import type { Task, TaskCategory, TaskKind, TaskPriority, TaskSource, TaskStatus } from '../lib/types';
import { isOverdue, sortTasks } from '../lib/stats';
import { addDaysKey, fmtDate, fmtShort, fmtWeekday, rangeKeys, weekEndKey, weekStartKey } from '../lib/time';
import { downloadFile, tasksToCsv } from '../lib/data';

type View = 'LIST' | 'KANBAN' | 'WEEK' | 'PRIORITY';
type DateFilter = 'ALL' | 'TODAY' | 'WEEK' | 'UPCOMING' | 'PAST' | 'RANGE';

export default function Tasks() {
  const now = useMinute();
  const { query } = useRoute();
  const tasks = useStore((s) => s.tasks);
  const weekStartsOn = useStore((s) => s.settings.weekStartsOn);
  const openEditor = useUI((s) => s.openEditor);

  const [view, setView] = useState<View>(() => {
    try {
      return (localStorage.getItem('admiral.tasks.view') as View) || 'LIST';
    } catch {
      return 'LIST';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('admiral.tasks.view', view);
    } catch {
      /* ignore */
    }
  }, [view]);

  const [kind, setKind] = useState<TaskKind | 'ALL'>('ALL');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<TaskCategory | ''>('');
  const [priority, setPriority] = useState<TaskPriority | ''>('');
  const [status, setStatus] = useState<TaskStatus | 'OPEN' | ''>('');
  const [source, setSource] = useState<TaskSource | ''>('');
  const [dateFilter, setDateFilter] = useState<DateFilter>('ALL');
  const [from, setFrom] = useState(now.date);
  const [to, setTo] = useState(addDaysKey(now.date, 7));
  const [overdueOnly, setOverdueOnly] = useState(query.get('filter') === 'overdue');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (query.get('filter') === 'overdue') setOverdueOnly(true);
  }, [query]);

  const ws = weekStartKey(now.date, weekStartsOn);
  const we = weekEndKey(now.date, weekStartsOn);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return tasks.filter((t) => {
      if (kind !== 'ALL' && t.kind !== kind) return false;
      if (category && t.category !== category) return false;
      if (priority && t.priority !== priority) return false;
      if (status === 'OPEN' && (t.status === 'COMPLETED' || t.status === 'CANCELLED')) return false;
      if (status && status !== 'OPEN' && t.status !== status) return false;
      if (source && t.source !== source) return false;
      if (overdueOnly && !isOverdue(t, now)) return false;
      if (dateFilter === 'TODAY' && t.date !== now.date) return false;
      if (dateFilter === 'WEEK' && (t.date < ws || t.date > we)) return false;
      if (dateFilter === 'UPCOMING' && t.date < now.date) return false;
      if (dateFilter === 'PAST' && t.date >= now.date) return false;
      if (dateFilter === 'RANGE' && (t.date < from || t.date > to)) return false;
      if (s && !(t.title.toLowerCase().includes(s) || t.notes?.toLowerCase().includes(s) || t.description?.toLowerCase().includes(s) || t.tags.some((x) => x.toLowerCase().includes(s))))
        return false;
      return true;
    });
  }, [tasks, kind, category, priority, status, source, overdueOnly, dateFilter, from, to, q, now, ws, we]);

  const activeFilters = [category, priority, status, source, overdueOnly ? 'o' : '', dateFilter !== 'ALL' ? 'd' : ''].filter(Boolean).length;
  const reset = () => {
    setCategory('');
    setPriority('');
    setStatus('');
    setSource('');
    setDateFilter('ALL');
    setOverdueOnly(false);
    setQ('');
  };

  const counts = useMemo(
    () => ({
      ALL: tasks.length,
      REQUIRED: tasks.filter((t) => t.kind === 'REQUIRED').length,
      OPTIONAL: tasks.filter((t) => t.kind === 'OPTIONAL').length,
      LONG_TERM: tasks.filter((t) => t.kind === 'LONG_TERM').length,
    }),
    [tasks],
  );

  return (
    <div>
      <PageHeader
        code="04 · TASK MANAGER"
        title="Tasks"
        subtitle={`${filtered.length} из ${tasks.length} задач`}
        right={
          <>
            <Button icon={<Download className="size-4" />} onClick={() => downloadFile(`admiral-tasks-${now.date}.csv`, tasksToCsv(filtered), 'text/csv;charset=utf-8')} disabled={!filtered.length}>
              CSV
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openEditor({ defaults: { kind: kind === 'ALL' ? 'REQUIRED' : kind } })}>
              Новая задача
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Segmented
            value={kind}
            onChange={setKind}
            options={(['ALL', 'REQUIRED', 'OPTIONAL', 'LONG_TERM'] as const).map((k) => ({
              value: k,
              label: (
                <>
                  {k === 'ALL' ? 'Все' : KIND_META[k].ru.replace('ая', 'ые')}
                  <span className="num text-dim">{counts[k]}</span>
                </>
              ),
            }))}
          />
          <div className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по названию, заметкам, тегам" className="pl-9" />
            </div>
            <Button icon={<Filter className="size-4" />} onClick={() => setShowFilters((v) => !v)} className={cx(activeFilters > 0 && 'border-cyan/50 text-cyan')}>
              <span className="hidden sm:inline">Фильтры</span>
              {activeFilters > 0 && <span className="num">{activeFilters}</span>}
            </Button>
          </div>
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'LIST', label: 'List' },
              { value: 'KANBAN', label: 'Kanban' },
              { value: 'WEEK', label: 'Calendar' },
              { value: 'PRIORITY', label: 'Priority' },
            ]}
          />
        </div>

        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
              <Panel className="grid grid-cols-2 gap-3 p-4 md:grid-cols-3 xl:grid-cols-6">
                <Field label="Категория">
                  <Select value={category} onChange={(e) => setCategory(e.target.value as TaskCategory | '')}>
                    <option value="">Все</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_META[c].ru}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Приоритет">
                  <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority | '')}>
                    <option value="">Все</option>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_META[p].label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Статус">
                  <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus | '')}>
                    <option value="">Все</option>
                    <option value="OPEN">Открытые</option>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_META[s].label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Дата">
                  <Select value={dateFilter} onChange={(e) => setDateFilter(e.target.value as DateFilter)}>
                    <option value="ALL">Любая</option>
                    <option value="TODAY">Сегодня</option>
                    <option value="WEEK">Эта неделя</option>
                    <option value="UPCOMING">Предстоящие</option>
                    <option value="PAST">Прошедшие</option>
                    <option value="RANGE">Интервал…</option>
                  </Select>
                </Field>
                <Field label="Источник">
                  <Select value={source} onChange={(e) => setSource(e.target.value as TaskSource | '')}>
                    <option value="">Все</option>
                    {(Object.keys(SOURCE_META) as TaskSource[]).map((s) => (
                      <option key={s} value={s}>
                        {SOURCE_META[s].ru}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="flex flex-col justify-end">
                  <Toggle checked={overdueOnly} onChange={setOverdueOnly} label="Только просроченные" />
                </div>
                {dateFilter === 'RANGE' && (
                  <>
                    <Field label="С">
                      <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                    </Field>
                    <Field label="По">
                      <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                    </Field>
                  </>
                )}
                <div className="col-span-full flex justify-end">
                  <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={reset}>
                    Сбросить фильтры
                  </Button>
                </div>
              </Panel>
            </motion.div>
          )}
        </AnimatePresence>
        {overdueOnly && !showFilters && (
          <div className="flex items-center gap-2">
            <Tag color="var(--color-warn)" solid>
              только просроченные
            </Tag>
            <button className="text-xs text-mute hover:text-ink" onClick={() => setOverdueOnly(false)}>
              убрать
            </button>
          </div>
        )}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}>
          {view === 'LIST' && <ListView tasks={filtered} today={now.date} onCreate={() => openEditor()} />}
          {view === 'KANBAN' && <KanbanView tasks={filtered} />}
          {view === 'WEEK' && <WeekView tasks={filtered} />}
          {view === 'PRIORITY' && <PriorityView tasks={filtered} />}
        </motion.div>
      </AnimatePresence>

      <Templates />
    </div>
  );
}

function ListView({ tasks, today, onCreate }: { tasks: Task[]; today: string; onCreate: () => void }) {
  const [limit, setLimit] = useState(150);
  const groups = useMemo(() => {
    const longTerm = tasks.filter((t) => t.kind === 'LONG_TERM').sort(sortTasks);
    const dated = tasks.filter((t) => t.kind !== 'LONG_TERM');
    const byDate = new Map<string, Task[]>();
    for (const t of dated) {
      const l = byDate.get(t.date) ?? [];
      l.push(t);
      byDate.set(t.date, l);
    }
    const dates = [...byDate.keys()];
    const future = dates.filter((d) => d >= today).sort();
    const past = dates.filter((d) => d < today).sort().reverse();
    return { longTerm, ordered: [...future, ...past].map((d) => ({ date: d, items: byDate.get(d)!.sort(sortTasks) })) };
  }, [tasks, today]);

  if (!tasks.length)
    return (
      <Panel>
        <EmptyState title="Задач не найдено" body="Измените фильтры или создайте задачу." action={<Button icon={<Plus className="size-4" />} onClick={onCreate}>Новая задача</Button>} />
      </Panel>
    );

  let rendered = 0;
  return (
    <div className="flex flex-col gap-4">
      {groups.longTerm.length > 0 && (
        <Panel>
          <PanelHeader code="LONG-TERM" title="Долгосрочные задачи" right={<span className="num text-xs text-mute">{groups.longTerm.length}</span>} />
          <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
            <AnimatePresence initial={false}>
              {groups.longTerm.map((t, i) => (
                <TaskRow key={t.id} task={t} index={i} />
              ))}
            </AnimatePresence>
          </div>
        </Panel>
      )}
      {groups.ordered.map((g) => {
        if (rendered >= limit) return null;
        const items = g.items.slice(0, Math.max(0, limit - rendered));
        rendered += items.length;
        const isToday = g.date === today;
        const req = items.filter((t) => t.kind === 'REQUIRED');
        const opt = items.filter((t) => t.kind !== 'REQUIRED');
        return (
          <Panel key={g.date} className={cx(isToday && 'border-cyan/30')}>
            <PanelHeader
              code={isToday ? 'TODAY' : g.date < today ? 'PAST' : 'PLAN'}
              title={`${fmtWeekday(g.date)}, ${fmtDate(g.date, 'd MMMM')}`}
              right={<span className="num text-xs text-mute">{g.items.filter((t) => t.status === 'COMPLETED').length}/{g.items.length}</span>}
            />
            <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
              {req.length > 0 && <div className="label text-[10px] text-cyan/70">Обязательные</div>}
              <AnimatePresence initial={false}>
                {req.map((t, i) => (
                  <TaskRow key={t.id} task={t} index={i} />
                ))}
              </AnimatePresence>
              {opt.length > 0 && <div className="label mt-1 text-[10px]">Дополнительные</div>}
              <AnimatePresence initial={false}>
                {opt.map((t, i) => (
                  <TaskRow key={t.id} task={t} index={i} />
                ))}
              </AnimatePresence>
            </div>
          </Panel>
        );
      })}
      {tasks.length > limit && (
        <Button className="self-center" onClick={() => setLimit((l) => l + 150)}>
          Показать ещё
        </Button>
      )}
    </div>
  );
}

function DropColumn({ title, color, count, onDrop, children }: { title: ReactNode; color: string; count: number; onDrop: (id: string) => void; children: ReactNode }) {
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const id = e.dataTransfer.getData('text/task-id');
        if (id) onDrop(id);
      }}
      className={cx('panel flex min-h-[200px] w-[280px] shrink-0 flex-col transition-colors md:w-auto', over && 'border-cyan/50 bg-cyan/[0.04]')}
    >
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <span className="flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] uppercase" style={{ color }}>
          <span className="size-1.5 rounded-full" style={{ background: color }} />
          {title}
        </span>
        <span className="num text-xs text-mute">{count}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 px-3 pb-3">{children}</div>
    </div>
  );
}

function KanbanView({ tasks }: { tasks: Task[] }) {
  const setStatus = useStore((s) => s.setStatus);
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <div className="flex gap-3 md:grid md:grid-cols-5">
        {STATUSES.map((s) => {
          const items = tasks.filter((t) => t.status === s).sort(sortTasks).slice(0, 80);
          return (
            <DropColumn key={s} title={STATUS_META[s].label} color={STATUS_META[s].color} count={tasks.filter((t) => t.status === s).length} onDrop={(id) => setStatus(id, s)}>
              <AnimatePresence initial={false}>
                {items.map((t, i) => (
                  <TaskRow key={t.id} task={t} index={i} compact showDate draggable />
                ))}
              </AnimatePresence>
              {!items.length && <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-line2 py-6 text-xs text-dim">Перетащите сюда</div>}
            </DropColumn>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-dim">Перетаскивайте карточки между колонками, чтобы изменить статус. На телефоне статус меняется в карточке задачи.</p>
    </div>
  );
}

function PriorityView({ tasks }: { tasks: Task[] }) {
  const updateTask = useStore((s) => s.updateTask);
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <div className="flex gap-3 md:grid md:grid-cols-4">
        {PRIORITIES.map((p) => {
          const all = tasks.filter((t) => t.priority === p).sort(sortTasks);
          const items = all.slice(0, 80);
          return (
            <DropColumn key={p} title={PRIORITY_META[p].label} color={PRIORITY_META[p].color} count={all.length} onDrop={(id) => updateTask(id, { priority: p })}>
              <AnimatePresence initial={false}>
                {items.map((t, i) => (
                  <TaskRow key={t.id} task={t} index={i} compact showDate draggable />
                ))}
              </AnimatePresence>
              {!items.length && <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-line2 py-6 text-xs text-dim">Пусто</div>}
            </DropColumn>
          );
        })}
      </div>
    </div>
  );
}

function WeekView({ tasks }: { tasks: Task[] }) {
  const now = useMinute();
  const weekStartsOn = useStore((s) => s.settings.weekStartsOn);
  const moveTaskDate = useStore((s) => s.moveTaskDate);
  const [anchor, setAnchor] = useState(now.date);
  const start = weekStartKey(anchor, weekStartsOn);
  const days = rangeKeys(start, addDaysKey(start, 6));
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <IconButton label="Предыдущая неделя" onClick={() => setAnchor(addDaysKey(anchor, -7))}>
          <ChevronLeft className="size-4" />
        </IconButton>
        <span className="num text-sm">
          {fmtShort(days[0])} — {fmtShort(days[6])}
        </span>
        <IconButton label="Следующая неделя" onClick={() => setAnchor(addDaysKey(anchor, 7))}>
          <ChevronRight className="size-4" />
        </IconButton>
        <Button size="sm" variant="ghost" onClick={() => setAnchor(now.date)}>
          Текущая
        </Button>
      </div>
      <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
        <div className="flex gap-3 lg:grid lg:grid-cols-7">
          {days.map((d) => {
            const items = tasks.filter((t) => t.date === d && t.kind !== 'LONG_TERM').sort(sortTasks);
            return (
              <DropColumn
                key={d}
                title={
                  <span className={cx(d === now.date && 'text-cyan')}>
                    {WEEKDAYS_SHORT[new Date(d + 'T12:00:00').getDay()]} {d.slice(8)}
                  </span>
                }
                color={d === now.date ? 'var(--color-cyan)' : 'var(--color-mute)'}
                count={items.length}
                onDrop={(id) => moveTaskDate(id, d)}
              >
                <AnimatePresence initial={false}>
                  {items.map((t, i) => (
                    <TaskRow key={t.id} task={t} index={i} compact draggable />
                  ))}
                </AnimatePresence>
              </DropColumn>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-xs text-dim">Перетащите задачу на другой день — перенос сохранится в истории задачи.</p>
    </div>
  );
}

function Templates() {
  const templates = useStore((s) => s.templates);
  const { addTemplate, updateTemplate, deleteTemplate } = useStore.getState();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<TaskKind>('OPTIONAL');
  const [category, setCategory] = useState<TaskCategory>('PROGRAMMING');
  const [est, setEst] = useState('');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);

  const create = () => {
    if (!title.trim() || !days.length) return;
    addTemplate({ title: title.trim(), kind, category, priority: kind === 'REQUIRED' ? 'HIGH' : 'NORMAL', estimatedMinutes: parseInt(est, 10) || undefined, weekdays: days, enabled: true });
    setTitle('');
    setEst('');
    toast({ title: 'Шаблон создан', body: 'Задача будет добавляться в выбранные дни, начиная с сегодняшнего.', tone: 'success' });
  };

  return (
    <Panel className="mt-6">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-4 py-4 text-left sm:px-5">
        <span className="flex items-center gap-3">
          <Repeat className="size-4 text-mute" />
          <span className="text-[13px] font-bold tracking-[0.12em] uppercase">Повторяющиеся шаблоны</span>
          <span className="num text-xs text-mute">{templates.length}</span>
        </span>
        <span className="text-xs text-mute">{open ? 'Свернуть' : 'Открыть'}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
            <div className="border-t border-line2 px-4 py-4 sm:px-5">
              <p className="mb-4 text-sm text-mute">Шаблоны работают только если вы сами их создали и включили. Система не создаёт задачи самостоятельно.</p>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <Field label="Название" className="col-span-2">
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Codeforces: 1 задача" />
                </Field>
                <Field label="Тип">
                  <Select value={kind} onChange={(e) => setKind(e.target.value as TaskKind)}>
                    <option value="REQUIRED">Обязательная</option>
                    <option value="OPTIONAL">Дополнительная</option>
                  </Select>
                </Field>
                <Field label="Категория">
                  <Select value={category} onChange={(e) => setCategory(e.target.value as TaskCategory)}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_META[c].ru}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Минут">
                  <Input type="number" min={0} value={est} onChange={(e) => setEst(e.target.value)} />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <button
                    key={d}
                    onClick={() => setDays((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d]))}
                    className={cx('h-9 w-11 rounded-lg border font-mono text-xs', days.includes(d) ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-line text-mute')}
                  >
                    {WEEKDAYS_SHORT[d]}
                  </button>
                ))}
                <Button className="ml-auto" variant="primary" icon={<Plus className="size-4" />} onClick={create} disabled={!title.trim() || !days.length}>
                  Создать шаблон
                </Button>
              </div>

              <ul className="mt-5 flex flex-col">
                {templates.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-3 border-t border-line2 py-3">
                    <div className="min-w-0 flex-1">
                      <div className={cx('text-sm font-semibold', !t.enabled && 'text-mute')}>{t.title}</div>
                      <div className="num text-xs text-mute">
                        {KIND_META[t.kind].ru} · {CATEGORY_META[t.category].ru} · {[1, 2, 3, 4, 5, 6, 0].filter((d) => t.weekdays.includes(d)).map((d) => WEEKDAYS_SHORT[d]).join(' ')}
                      </div>
                    </div>
                    <div className="w-36">
                      <Toggle checked={t.enabled} onChange={(v) => updateTemplate(t.id, { enabled: v })} label={t.enabled ? 'Включён' : 'Выключен'} />
                    </div>
                    <IconButton
                      label="Удалить шаблон"
                      onClick={async () => {
                        if (await confirmAction({ title: 'Удалить шаблон?', body: 'Уже созданные задачи останутся.', danger: true, confirmLabel: 'Удалить' })) deleteTemplate(t.id);
                      }}
                    >
                      <Trash2 className="size-4" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}
