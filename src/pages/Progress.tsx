import { motion } from 'framer-motion';
import {
  CalendarCheck,
  Check,
  Dumbbell,
  Flame,
  ListChecks,
  Lock,
  Music2,
  Palette,
  Repeat,
  Shield,
  ShieldCheck,
  Sunrise,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { AnimatedNumber, Button, EASE, PageHeader, Panel, PanelHeader, ProgressBar, cx } from '../components/ui';
import { RankInsignia, RewardEmblem } from '../components/progress/Insignia';
import { useProgress } from '../components/progress/useProgress';
import { useArena, useReducedMotion, useToday } from '../hooks';
import {
  RANKS,
  REWARDS,
  REWARD_KIND_RU,
  SEASON_TIERS,
  SEASON_XP,
  TIER_XP,
  XP_RULES,
  type Challenge,
  type ChallengeKind,
  type DayMark,
  type Reward,
  type RewardKind,
} from '../lib/progress';
import { fmtDate, fmtShort, plural, diffDays } from '../lib/time';
import { useStore } from '../store/useStore';
import { toast } from '../store/ui';

export default function Progress() {
  return (
    <div>
      <PageHeader code="03 · PROGRESS" title="Прогресс" subtitle="Опыт за выполненные задачи, звания до Адмирала, сезоны с наградами, серии дней и испытания недели." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <RankPanel />
        <StreakPanel />
        <ChallengesPanel />
        <SeasonPanel />
        <Arsenal />
        <XpPanel />
      </div>
    </div>
  );
}

// ───────── Звание ─────────
function RankPanel() {
  const p = useProgress();
  const reduced = useReducedMotion();
  return (
    <Panel className="lg:col-span-7" delay={0.02}>
      <PanelHeader code="A" title="Звание" right={<span className="label">+{p.todayXp} XP сегодня</span>} />
      <div className="flex flex-col gap-6 px-4 pb-5 sm:flex-row sm:items-center sm:px-5">
        <motion.div
          initial={reduced ? false : { scale: 0.6, opacity: 0, rotate: -8 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ duration: 0.8, ease: EASE }}
          className="mx-auto shrink-0 sm:mx-0"
        >
          <RankInsignia index={p.rank.index} className="size-32 sm:size-36" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <div className="label">Ступень {p.rank.index + 1} из {RANKS.length}</div>
          <h2 className="font-display mt-1 text-3xl leading-none font-semibold tracking-wide sm:text-4xl">{p.rank.name}</h2>
          <div className="num mt-3 text-sm text-mute">
            <AnimatedNumber value={p.totalXp} className="text-xl text-ink" /> XP всего
          </div>
          <ProgressBar value={p.rankPct * 100} className="mt-4" height={6} />
          <div className="mt-2 flex justify-between gap-3 text-xs text-mute">
            {p.nextRank ? (
              <>
                <span>
                  До звания «{p.nextRank.name}»: <span className="num text-ink">{p.nextRank.xp - p.totalXp} XP</span>
                </span>
                <span className="num">
                  {p.rankInto}/{p.rankSpan}
                </span>
              </>
            ) : (
              <span className="text-warn">Высшее звание. Операция «Адмирал» выполнена.</span>
            )}
          </div>
        </div>
      </div>
      <div className="overflow-x-auto border-t border-line2 px-4 py-4 sm:px-5">
        <ol className="flex min-w-max gap-2">
          {RANKS.map((r) => {
            const got = r.index <= p.rank.index;
            const cur = r.index === p.rank.index;
            return (
              <li
                key={r.index}
                title={`${r.name} — ${r.xp} XP`}
                className={cx('flex w-[68px] flex-col items-center gap-1 rounded-md border px-1 py-2 text-center', cur ? 'border-cyan bg-cyan/10' : 'border-line2', !got && 'opacity-35')}
              >
                <RankInsignia index={r.index} className="size-9" glow={cur} />
                <span className="text-[10px] leading-3 text-mute">{r.short}</span>
                <span className="num text-[9px] text-dim">{r.xp}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </Panel>
  );
}

// ───────── Серия ─────────
const MARK_STYLE: Record<DayMark, { bg: string; title: string }> = {
  win: { bg: 'bg-ok', title: 'День взят' },
  shield: { bg: 'bg-blue', title: 'Пропуск закрыт щитом' },
  miss: { bg: 'bg-err/70', title: 'Пропуск' },
  pending: { bg: 'bg-line', title: 'Сегодня — ещё можно взять' },
  none: { bg: 'bg-line2', title: 'Нет данных' },
};

function StreakPanel() {
  const p = useProgress();
  return (
    <Panel className="lg:col-span-5" delay={0.06}>
      <PanelHeader code="B" title="Серия дней" />
      <div className="px-4 pb-5 sm:px-5">
        <div className="flex items-end gap-4">
          <Flame className={cx('size-12 shrink-0', p.streak > 0 ? 'text-warn' : 'text-dim')} strokeWidth={1.6} />
          <div>
            <div className="num text-5xl leading-none font-semibold">
              <AnimatedNumber value={p.streak} />
            </div>
            <div className="mt-1 text-sm text-mute">
              {plural(p.streak, ['день', 'дня', 'дней'])} подряд без отговорок
            </div>
          </div>
          <div className="ml-auto text-right">
            <div className="label">Рекорд</div>
            <div className="num text-xl">{p.bestStreak}</div>
          </div>
        </div>

        <div className={cx('mt-4 flex items-center gap-2 rounded-md border px-3 py-2 text-sm', p.shieldUsedThisWeek ? 'border-line2 text-mute' : 'border-blue/40 bg-blue/10 text-ink')}>
          {p.shieldUsedThisWeek ? <Shield className="size-4 shrink-0" /> : <ShieldCheck className="size-4 shrink-0 text-blue" />}
          {p.shieldUsedThisWeek ? 'Щит недели уже использован: следующий пропуск обнулит серию' : 'Щит недели готов: один пропуск на этой неделе не обнулит серию'}
        </div>

        <div className="mt-4">
          <div className="label mb-2">Последние 14 дней</div>
          <div className="grid grid-cols-14 gap-1" style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}>
            {p.days.map((d) => (
              <div key={d.date} title={`${fmtShort(d.date)} — ${MARK_STYLE[d.mark].title}`} className="flex flex-col items-center gap-1">
                <div className={cx('flex aspect-square w-full items-center justify-center rounded-[3px]', MARK_STYLE[d.mark].bg)}>
                  {d.mark === 'shield' && <Shield className="size-3 text-bg" strokeWidth={3} />}
                  {d.mark === 'win' && <Check className="size-3 text-bg" strokeWidth={3} />}
                </div>
                <span className="num text-[9px] text-dim">{d.date.slice(8)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          {p.badges.map((b) => (
            <div key={b.days} className={cx('flex flex-col items-center gap-1 rounded-md border px-2 py-3 text-center', b.earned ? 'border-warn/50 bg-warn/10' : 'border-line2')}>
              <StreakBadge days={b.days} earned={b.earned} />
              <span className="text-xs">{b.days} {plural(b.days, ['день', 'дня', 'дней'])}</span>
              <span className="num text-[10px] text-mute">{b.earned ? 'Получен' : `${Math.min(p.bestStreak, b.days)}/${b.days}`}</span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

export function StreakBadge({ days, earned, className = 'size-11' }: { days: number; earned: boolean; className?: string }) {
  const color = earned ? 'var(--color-warn)' : 'var(--color-dim)';
  return (
    <svg viewBox="0 0 44 44" className={className} aria-hidden>
      <path d="M22 3 L38 10 V22 Q38 34 22 41 Q6 34 6 22 V10 Z" fill="none" stroke={color} strokeWidth="1.8" />
      <path d="M22 9 L33 14 V22 Q33 31 22 36 Q11 31 11 22 V14 Z" fill={earned ? 'rgb(255 178 46 / 0.16)' : 'none'} stroke={color} strokeWidth="0.8" opacity="0.6" />
      <text x="22" y="26.5" textAnchor="middle" fontSize={days >= 100 ? 11 : 13} fontWeight="700" fill={color} style={{ fontFamily: 'var(--font-display)' }}>
        {days}
      </text>
    </svg>
  );
}

// ───────── Испытания недели ─────────
const CHALLENGE_ICON: Record<ChallengeKind, ReactNode> = {
  cat_tasks: <Dumbbell className="size-5" />,
  cat_minutes: <Timer className="size-5" />,
  secured_days: <CalendarCheck className="size-5" />,
  focus_sessions: <Zap className="size-5" />,
  habit_marks: <Repeat className="size-5" />,
  early: <Sunrise className="size-5" />,
  required: <ListChecks className="size-5" />,
};

function ChallengesPanel() {
  const p = useProgress();
  const today = useToday();
  const left = diffDays(p.weekEnd, today) + 1;
  const doneCount = p.challenges.filter((c) => c.done).length;
  return (
    <Panel className="lg:col-span-7" delay={0.1}>
      <PanelHeader
        code="C"
        title="Испытания недели"
        right={
          <span className="label">
            {fmtDate(p.weekStart, 'd MMM')} — {fmtDate(p.weekEnd, 'd MMM')} · ещё {left} {plural(left, ['день', 'дня', 'дней'])}
          </span>
        }
      />
      <div className="grid grid-cols-1 gap-3 px-4 pb-4 sm:grid-cols-3 sm:px-5">
        {p.challenges.map((c, i) => (
          <ChallengeCard key={c.id} c={c} i={i} />
        ))}
      </div>
      <div className={cx('mx-4 mb-5 flex items-center gap-2 rounded-md border px-3 py-2 text-sm sm:mx-5', p.weekSweep ? 'border-ok/50 bg-ok/10 text-ok' : 'border-line2 text-mute')}>
        <Trophy className="size-4 shrink-0" />
        {p.weekSweep ? `Все испытания взяты: +${XP_RULES.WEEK_SWEEP} XP` : `Выполнено ${doneCount} из 3. За все три — ещё +${XP_RULES.WEEK_SWEEP} XP`}
      </div>
    </Panel>
  );
}

function ChallengeCard({ c, i }: { c: Challenge; i: number }) {
  const arena = useArena();
  const pct = Math.min(100, (c.progress / c.target) * 100);
  const shown = c.kind === 'cat_minutes' ? `${Math.round(c.progress)} / ${c.target} мин` : `${c.progress} / ${c.target}`;
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, ease: EASE, delay: 0.08 * i }}
      className={cx('arena-card relative flex flex-col gap-3 overflow-hidden border p-4', arena ? '' : 'rounded-md', c.done ? 'border-ok/50 bg-ok/[0.07]' : 'border-line2 bg-white/[0.02]')}
    >
      <div className="flex items-center justify-between">
        <span className={cx('flex size-9 items-center justify-center rounded-md', c.done ? 'bg-ok/15 text-ok' : 'bg-cyan/10 text-cyan')}>{c.done ? <Check className="size-5" /> : CHALLENGE_ICON[c.kind]}</span>
        <span className="num text-xs text-warn">+{XP_RULES.CHALLENGE} XP</span>
      </div>
      <div className="min-h-[40px] text-[15px] leading-5 font-medium">{c.title}</div>
      <div>
        <ProgressBar value={pct} color={c.done ? 'var(--color-ok)' : 'var(--color-cyan)'} height={5} />
        <div className="num mt-1.5 flex justify-between text-xs text-mute">
          <span>{shown}</span>
          <span>{c.done ? `Взято ${fmtShort(c.doneOn!)}` : `${Math.round(pct)}%`}</span>
        </div>
      </div>
    </motion.div>
  );
}

// ───────── Сезон ─────────
function SeasonPanel() {
  const p = useProgress();
  const s = p.season;
  const tierXp = s.xp - s.tier * TIER_XP;
  return (
    <Panel className="lg:col-span-5" delay={0.14}>
      <PanelHeader code="D" title={`Сезон ${s.number} · ${s.title}`} right={<span className="label">ещё {p.seasonDaysLeft} {plural(p.seasonDaysLeft, ['день', 'дня', 'дней'])}</span>} />
      <div className="px-4 pb-5 sm:px-5">
        <div className="flex items-baseline justify-between">
          <div>
            <span className="label">Уровень сезона</span>
            <div className="num text-3xl leading-none">
              {s.tier}
              <span className="text-base text-mute">/{SEASON_TIERS}</span>
            </div>
          </div>
          <div className="num text-right text-sm text-mute">
            {s.xp} / {SEASON_XP} XP
          </div>
        </div>
        <div className="mt-3 grid gap-1" style={{ gridTemplateColumns: `repeat(${SEASON_TIERS}, minmax(0, 1fr))` }}>
          {Array.from({ length: SEASON_TIERS }, (_, i) => {
            const fill = i < s.tier ? 1 : i === s.tier ? tierXp / TIER_XP : 0;
            return (
              <div key={i} className="flex flex-col items-center gap-1">
                <div className="relative h-2.5 w-full overflow-hidden bg-line2" style={{ clipPath: 'polygon(3px 0, 100% 0, calc(100% - 3px) 100%, 0 100%)' }}>
                  <div className="absolute inset-y-0 left-0" style={{ width: `${fill * 100}%`, background: i === SEASON_TIERS - 1 ? 'var(--color-warn)' : 'var(--color-cyan)' }} />
                </div>
                <span className="num text-[9px] text-dim">{i + 1}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-mute">Каждый уровень — {TIER_XP} XP. Пройди все {SEASON_TIERS} до конца месяца, и награда сезона откроется навсегда.</p>

        <div className={cx('mt-4 flex items-center gap-4 border p-3', s.complete ? 'border-warn/60 bg-warn/10' : 'border-line2')}>
          <RewardPreview reward={s.reward} className="size-14" />
          <div className="min-w-0 flex-1">
            <div className="label">Награда сезона · {REWARD_KIND_RU[s.reward.kind]}</div>
            <div className="font-display text-lg font-semibold">{s.reward.name}</div>
            <div className="text-xs text-mute">{s.complete ? 'Открыта. Выбери её в арсенале ниже.' : `Откроется на ${SEASON_TIERS}-м уровне сезона`}</div>
          </div>
          {s.complete ? <Check className="size-5 text-warn" /> : <Lock className="size-5 text-dim" />}
        </div>
      </div>
    </Panel>
  );
}

export function RewardPreview({ reward, className }: { reward: Reward; className?: string }) {
  if (reward.kind === 'accent')
    return (
      <span className={cx('flex items-center justify-center', className)}>
        <span className="block size-[70%] rounded-full" style={{ background: reward.hex, boxShadow: `0 0 18px ${reward.hex}` }} />
      </span>
    );
  if (reward.kind === 'emblem') return <RewardEmblem id={reward.id} className={className} />;
  return (
    <span className={cx('flex items-center justify-center gap-[3px]', className)}>
      {[0.5, 0.9, 0.65, 1, 0.4].map((h, i) => (
        <span key={i} className="eq-bar block w-[9%] rounded-sm bg-cyan" style={{ height: `${h * 60}%`, animationDelay: `${i * 0.12}s` }} />
      ))}
    </span>
  );
}

// ───────── Арсенал наград ─────────
const SETTING_KEY: Record<RewardKind, 'accent' | 'emblem' | 'musicTheme'> = { accent: 'accent', emblem: 'emblem', music: 'musicTheme' };
const KIND_ICON: Record<RewardKind, ReactNode> = { accent: <Palette className="size-4" />, emblem: <Shield className="size-4" />, music: <Music2 className="size-4" /> };

function Arsenal() {
  const p = useProgress();
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);

  /** Номер ближайшего сезона, в котором можно получить награду */
  const seasonFor = (r: Reward) => {
    const idx = REWARDS.indexOf(r);
    let n = p.season.number;
    if (p.season.complete || p.season.reward.id !== r.id) n++;
    while ((n - 1) % REWARDS.length !== idx) n++;
    return n;
  };

  const kinds: RewardKind[] = ['accent', 'emblem', 'music'];
  return (
    <Panel className="lg:col-span-12" delay={0.18}>
      <PanelHeader code="E" title="Арсенал наград" right={<span className="label">Открыто {p.unlocked.size} из {REWARDS.length}</span>} />
      <div className="grid grid-cols-1 gap-5 px-4 pb-5 sm:px-5 lg:grid-cols-3">
        {kinds.map((k) => {
          const key = SETTING_KEY[k];
          const current = settings[key];
          const items: (Reward | null)[] = [null, ...REWARDS.filter((r) => r.kind === k)];
          return (
            <div key={k}>
              <div className="label mb-2 flex items-center gap-2">
                {KIND_ICON[k]} {REWARD_KIND_RU[k]}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {items.map((r) => {
                  const id = r?.id ?? 'DEFAULT';
                  const open = !r || p.unlocked.has(r.id);
                  const active = current === id;
                  return (
                    <button
                      key={id}
                      disabled={!open}
                      onClick={() => {
                        if (active) return;
                        update({ [key]: id });
                        toast({ title: r ? `Применено: ${r.name}` : 'Возвращено стандартное', tone: 'success' });
                      }}
                      className={cx(
                        'arena-card group relative flex items-center gap-3 border p-2.5 text-left transition-colors',
                        active ? 'border-cyan bg-cyan/10' : open ? 'border-line2 hover:border-line' : 'cursor-not-allowed border-line2 opacity-50',
                      )}
                    >
                      {r ? <RewardPreview reward={r} className="size-10 shrink-0" /> : <DefaultPreview kind={k} />}
                      <span className="min-w-0">
                        <span className="block text-sm leading-4 font-medium">{r?.name ?? 'Стандарт'}</span>
                        <span className="block text-[11px] text-mute">{active ? 'Выбрано' : open ? 'Применить' : `Сезон ${seasonFor(r!)}`}</span>
                      </span>
                      {!open && <Lock className="absolute top-2 right-2 size-3.5 text-dim" />}
                      {active && <Check className="absolute top-2 right-2 size-3.5 text-cyan" />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function DefaultPreview({ kind }: { kind: RewardKind }) {
  if (kind === 'emblem') return <RewardEmblem id="DEFAULT" className="size-10 shrink-0" />;
  if (kind === 'accent')
    return (
      <span className="flex size-10 shrink-0 items-center justify-center">
        <span className="block size-7 rounded-full border-2 border-line" style={{ background: 'var(--style-accent, var(--color-cyan))' }} />
      </span>
    );
  return (
    <span className="flex size-10 shrink-0 items-center justify-center text-mute">
      <Music2 className="size-5" />
    </span>
  );
}

// ───────── Опыт ─────────
function XpPanel() {
  const p = useProgress();
  const rules: [string, string][] = [
    ['Обязательная задача', `+${XP_RULES.REQUIRED}`],
    ['Дополнительная задача', `+${XP_RULES.OPTIONAL}`],
    ['Долгосрочная задача', `+${XP_RULES.LONG_TERM}`],
    ['Высокий / критичный приоритет', `+${XP_RULES.HIGH_BONUS} / +${XP_RULES.CRITICAL_BONUS}`],
    ['День взят: все обязательные', `+${XP_RULES.DAY_SECURED}`],
    ['Фокус', `+1 за ${XP_RULES.FOCUS_MINUTES_PER_XP} мин`],
    ['Отметка привычки', `+${XP_RULES.HABIT}`],
    ['Испытание недели / все три', `+${XP_RULES.CHALLENGE} / +${XP_RULES.WEEK_SWEEP}`],
  ];
  return (
    <Panel className="lg:col-span-12" delay={0.22}>
      <PanelHeader code="F" title="Опыт" />
      <div className="grid grid-cols-1 gap-6 px-4 pb-5 sm:px-5 lg:grid-cols-2">
        <div>
          <div className="label mb-2">Как начисляется</div>
          <dl className="divide-y divide-line2 text-sm">
            {rules.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="text-mute">{k}</dt>
                <dd className="num text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-dim">
            Лимит в день: {XP_RULES.TASK_DAILY_CAP} XP за задачи и {XP_RULES.FOCUS_DAILY_CAP} XP за фокус. Если снять отметку о выполнении, опыт за задачу пропадёт.
          </p>
        </div>
        <div>
          <div className="label mb-2">Последние начисления</div>
          {p.log.length ? (
            <ul className="divide-y divide-line2 text-sm">
              {p.log.slice(0, 12).map((e, i) => (
                <li key={i} className="flex items-center gap-3 py-2">
                  <span className="num w-14 shrink-0 text-xs text-dim">{fmtShort(e.date)}</span>
                  <span className="min-w-0 flex-1 truncate">{e.label}</span>
                  <span className="num shrink-0 text-warn">+{e.xp}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-md border border-dashed border-line2 p-6 text-center text-sm text-mute">
              Выполни первую задачу — здесь появится опыт.
              <div className="mt-3">
                <Button size="sm" onClick={() => (window.location.hash = '#/today')}>
                  К задачам на сегодня
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
