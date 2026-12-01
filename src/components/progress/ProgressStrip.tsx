import { ArrowRight, Flame, ShieldCheck, Shield } from 'lucide-react';
import { navigate } from '../../hooks';
import { SEASON_TIERS } from '../../lib/progress';
import { plural } from '../../lib/time';
import { Panel, ProgressBar, cx } from '../ui';
import { RankInsignia } from './Insignia';
import { useProgress } from './useProgress';

/** Короткая сводка прогресса для главной: звание, серия, сезон, испытания */
export function ProgressStrip() {
  const p = useProgress();
  const done = p.challenges.filter((c) => c.done).length;
  return (
    <Panel delay={0.05}>
      <button onClick={() => navigate('progress')} className="grid w-full grid-cols-2 gap-x-4 gap-y-5 p-4 text-left sm:p-5 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr_auto] lg:items-center" aria-label="Открыть прогресс">
        <div className="col-span-2 flex items-center gap-3 lg:col-span-1">
          <RankInsignia index={p.rank.index} className="size-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="label">Звание</div>
            <div className="font-display truncate text-lg leading-6 font-semibold">{p.rank.name}</div>
            <ProgressBar value={p.rankPct * 100} className="mt-1.5" />
            <div className="num mt-1 text-[11px] text-mute">{p.nextRank ? `${p.totalXp} / ${p.nextRank.xp} XP` : `${p.totalXp} XP`}</div>
          </div>
        </div>

        <div>
          <div className="label">Серия</div>
          <div className="mt-1 flex items-center gap-2">
            <Flame className={cx('size-6', p.streak ? 'text-warn' : 'text-dim')} />
            <span className="num text-2xl leading-none">{p.streak}</span>
            <span className="text-xs text-mute">{plural(p.streak, ['день', 'дня', 'дней'])}</span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-[11px] text-mute">
            {p.shieldUsedThisWeek ? <Shield className="size-3" /> : <ShieldCheck className="size-3 text-blue" />}
            {p.shieldUsedThisWeek ? 'щит использован' : 'щит готов'}
          </div>
        </div>

        <div>
          <div className="label">Сезон {p.season.number}</div>
          <div className="num mt-1 text-2xl leading-none">
            {p.season.tier}
            <span className="text-sm text-mute">/{SEASON_TIERS}</span>
          </div>
          <div className="mt-1 truncate text-[11px] text-mute">Награда: {p.season.reward.name}</div>
        </div>

        <div className="col-span-2 lg:col-span-1">
          <div className="label mb-1.5">Испытания недели · {done}/3</div>
          <div className="flex flex-col gap-1.5">
            {p.challenges.map((c) => (
              <div key={c.id} className="flex items-center gap-2">
                <span className={cx('min-w-0 flex-1 truncate text-xs', c.done ? 'text-ok' : 'text-mute')}>{c.title}</span>
                <div className="w-16 shrink-0">
                  <ProgressBar value={Math.min(100, (c.progress / c.target) * 100)} color={c.done ? 'var(--color-ok)' : 'var(--color-cyan)'} height={3} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <ArrowRight className="hidden size-5 text-mute lg:block" />
      </button>
    </Panel>
  );
}

/** Значок в верхней панели: звание и серия */
export function ProgressChip() {
  const p = useProgress();
  return (
    <button
      onClick={() => navigate('progress')}
      className="hidden h-9 items-center gap-2 rounded-lg border border-line2 pr-2.5 pl-1.5 hover:border-line sm:flex"
      title={`${p.rank.name} · ${p.totalXp} XP · серия ${p.streak}`}
      aria-label="Прогресс"
    >
      <RankInsignia index={p.rank.index} className="size-7" glow={false} />
      <Flame className={cx('size-3.5', p.streak ? 'text-warn' : 'text-dim')} />
      <span className="num text-sm">{p.streak}</span>
    </button>
  );
}
