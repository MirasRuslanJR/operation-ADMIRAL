import type { CalendarEvent, DateKey, FocusSession, Goal, Habit, Task, TaskCategory, WeeklyReviewStats } from './types';
import { CATEGORIES, CATEGORY_META, PRIORITY_META } from './meta';
import { addDaysKey, diffDays, nowParts, parseKey, rangeKeys, type NowParts } from './time';

export const isOpen = (t: Task) => t.status === 'NOT_STARTED' || t.status === 'IN_PROGRESS' || t.status === 'POSTPONED';
export const isDone = (t: Task) => t.status === 'COMPLETED';
export const isActive = (t: Task) => t.status !== 'CANCELLED';

export function isOverdue(t: Task, now: NowParts): boolean {
  if (!isOpen(t)) return false;
  if (t.deadline) return t.deadline < now.dateTime;
  if (t.kind === 'LONG_TERM') return false;
  return t.date < now.date;
}

export function sortTasks(a: Task, b: Task): number {
  const done = Number(a.status === 'COMPLETED' || a.status === 'CANCELLED') - Number(b.status === 'COMPLETED' || b.status === 'CANCELLED');
  if (done) return done;
  const p = PRIORITY_META[a.priority].weight - PRIORITY_META[b.priority].weight;
  if (p) return p;
  if ((a.time ?? '99') !== (b.time ?? '99')) return (a.time ?? '99') < (b.time ?? '99') ? -1 : 1;
  return a.createdAt < b.createdAt ? -1 : 1;
}

export interface DayStats {
  requiredTotal: number;
  requiredDone: number;
  optionalTotal: number;
  optionalDone: number;
  estimated: number;
  actual: number;
  remaining: number;
}

export function dayStats(tasks: Task[], date: DateKey): DayStats {
  const day = tasks.filter((t) => t.date === date && isActive(t) && t.kind !== 'LONG_TERM');
  const req = day.filter((t) => t.kind === 'REQUIRED');
  const opt = day.filter((t) => t.kind === 'OPTIONAL');
  return {
    requiredTotal: req.length,
    requiredDone: req.filter(isDone).length,
    optionalTotal: opt.length,
    optionalDone: opt.filter(isDone).length,
    estimated: req.reduce((s, t) => s + (t.estimatedMinutes ?? 0), 0),
    actual: day.reduce((s, t) => s + (t.actualMinutes ?? 0), 0),
    remaining: req.filter((t) => !isDone(t)).length,
  };
}

export function focusSecondsOn(sessions: FocusSession[], date: DateKey): number {
  return sessions.filter((s) => s.date === date && s.status === 'COMPLETED').reduce((a, s) => a + s.workSeconds, 0);
}

export function focusMinutesInRange(sessions: FocusSession[], from: DateKey, to: DateKey): number {
  return Math.round(
    sessions.filter((s) => s.date >= from && s.date <= to && s.status === 'COMPLETED').reduce((a, s) => a + s.workSeconds, 0) / 60,
  );
}

/** Сколько раз задача переносилась в пределах интервала (по истории) */
function postponesInRange(t: Task, from: DateKey, to: DateKey): number {
  return t.history.filter((h) => h.type === 'DATE' && h.from && h.to && h.to > h.from && h.from >= from && h.from <= to).length;
}

export function rangeStats(tasks: Task[], sessions: FocusSession[], from: DateKey, to: DateKey): WeeklyReviewStats {
  const inRange = tasks.filter((t) => t.date >= from && t.date <= to && isActive(t) && t.kind !== 'LONG_TERM');
  const minutesByCategory: Partial<Record<TaskCategory, number>> = {};
  const completedByCategory: Partial<Record<TaskCategory, number>> = {};
  for (const s of sessions) {
    if (s.date < from || s.date > to || s.status !== 'COMPLETED') continue;
    minutesByCategory[s.category] = (minutesByCategory[s.category] ?? 0) + Math.round(s.workSeconds / 60);
  }
  // Время по задачам без фокус-сессий (actualMinutes, введённое вручную) не дублируем:
  // учитываем только разницу между actualMinutes и временем сессий этой задачи.
  for (const t of inRange) {
    if (!t.actualMinutes) continue;
    const sessionMin = Math.round(sessions.filter((s) => s.taskId === t.id).reduce((a, s) => a + s.workSeconds, 0) / 60);
    const extra = t.actualMinutes - sessionMin;
    if (extra > 0) minutesByCategory[t.category] = (minutesByCategory[t.category] ?? 0) + extra;
  }
  const done = inRange.filter(isDone);
  for (const t of done) completedByCategory[t.category] = (completedByCategory[t.category] ?? 0) + 1;
  const postponed = tasks.reduce((a, t) => a + postponesInRange(t, from, to), 0);
  const req = inRange.filter((t) => t.kind === 'REQUIRED');
  return {
    planned: inRange.length,
    completed: done.length,
    postponed,
    unfinished: inRange.filter(isOpen).length,
    requiredPlanned: req.length,
    requiredCompleted: req.filter(isDone).length,
    focusMinutes: focusMinutesInRange(sessions, from, to),
    minutesByCategory,
    completedByCategory,
  };
}

// ───────── Goals ─────────

export interface GoalProgress {
  value: number | null; // null — нет измеримых данных
  basis: string;
}

export function computeGoalProgress(goals: Goal[], tasks: Task[]): Map<string, GoalProgress> {
  const map = new Map<string, GoalProgress>();
  const children = new Map<string, Goal[]>();
  for (const g of goals) {
    if (!g.parentId) continue;
    const list = children.get(g.parentId) ?? [];
    list.push(g);
    children.set(g.parentId, list);
  }
  const tasksByGoal = new Map<string, Task[]>();
  for (const t of tasks) {
    if (!t.goalId || t.status === 'CANCELLED') continue;
    const list = tasksByGoal.get(t.goalId) ?? [];
    list.push(t);
    tasksByGoal.set(t.goalId, list);
  }

  const visit = (g: Goal, depth = 0): GoalProgress => {
    if (map.has(g.id)) return map.get(g.id)!;
    if (depth > 20) return { value: null, basis: '' };
    let res: GoalProgress;
    if (g.level === 'MILESTONE') {
      res = { value: g.done ? 100 : 0, basis: g.done ? 'Этап выполнен' : 'Этап не выполнен' };
    } else if (g.status === 'COMPLETED') {
      res = { value: 100, basis: 'Отмечена как достигнутая' };
    } else if (g.manualProgress != null) {
      res = { value: g.manualProgress, basis: 'Введено по критерию' };
    } else {
      const parts: number[] = [];
      const kids = (children.get(g.id) ?? []).filter((k) => k.status !== 'DROPPED');
      for (const k of kids) {
        const p = visit(k, depth + 1);
        if (p.value != null) parts.push(p.value);
      }
      const linked = tasksByGoal.get(g.id) ?? [];
      if (linked.length) parts.push((linked.filter(isDone).length / linked.length) * 100);
      if (parts.length) {
        const bases: string[] = [];
        if (kids.length) bases.push(`${kids.length} подэлем.`);
        if (linked.length) bases.push(`${linked.length} задач`);
        res = { value: parts.reduce((a, b) => a + b, 0) / parts.length, basis: `Расчёт: ${bases.join(', ')}` };
      } else {
        res = { value: null, basis: 'Нет измеримых данных' };
      }
    }
    map.set(g.id, res);
    return res;
  };
  goals.forEach((g) => visit(g));
  return map;
}

export function currentPhase(goals: Goal[], today: DateKey): Goal | undefined {
  const phases = goals.filter((g) => g.level === 'PHASE').sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));
  return (
    phases.find((p) => (p.startDate ?? '') <= today && today <= (p.deadline ?? '9999')) ??
    phases.find((p) => (p.startDate ?? '') > today) ??
    phases[phases.length - 1]
  );
}

// ───────── Habits ─────────

export function habitDue(h: Habit, date: DateKey): boolean {
  if (h.paused) return false;
  if (h.createdAt.slice(0, 10) > date) return false;
  const f = h.frequency;
  if (f.type === 'DAILY') return true;
  if (f.type === 'WEEKDAYS') return f.days.includes(parseKey(date).getDay());
  return true; // TIMES_PER_WEEK — можно отмечать в любой день
}

export function habitRate(h: Habit, today: DateKey, days = 28): { done: number; due: number; rate: number | null } {
  const from = addDaysKey(today, -(days - 1));
  const start = h.createdAt.slice(0, 10) > from ? h.createdAt.slice(0, 10) : from;
  if (start > today) return { done: 0, due: 0, rate: null };
  const keys = rangeKeys(start, today);
  const done = keys.filter((k) => h.log[k]).length;
  let due: number;
  if (h.frequency.type === 'TIMES_PER_WEEK') due = Math.max(1, Math.round((keys.length / 7) * h.frequency.count));
  else due = keys.filter((k) => habitDue({ ...h, paused: false }, k)).length;
  return { done, due, rate: due ? Math.min(1, done / due) : null };
}

// ───────── Discipline ─────────

export interface DisciplineMetric {
  key: string;
  title: string;
  description: string;
  value: number | null; // 0..1
  detail: string;
}

export function disciplineMetrics(tasks: Task[], sessions: FocusSession[], today: DateKey, window = 28): DisciplineMetric[] {
  const from = addDaysKey(today, -(window - 1));
  const past = tasks.filter((t) => t.date >= from && t.date <= today && isActive(t) && t.kind !== 'LONG_TERM');
  const closedDays = past.filter((t) => t.date < today || isDone(t));
  const req = closedDays.filter((t) => t.kind === 'REQUIRED');
  const reqDone = req.filter(isDone).length;

  const plannedDays = new Set(past.map((t) => t.date));
  const activeDays = new Set(past.filter(isDone).map((t) => t.date));
  for (const s of sessions) if (s.date >= from && s.date <= today) activeDays.add(s.date);

  const focusDays = new Set(sessions.filter((s) => s.date >= from && s.date <= today && s.status === 'COMPLETED').map((s) => s.date));

  const estimated = tasks.filter((t) => isDone(t) && t.estimatedMinutes && t.actualMinutes && t.date >= from);
  let accuracy: number | null = null;
  if (estimated.length >= 3) {
    const ratios = estimated.map((t) => {
      const r = t.actualMinutes! / t.estimatedMinutes!;
      return Math.max(0, 1 - Math.abs(1 - r));
    });
    accuracy = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  }

  const withDeadline = tasks.filter((t) => t.deadline && t.deadline.slice(0, 10) >= from && t.deadline.slice(0, 10) <= today && isActive(t));
  const metDeadline = withDeadline.filter((t) => t.completedAt && nowParts(new Date(t.completedAt).getTime()).dateTime <= t.deadline!);

  const pct = (a: number, b: number, min = 1) => (b >= min ? a / b : null);
  const plannedDaysPast = [...plannedDays].filter((d) => d <= today).length;

  return [
    {
      key: 'commitment',
      title: 'Выполнение обязательств',
      description: 'Доля выполненных обязательных задач за 28 дней',
      value: pct(reqDone, req.length, 3),
      detail: req.length ? `${reqDone} из ${req.length}` : 'Недостаточно данных',
    },
    {
      key: 'consistency',
      title: 'Последовательность',
      description: 'Дни с выполненной работой среди дней с планом',
      value: pct([...plannedDays].filter((d) => activeDays.has(d)).length, plannedDaysPast, 3),
      detail: plannedDaysPast ? `${[...plannedDays].filter((d) => activeDays.has(d)).length} из ${plannedDaysPast} дней` : 'Недостаточно данных',
    },
    {
      key: 'completed',
      title: 'Завершённые задачи',
      description: 'Всего завершено за 28 дней',
      value: past.length >= 3 ? past.filter(isDone).length / past.length : null,
      detail: `${past.filter(isDone).length} задач`,
    },
    {
      key: 'regularity',
      title: 'Регулярность',
      description: 'Дни с фокус-сессиями за 28 дней',
      value: focusDays.size ? focusDays.size / window : null,
      detail: focusDays.size ? `${focusDays.size} из ${window} дней` : 'Недостаточно данных',
    },
    {
      key: 'planning',
      title: 'Качество планирования',
      description: 'Точность оценки времени (оценка vs факт)',
      value: accuracy,
      detail: estimated.length >= 3 ? `${estimated.length} задач с оценкой и фактом` : 'Недостаточно данных',
    },
    {
      key: 'deadlines',
      title: 'Соблюдение дедлайнов',
      description: 'Задачи, завершённые до дедлайна',
      value: pct(metDeadline.length, withDeadline.length, 2),
      detail: withDeadline.length ? `${metDeadline.length} из ${withDeadline.length}` : 'Недостаточно данных',
    },
  ];
}

// ───────── Corrective actions ─────────

export function correctiveActions(stats: WeeklyReviewStats, tasks: Task[], from: DateKey, to: DateKey): string[] {
  const out: string[] = [];
  const rate = stats.requiredPlanned ? stats.requiredCompleted / stats.requiredPlanned : null;
  if (rate != null && rate < 0.6 && stats.requiredPlanned >= 3) {
    out.push(
      `Выполнено ${Math.round(rate * 100)}% обязательных задач. Сократить число обязательных задач на следующей неделе примерно на 20–30% и оставить только приоритетные.`,
    );
  }
  if (rate != null && rate >= 0.9 && stats.requiredPlanned >= 5) {
    out.push('План выполнен почти полностью — нагрузку можно сохранить на текущем уровне.');
  }
  const often = tasks
    .filter((t) => t.date >= from && t.date <= addDaysKey(to, 14) && t.postponeCount >= 2 && isOpen(t))
    .sort((a, b) => b.postponeCount - a.postponeCount)
    .slice(0, 3);
  for (const t of often) {
    out.push(`«${t.title}» переносилась ${t.postponeCount} раз(а): разбить на подзадачи по 20–30 минут и назначить конкретное время.`);
  }
  const touched = new Set([
    ...Object.keys(stats.minutesByCategory).filter((k) => (stats.minutesByCategory[k as TaskCategory] ?? 0) > 0),
    ...Object.keys(stats.completedByCategory),
  ]);
  const planned = new Set(tasks.filter((t) => t.date >= from && t.date <= to).map((t) => t.category));
  const neglected = CATEGORIES.filter((c) => c !== 'OTHER' && planned.has(c) && !touched.has(c));
  if (neglected.length) {
    out.push(
      `Направления без результата за неделю: ${neglected.map((c) => CATEGORY_META[c].ru).join(', ')}. Запланировать по одному конкретному блоку времени для каждого.`,
    );
  }
  if (stats.planned === 0) {
    out.push('На неделю не было плана. Импортировать или составить план минимум на ближайшие 3 дня.');
  }
  if (stats.unfinished > 0 && stats.postponed === 0) {
    out.push(`${stats.unfinished} задач остались открытыми без переноса — решить по каждой: перенести с новой датой или отменить.`);
  }
  return out;
}

export function upcomingEvents(events: CalendarEvent[], today: DateKey, days = 14): CalendarEvent[] {
  const to = addDaysKey(today, days);
  return events
    .filter((e) => !e.done && e.date >= today && e.date <= to)
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
}

export function daysLeft(today: DateKey, end: DateKey) {
  return Math.max(0, diffDays(end, today));
}
