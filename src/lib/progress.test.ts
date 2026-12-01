import { describe, expect, it } from 'vitest';
import { computeProgress, rankFor, RANKS, taskXp, XP_RULES, type ProgressInput } from './progress';
import { addDaysKey, rangeKeys } from './time';
import type { Task, TaskCategory, TaskKind, TaskPriority } from './types';

let n = 0;
function task(p: { date: string; kind?: TaskKind; done?: boolean; at?: string; category?: TaskCategory; priority?: TaskPriority }): Task {
  const done = p.done ?? true;
  return {
    id: 't' + n++,
    title: 'Задача ' + n,
    date: p.date,
    category: p.category ?? 'SCHOOL',
    priority: p.priority ?? 'NORMAL',
    status: done ? 'COMPLETED' : 'NOT_STARTED',
    kind: p.kind ?? 'REQUIRED',
    required: (p.kind ?? 'REQUIRED') === 'REQUIRED',
    tags: [],
    subtasks: [],
    source: 'MANUAL',
    postponeCount: 0,
    history: [],
    createdAt: p.date + 'T00:00:00Z',
    updatedAt: p.date + 'T00:00:00Z',
    // 10:00Z = 15:00 в Актобе — после полудня
    completedAt: done ? (p.at ?? p.date + 'T10:00:00Z') : undefined,
  };
}

function input(tasks: Task[], today: string): ProgressInput {
  return { tasks, focusSessions: [], habits: [], today, weekStartsOn: 1, operationStart: '2026-11-24' };
}

describe('xp rules', () => {
  it('values tasks by kind and priority', () => {
    expect(taskXp({ kind: 'REQUIRED', priority: 'NORMAL' })).toBe(30);
    expect(taskXp({ kind: 'OPTIONAL', priority: 'HIGH' })).toBe(23);
    expect(taskXp({ kind: 'LONG_TERM', priority: 'CRITICAL' })).toBe(75);
  });

  it('maps xp to ranks', () => {
    expect(rankFor(0).rank.name).toBe('Рекрут');
    expect(rankFor(149).rank.index).toBe(0);
    expect(rankFor(150).rank.name).toBe('Матрос');
    const top = rankFor(1_000_000);
    expect(top.rank.name).toBe('Адмирал');
    expect(top.next).toBeNull();
    expect(RANKS).toHaveLength(14);
  });

  it('gives task xp plus day-secured bonus', () => {
    const p = computeProgress(input([task({ date: '2026-12-01' })], '2026-12-01'));
    expect(p.totalXp).toBe(30 + XP_RULES.DAY_SECURED);
    expect(p.todayXp).toBe(p.totalXp);
  });

  it('caps task xp per day so it cannot be farmed', () => {
    const tasks = Array.from({ length: 30 }, () => task({ date: '2026-12-01', kind: 'OPTIONAL' }));
    const p = computeProgress(input(tasks, '2026-12-01'));
    expect(p.totalXp).toBe(XP_RULES.TASK_DAILY_CAP);
  });

  it('ignores open and cancelled tasks', () => {
    const t = task({ date: '2026-12-01', done: false });
    const c = { ...task({ date: '2026-12-01' }), status: 'CANCELLED' as const };
    expect(computeProgress(input([t, c], '2026-12-01')).totalXp).toBe(0);
  });
});

describe('streaks', () => {
  it('one missed day per week is covered by the shield', () => {
    // 07.12 — пн
    const tasks = [task({ date: '2026-12-07' }), task({ date: '2026-12-09' })];
    const p = computeProgress(input(tasks, '2026-12-10'));
    expect(p.streak).toBe(2);
    expect(p.shieldUsedThisWeek).toBe(true);
    expect(p.days.find((d) => d.date === '2026-12-08')?.mark).toBe('shield');
    expect(p.days.find((d) => d.date === '2026-12-10')?.mark).toBe('pending');
  });

  it('second miss in the same week breaks the streak', () => {
    const tasks = [task({ date: '2026-12-07' }), task({ date: '2026-12-09' })];
    const p = computeProgress(input(tasks, '2026-12-11'));
    expect(p.streak).toBe(0);
    expect(p.bestStreak).toBe(2);
  });

  it('unfinished required tasks make the day a miss', () => {
    const tasks = [task({ date: '2026-12-07' }), task({ date: '2026-12-08' }), task({ date: '2026-12-08', done: false })];
    const p = computeProgress(input(tasks, '2026-12-09'));
    expect(p.days.find((d) => d.date === '2026-12-08')?.mark).toBe('shield');
  });

  it('earns the 7-day badge', () => {
    const tasks = rangeKeys('2026-11-30', '2026-12-06').map((d) => task({ date: d }));
    const p = computeProgress(input(tasks, '2026-12-07'));
    expect(p.streak).toBe(7);
    expect(p.badges.find((b) => b.days === 7)?.earned).toBe(true);
    expect(p.badges.find((b) => b.days === 30)?.earned).toBe(false);
  });
});

describe('weekly challenges', () => {
  it('picks three distinct, stable challenges', () => {
    const tasks = rangeKeys('2026-11-02', '2026-11-29').map((d) => task({ date: d, category: 'HEALTH' }));
    const a = computeProgress(input(tasks, '2026-12-02'));
    const b = computeProgress(input(tasks, '2026-12-02'));
    expect(a.challenges).toHaveLength(3);
    expect(new Set(a.challenges.map((c) => c.kind)).size).toBe(3);
    expect(a.challenges.map((c) => c.id)).toEqual(b.challenges.map((c) => c.id));
    expect(a.challenges.some((c) => c.category)).toBe(true);
  });

  it('completes a challenge and awards xp on the day it was reached', () => {
    // Испытание «взять N дней»: N ≥ 3. Берём все 7 дней недели.
    const week = rangeKeys('2026-11-30', '2026-12-06');
    const tasks = week.map((d) => task({ date: d }));
    const p = computeProgress(input(tasks, '2026-12-06'));
    const secured = p.challenges.find((c) => c.kind === 'secured_days' || c.kind === 'required');
    if (secured) {
      expect(secured.done).toBe(true);
      expect(secured.doneOn! >= '2026-11-30').toBe(true);
    }
    const base = week.length * (30 + XP_RULES.DAY_SECURED);
    const done = p.challenges.filter((c) => c.done).length;
    expect(p.totalXp).toBe(base + done * XP_RULES.CHALLENGE + (p.weekSweep ? XP_RULES.WEEK_SWEEP : 0));
  });
});

describe('seasons', () => {
  it('completing a season unlocks its reward', () => {
    const tasks: Task[] = [];
    for (let i = 0; i < 16; i++) for (let k = 0; k < 20; k++) tasks.push(task({ date: addDaysKey('2026-12-01', i), kind: 'OPTIONAL' }));
    const p = computeProgress(input(tasks, '2026-12-16'));
    expect(p.season.key).toBe('2026-12');
    expect(p.season.number).toBe(2);
    expect(p.season.complete).toBe(true);
    expect(p.unlocked.has(p.season.reward.id)).toBe(true);
    expect(p.season.tier).toBe(10);
  });

  it('nothing is unlocked without xp', () => {
    const p = computeProgress(input([], '2026-12-16'));
    expect(p.totalXp).toBe(0);
    expect(p.unlocked.size).toBe(0);
    expect(p.streak).toBe(0);
    expect(p.challenges).toHaveLength(3);
  });
});
