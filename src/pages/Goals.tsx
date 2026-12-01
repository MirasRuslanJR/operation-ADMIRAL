import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Flag, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useUI, toast, confirmAction } from '../store/ui';
import { useMinute, useRoute } from '../hooks';
import { AnimatedNumber, Button, CategoryTag, CheckCircle, EASE, Field, IconButton, Input, Modal, NoData, PageHeader, Panel, PanelHeader, PriorityTag, ProgressBar, ProgressRing, Select, Tag, Textarea, cx } from '../components/ui';
import { TaskRow } from '../components/tasks/TaskRow';
import { CATEGORIES, CATEGORY_META, GOAL_LEVEL_META, GOAL_STATUS_META, PRIORITIES, PRIORITY_META } from '../lib/meta';
import type { Goal, GoalLevel, GoalStatus, TaskCategory, TaskPriority } from '../lib/types';
import { computeGoalProgress, sortTasks, type GoalProgress } from '../lib/stats';
import { diffDays, fmtDate, fmtShort } from '../lib/time';
import { scrollToElement } from '../components/fx/scroll';

export default function Goals() {
  const now = useMinute();
  const { query } = useRoute();
  const goals = useStore((s) => s.goals);
  const tasks = useStore((s) => s.tasks);
  const settings = useStore((s) => s.settings);
  const [editor, setEditor] = useState<{ goal?: Goal; parentId?: string; level?: GoalLevel } | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const focusId = query.get('focus');

  const progress = useMemo(() => computeGoalProgress(goals, tasks), [goals, tasks]);
  const operation = goals.find((g) => g.level === 'OPERATION');
  const phases = goals.filter((g) => g.level === 'PHASE').sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));
  const orphans = goals.filter((g) => g.level === 'GOAL' && (!g.parentId || !goals.some((p) => p.id === g.parentId)));

  // Раскрываем текущую фазу и цель из ссылки
  useEffect(() => {
    const next = new Set<string>();
    const cur = phases.find((p) => (p.startDate ?? '') <= now.date && now.date <= (p.deadline ?? ''));
    if (cur) next.add(cur.id);
    if (focusId) {
      let g = goals.find((x) => x.id === focusId);
      while (g) {
        next.add(g.id);
        g = g.parentId ? goals.find((x) => x.id === g!.parentId) : undefined;
      }
      setTimeout(() => {
        const el = document.getElementById(`goal-${focusId}`);
        if (el) scrollToElement(el, -160);
      }, 900);
    }
    setExpanded(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  const toggle = (id: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const opV = operation ? progress.get(operation.id) : undefined;
  const start = settings.operationStart;
  const end = settings.operationEnd;
  const span = Math.max(1, diffDays(end, start));
  const todayPos = Math.min(1, Math.max(0, diffDays(now.date, start) / span));
  const goalCount = goals.filter((g) => g.level === 'GOAL').length;
  const goalDone = goals.filter((g) => g.level === 'GOAL' && g.status === 'COMPLETED').length;
  const milestones = goals.filter((g) => g.level === 'MILESTONE');

  return (
    <div>
      <PageHeader
        code="06 · GOALS"
        title="Goals"
        subtitle="Долгосрочные ориентиры. Прогресс считается только по измеримым данным: этапам, связанным задачам или значению по критерию."
        right={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditor({ level: 'GOAL', parentId: phases.find((p) => (p.startDate ?? '') <= now.date && now.date <= (p.deadline ?? ''))?.id })}>
            Новая цель
          </Button>
        }
      />

      {/* Visualization */}
      <Panel brackets className="mb-5 p-4 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
          <div className="flex items-center gap-5">
            <ProgressRing value={opV?.value ?? null} size={132} color="var(--color-cyan)">
              {opV?.value == null ? <span className="label text-[9px]">нет данных</span> : <AnimatedNumber value={opV.value} suffix="%" className="text-2xl" />}
            </ProgressRing>
            <div>
              <div className="label text-cyan/80">OPERATION</div>
              <div className="text-lg font-extrabold tracking-wide">{operation?.title ?? settings.projectName}</div>
              <div className="num text-xs text-mute">
                {fmtDate(start, 'd MMM yyyy')} — {fmtDate(end, 'd MMM yyyy')}
              </div>
              <div className="mt-3 flex gap-5">
                <div>
                  <div className="label text-[10px]">Цели</div>
                  <div className="num text-lg">
                    {goalDone}/{goalCount}
                  </div>
                </div>
                <div>
                  <div className="label text-[10px]">Этапы</div>
                  <div className="num text-lg">
                    {milestones.filter((m) => m.done).length}/{milestones.length}
                  </div>
                </div>
              </div>
            </div>
          </div>
          {/* Gantt of phases */}
          <div className="min-w-0 flex-1">
            <div className="label mb-3">Траектория операции</div>
            <div className="relative">
              <div className="flex flex-col gap-2">
                {phases.map((p, i) => {
                  const l = Math.max(0, diffDays(p.startDate ?? start, start) / span);
                  const w = Math.max(0.02, diffDays(p.deadline ?? end, p.startDate ?? start) / span);
                  const v = progress.get(p.id)?.value ?? null;
                  const current = (p.startDate ?? '') <= now.date && now.date <= (p.deadline ?? '');
                  return (
                    <button key={p.id} onClick={() => toggle(p.id)} className="group relative h-7 w-full text-left">
                      <div className="absolute inset-y-0 left-0 right-0 rounded-sm bg-white/[0.02]" />
                      <motion.div
                        className={cx('absolute inset-y-0 overflow-hidden rounded-sm border', current ? 'border-cyan/50' : 'border-line')}
                        style={{ left: `${l * 100}%` }}
                        initial={{ width: 0 }}
                        animate={{ width: `${w * 100}%` }}
                        transition={{ duration: 0.9, delay: i * 0.08, ease: EASE }}
                      >
                        <motion.div
                          className="h-full"
                          style={{ background: current ? 'rgb(var(--accent-rgb) / 0.35)' : 'rgb(var(--blue-rgb) / 0.25)' }}
                          initial={{ width: 0 }}
                          animate={{ width: `${v ?? 0}%` }}
                          transition={{ duration: 1, delay: 0.4 + i * 0.08, ease: EASE }}
                        />
                      </motion.div>
                      <span className="pointer-events-none absolute inset-y-0 flex items-center pl-2 font-mono text-[10px] tracking-[0.08em] whitespace-nowrap text-ink/80" style={{ left: `${l * 100}%` }}>
                        {p.title.match(/PHASE [IVX]+/)?.[0] ?? p.title}
                      </span>
                    </button>
                  );
                })}
              </div>
              <motion.div className="absolute -top-2 -bottom-2 w-px bg-warn" style={{ left: `${todayPos * 100}%` }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>
                <span className="absolute -bottom-4 -translate-x-1/2 font-mono text-[9px] tracking-[0.12em] whitespace-nowrap text-warn">СЕГОДНЯ</span>
              </motion.div>
            </div>
            <div className="num mt-5 flex justify-between text-[10px] text-dim">
              <span>{start.slice(0, 7)}</span>
              <span>{end.slice(0, 7)}</span>
            </div>
          </div>
        </div>
      </Panel>

      <div className="flex flex-col gap-3">
        {phases.map((p, i) => (
          <PhaseBlock key={p.id} phase={p} index={i} goals={goals} progress={progress} expanded={expanded} toggle={toggle} onEdit={setEditor} today={now.date} focusId={focusId} />
        ))}
        {orphans.length > 0 && (
          <Panel>
            <PanelHeader code="—" title="Цели вне фаз" />
            <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
              {orphans.map((g) => (
                <GoalCard key={g.id} goal={g} goals={goals} progress={progress} expanded={expanded} toggle={toggle} onEdit={setEditor} focusId={focusId} />
              ))}
            </div>
          </Panel>
        )}
        {!phases.length && !orphans.length && (
          <Panel>
            <NoData label="Целей пока нет" className="m-5" />
          </Panel>
        )}
      </div>

      <GoalEditor state={editor} onClose={() => setEditor(null)} />
    </div>
  );
}

function PhaseBlock({
  phase,
  index,
  goals,
  progress,
  expanded,
  toggle,
  onEdit,
  today,
  focusId,
}: {
  phase: Goal;
  index: number;
  goals: Goal[];
  progress: Map<string, GoalProgress>;
  expanded: Set<string>;
  toggle: (id: string) => void;
  onEdit: (s: { goal?: Goal; parentId?: string; level?: GoalLevel }) => void;
  today: string;
  focusId: string | null;
}) {
  const open = expanded.has(phase.id);
  const kids = goals.filter((g) => g.parentId === phase.id && g.level === 'GOAL').sort((a, b) => a.order - b.order);
  const v = progress.get(phase.id);
  const current = (phase.startDate ?? '') <= today && today <= (phase.deadline ?? '');
  const past = (phase.deadline ?? '') < today;
  return (
    <Panel delay={index * 0.04} className={cx(current && 'border-cyan/35')}>
      <div id={`goal-${phase.id}`} className="flex items-center gap-3 px-4 py-4 sm:px-5">
        <button onClick={() => toggle(phase.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <motion.span animate={{ rotate: open ? 0 : -90 }} className="text-mute">
            <ChevronDown className="size-4" />
          </motion.span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cx('label text-[10px]', current ? 'text-cyan' : past ? 'text-dim' : '')}>{current ? 'CURRENT PHASE' : past ? 'COMPLETED PERIOD' : 'UPCOMING'}</span>
              <span className="num text-[11px] text-mute">
                {fmtShort(phase.startDate!)} {phase.startDate?.slice(0, 4)} — {fmtShort(phase.deadline!)} {phase.deadline?.slice(0, 4)}
              </span>
            </div>
            <div className="truncate text-sm font-extrabold tracking-[0.06em] sm:text-base">{phase.title}</div>
          </div>
        </button>
        <div className="hidden w-40 sm:block">
          <ProgressBar value={v?.value ?? null} color={current ? 'var(--color-cyan)' : 'var(--color-blue)'} />
          <div className="num mt-1 text-right text-[11px] text-mute">{v?.value == null ? 'нет данных' : `${Math.round(v.value)}%`}</div>
        </div>
        <IconButton label="Добавить цель в фазу" onClick={() => onEdit({ parentId: phase.id, level: 'GOAL' })}>
          <Plus className="size-4" />
        </IconButton>
        <IconButton label="Редактировать фазу" onClick={() => onEdit({ goal: phase })}>
          <Pencil className="size-4" />
        </IconButton>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
            <div className="flex flex-col gap-2 border-t border-line2 px-4 py-4 sm:px-5">
              {kids.map((g) => (
                <GoalCard key={g.id} goal={g} goals={goals} progress={progress} expanded={expanded} toggle={toggle} onEdit={onEdit} focusId={focusId} />
              ))}
              {!kids.length && <p className="text-sm text-dim">В фазе нет целей.</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}

function GoalCard({
  goal,
  goals,
  progress,
  expanded,
  toggle,
  onEdit,
  focusId,
}: {
  goal: Goal;
  goals: Goal[];
  progress: Map<string, GoalProgress>;
  expanded: Set<string>;
  toggle: (id: string) => void;
  onEdit: (s: { goal?: Goal; parentId?: string; level?: GoalLevel }) => void;
  focusId: string | null;
}) {
  const tasks = useStore((s) => s.tasks);
  const { updateGoal, addGoal, deleteGoal } = useStore.getState();
  const openEditor = useUI((s) => s.openEditor);
  const open = expanded.has(goal.id);
  const v = progress.get(goal.id);
  const ms = goals.filter((g) => g.parentId === goal.id && g.level === 'MILESTONE').sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''));
  const linked = tasks.filter((t) => t.goalId === goal.id).sort(sortTasks);
  const [msTitle, setMsTitle] = useState('');
  const [msDate, setMsDate] = useState('');
  const [manual, setManual] = useState(goal.manualProgress != null ? String(goal.manualProgress) : '');
  useEffect(() => setManual(goal.manualProgress != null ? String(goal.manualProgress) : ''), [goal.manualProgress]);
  const done = goal.status === 'COMPLETED';

  return (
    <div id={`goal-${goal.id}`} className={cx('rounded-lg border bg-bg2/50', focusId === goal.id ? 'border-cyan/50' : 'border-line2')}>
      <div className="flex items-center gap-3 px-3 py-3 sm:px-4">
        <CheckCircle checked={done} onToggle={() => updateGoal(goal.id, { status: done ? 'ACTIVE' : 'COMPLETED' })} label="Цель достигнута" />
        <button onClick={() => toggle(goal.id)} className="min-w-0 flex-1 text-left">
          <div className={cx('text-sm font-semibold', done && 'text-mute line-through')}>{goal.title}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <CategoryTag category={goal.category} short />
            {goal.status !== 'ACTIVE' && <Tag color={GOAL_STATUS_META[goal.status].color}>{GOAL_STATUS_META[goal.status].label}</Tag>}
            {ms.length > 0 && <span className="num text-[11px] text-mute">этапы {ms.filter((m) => m.done).length}/{ms.length}</span>}
            {linked.length > 0 && <span className="num text-[11px] text-mute">задачи {linked.filter((t) => t.status === 'COMPLETED').length}/{linked.length}</span>}
          </div>
        </button>
        <div className="hidden w-28 sm:block">
          <ProgressBar value={v?.value ?? null} />
          <div className="num mt-1 text-right text-[10px] text-mute">{v?.value == null ? 'нет данных' : `${Math.round(v.value)}%`}</div>
        </div>
        <motion.button animate={{ rotate: open ? 180 : 0 }} onClick={() => toggle(goal.id)} className="p-1 text-mute" aria-label="Подробнее">
          <ChevronDown className="size-4" />
        </motion.button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
            <div className="flex flex-col gap-4 border-t border-line2 px-3 py-4 sm:px-4">
              {goal.description && <p className="text-sm text-mute">{goal.description}</p>}
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div>
                  <div className="label text-[10px]">Срок</div>
                  <div className="num">
                    {goal.startDate ? fmtShort(goal.startDate) : '—'} — {goal.deadline ? fmtDate(goal.deadline, 'd MMM yyyy') : '—'}
                  </div>
                </div>
                <div>
                  <div className="label text-[10px]">Приоритет</div>
                  <PriorityTag priority={goal.priority} />
                </div>
                <div className="col-span-2">
                  <div className="label text-[10px]">Основа прогресса</div>
                  <div className="text-mute">{v?.basis ?? '—'}</div>
                </div>
              </div>
              {goal.criterion && (
                <div className="rounded-md border border-line2 bg-bg/40 px-3 py-2">
                  <div className="label text-[10px] text-cyan/80">Измеримый критерий</div>
                  <div className="text-sm">{goal.criterion}</div>
                </div>
              )}

              <div className="flex flex-wrap items-end gap-3">
                <Field label="Прогресс по критерию, %" className="w-44">
                  <Input type="number" min={0} max={100} value={manual} placeholder="не задан" onChange={(e) => setManual(e.target.value)} />
                </Field>
                <Button
                  size="sm"
                  onClick={() => {
                    const n = manual.trim() === '' ? null : Math.max(0, Math.min(100, Number(manual)));
                    updateGoal(goal.id, { manualProgress: n != null && isFinite(n) ? n : null });
                    toast({ title: 'Прогресс обновлён', tone: 'success' });
                  }}
                >
                  Сохранить
                </Button>
                <Select className="w-44" value={goal.status} onChange={(e) => updateGoal(goal.id, { status: e.target.value as GoalStatus })}>
                  {(Object.keys(GOAL_STATUS_META) as GoalStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {GOAL_STATUS_META[s].ru}
                    </option>
                  ))}
                </Select>
              </div>

              {/* Milestones */}
              <div>
                <div className="label mb-2 flex items-center gap-2">
                  <Flag className="size-3.5" />
                  Этапы (milestones)
                </div>
                <div className="flex flex-col gap-1">
                  {ms.map((m) => (
                    <div key={m.id} className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-white/[0.02]">
                      <CheckCircle checked={m.done} onToggle={() => updateGoal(m.id, { done: !m.done })} size={18} label={m.title} />
                      <span className={cx('min-w-0 flex-1 text-sm', m.done && 'text-mute line-through')}>{m.title}</span>
                      {m.deadline && <span className="num text-[11px] text-mute">{fmtShort(m.deadline)}</span>}
                      <button className="text-dim opacity-0 group-hover:opacity-100 hover:text-err focus:opacity-100" onClick={() => deleteGoal(m.id)} aria-label="Удалить этап">
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <form
                  className="mt-2 flex flex-col gap-2 sm:flex-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!msTitle.trim()) return;
                    addGoal({ title: msTitle.trim(), level: 'MILESTONE', parentId: goal.id, category: goal.category, deadline: msDate || undefined, startDate: goal.startDate });
                    setMsTitle('');
                    setMsDate('');
                  }}
                >
                  <Input value={msTitle} onChange={(e) => setMsTitle(e.target.value)} placeholder="Новый этап (измеримый результат)" />
                  <Input type="date" value={msDate} onChange={(e) => setMsDate(e.target.value)} className="sm:w-44" />
                  <Button type="submit" disabled={!msTitle.trim()} icon={<Plus className="size-4" />}>
                    Этап
                  </Button>
                </form>
              </div>

              {/* Linked tasks */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="label flex items-center gap-2">
                    <Target className="size-3.5" />
                    Связанные задачи
                  </span>
                  <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => openEditor({ defaults: { goalId: goal.id, category: goal.category, kind: 'LONG_TERM' } })}>
                    Задача
                  </Button>
                </div>
                <div className="flex flex-col gap-2">
                  {linked.slice(0, 20).map((t, i) => (
                    <TaskRow key={t.id} task={t} index={i} compact showDate />
                  ))}
                  {!linked.length && <p className="text-sm text-dim">Нет связанных задач. Связь задаётся в параметрах задачи.</p>}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-line2 pt-3">
                <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => onEdit({ goal })}>
                  Изменить
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  icon={<Trash2 className="size-3.5" />}
                  onClick={async () => {
                    if (
                      await confirmAction({
                        title: 'Удалить цель?',
                        body: `«${goal.title}» и её этапы будут удалены. Связанные задачи останутся без цели.`,
                        danger: true,
                        confirmLabel: 'Удалить',
                      })
                    )
                      deleteGoal(goal.id);
                  }}
                >
                  Удалить
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function GoalEditor({ state, onClose }: { state: { goal?: Goal; parentId?: string; level?: GoalLevel } | null; onClose: () => void }) {
  const goals = useStore((s) => s.goals);
  const { addGoal, updateGoal } = useStore.getState();
  const g = state?.goal;
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState<GoalLevel>('GOAL');
  const [parentId, setParentId] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TaskCategory>('SCHOOL');
  const [startDate, setStartDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('NORMAL');
  const [criterion, setCriterion] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!state) return;
    const parent = goals.find((x) => x.id === (g?.parentId ?? state.parentId));
    setTitle(g?.title ?? '');
    setLevel(g?.level ?? state.level ?? 'GOAL');
    setParentId(g?.parentId ?? state.parentId ?? '');
    setDescription(g?.description ?? '');
    setCategory(g?.category ?? 'SCHOOL');
    setStartDate(g?.startDate ?? parent?.startDate ?? '');
    setDeadline(g?.deadline ?? parent?.deadline ?? '');
    setPriority(g?.priority ?? 'NORMAL');
    setCriterion(g?.criterion ?? '');
    setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const parents = goals.filter((x) => (level === 'PHASE' ? x.level === 'OPERATION' : level === 'GOAL' ? x.level === 'PHASE' : level === 'MILESTONE' ? x.level === 'GOAL' : false));

  const save = () => {
    if (!title.trim()) return setErr('Введите название.');
    if (startDate && deadline && deadline < startDate) return setErr('Дедлайн раньше даты начала.');
    const payload = {
      title: title.trim(),
      level,
      parentId: parentId || undefined,
      description: description.trim() || undefined,
      category,
      startDate: startDate || undefined,
      deadline: deadline || undefined,
      priority,
      criterion: criterion.trim() || undefined,
    };
    if (g) updateGoal(g.id, payload);
    else addGoal(payload);
    toast({ title: g ? 'Цель обновлена' : 'Цель создана', tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open={!!state}
      onClose={onClose}
      code={g ? 'EDIT GOAL' : 'NEW GOAL'}
      title={g ? 'Редактирование' : 'Новая цель'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={save}>
            Сохранить
          </Button>
        </>
      }
    >
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Название" className="col-span-2">
          <Input value={title} onChange={(e) => (setTitle(e.target.value), setErr(''))} autoFocus />
          {err && <span className="text-xs text-err">{err}</span>}
        </Field>
        <Field label="Уровень">
          <Select value={level} onChange={(e) => setLevel(e.target.value as GoalLevel)} disabled={!!g}>
            {(['PHASE', 'GOAL', 'MILESTONE'] as GoalLevel[]).map((l) => (
              <option key={l} value={l}>
                {GOAL_LEVEL_META[l].label} — {GOAL_LEVEL_META[l].ru}
              </option>
            ))}
            {g?.level === 'OPERATION' && <option value="OPERATION">OPERATION</option>}
          </Select>
        </Field>
        <Field label="Родитель">
          <Select value={parentId} onChange={(e) => setParentId(e.target.value)} disabled={level === 'OPERATION'}>
            <option value="">—</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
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
        <Field label="Приоритет">
          <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_META[p].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Начало">
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
        <Field label="Дедлайн">
          <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        <Field label="Измеримый критерий завершения" className="col-span-2">
          <Input value={criterion} onChange={(e) => setCriterion(e.target.value)} placeholder="Например: рейтинг Codeforces 1400+" />
        </Field>
        <Field label="Описание" className="col-span-2">
          <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
