import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  CalendarArrowUp,
  CheckCircle2,
  ChevronDown,
  Crosshair,
  History,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useUI, toast, confirmAction } from '../../store/ui';
import { useStore } from '../../store/useStore';
import { Button, CategoryTag, CheckCircle, Drawer, EASE, Field, IconButton, Input, PriorityTag, Select, StatusTag, Tag, Textarea, cx } from '../ui';
import { KIND_META, PRIORITIES, PRIORITY_META, SOURCE_META, STATUSES, STATUS_META } from '../../lib/meta';
import type { TaskPriority, TaskStatus } from '../../lib/types';
import { addDaysKey, fmtDate, fmtIso, fmtMinutes, parseKey, toKey } from '../../lib/time';
import { isOverdue } from '../../lib/stats';
import { useMinute } from '../../hooks';

const HISTORY_LABEL: Record<string, string> = {
  CREATED: 'Создана',
  STATUS: 'Статус',
  DATE: 'Дата',
  DEADLINE: 'Дедлайн',
  PRIORITY: 'Приоритет',
  NOTE: 'Заметка',
  EDIT: 'Изменение',
  TIME: 'Время',
};

function nextMonday(from: string) {
  const d = parseKey(from);
  const add = ((8 - d.getDay()) % 7) || 7;
  return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + add));
}

export function TaskDetail() {
  const id = useUI((s) => s.taskDetailId);
  const close = useUI((s) => s.closeTask);
  const openEditor = useUI((s) => s.openEditor);
  const openFocus = useUI((s) => s.openFocus);
  const task = useStore((s) => s.tasks.find((t) => t.id === id));
  const goal = useStore((s) => (task?.goalId ? s.goals.find((g) => g.id === task.goalId) : undefined));
  const project = useStore((s) => (task?.projectId ? s.projects.find((p) => p.id === task.projectId) : undefined));
  const { setStatus, updateTask, postponeTask, deleteTask, addSubtask, toggleSubtask, removeSubtask, appendTaskNote, toggleComplete } = useStore.getState();
  const now = useMinute();

  const [postpone, setPostpone] = useState(false);
  const [pDate, setPDate] = useState('');
  const [pReason, setPReason] = useState('');
  const [sub, setSub] = useState('');
  const [note, setNote] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    setPostpone(false);
    setPReason('');
    setSub('');
    setNote('');
    setShowHistory(false);
    if (task) setPDate(addDaysKey(task.date, 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Закрываем панель, если задачу удалили
  useEffect(() => {
    if (id && !task) close();
  }, [id, task, close]);

  if (!task) return <Drawer open={false} onClose={close}>{null}</Drawer>;

  const done = task.status === 'COMPLETED';
  const overdue = isOverdue(task, now);

  const doPostpone = () => {
    if (!pDate) return;
    postponeTask(task.id, pDate, pReason.trim() || undefined);
    toast({ title: 'Задача перенесена', body: `${task.title} → ${fmtDate(pDate, 'd MMMM')}`, tone: 'warning' });
    setPostpone(false);
    setPReason('');
  };

  const doDelete = async () => {
    const ok = await confirmAction({
      title: 'Удалить задачу?',
      body: `«${task.title}» будет удалена без возможности восстановления. Для сохранения истории лучше отменить задачу.`,
      confirmLabel: 'Удалить',
      danger: true,
    });
    if (ok) {
      deleteTask(task.id);
      close();
      toast({ title: 'Задача удалена', tone: 'info' });
    }
  };

  return (
    <Drawer open={!!id} onClose={close}>
      <header className="flex items-start gap-3 border-b border-line2 px-5 py-4">
        <div className="pt-1">
          <CheckCircle checked={done} onToggle={() => toggleComplete(task.id)} size={26} label="Выполнено" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="label mb-1 text-cyan/80">
            {KIND_META[task.kind].label} · {SOURCE_META[task.source].label}
          </div>
          <h2 className={cx('text-lg leading-6 font-bold break-words', done && 'text-mute line-through decoration-mute/60')}>{task.title}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <CategoryTag category={task.category} />
            <PriorityTag priority={task.priority} />
            <StatusTag status={task.status} />
            {overdue && <Tag color="var(--color-warn)">просрочено</Tag>}
          </div>
        </div>
        <IconButton label="Редактировать" onClick={() => openEditor({ task })}>
          <Pencil className="size-4" />
        </IconButton>
        <IconButton label="Закрыть" onClick={close}>
          <X className="size-4" />
        </IconButton>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {!done ? (
            <Button variant="success" icon={<CheckCircle2 className="size-4" />} onClick={() => setStatus(task.id, 'COMPLETED')}>
              Завершить
            </Button>
          ) : (
            <Button icon={<RotateCcw className="size-4" />} onClick={() => setStatus(task.id, 'NOT_STARTED')}>
              Вернуть
            </Button>
          )}
          {task.status === 'IN_PROGRESS' ? (
            <Button icon={<Pause className="size-4" />} onClick={() => setStatus(task.id, 'NOT_STARTED', 'Приостановлена')}>
              Приостановить
            </Button>
          ) : (
            <Button icon={<Play className="size-4" />} disabled={done || task.status === 'CANCELLED'} onClick={() => setStatus(task.id, 'IN_PROGRESS')}>
              Начать
            </Button>
          )}
          <Button
            icon={<Crosshair className="size-4" />}
            disabled={done || task.status === 'CANCELLED'}
            onClick={() => {
              close();
              openFocus({ taskId: task.id });
            }}
          >
            Фокус
          </Button>
          <Button icon={<CalendarArrowUp className="size-4" />} onClick={() => setPostpone((p) => !p)} disabled={done}>
            Перенести
          </Button>
          {task.status !== 'CANCELLED' ? (
            <Button icon={<Ban className="size-4" />} variant="ghost" onClick={() => setStatus(task.id, 'CANCELLED')}>
              Отменить
            </Button>
          ) : (
            <Button icon={<RotateCcw className="size-4" />} variant="ghost" onClick={() => setStatus(task.id, 'NOT_STARTED')}>
              Восстановить
            </Button>
          )}
          <Button icon={<Trash2 className="size-4" />} variant="danger" onClick={doDelete}>
            Удалить
          </Button>
        </div>

        <AnimatePresence initial={false}>
          {postpone && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE }}
              className="overflow-hidden"
            >
              <div className="mt-3 flex flex-col gap-3 rounded-lg border border-warn/30 bg-warn/[0.04] p-4">
                <div className="label text-warn">Перенос задачи</div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setPDate(addDaysKey(now.date, 1))}>
                    Завтра
                  </Button>
                  <Button size="sm" onClick={() => setPDate(addDaysKey(now.date, 2))}>
                    Через 2 дня
                  </Button>
                  <Button size="sm" onClick={() => setPDate(nextMonday(now.date))}>
                    След. понедельник
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Новая дата">
                    <Input type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} />
                  </Field>
                  <Field label="Причина (необязательно)">
                    <Input value={pReason} onChange={(e) => setPReason(e.target.value)} placeholder="Не хватило времени" />
                  </Field>
                </div>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setPostpone(false)}>
                    Отмена
                  </Button>
                  <Button size="sm" variant="primary" onClick={doPostpone} disabled={!pDate || pDate === task.date}>
                    Перенести на {pDate ? fmtDate(pDate, 'd MMM') : '…'}
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Parameters */}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Field label="Статус">
            <Select value={task.status} onChange={(e) => setStatus(task.id, e.target.value as TaskStatus)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Приоритет">
            <Select value={task.priority} onChange={(e) => updateTask(task.id, { priority: e.target.value as TaskPriority })}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_META[p].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Дата">
            <Input type="date" value={task.date} onChange={(e) => e.target.value && updateTask(task.id, { date: e.target.value }, 'Изменение даты')} />
          </Field>
          <Field label="Дедлайн">
            <Input type="datetime-local" value={task.deadline ?? ''} onChange={(e) => updateTask(task.id, { deadline: e.target.value || undefined })} />
          </Field>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-line2 bg-bg/40 p-4 text-sm sm:grid-cols-3">
          <Meta label="Оценка" value={fmtMinutes(task.estimatedMinutes)} />
          <Meta label="Фактически" value={fmtMinutes(task.actualMinutes)} />
          <Meta label="Переносов" value={String(task.postponeCount)} />
          <Meta label="Время" value={task.time ?? '—'} />
          <Meta label="Создана" value={fmtIso(task.createdAt)} />
          <Meta label="Выполнена" value={task.completedAt ? fmtIso(task.completedAt) : '—'} />
          {goal && <Meta label="Цель" value={goal.title} wide />}
          {project && <Meta label="Проект" value={project.name} wide />}
        </dl>

        {task.description && <p className="mt-4 text-sm whitespace-pre-wrap text-mute">{task.description}</p>}
        {task.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {task.tags.map((t) => (
              <Tag key={t} color="var(--color-mute)">
                #{t}
              </Tag>
            ))}
          </div>
        )}

        {/* Subtasks */}
        <section className="mt-6">
          <div className="label mb-2">Подзадачи</div>
          <div className="flex flex-col gap-1">
            <AnimatePresence initial={false}>
              {task.subtasks.map((s) => (
                <motion.div
                  key={s.id}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-white/[0.03]"
                >
                  <CheckCircle checked={s.done} onToggle={() => toggleSubtask(task.id, s.id)} size={18} label={s.title} />
                  <span className={cx('min-w-0 flex-1 text-sm', s.done && 'text-mute line-through')}>{s.title}</span>
                  <button className="text-dim opacity-0 transition-opacity group-hover:opacity-100 hover:text-err focus:opacity-100" aria-label="Удалить подзадачу" onClick={() => removeSubtask(task.id, s.id)}>
                    <X className="size-4" />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addSubtask(task.id, sub);
              setSub('');
            }}
          >
            <Input value={sub} onChange={(e) => setSub(e.target.value)} placeholder="Новая подзадача" />
            <Button type="submit" icon={<Plus className="size-4" />} disabled={!sub.trim()}>
              <span className="sr-only sm:not-sr-only">Добавить</span>
            </Button>
          </form>
        </section>

        {/* Notes */}
        <section className="mt-6">
          <div className="label mb-2">Заметки</div>
          {task.notes ? (
            <pre className="mb-2 max-h-48 overflow-y-auto rounded-lg border border-line2 bg-bg/40 p-3 font-sans text-sm whitespace-pre-wrap text-ink/90">{task.notes}</pre>
          ) : (
            <p className="mb-2 text-sm text-dim">Заметок пока нет.</p>
          )}
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              appendTaskNote(task.id, note);
              setNote('');
            }}
          >
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Добавить заметку…" />
            <Button type="submit" size="sm" className="self-end" disabled={!note.trim()}>
              Добавить заметку
            </Button>
          </form>
        </section>

        {/* History */}
        <section className="mt-6 mb-4">
          <button onClick={() => setShowHistory((v) => !v)} className="flex w-full items-center justify-between rounded-lg border border-line2 px-4 py-3 text-left hover:border-line">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <History className="size-4 text-mute" />
              История изменений
              <span className="num text-xs text-mute">{task.history.length}</span>
            </span>
            <motion.span animate={{ rotate: showHistory ? 180 : 0 }}>
              <ChevronDown className="size-4 text-mute" />
            </motion.span>
          </button>
          <AnimatePresence initial={false}>
            {showHistory && (
              <motion.ol
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3, ease: EASE }}
                className="relative ml-2 overflow-hidden border-l border-line pl-4"
              >
                {[...task.history].reverse().map((h, i) => (
                  <li key={i} className="relative py-2 first:pt-4">
                    <span className="absolute top-[14px] -left-[21px] size-2 rounded-full border border-cyan/60 bg-bg first:top-[22px]" />
                    <div className="num text-[11px] text-dim">{fmtIso(h.at)}</div>
                    <div className="text-sm">
                      <span className="font-semibold">{HISTORY_LABEL[h.type] ?? h.type}</span>
                      {h.from || h.to ? (
                        <span className="num text-mute">
                          {' '}
                          {h.from ?? ''} {h.from && h.to ? '→' : ''} {h.to ?? ''}
                        </span>
                      ) : null}
                      {h.comment && <span className="text-mute"> — {h.comment}</span>}
                    </div>
                  </li>
                ))}
              </motion.ol>
            )}
          </AnimatePresence>
        </section>
      </div>
    </Drawer>
  );
}

function Meta({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cx('min-w-0', wide && 'col-span-2 sm:col-span-3')}>
      <dt className="label">{label}</dt>
      <dd className="num truncate text-ink">{value}</dd>
    </div>
  );
}
