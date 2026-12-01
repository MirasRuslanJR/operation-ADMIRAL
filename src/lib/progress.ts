// ─────────────────────────────────────────────────────────────
// Прогресс: опыт, звания, сезоны, серии дней и испытания недели.
// Всё считается из уже сохранённых данных (задачи, фокус, привычки),
// поэтому ничего не хранится отдельно и одинаково на всех устройствах.
// ─────────────────────────────────────────────────────────────
import type { DateKey, FocusSession, Habit, Task, TaskCategory } from './types';
import { CATEGORY_META } from './meta';
import { addDaysKey, diffDays, nowParts, rangeKeys, weekStartKey } from './time';

// ───────── Правила опыта ─────────
export const XP_RULES = {
  REQUIRED: 30,
  OPTIONAL: 15,
  LONG_TERM: 60,
  CRITICAL_BONUS: 15,
  HIGH_BONUS: 8,
  /** Опыт за минуты фокуса: 1 XP за 2 минуты */
  FOCUS_MINUTES_PER_XP: 2,
  HABIT: 5,
  DAY_SECURED: 40,
  CHALLENGE: 75,
  WEEK_SWEEP: 100,
  /** Лимиты в день — чтобы опыт нельзя было «нафармить» пустыми задачами */
  TASK_DAILY_CAP: 250,
  FOCUS_DAILY_CAP: 120,
} as const;

export function taskXp(t: Pick<Task, 'kind' | 'priority'>): number {
  const base = XP_RULES[t.kind];
  const bonus = t.priority === 'CRITICAL' ? XP_RULES.CRITICAL_BONUS : t.priority === 'HIGH' ? XP_RULES.HIGH_BONUS : 0;
  return base + bonus;
}

// ───────── Звания ─────────
export interface Rank {
  index: number;
  name: string;
  short: string;
  xp: number;
}

const RANK_LIST: [string, string, number][] = [
  ['Рекрут', 'РКТ', 0],
  ['Матрос', 'МТР', 150],
  ['Старший матрос', 'СТ.МТР', 400],
  ['Старшина', 'СТШ', 800],
  ['Мичман', 'МЧМ', 1400],
  ['Лейтенант', 'ЛТ', 2300],
  ['Старший лейтенант', 'СТ.ЛТ', 3500],
  ['Капитан-лейтенант', 'КПТ-ЛТ', 5200],
  ['Капитан 3 ранга', 'КАП-3', 7500],
  ['Капитан 2 ранга', 'КАП-2', 10500],
  ['Капитан 1 ранга', 'КАП-1', 14500],
  ['Контр-адмирал', 'К-АДМ', 20000],
  ['Вице-адмирал', 'В-АДМ', 28000],
  ['Адмирал', 'АДМ', 40000],
];

export const RANKS: Rank[] = RANK_LIST.map(([name, short, xp], index) => ({ index, name, short, xp }));

export function rankFor(xp: number): { rank: Rank; next: Rank | null; into: number; span: number; pct: number } {
  let rank = RANKS[0];
  for (const r of RANKS) if (xp >= r.xp) rank = r;
  const next = RANKS[rank.index + 1] ?? null;
  const into = xp - rank.xp;
  const span = next ? next.xp - rank.xp : 1;
  return { rank, next, into, span, pct: next ? Math.min(1, into / span) : 1 };
}

// ───────── Награды сезонов ─────────
export type RewardKind = 'accent' | 'emblem' | 'music';

export interface Reward {
  id: string;
  kind: RewardKind;
  name: string;
  /** Для цвета: hex, rgb-тройка и цвет текста на акценте */
  hex?: string;
  rgb?: string;
  onAccent?: string;
}

export const REWARDS: Reward[] = [
  { id: 'amber', kind: 'accent', name: 'Янтарь', hex: '#ffb22e', rgb: '255 178 46', onAccent: '#0b0d10' },
  { id: 'anchor', kind: 'emblem', name: 'Якорь' },
  { id: 'storm', kind: 'music', name: 'Штормовой фронт' },
  { id: 'emerald', kind: 'accent', name: 'Изумруд', hex: '#2ee59d', rgb: '46 229 157', onAccent: '#0b0d10' },
  { id: 'wings', kind: 'emblem', name: 'Крылья' },
  { id: 'violet', kind: 'accent', name: 'Пурпур', hex: '#b26bff', rgb: '178 107 255', onAccent: '#ffffff' },
  { id: 'night', kind: 'music', name: 'Ночной рейд' },
  { id: 'trident', kind: 'emblem', name: 'Трезубец' },
  { id: 'ice', kind: 'accent', name: 'Арктика', hex: '#6fe3ff', rgb: '111 227 255', onAccent: '#0b0d10' },
  { id: 'polaris', kind: 'emblem', name: 'Полярная звезда' },
  { id: 'summit', kind: 'music', name: 'Высота' },
  { id: 'laurel', kind: 'emblem', name: 'Лавры' },
];

const SEASON_TITLES = [
  'Первый рубеж',
  'Глубина',
  'Штормовой фронт',
  'Зелёный свет',
  'Над облаками',
  'Сумерки',
  'Ночной рейд',
  'Три фронта',
  'Ледяной поход',
  'Курс на север',
  'Высота',
  'Триумф',
];

export const REWARD_KIND_RU: Record<RewardKind, string> = { accent: 'Цвет', emblem: 'Эмблема', music: 'Музыка' };

export const SEASON_TIERS = 10;
export const TIER_XP = 300;
export const SEASON_XP = SEASON_TIERS * TIER_XP;

export function rewardById(id: string | undefined): Reward | undefined {
  return REWARDS.find((r) => r.id === id);
}

function monthIndex(key: DateKey): number {
  return Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
}

function monthKeyFromIndex(i: number): string {
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

export interface SeasonInfo {
  key: string; // yyyy-MM
  number: number;
  title: string;
  reward: Reward;
  xp: number;
  tier: number;
  complete: boolean;
}

function seasonMeta(month: string, operationStart: DateKey): Pick<SeasonInfo, 'key' | 'number' | 'title' | 'reward'> {
  const n = Math.max(0, monthIndex(month + '-01') - monthIndex(operationStart));
  return { key: month, number: n + 1, title: SEASON_TITLES[n % SEASON_TITLES.length], reward: REWARDS[n % REWARDS.length] };
}

// ───────── Серии ─────────
export type DayMark = 'win' | 'shield' | 'miss' | 'pending' | 'none';

export const STREAK_BADGES = [7, 30, 100] as const;

// ───────── Испытания недели ─────────
export type ChallengeKind = 'cat_tasks' | 'cat_minutes' | 'secured_days' | 'focus_sessions' | 'habit_marks' | 'early' | 'required';

export interface Challenge {
  id: string; // weekStart:kind[:category]
  kind: ChallengeKind;
  category?: TaskCategory;
  title: string;
  unit: string;
  target: number;
  progress: number;
  done: boolean;
  doneOn?: DateKey;
}

// ───────── Индекс данных по дням ─────────
interface DayIndex {
  tasksDone: Map<DateKey, Task[]>;
  focus: Map<DateKey, FocusSession[]>;
  habitMarks: Map<DateKey, number>;
  /** Сколько задач выполнено до 12:00 */
  early: Map<DateKey, number>;
  /** Задачи по плановой дате (для «дня взят») */
  planned: Map<DateKey, Task[]>;
  earliest: DateKey | null;
}

function push<T>(m: Map<DateKey, T[]>, k: DateKey, v: T) {
  const a = m.get(k);
  if (a) a.push(v);
  else m.set(k, [v]);
}


function buildIndex(tasks: Task[], sessions: FocusSession[], habits: Habit[], today: DateKey): DayIndex {
  const idx: DayIndex = { tasksDone: new Map(), focus: new Map(), habitMarks: new Map(), early: new Map(), planned: new Map(), earliest: null };
  const seen = (d: DateKey) => {
    if (d <= today && (!idx.earliest || d < idx.earliest)) idx.earliest = d;
  };
  for (const t of tasks) {
    if (t.status === 'CANCELLED') continue;
    if (t.kind !== 'LONG_TERM') {
      push(idx.planned, t.date, t);
      seen(t.date);
    }
    if (t.status === 'COMPLETED') {
      const at = t.completedAt ? nowParts(new Date(t.completedAt).getTime()) : null;
      const d = at ? at.date : t.date;
      if (d <= today) {
        push(idx.tasksDone, d, t);
        if (at && at.time < '12:00') idx.early.set(d, (idx.early.get(d) ?? 0) + 1);
        seen(d);
      }
    }
  }
  for (const s of sessions) {
    if (s.status !== 'COMPLETED' || s.date > today) continue;
    push(idx.focus, s.date, s);
    seen(s.date);
  }
  for (const h of habits) {
    for (const [d, v] of Object.entries(h.log)) {
      if (!v || d > today) continue;
      idx.habitMarks.set(d, (idx.habitMarks.get(d) ?? 0) + 1);
      seen(d);
    }
  }
  return idx;
}

function daySecured(idx: DayIndex, d: DateKey): boolean {
  const req = (idx.planned.get(d) ?? []).filter((t) => t.kind === 'REQUIRED');
  return req.length > 0 && req.every((t) => t.status === 'COMPLETED');
}

function dayActive(idx: DayIndex, d: DateKey): boolean {
  return (idx.tasksDone.get(d)?.length ?? 0) > 0 || (idx.focus.get(d)?.length ?? 0) > 0 || (idx.habitMarks.get(d) ?? 0) > 0;
}

/** День «без отговорок»: все обязательные выполнены, а если их не было — сделано хоть что-то */
function dayWon(idx: DayIndex, d: DateKey): boolean {
  const req = (idx.planned.get(d) ?? []).filter((t) => t.kind === 'REQUIRED');
  if (req.length) return req.every((t) => t.status === 'COMPLETED');
  return dayActive(idx, d);
}

// ───────── Метрики испытаний (вклад за один день) ─────────
function minutesIn(idx: DayIndex, d: DateKey, cat: TaskCategory): number {
  const focus = (idx.focus.get(d) ?? []).filter((s) => s.category === cat).reduce((a, s) => a + s.workSeconds / 60, 0);
  const manual = (idx.tasksDone.get(d) ?? []).filter((t) => t.category === cat).reduce((a, t) => a + (t.actualMinutes ?? 0), 0);
  return Math.max(focus, manual);
}

function metric(idx: DayIndex, kind: ChallengeKind, d: DateKey, cat?: TaskCategory): number {
  switch (kind) {
    case 'cat_tasks':
      return (idx.tasksDone.get(d) ?? []).filter((t) => t.category === cat).length;
    case 'cat_minutes':
      return cat ? minutesIn(idx, d, cat) : 0;
    case 'secured_days':
      return daySecured(idx, d) ? 1 : 0;
    case 'focus_sessions':
      return idx.focus.get(d)?.length ?? 0;
    case 'habit_marks':
      return idx.habitMarks.get(d) ?? 0;
    case 'early':
      return idx.early.get(d) ?? 0;
    case 'required':
      return (idx.tasksDone.get(d) ?? []).filter((t) => t.kind === 'REQUIRED').length;
  }
}

function sumRange(idx: DayIndex, kind: ChallengeKind, from: DateKey, to: DateKey, cat?: TaskCategory): number {
  let s = 0;
  for (const d of rangeKeys(from, to)) s += metric(idx, kind, d, cat);
  return s;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Детерминированный ГПСЧ — набор испытаний недели всегда одинаковый */
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const CAT_GENITIVE: Partial<Record<TaskCategory, string>> = {
  SCHOOL: 'учёбы',
  PROGRAMMING: 'программирования',
  ENGLISH: 'английского',
  PROJECTS: 'проектов',
  HEALTH: 'тренировок',
  PERSONAL: 'личных дел',
};

function ruPlural(n: number, forms: [string, string, string]) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

function fmtHours(min: number) {
  const h = min / 60;
  return Number.isInteger(h) ? String(h) : h.toFixed(1).replace('.', ',');
}

interface Candidate {
  kind: ChallengeKind;
  category?: TaskCategory;
  target: number;
}

function weekCandidates(idx: DayIndex, weekStart: DateKey, habitsActive: boolean): Candidate[] {
  const histFrom = addDaysKey(weekStart, -28);
  const histTo = addDaysKey(weekStart, -1);
  const avg = (kind: ChallengeKind, cat?: TaskCategory) => sumRange(idx, kind, histFrom, histTo, cat) / 4;
  const out: Candidate[] = [];

  const cats: TaskCategory[] = ['HEALTH', 'ENGLISH', 'PROGRAMMING', 'SCHOOL', 'PROJECTS'];
  for (const c of cats) {
    const a = avg('cat_tasks', c);
    if (a >= 0.5) out.push({ kind: 'cat_tasks', category: c, target: clamp(Math.round(a * 1.2), 3, 15) });
    const m = avg('cat_minutes', c);
    if (m >= 30) out.push({ kind: 'cat_minutes', category: c, target: clamp(Math.round((m * 1.15) / 30) * 30, 60, 600) });
  }
  out.push({ kind: 'secured_days', target: clamp(Math.round(avg('secured_days') + 1), 3, 6) });
  out.push({ kind: 'required', target: clamp(Math.round(avg('required')), 5, 30) });
  out.push({ kind: 'early', target: clamp(Math.round(avg('early') * 1.2), 3, 15) });
  out.push({ kind: 'focus_sessions', target: clamp(Math.round(avg('focus_sessions') * 1.2), 3, 20) });
  if (habitsActive) out.push({ kind: 'habit_marks', target: clamp(Math.round(avg('habit_marks') * 1.1), 5, 40) });

  // Если по категориям истории нет — даём стартовые испытания
  if (!out.some((c) => c.kind === 'cat_tasks')) out.push({ kind: 'cat_tasks', category: 'HEALTH', target: 3 });
  if (!out.some((c) => c.kind === 'cat_minutes')) out.push({ kind: 'cat_minutes', category: 'ENGLISH', target: 120 });
  return out;
}

function describe(c: Candidate): { title: string; unit: string } {
  const g = c.category ? CAT_GENITIVE[c.category] ?? CATEGORY_META[c.category].ru.toLowerCase() : '';
  switch (c.kind) {
    case 'cat_tasks':
      return c.category === 'HEALTH'
        ? { title: `${c.target} ${ruPlural(c.target, ['тренировка', 'тренировки', 'тренировок'])} за неделю`, unit: 'задач' }
        : { title: `${c.target} ${ruPlural(c.target, ['задача', 'задачи', 'задач'])}: ${CATEGORY_META[c.category!].ru}`, unit: 'задач' };
    case 'cat_minutes':
      return { title: `${fmtHours(c.target)} ${ruPlural(Math.ceil(c.target / 60), ['час', 'часа', 'часов'])} ${g}`, unit: 'мин' };
    case 'secured_days':
      return { title: `Взять ${c.target} ${ruPlural(c.target, ['день', 'дня', 'дней'])}: все обязательные`, unit: 'дней' };
    case 'required':
      return { title: `${c.target} ${ruPlural(c.target, ['обязательная задача', 'обязательные задачи', 'обязательных задач'])}`, unit: 'задач' };
    case 'early':
      return { title: `${c.target} ${ruPlural(c.target, ['задача', 'задачи', 'задач'])} до полудня`, unit: 'задач' };
    case 'focus_sessions':
      return { title: `${c.target} ${ruPlural(c.target, ['фокус-сессия', 'фокус-сессии', 'фокус-сессий'])}`, unit: 'сессий' };
    case 'habit_marks':
      return { title: `Отметить привычки ${c.target} раз`, unit: 'отметок' };
  }
}

function weekChallenges(idx: DayIndex, weekStart: DateKey, today: DateKey, habitsActive: boolean): Challenge[] {
  const cands = weekCandidates(idx, weekStart, habitsActive);
  const rnd = seeded('week:' + weekStart);
  // Перемешиваем и берём 3 разных вида, по одной категории не больше одного раза
  const shuffled = cands.map((c) => ({ c, r: rnd() })).sort((a, b) => a.r - b.r).map((x) => x.c);
  // Хотя бы одно испытание по направлению (тренировки, английский…)
  const firstCat = shuffled.findIndex((c) => c.category);
  if (firstCat > 0) shuffled.unshift(...shuffled.splice(firstCat, 1));
  const picked: Candidate[] = [];
  const kinds = new Set<ChallengeKind>();
  const cats = new Set<TaskCategory>();
  for (const c of shuffled) {
    if (picked.length === 3) break;
    if (kinds.has(c.kind)) continue;
    if (c.category && cats.has(c.category)) continue;
    picked.push(c);
    kinds.add(c.kind);
    if (c.category) cats.add(c.category);
  }

  const weekEnd = addDaysKey(weekStart, 6);
  const last = weekEnd < today ? weekEnd : today;
  return picked.map((c) => {
    let acc = 0;
    let doneOn: DateKey | undefined;
    if (weekStart <= last) {
      for (const d of rangeKeys(weekStart, last)) {
        acc += metric(idx, c.kind, d, c.category);
        if (!doneOn && acc >= c.target) doneOn = d;
      }
    }
    const progress = c.kind === 'cat_minutes' ? Math.round(acc) : acc;
    return {
      id: `${weekStart}:${c.kind}${c.category ? ':' + c.category : ''}`,
      kind: c.kind,
      category: c.category,
      ...describe(c),
      target: c.target,
      progress,
      done: !!doneOn,
      doneOn,
    };
  });
}

// ───────── Итоговая сводка ─────────
export interface XpEntry {
  date: DateKey;
  label: string;
  xp: number;
}

export interface ProgressSummary {
  totalXp: number;
  todayXp: number;
  rank: Rank;
  nextRank: Rank | null;
  rankInto: number;
  rankSpan: number;
  rankPct: number;

  season: SeasonInfo;
  seasonDaysLeft: number;
  seasons: SeasonInfo[];
  unlocked: Set<string>;

  streak: number;
  bestStreak: number;
  shieldUsedThisWeek: boolean;
  todayWon: boolean;
  days: { date: DateKey; mark: DayMark }[];
  badges: { days: number; earned: boolean }[];

  weekStart: DateKey;
  weekEnd: DateKey;
  challenges: Challenge[];
  weekSweep: boolean;

  log: XpEntry[];
}

export interface ProgressInput {
  tasks: Task[];
  focusSessions: FocusSession[];
  habits: Habit[];
  today: DateKey;
  weekStartsOn: 0 | 1;
  operationStart: DateKey;
}

export function computeProgress({ tasks, focusSessions, habits, today, weekStartsOn, operationStart }: ProgressInput): ProgressSummary {
  const idx = buildIndex(tasks, focusSessions, habits, today);
  const habitsActive = habits.some((h) => !h.paused);
  const start = idx.earliest ?? today;
  const days = rangeKeys(start, today);

  // ── Опыт по дням
  const xpByDay = new Map<DateKey, number>();
  const entries: XpEntry[] = [];
  const add = (date: DateKey, xp: number, label: string) => {
    if (xp <= 0) return;
    xpByDay.set(date, (xpByDay.get(date) ?? 0) + xp);
    entries.push({ date, label, xp });
  };

  for (const d of days) {
    let taskBudget = XP_RULES.TASK_DAILY_CAP;
    const done = [...(idx.tasksDone.get(d) ?? [])].sort((a, b) => (a.completedAt ?? '').localeCompare(b.completedAt ?? ''));
    for (const t of done) {
      const xp = Math.min(taskXp(t), taskBudget);
      taskBudget -= xp;
      add(d, xp, t.title);
    }
    const focusMin = (idx.focus.get(d) ?? []).reduce((a, s) => a + s.workSeconds / 60, 0);
    add(d, Math.min(XP_RULES.FOCUS_DAILY_CAP, Math.floor(focusMin / XP_RULES.FOCUS_MINUTES_PER_XP)), `Фокус ${Math.round(focusMin)} мин`);
    const marks = idx.habitMarks.get(d) ?? 0;
    add(d, marks * XP_RULES.HABIT, `Привычки ×${marks}`);
    if (daySecured(idx, d)) add(d, XP_RULES.DAY_SECURED, 'День взят: все обязательные');
  }

  // ── Испытания всех недель (за выполнение — опыт)
  const curWeek = weekStartKey(today, weekStartsOn);
  let w = weekStartKey(start, weekStartsOn);
  let challenges: Challenge[] = [];
  while (w <= curWeek) {
    const list = weekChallenges(idx, w, today, habitsActive);
    for (const c of list) if (c.doneOn) add(c.doneOn, XP_RULES.CHALLENGE, `Испытание: ${c.title}`);
    if (list.length && list.every((c) => c.doneOn)) {
      const sorted = list.map((c) => c.doneOn!).sort();
      const lastDay = sorted[sorted.length - 1];
      add(lastDay, XP_RULES.WEEK_SWEEP, 'Все испытания недели');
    }
    if (w === curWeek) challenges = list;
    w = addDaysKey(w, 7);
  }

  let totalXp = 0;
  for (const v of xpByDay.values()) totalXp += v;
  const r = rankFor(totalXp);

  // ── Сезоны
  const seasons: SeasonInfo[] = [];
  const unlocked = new Set<string>();
  const firstMonth = Math.min(monthIndex(start), monthIndex(today));
  for (let m = firstMonth; m <= monthIndex(today); m++) {
    const key = monthKeyFromIndex(m);
    let xp = 0;
    for (const [d, v] of xpByDay) if (d.startsWith(key)) xp += v;
    const tier = Math.min(SEASON_TIERS, Math.floor(xp / TIER_XP));
    const s: SeasonInfo = { ...seasonMeta(key, operationStart), xp, tier, complete: xp >= SEASON_XP };
    seasons.push(s);
    if (s.complete) unlocked.add(s.reward.id);
  }
  const season = seasons[seasons.length - 1];
  const monthEnd = addDaysKey(monthKeyFromIndex(monthIndex(today) + 1) + '-01', -1);

  // ── Серия дней (щит: один пропуск в неделю не обнуляет серию)
  const marks = new Map<DateKey, DayMark>();
  const shieldWeeks = new Set<DateKey>();
  let run = 0;
  let best = 0;
  for (const d of days) {
    if (dayWon(idx, d)) {
      run++;
      marks.set(d, 'win');
    } else if (d === today) {
      marks.set(d, 'pending');
    } else {
      const wk = weekStartKey(d, weekStartsOn);
      if (run > 0 && !shieldWeeks.has(wk)) {
        shieldWeeks.add(wk);
        marks.set(d, 'shield');
      } else {
        run = 0;
        marks.set(d, 'miss');
      }
    }
    best = Math.max(best, run);
  }

  const strip = rangeKeys(addDaysKey(today, -13), today).map((date) => ({ date, mark: marks.get(date) ?? ('none' as DayMark) }));

  return {
    totalXp,
    todayXp: xpByDay.get(today) ?? 0,
    rank: r.rank,
    nextRank: r.next,
    rankInto: r.into,
    rankSpan: r.span,
    rankPct: r.pct,

    season,
    seasonDaysLeft: Math.max(0, diffDays(monthEnd, today)),
    seasons,
    unlocked,

    streak: run,
    bestStreak: best,
    shieldUsedThisWeek: shieldWeeks.has(curWeek),
    todayWon: marks.get(today) === 'win',
    days: strip,
    badges: STREAK_BADGES.map((n) => ({ days: n, earned: best >= n })),

    weekStart: curWeek,
    weekEnd: addDaysKey(curWeek, 6),
    challenges,
    weekSweep: challenges.length > 0 && challenges.every((c) => c.done),

    log: entries.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30),
  };
}
