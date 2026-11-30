import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useReducedMotion } from '../../hooks';
import { holdBriefing, musicStinger } from '../../lib/music';
import { sfx } from '../../lib/sfx';
import { nowParts } from '../../lib/time';
import type { DebriefSceneProps, MissionSceneProps } from './MissionIntro';
import type { HudMessage, RouteCurtainProps } from './index';

// ═════════════════════════════════════════════════════════════
// ARENA — второй стиль: арена королевской битвы.
// Косые красные «срезы» вместо шторок, жирный курсив, карточки-испытания,
// экран победителя с лучами и искрами. Всё оригинальное.
// ═════════════════════════════════════════════════════════════

const EXPO = [0.16, 1, 0.3, 1] as const;
const SNAP = [0.7, 0, 0.2, 1] as const;

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Косой срез, пересекающий экран справа налево */
const SLASH = {
  from: 'polygon(120% 0%, 140% 0%, 120% 100%, 100% 100%)',
  full: 'polygon(-20% 0%, 140% 0%, 120% 100%, -40% 100%)',
  out: 'polygon(-40% 0%, -20% 0%, -40% 100%, -60% 100%)',
};

// ───────── Мелкие элементы ─────────

/** Эмблема операции: щит-шеврон со стрелой (оригинальный знак) */
export function ArenaEmblem({ className, mono }: { className?: string; mono?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M24 2 L44 10 L44 26 C44 36 35 43 24 46 C13 43 4 36 4 26 L4 10 Z" fill={mono ? 'none' : 'rgb(var(--accent-rgb))'} stroke={mono ? 'currentColor' : 'none'} strokeWidth="2" />
      <path d="M24 9 L37 15 L37 26 C37 33 31 38 24 40.5 C17 38 11 33 11 26 L11 15 Z" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.2" />
      <path d="M24 12 L33 32 L27.5 32 L24 24.5 L20.5 32 L15 32 Z" fill="#fff" />
      <path d="M16 35 H32" stroke="#fff" strokeWidth="2.4" />
    </svg>
  );
}

/** Бегущие шевроны »»» */
export function Chevrons({ className }: { className?: string }) {
  return (
    <span className={`arena-chev inline-flex items-center gap-[1px] ${className ?? ''}`} aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="inline-block h-3 w-2 bg-current [clip-path:polygon(0_0,45%_0,100%_50%,45%_100%,0_100%,55%_50%)]" />
      ))}
    </span>
  );
}

/** Скошенная плашка */
export function SkewTag({ children, className, style, cut = 8 }: { children: ReactNode; className?: string; style?: CSSProperties; cut?: number }) {
  return (
    <span className={`arena-skew inline-flex items-center gap-2 px-3.5 py-1 font-display text-[12px] font-bold tracking-[0.16em] uppercase ${className ?? ''}`} style={{ ['--cut' as string]: `${cut}px`, ...style }}>
      {children}
    </span>
  );
}

/** Искры, летящие вверх */
export function Embers({ n = 22, seed = 7, color }: { n?: number; seed?: number; color?: string }) {
  const list = useMemo(() => {
    const r = rand(seed);
    return Array.from({ length: n }, () => ({
      left: `${r() * 100}%`,
      size: 2 + r() * 3,
      d: `${7 + r() * 9}s`,
      delay: `${-r() * 14}s`,
      dx: `${(r() - 0.3) * 160}px`,
      o: 0.3 + r() * 0.6,
    }));
  }, [n, seed]);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {list.map((e, i) => (
        <span
          key={i}
          className="arena-ember"
          style={
            {
              left: e.left,
              width: e.size,
              height: e.size,
              '--d': e.d,
              '--delay': e.delay,
              '--dx': e.dx,
              '--o': e.o,
              ...(color ? { '--ember': color } : {}),
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Подсчёт чисел внутри строки: «3/5» → 0/0 … 3/5 */
function CountText({ text, delay, className }: { text: string; delay: number; className?: string }) {
  const reduced = useReducedMotion();
  const [p, setP] = useState(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const t = window.setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, (now - start) / 900);
        setP(1 - Math.pow(1 - k, 3));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay * 1000);
    return () => {
      window.clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [delay, reduced]);
  const out = p >= 1 ? text : text.replace(/\d+/g, (d) => String(Math.round(Number(d) * p)));
  return <span className={className}>{out}</span>;
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const iv = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(iv);
  }, []);
  return now;
}

const hh = (n: number) => String(n).padStart(2, '0');

// ───────── Фон приложения ─────────
export function ArenaBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-bg">
      <div className="drift-a absolute -bottom-[35%] -left-[15%] h-[85vh] w-[70vw] rounded-full bg-[radial-gradient(closest-side,rgb(var(--accent-rgb)/0.16),transparent)] blur-2xl" />
      <div className="drift-b absolute -top-[30%] right-[-10%] h-[75vh] w-[60vw] rounded-full bg-[radial-gradient(closest-side,rgb(255_150_60/0.08),transparent)] blur-2xl" />
      <div className="bg-grid absolute inset-0" />
      {/* Косые световые полосы */}
      <div className="absolute -top-1/4 left-[58%] h-[150%] w-[22vw] -skew-x-[24deg] bg-gradient-to-b from-white/[0.035] via-white/[0.01] to-transparent" />
      <div className="absolute -top-1/4 left-[66%] h-[150%] w-[5vw] -skew-x-[24deg] bg-gradient-to-b from-[rgb(var(--accent-rgb)/0.06)] to-transparent" />
      <Embers n={14} seed={11} />
      <div className="absolute top-0 right-0 left-0 h-[2px] bg-gradient-to-r from-cyan via-[#ff8a3d]/60 to-transparent" />
    </div>
  );
}

// ───────── Переход между разделами ─────────
export function ArenaCurtain({ phase, num, total, title, ru, brief, full = true }: RouteCurtainProps) {
  const covering = phase === 'cover';
  const words = useMemo(() => title.split(' '), [title]);
  const segs = 14;

  useEffect(() => {
    if (phase !== 'cover') return;
    sfx.whoosh();
    if (!full) return;
    musicStinger('section');
    const t = window.setTimeout(() => sfx.lock(), 620);
    return () => window.clearTimeout(t);
  }, [phase, full]);

  const slash = (delay: number) => ({
    initial: { clipPath: SLASH.from },
    animate: { clipPath: covering ? SLASH.full : SLASH.out },
    transition: { duration: covering ? 0.5 : 0.55, ease: SNAP, delay: covering ? delay : 0.12 - delay },
  });

  return (
    <AnimatePresence>
      {phase !== 'idle' && (
        <motion.div key="arena-curtain" className="pointer-events-none fixed inset-0 z-[140] overflow-hidden" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.01 } }}>
          <motion.div className="absolute inset-0 bg-cyan" {...slash(0)} />
          <motion.div className="absolute inset-0 bg-white" {...slash(0.05)} />
          <motion.div className="absolute inset-0 overflow-hidden bg-bg" {...slash(0.09)}>
            <div className="bg-grid absolute inset-0" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_15%_90%,rgb(var(--accent-rgb)/0.28),transparent_55%)]" />
            <div className="absolute -top-1/4 left-[48%] h-[150%] w-[30vw] -skew-x-[24deg] bg-gradient-to-b from-white/[0.05] to-transparent" />

            <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: covering ? 1 : 0 }} transition={{ duration: covering ? 0.2 : 0.12, delay: covering ? 0.3 : 0 }}>
              {full && (
                <>
                  {/* скоростные линии */}
                  {[18, 34, 61, 77, 88].map((top, i) => (
                    <motion.span
                      key={top}
                      className="absolute h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
                      style={{ top: `${top}%`, width: `${30 + i * 8}vw` }}
                      initial={{ left: '110%' }}
                      animate={{ left: '-60%' }}
                      transition={{ duration: 0.7 + i * 0.08, ease: 'easeIn', delay: 0.3 + i * 0.05 }}
                    />
                  ))}
                  {/* огромный номер сектора */}
                  <motion.div
                    className="index-outline font-display absolute top-1/2 -right-6 -translate-y-1/2 text-[clamp(200px,40vw,560px)] leading-none font-black italic"
                    initial={{ x: 200, skewX: -12, opacity: 0 }}
                    animate={{ x: covering ? 0 : -80, skewX: 0, opacity: covering ? 1 : 0 }}
                    transition={{ duration: 0.8, ease: EXPO, delay: covering ? 0.32 : 0 }}
                  >
                    {String(num).padStart(2, '0')}
                  </motion.div>
                  {/* кольцо зоны */}
                  <div className="absolute top-24 right-6 flex items-center gap-3 sm:right-14">
                    <div className="text-right font-display text-[11px] leading-4 font-semibold tracking-[0.18em] text-ink/60 uppercase">
                      <div>Зона высадки</div>
                      <div className="text-cyan">
                        {String(num).padStart(2, '0')} из {String(total).padStart(2, '0')}
                      </div>
                    </div>
                    <span className="relative flex size-9 items-center justify-center">
                      <span className="absolute inset-0 rounded-full border border-white/25" />
                      <span className="arena-ring absolute inset-1 rounded-full border-2 border-cyan" />
                      <span className="size-1.5 rounded-full bg-white" />
                    </span>
                  </div>
                </>
              )}

              <div className="absolute bottom-12 left-6 max-w-[calc(100vw-48px)] sm:bottom-16 sm:left-14">
                <motion.div className="mb-3 flex items-center gap-3" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, ease: EXPO, delay: 0.32 }}>
                  <SkewTag className="bg-cyan text-white">
                    Сектор {String(num).padStart(2, '0')} / {String(total).padStart(2, '0')}
                  </SkewTag>
                  <Chevrons className="text-cyan" />
                  <span className="font-display text-[12px] font-semibold tracking-[0.2em] text-ink/55 uppercase">Высадка</span>
                </motion.div>
                <div className="flex flex-wrap gap-x-[0.25em]">
                  {words.map((w, i) => (
                    <span key={i} className="inline-block overflow-hidden pr-[0.08em]">
                      <motion.span
                        className="font-display inline-block text-[52px] leading-[0.95] font-black tracking-[-0.01em] text-ink uppercase italic sm:text-[112px]"
                        initial={{ y: '105%', skewY: 8 }}
                        animate={{ y: covering ? '0%' : '-105%', skewY: 0 }}
                        transition={{ duration: 0.5, ease: EXPO, delay: (covering ? 0.34 : 0) + i * 0.06 }}
                      >
                        {w}
                      </motion.span>
                    </span>
                  ))}
                </div>
                {full && ru && (
                  <motion.div
                    className="font-display mt-1 text-[18px] font-bold tracking-[0.2em] text-cyan uppercase italic sm:text-[26px]"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: covering ? 1 : 0, x: 0 }}
                    transition={{ duration: 0.4, ease: EXPO, delay: covering ? 0.5 : 0 }}
                  >
                    {ru}
                  </motion.div>
                )}
                {full && brief && covering && (
                  <motion.p className="mt-3 max-w-xl border-l-2 border-cyan pl-3 text-[13px] leading-5 text-ink/75 sm:text-[14px]" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.62, duration: 0.4 }}>
                    {brief}
                  </motion.p>
                )}
                <div className="mt-5 flex w-[min(460px,82vw)] gap-1">
                  {Array.from({ length: segs }).map((_, i) => (
                    <motion.span
                      key={i}
                      className="arena-skew h-2 flex-1"
                      style={{ ['--cut' as string]: '4px' }}
                      initial={{ backgroundColor: 'rgb(255 255 255 / 0.1)' }}
                      animate={{ backgroundColor: covering ? (i === segs - 1 ? '#ffffff' : 'rgb(var(--accent-rgb))') : 'rgb(255 255 255 / 0.1)' }}
                      transition={{ duration: 0.05, delay: covering ? 0.35 + i * (full ? 0.045 : 0.018) : 0 }}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ───────── Интро миссии / экран загрузки ─────────
export function ArenaMissionScene({ kicker, code, title, subtitle, lines, objectives = [], footer, sound = true, skipHint }: MissionSceneProps) {
  const reduced = useReducedMotion();
  const clock = useClock();
  useEffect(() => holdBriefing(), []);
  useEffect(() => {
    if (sound) sfx.title();
    musicStinger('mission');
  }, [sound]);

  const linesStart = 0.95;
  const objStart = linesStart + lines.length * 0.16 + 0.25;
  useEffect(() => {
    if (!sound || reduced) return;
    const timers = [
      ...lines.map((_, i) => window.setTimeout(() => sfx.type(), (linesStart + i * 0.16) * 1000)),
      ...objectives.slice(0, 5).map((_, i) => window.setTimeout(() => sfx.hover(), (objStart + i * 0.14) * 1000)),
    ];
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const d = (s: number) => (reduced ? 0 : s);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#08090b] text-ink">
      <div className="bg-grid absolute inset-0 opacity-80" />
      {/* красная косая плита */}
      <motion.div
        className="absolute inset-y-0 -left-[10%] w-[62%] origin-bottom-left -skew-x-[16deg] bg-gradient-to-br from-[rgb(var(--accent-rgb)/0.55)] via-[rgb(var(--accent-rgb)/0.18)] to-transparent"
        initial={reduced ? false : { x: '-110%' }}
        animate={{ x: 0 }}
        transition={{ duration: 0.7, ease: SNAP }}
      />
      <motion.div
        className="absolute inset-y-0 left-[44%] w-[3px] -skew-x-[16deg] bg-white/70 shadow-[0_0_24px_rgba(255,255,255,0.6)]"
        initial={reduced ? false : { opacity: 0, x: -200 }}
        animate={{ opacity: [0, 1, 0.35], x: 0 }}
        transition={{ duration: 0.8, ease: SNAP, delay: 0.1 }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgb(255_140_60/0.12),transparent_50%)]" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/40" />
      <Embers n={26} seed={3} />
      {/* огромное слово на фоне */}
      <motion.div
        className="font-display pointer-events-none absolute top-[12%] left-0 text-[clamp(120px,22vw,320px)] leading-none font-black whitespace-nowrap text-white/[0.035] uppercase italic select-none"
        initial={{ x: '10%' }}
        animate={{ x: '-25%' }}
        transition={{ duration: 14, ease: 'linear' }}
      >
        {kicker} · {kicker}
      </motion.div>

      {/* верх */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-5 sm:p-10">
        <motion.div className="flex items-center gap-3" initial={reduced ? false : { opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EXPO, delay: 0.2 }}>
          <ArenaEmblem className="size-11 drop-shadow-[0_0_16px_rgb(var(--accent-rgb)/0.6)]" />
          <div>
            <SkewTag className="bg-cyan text-white">{kicker}</SkewTag>
            {code && <div className="font-display mt-1 pl-1 text-[11px] font-semibold tracking-[0.18em] text-ink/55 uppercase">{code}</div>}
          </div>
        </motion.div>
        <div className="font-display flex flex-col items-end gap-1 text-[12px] font-semibold tracking-[0.16em] text-ink/70 uppercase">
          <SkewTag className="bg-white/10 text-ink" cut={6}>
            <span className="size-1.5 animate-pulse rounded-full bg-cyan" /> В эфире
          </SkewTag>
          <span className="num pr-1">
            {hh(clock.getHours())}:{hh(clock.getMinutes())}:{hh(clock.getSeconds())}
          </span>
        </div>
      </div>

      {/* центр: заголовок, строки, испытания */}
      <div className={`absolute inset-x-0 bottom-0 flex flex-col gap-6 p-5 sm:p-10 lg:flex-row lg:items-end lg:justify-between ${footer ? 'pb-20 sm:pb-24' : 'pb-10 sm:pb-14'}`}>
        <div className="max-w-[780px] min-w-0">
          <motion.h1
            className="font-display text-[clamp(44px,8.5vw,124px)] leading-[0.88] font-black tracking-[-0.01em] uppercase italic"
            style={{ textShadow: '0 6px 40px rgb(0 0 0 / 0.6)' }}
            initial={reduced ? false : { opacity: 0, x: -120, skewX: -18 }}
            animate={{ opacity: 1, x: 0, skewX: 0 }}
            transition={{ duration: 0.75, ease: EXPO, delay: 0.35 }}
          >
            {title}
          </motion.h1>
          {subtitle && (
            <motion.div className="mt-3" initial={reduced ? false : { opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease: EXPO, delay: 0.6 }}>
              <SkewTag className="bg-white text-[#0a0b0e]" cut={10}>
                {subtitle}
              </SkewTag>
            </motion.div>
          )}
          <ul className="mt-5 flex flex-col gap-1.5">
            {lines.map((l, i) => (
              <motion.li
                key={i}
                className={`flex items-start gap-2.5 text-[13px] leading-5 sm:text-[15px] sm:leading-6 ${i === 0 ? 'font-semibold text-ink' : 'text-ink/80'}`}
                initial={reduced ? false : { opacity: 0, x: -24, clipPath: 'inset(0 100% 0 0)' }}
                animate={{ opacity: 1, x: 0, clipPath: 'inset(0 0% 0 0)' }}
                transition={{ duration: 0.45, ease: EXPO, delay: d(linesStart + i * 0.16) }}
              >
                <span className="mt-1.5 h-2.5 w-1.5 shrink-0 bg-cyan [clip-path:polygon(0_0,100%_50%,0_100%)] sm:mt-2" />
                <span className="min-w-0">{l}</span>
              </motion.li>
            ))}
          </ul>
        </div>

        {objectives.length > 0 && (
          <div className="w-full shrink-0 lg:w-[380px]">
            <motion.div
              className="font-display mb-2 flex items-center gap-2 text-[14px] font-bold tracking-[0.18em] text-ink uppercase"
              initial={reduced ? false : { opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, ease: EXPO, delay: d(objStart - 0.15) }}
            >
              <Chevrons className="text-cyan" /> Испытания дня
              <span className="ml-auto text-[12px] text-ink/50">0/{objectives.length}</span>
            </motion.div>
            <ul className="flex flex-col gap-1.5">
              {objectives.slice(0, 5).map((o, i) => (
                <motion.li
                  key={i}
                  className={`arena-skew relative items-center gap-3 bg-[#15171c]/90 py-2.5 pr-5 pl-5 ${i >= 3 ? 'hidden sm:flex' : 'flex'}`}
                  style={{ ['--cut' as string]: '10px' }}
                  initial={reduced ? false : { opacity: 0, x: 80 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.45, ease: EXPO, delay: d(objStart + i * 0.14) }}
                >
                  <span className="absolute inset-y-0 left-0 w-[14px] bg-cyan [clip-path:polygon(10px_0,100%_0,4px_100%,0_100%,0_0)]" />
                  <span className="font-display w-6 shrink-0 text-[13px] font-bold text-cyan italic">{String(i + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink sm:text-[14px]">{o}</span>
                  <span className="font-display shrink-0 text-[12px] font-semibold text-ink/45">0/1</span>
                </motion.li>
              ))}
              {objectives.length > 5 && <li className="font-display pl-5 text-[12px] font-semibold tracking-[0.1em] text-ink/45 uppercase">+ ещё {objectives.length - 5}</li>}
            </ul>
          </div>
        )}
      </div>

      {footer && <div className="absolute inset-x-0 bottom-0">{footer}</div>}
      {skipHint && <div className="font-display absolute right-5 bottom-3 text-[11px] font-semibold tracking-[0.18em] text-ink/45 uppercase sm:right-10">{skipHint}</div>}
    </div>
  );
}

/** Нижняя полоса загрузки для прелоадера */
export function ArenaLoadBar({ count, ready, tip }: { count: number; ready: boolean; tip?: string }) {
  const segs = 24;
  const lit = Math.round((count / 100) * segs);
  return (
    <div className="px-5 pb-4 sm:px-10">
      <div className="font-display mb-2 flex items-end justify-between gap-4 text-[12px] font-semibold tracking-[0.16em] text-ink/60 uppercase">
        <span className="min-w-0 truncate normal-case tracking-[0.04em]">
          <span className="mr-2 text-cyan uppercase">Совет</span>
          {tip}
        </span>
        <span className="shrink-0">{count < 100 || !ready ? 'Подготовка к высадке' : 'Готово — пробел или клик'}</span>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1">
          {Array.from({ length: segs }).map((_, i) => (
            <span key={i} className="arena-skew h-2.5 flex-1" style={{ ['--cut' as string]: '4px', background: i < lit ? (i === lit - 1 ? '#fff' : 'rgb(var(--accent-rgb))') : 'rgb(255 255 255 / 0.08)' }} />
          ))}
        </div>
        <span className="font-display num w-14 text-right text-[22px] font-black text-ink italic">{count}%</span>
      </div>
    </div>
  );
}

// ───────── Экран победы ─────────
export function ArenaDebriefScene({ kicker, title, subtitle, tone = 'ok', stats, objectives = [], sound = true }: DebriefSceneProps) {
  const reduced = useReducedMotion();
  const gold = tone === 'ok';
  const accent = gold ? '255 178 46' : 'var(--accent-rgb)';
  const statsStart = 0.9;
  const objStart = statsStart + stats.length * 0.12 + 0.3;
  const d = (s: number) => (reduced ? 0 : s);

  useEffect(() => {
    musicStinger('victory');
    return holdBriefing();
  }, []);
  useEffect(() => {
    if (!sound) return;
    sfx.title();
    if (reduced) return;
    const timers = [
      ...stats.map((_, i) => window.setTimeout(() => sfx.select(), (statsStart + i * 0.12) * 1000)),
      window.setTimeout(() => sfx.objective(), (objStart + Math.min(objectives.length, 5) * 0.12 + 0.2) * 1000),
    ];
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#07080a] text-ink">
      <div className="arena-rays" style={{ ['--ray' as string]: gold ? '255 178 46' : '242 64 47' }} />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgb(var(--accent-rgb)/0.22),transparent_60%)]" />
      <div className="bg-grid absolute inset-0 opacity-60" />
      <Embers n={34} seed={21} color={gold ? '255 190 80' : undefined} />
      {/* вспышка */}
      {!reduced && <motion.div className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 0.85 }} animate={{ opacity: 0 }} transition={{ duration: 0.6, ease: 'easeOut', delay: 0.15 }} />}

      <div className="absolute inset-x-0 top-0 flex items-start justify-between p-5 sm:p-10">
        <motion.div initial={reduced ? false : { opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          <SkewTag className="bg-cyan text-white">{kicker}</SkewTag>
        </motion.div>
        <ArenaEmblem className="size-10 opacity-90" />
      </div>

      <motion.div
        className="relative flex h-full flex-col items-center justify-center gap-7 overflow-y-auto px-5 pt-20 pb-12 text-center sm:px-10"
        animate={reduced ? {} : { x: [0, -10, 8, -5, 3, 0], y: [0, 6, -4, 2, 0, 0] }}
        transition={{ duration: 0.45, delay: 0.15 }}
      >
        <div>
          <motion.div
            className="font-display mb-1 text-[clamp(14px,1.8vw,20px)] font-bold tracking-[0.4em] uppercase"
            style={{ color: `rgb(${accent})` }}
            initial={reduced ? false : { opacity: 0, letterSpacing: '1em' }}
            animate={{ opacity: 1, letterSpacing: '0.4em' }}
            transition={{ duration: 0.8, ease: EXPO, delay: 0.3 }}
          >
            {gold ? 'Победа' : 'Итоги'}
          </motion.div>
          <motion.h1
            className="font-display text-[clamp(46px,10vw,150px)] leading-[0.86] font-black tracking-[-0.01em] uppercase italic"
            style={{
              backgroundImage: gold ? 'linear-gradient(180deg, #fff 30%, rgb(255 205 110) 100%)' : 'linear-gradient(180deg, #fff 40%, rgb(255 170 150) 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: `drop-shadow(0 0 30px rgb(${gold ? '255 178 46' : '242 64 47'} / 0.45))`,
            }}
            initial={reduced ? false : { opacity: 0, scale: 1.7, skewX: -10 }}
            animate={{ opacity: 1, scale: 1, skewX: 0 }}
            transition={{ duration: 0.4, ease: [0.2, 0.9, 0.3, 1.2] }}
          >
            {title}
          </motion.h1>
          {subtitle && (
            <motion.div className="mt-4" initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.4, ease: EXPO }}>
              <SkewTag className="bg-white text-[13px] text-[#0a0b0e] sm:text-[15px]" cut={10}>
                {subtitle}
              </SkewTag>
            </motion.div>
          )}
        </div>

        <div className="grid w-full max-w-4xl grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {stats.map(([k, v], i) => (
            <motion.div
              key={k}
              className="arena-skew relative flex flex-col items-start bg-[#15171c]/90 px-6 py-3 text-left sm:py-4"
              style={{ ['--cut' as string]: '14px' }}
              initial={reduced ? false : { opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EXPO, delay: d(statsStart + i * 0.12) }}
            >
              <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: `rgb(${accent})` }} />
              <span className="font-display text-[11px] font-semibold tracking-[0.16em] text-ink/55 uppercase sm:text-[12px]">{k}</span>
              <CountText text={v} delay={d(statsStart + i * 0.12)} className="font-display mt-0.5 truncate text-[24px] leading-tight font-black italic sm:text-[32px]" />
            </motion.div>
          ))}
        </div>

        {objectives.length > 0 && (
          <motion.ul className="flex w-full max-w-2xl flex-col gap-1.5 text-left" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: d(objStart - 0.1) }}>
            {objectives.slice(0, 5).map((o, i) => (
              <motion.li
                key={i}
                className="flex items-center gap-3 border-b border-white/[0.07] py-1.5 text-[14px]"
                initial={reduced ? false : { opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35, ease: EXPO, delay: d(objStart + i * 0.12) }}
              >
                <span className="arena-skew flex h-5 w-7 shrink-0 items-center justify-center" style={{ ['--cut' as string]: '4px', background: o.done ? `rgb(${accent})` : 'rgb(255 255 255 / 0.1)' }}>
                  {o.done && (
                    <svg viewBox="0 0 24 24" className="size-3.5">
                      <path d="M4 12.5l5 5L20 6.5" fill="none" stroke={gold ? '#0a0b0e' : '#fff'} strokeWidth="3.5" />
                    </svg>
                  )}
                </span>
                <span className={`min-w-0 truncate ${o.done ? 'text-ink/60' : 'text-ink'}`}>{o.text}</span>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </motion.div>
      <div className="font-display absolute right-5 bottom-3 text-[11px] font-semibold tracking-[0.18em] text-ink/45 uppercase sm:right-10">Пробел / клик — продолжить</div>
    </div>
  );
}

// ───────── Уведомление «задача выполнена» ─────────
export function ArenaBanner({ message }: { message: HudMessage | null }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-[96] flex justify-center px-4" aria-live="polite">
      <AnimatePresence mode="wait">
        {message && (
          <motion.div
            key={message.id}
            className="relative flex max-w-[min(560px,92vw)] items-stretch"
            initial={{ opacity: 0, x: -80, skewX: -14 }}
            animate={{ opacity: 1, x: 0, skewX: 0 }}
            exit={{ opacity: 0, x: 80, transition: { duration: 0.25, ease: 'easeIn' } }}
            transition={{ duration: 0.4, ease: EXPO }}
          >
            <div className="arena-skew flex w-14 shrink-0 items-center justify-center" style={{ ['--cut' as string]: '12px', background: message.tone === 'warn' ? 'var(--color-warn)' : 'rgb(var(--accent-rgb))' }}>
              <svg viewBox="0 0 24 24" className="size-6">
                <path d="M4 12.5l5 5L20 6.5" fill="none" stroke="#fff" strokeWidth="3.4" />
              </svg>
            </div>
            <div className="arena-skew relative -ml-2 min-w-0 overflow-hidden bg-[#121419]/95 py-2.5 pr-8 pl-6 shadow-[0_20px_40px_-12px_rgb(0_0_0/0.8)]" style={{ ['--cut' as string]: '12px' }}>
              <motion.span className="absolute inset-0 bg-white" initial={{ opacity: 0.7 }} animate={{ opacity: 0 }} transition={{ duration: 0.45 }} />
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-cyan to-transparent" />
              <div className="font-display text-[11px] font-bold tracking-[0.22em] text-cyan uppercase">{message.kicker}</div>
              <div className="font-display text-[24px] leading-tight font-black tracking-[0.01em] text-ink uppercase italic sm:text-[30px]">{message.title}</div>
              {message.sub && <div className="max-w-md truncate text-[13px] text-ink/65">{message.sub}</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ───────── HUD поверх экрана: кольцо дня ─────────
export function ArenaHud() {
  const [left, setLeft] = useState(() => secondsToMidnight());
  useEffect(() => {
    const iv = window.setInterval(() => setLeft(secondsToMidnight()), 1000);
    return () => window.clearInterval(iv);
  }, []);
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  const corner = 'absolute h-[2px] w-6 bg-cyan/70';
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[95] hidden md:block">
      <span className={`${corner} top-2 left-2`} />
      <span className="absolute top-2 left-2 h-6 w-[2px] bg-cyan/70" />
      <span className={`${corner} right-2 bottom-2`} />
      <span className="absolute right-2 bottom-2 h-6 w-[2px] bg-cyan/70" />
      <div className="arena-skew absolute right-8 bottom-3 flex items-center gap-2.5 bg-black/75 py-1 pr-5 pl-4 backdrop-blur-sm" style={{ ['--cut' as string]: '8px' }}>
        <span className="relative flex size-6 items-center justify-center">
          <span className="absolute inset-0 rounded-full border border-white/25" />
          <span className="arena-ring absolute inset-[3px] rounded-full border-2 border-cyan" />
        </span>
        <div className="font-display text-[10px] leading-3 font-semibold tracking-[0.16em] uppercase">
          <div className="text-ink/50">Кольцо дня сужается</div>
          <div className="num text-[13px] leading-4 text-ink">
            {hh(h)}:{hh(m)}:{hh(s)}
          </div>
        </div>
      </div>
    </div>
  );
}

function secondsToMidnight() {
  const n = nowParts();
  return Math.max(0, 86400 - (n.hour * 3600 + n.minute * 60 + n.seconds));
}
