import { memo } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, CalendarClock, Clock, GitBranch, Timer } from 'lucide-react';
import type { Task } from '../../lib/types';
import { CategoryTag, CheckCircle, EASE, PriorityTag, StatusTag, cx } from '../ui';
import { PRIORITY_META } from '../../lib/meta';
import { fmtDeadline, fmtMinutes, fmtShort } from '../../lib/time';
import { isOverdue } from '../../lib/stats';
import { useMinute, useReducedMotion } from '../../hooks';
import { useStore } from '../../store/useStore';
import { useUI } from '../../store/ui';

interface Props {
  task: Task;
  showDate?: boolean;
  compact?: boolean;
  draggable?: boolean;
  index?: number;
}

export const TaskRow = memo(function TaskRow({ task, showDate, compact, draggable, index = 0 }: Props) {
  const now = useMinute();
  const reduced = useReducedMotion();
  const toggleComplete = useStore((s) => s.toggleComplete);
  const timeFormat = useStore((s) => s.settings.timeFormat);
  const openTask = useUI((s) => s.openTask);
  const done = task.status === 'COMPLETED';
  const cancelled = task.status === 'CANCELLED';
  const overdue = isOverdue(task, now);
  const subDone = task.subtasks.filter((s) => s.done).length;
  const prio = PRIORITY_META[task.priority];

  return (
    <motion.div
      layout={!reduced}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, x: -12, transition: { duration: 0.2 } }}
      transition={{ duration: 0.4, ease: EASE, delay: reduced ? 0 : Math.min(index, 10) * 0.03 }}
      draggable={draggable}
      onDragStartCapture={
        draggable
          ? (e: React.DragEvent) => {
              e.dataTransfer.setData('text/task-id', task.id);
              e.dataTransfer.effectAllowed = 'move';
            }
          : undefined
      }
      onClick={() => openTask(task.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') openTask(task.id);
      }}
      className={cx(
        'group relative flex cursor-pointer items-start gap-3 overflow-hidden rounded-lg border bg-bg2/60 transition-colors',
        compact ? 'px-3 py-2.5' : 'px-4 py-3',
        overdue ? 'border-warn/30 hover:border-warn/50' : 'border-line2 hover:border-line hover:bg-card2/70',
        draggable && 'active:cursor-grabbing',
      )}
    >
      <span className="absolute top-0 bottom-0 left-0 w-[2px]" style={{ background: done ? 'var(--color-ok)' : cancelled ? 'var(--color-dim)' : prio.color, opacity: done || cancelled ? 0.6 : 0.9 }} />
      {/* completion sweep */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-ok/[0.12] to-transparent"
        initial={false}
        animate={{ width: done ? '100%' : '0%', opacity: done ? 1 : 0 }}
        transition={{ duration: reduced ? 0 : 0.6, ease: EASE }}
      />
      <div className="relative pt-0.5">
        <CheckCircle checked={done} onToggle={() => toggleComplete(task.id)} label={done ? 'Отметить невыполненной' : 'Отметить выполненной'} />
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className={cx('relative min-w-0 text-sm leading-5 font-semibold transition-colors', done || cancelled ? 'text-mute' : 'text-ink')}>
            <span className="relative">
              {task.title}
              <motion.span
                aria-hidden
                className="absolute top-1/2 left-0 h-px bg-mute"
                initial={false}
                animate={{ width: done || cancelled ? '100%' : '0%' }}
                transition={{ duration: reduced ? 0 : 0.4, ease: EASE }}
              />
            </span>
          </div>
          {!compact && task.estimatedMinutes ? (
            <span className="num flex shrink-0 items-center gap-1 text-xs text-mute">
              <Clock className="size-3" />
              {fmtMinutes(task.estimatedMinutes)}
            </span>
          ) : null}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <CategoryTag category={task.category} short={compact} />
          {!compact && <PriorityTag priority={task.priority} />}
          {task.status !== 'NOT_STARTED' && task.status !== 'COMPLETED' && <StatusTag status={task.status} />}
          {showDate && <span className="num text-[11px] text-mute">{fmtShort(task.date)}</span>}
          {task.time && (
            <span className="num flex items-center gap-1 text-[11px] text-mute">
              <Timer className="size-3" />
              {task.time}
            </span>
          )}
          {task.deadline && (
            <span className={cx('num flex items-center gap-1 text-[11px]', overdue ? 'text-warn' : 'text-mute')}>
              <CalendarClock className="size-3" />
              {fmtDeadline(task.deadline, timeFormat)}
            </span>
          )}
          {task.subtasks.length > 0 && (
            <span className="num flex items-center gap-1 text-[11px] text-mute">
              <GitBranch className="size-3" />
              {subDone}/{task.subtasks.length}
            </span>
          )}
          {overdue && (
            <span className="flex items-center gap-1 font-mono text-[10px] tracking-[0.08em] text-warn uppercase">
              <AlertTriangle className="size-3" />
              просрочено
            </span>
          )}
          {compact && task.estimatedMinutes ? <span className="num text-[11px] text-mute">{fmtMinutes(task.estimatedMinutes)}</span> : null}
        </div>
      </div>
    </motion.div>
  );
});
