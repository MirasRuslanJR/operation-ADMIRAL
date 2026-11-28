import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useReducedMotion } from '../../hooks';
import { sfx } from '../../lib/sfx';
import { lockScroll, unlockScroll } from './scroll';

// ═════════════════════════════════════════════════════════════
// Интро миссии: спутниковый снимок с пошаговым приближением, захват цели,
// заголовок и телетайпные строки брифинга, список задач.
// ═════════════════════════════════════════════════════════════

const EXPO = [0.16, 1, 0.3, 1] as const;
const QUART = [0.76, 0, 0.24, 1] as const;

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Процедурный «спутниковый снимок» местности вокруг цели (центр 800×500) */
export function TerrainMap({ className }: { className?: string }) {
  const geo = useMemo(() => {
    const r = rand(1987);
    const contours: string[] = [];
    const hills: [number, number, number][] = [];
    for (let i = 0; i < 14; i++) hills.push([r() * 1600, r() * 1000, 40 + r() * 90]);
    for (const [cx, cy, base] of hills) {
      const rings = 3 + Math.floor(r() * 5);
      for (let k = 1; k <= rings; k++) {
        const rr0 = (base * k) / rings;
        const ph = r() * 6;
        const pts: string[] = [];
        for (let a = 0; a <= 48; a++) {
          const t = (a / 48) * Math.PI * 2;
          const rr = rr0 * (1 + 0.22 * Math.sin(t * 3 + ph) + 0.1 * Math.sin(t * 7 + ph * 2));
          pts.push(`${(cx + Math.cos(t) * rr * 1.3).toFixed(0)},${(cy + Math.sin(t) * rr).toFixed(0)}`);
        }
        contours.push(pts.join(' '));
      }
    }
    // поля
    const fields: { x: number; y: number; w: number; h: number; o: number }[] = [];
    for (let i = 0; i < 60; i++) {
      const x = r() * 1600;
      const y = r() * 1000;
      if (Math.abs(x - 800) < 140 && Math.abs(y - 500) < 110) continue;
      fields.push({ x, y, w: 30 + r() * 90, h: 20 + r() * 60, o: 0.03 + r() * 0.06 });
    }
    // кварталы у цели
    const blocks: { x: number; y: number; w: number; h: number }[] = [];
    for (let gx = -5; gx <= 5; gx++)
      for (let gy = -3; gy <= 3; gy++) {
        if (r() < 0.25) continue;
        blocks.push({ x: 800 + gx * 22 + r() * 4, y: 500 + gy * 22 + r() * 4, w: 12 + r() * 6, h: 12 + r() * 6 });
      }
    return { contours, fields, blocks };
  }, []);

  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs>
        <radialGradient id="tm-vig" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="rgb(var(--accent-rgb) / 0.10)" />
          <stop offset="100%" stopColor="rgb(0 0 0 / 0)" />
        </radialGradient>
      </defs>
      <rect width="1600" height="1000" fill="#0a0f08" />
      <rect width="1600" height="1000" fill="url(#tm-vig)" />
      {geo.fields.map((f, i) => (
        <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} fill="rgb(var(--accent-rgb))" opacity={f.o * 1.8} transform={`rotate(${(i * 37) % 30 - 15} ${f.x} ${f.y})`} />
      ))}
      {geo.contours.map((p, i) => (
        <polyline key={i} points={p} fill="none" stroke="rgb(var(--accent-rgb) / 0.28)" strokeWidth="1.2" />
      ))}
      {/* река */}
      <path d="M-20 640 C 220 600, 380 720, 620 650 S 980 520, 1180 600 S 1480 700, 1640 660" fill="none" stroke="rgb(var(--blue-rgb) / 0.55)" strokeWidth="5" />
      <path d="M-20 640 C 220 600, 380 720, 620 650 S 980 520, 1180 600 S 1480 700, 1640 660" fill="none" stroke="rgb(var(--blue-rgb) / 0.18)" strokeWidth="14" />
      {/* дороги */}
      <path d="M800 -20 L 800 1020 M -20 500 L 1620 500 M 300 -20 L 760 470 M 840 530 L 1400 1020 M 1500 -20 L 830 480" stroke="rgb(255 255 255 / 0.24)" strokeWidth="2.5" />
      <path d="M560 280 L 1040 280 L 1040 720 L 560 720 Z" fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth="1.5" />
      {/* кварталы */}
      {geo.blocks.map((b, i) => (
        <rect key={i} x={b.x - b.w / 2} y={b.y - b.h / 2} width={b.w} height={b.h} fill="rgb(255 255 255 / 0.22)" />
      ))}
      {/* сетка */}
      {Array.from({ length: 17 }).map((_, i) => (
        <line key={'v' + i} x1={i * 100} y1="0" x2={i * 100} y2="1000" stroke="rgb(var(--accent-rgb) / 0.07)" />
      ))}
      {Array.from({ length: 11 }).map((_, i) => (
        <line key={'h' + i} x1="0" y1={i * 100} x2="1600" y2={i * 100} stroke="rgb(var(--accent-rgb) / 0.07)" />
      ))}
      {Array.from({ length: 17 }).map((_, i) => (
        <text key={'t' + i} x={i * 100 + 4} y="14" fill="rgb(var(--accent-rgb) / 0.35)" fontFamily="JetBrains Mono Variable, monospace" fontSize="10">
          {String(40 + i).padStart(2, '0')}
        </text>
      ))}
      <circle cx="800" cy="500" r="6" fill="var(--color-cyan)" />
    </svg>
  );
}

function useClock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const iv = window.setInterval(() => setT(new Date()), 1000);
    return () => window.clearInterval(iv);
  }, []);
  return t;
}

/** Телетайп со звуком печати */
function TypeLine({ text, delay, className, sound, caret }: { text: string; delay: number; className?: string; sound?: boolean; caret?: boolean }) {
  const reduced = useReducedMotion();
  const [n, setN] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (reduced) {
      setN(text.length);
      return;
    }
    setN(0);
    let i = 0;
    let iv = 0;
    const t = window.setTimeout(() => {
      iv = window.setInterval(() => {
        i++;
        setN(i);
        if (sound && text[i - 1] !== ' ') sfx.type();
        if (i >= text.length) window.clearInterval(iv);
      }, 26);
    }, delay * 1000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(iv);
    };
  }, [text, delay, reduced, sound]);
  return (
    <span className={className} aria-label={text}>
      <span aria-hidden>{text.slice(0, n)}</span>
      {caret && n < text.length && n > 0 && <span className="text-cyan">▌</span>}
    </span>
  );
}

export interface MissionSceneProps {
  kicker: string;
  code?: string;
  title: string;
  subtitle?: string;
  lines: string[];
  objectives?: string[];
  /** нижняя полоса (например, индикатор загрузки) */
  footer?: ReactNode;
  sound?: boolean;
  skipHint?: string;
}

/** Сам экран брифинга (без логики показа) */
export function MissionScene({ kicker, code, title, subtitle, lines, objectives = [], footer, sound = true, skipHint }: MissionSceneProps) {
  const reduced = useReducedMotion();
  const clock = useClock();
  const [locked, setLocked] = useState(reduced);
  const [lat, setLat] = useState('50.2839');
  const [lon, setLon] = useState('57.1670');

  useEffect(() => {
    if (sound) sfx.title();
    if (reduced) return;
    const iv = window.setInterval(() => {
      setLat((50 + Math.random() * 0.9).toFixed(4));
      setLon((57 + Math.random() * 0.9).toFixed(4));
    }, 70);
    const t = window.setTimeout(() => {
      window.clearInterval(iv);
      setLat('50.2839');
      setLon('57.1670');
      setLocked(true);
      if (sound) sfx.lock();
    }, 3300);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(t);
    };
  }, [reduced, sound]);

  const linesStart = 0.9;
  const objStart = linesStart + lines.reduce((a, l) => a + l.length * 0.026 + 0.15, 0) + 0.2;

  // Короткий сигнал при появлении каждой задачи
  useEffect(() => {
    if (!sound || reduced) return;
    const timers = objectives.slice(0, 6).map((_, i) => window.setTimeout(() => sfx.hover(), (objStart + 0.25 + i * 0.18) * 1000));
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const hh = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#050704]">
      {/* спутниковый снимок с пошаговым приближением */}
      <motion.div
        className="absolute inset-0"
        initial={reduced ? false : { scale: 7, opacity: 0, filter: 'blur(6px)' }}
        animate={{ scale: [7, 4.4, 4.4, 2.3, 2.3, 1.35], opacity: 1, filter: ['blur(6px)', 'blur(2px)', 'blur(0px)', 'blur(1.5px)', 'blur(0px)', 'blur(0px)'] }}
        transition={{ duration: 3.3, times: [0, 0.22, 0.38, 0.58, 0.72, 1], ease: 'easeInOut' }}
      >
        <TerrainMap className="size-full" />
      </motion.div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgb(0_0_0/0.75)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/65 via-black/10 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
      {!reduced && (
        <motion.div className="pointer-events-none absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-[rgb(var(--accent-rgb)/0.08)] to-transparent" animate={{ top: ['-10%', '110%'] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }} />
      )}

      {/* прицел захвата цели */}
      <div className="pointer-events-none absolute top-1/2 left-1/2">
        <motion.div
          className="hud-corners absolute -translate-x-1/2 -translate-y-1/2"
          initial={reduced ? false : { width: 360, height: 360, opacity: 0 }}
          animate={{ width: locked ? 84 : [360, 220, 220, 140], height: locked ? 84 : [360, 220, 220, 140], opacity: 1 }}
          transition={{ duration: locked ? 0.25 : 3.2, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan"
          animate={locked && !reduced ? { scale: [1, 2.6, 1], opacity: [1, 0, 1] } : {}}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
        <div className="absolute top-12 left-12 font-mono text-[10px] leading-4 tracking-[0.14em] whitespace-nowrap text-cyan">
          <div>{locked ? 'TARGET LOCKED' : 'ACQUIRING…'}</div>
          <div className="text-ink/60">
            {lat}N {lon}E
          </div>
        </div>
      </div>

      {/* верх */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-5 font-mono text-[10px] tracking-[0.2em] uppercase sm:p-10">
        <div>
          <motion.div className="text-cyan" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2, duration: 0.6, ease: EXPO }}>
            ▸ {kicker}
          </motion.div>
          {code && <div className="mt-1 text-ink/50">{code}</div>}
        </div>
        <div className="text-right text-ink/60">
          <div className="flex items-center justify-end gap-2">
            <span className="size-1.5 animate-pulse rounded-full bg-err" /> SAT-LINK // LIVE
          </div>
          <div className="num mt-1">
            {hh(clock.getHours())}:{hh(clock.getMinutes())}:{hh(clock.getSeconds())}
          </div>
        </div>
      </div>

      {/* задачи на узком экране — компактно под шапкой */}
      {objectives.length > 0 && (
        <motion.ul
          className="absolute inset-x-5 top-24 flex flex-col gap-1.5 border-l-2 border-cyan bg-black/55 py-2 pr-3 pl-3 backdrop-blur-sm md:hidden"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduced ? 0 : objStart, duration: 0.5, ease: EXPO }}
        >
          <li className="font-display text-[13px] tracking-[0.2em] text-cyan uppercase">Задачи</li>
          {objectives.slice(0, 4).map((o, i) => (
            <li key={i} className="flex items-start gap-2 text-[12px] leading-4 text-ink">
              <span className="mt-0.5 size-2.5 shrink-0 border border-cyan" />
              <span className="min-w-0 truncate">{o}</span>
            </li>
          ))}
        </motion.ul>
      )}

      {/* низ: заголовок и строки брифинга */}
      <div className={`absolute inset-x-0 bottom-0 flex items-end justify-between gap-8 p-5 sm:p-10 ${footer ? 'pb-16 sm:pb-20' : 'pb-8 sm:pb-12'}`}>
        <div className="max-w-[760px] min-w-0">
          <motion.h1
            className="font-display text-[clamp(40px,8vw,112px)] leading-[0.9] font-semibold tracking-[0.03em] text-ink uppercase"
            style={{ textShadow: '0 0 40px rgb(0 0 0 / 0.8)' }}
            initial={reduced ? false : { opacity: 0, letterSpacing: '0.4em', filter: 'blur(10px)' }}
            animate={{ opacity: 1, letterSpacing: '0.03em', filter: 'blur(0px)' }}
            transition={{ duration: 1.3, ease: EXPO, delay: 0.3 }}
          >
            {title}
          </motion.h1>
          {subtitle && (
            <motion.div className="font-display mt-2 text-[clamp(16px,2.2vw,26px)] tracking-[0.2em] text-cyan uppercase" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9, duration: 0.8 }}>
              {subtitle}
            </motion.div>
          )}
          <div className="mt-5 flex flex-col gap-1 font-mono text-[12px] leading-5 tracking-[0.12em] text-ink/90 uppercase sm:text-[14px] sm:leading-6">
            {lines.map((l, i) => {
              const delay = linesStart + lines.slice(0, i).reduce((a, x) => a + x.length * 0.026 + 0.15, 0);
              return <TypeLine key={i} text={l} delay={delay} sound={sound} caret={i === lines.length - 1} className={i === 0 ? 'text-cyan' : undefined} />;
            })}
          </div>
        </div>

        {objectives.length > 0 && (
          <motion.div
            className="hidden w-[340px] shrink-0 border-l-2 border-cyan bg-black/55 p-5 backdrop-blur-sm md:block"
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: reduced ? 0 : objStart, duration: 0.6, ease: EXPO }}
          >
            <div className="font-display mb-3 text-[18px] tracking-[0.2em] text-cyan uppercase">Задачи</div>
            <ul className="flex flex-col gap-2.5">
              {objectives.slice(0, 6).map((o, i) => (
                <motion.li
                  key={i}
                  className="flex items-start gap-3 text-[14px] leading-5 text-ink"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: reduced ? 0 : objStart + 0.25 + i * 0.18, duration: 0.4, ease: EXPO }}
                >
                  <span className="mt-1 size-3 shrink-0 border border-cyan" />
                  <span className="min-w-0">{o}</span>
                </motion.li>
              ))}
              {objectives.length > 6 && <li className="pl-6 font-mono text-[11px] text-ink/50">+ ещё {objectives.length - 6}</li>}
            </ul>
          </motion.div>
        )}
      </div>

      {footer && <div className="absolute inset-x-0 bottom-0">{footer}</div>}
      {skipHint && (
        <div className="flicker absolute right-5 bottom-3 font-mono text-[10px] tracking-[0.2em] text-ink/45 uppercase sm:right-10">{skipHint}</div>
      )}
    </div>
  );
}

/** Полноэкранное интро миссии поверх приложения. Пропуск: клик, пробел, Enter, Esc. */
export function MissionIntro({ open, onDone, holdMs, ...scene }: MissionSceneProps & { open: boolean; onDone: () => void; holdMs?: number }) {
  const reduced = useReducedMotion();
  const done = useRef(onDone);
  done.current = onDone;

  const autoMs = useMemo(() => {
    if (holdMs) return holdMs;
    if (reduced) return 1600;
    const typing = scene.lines.reduce((a, l) => a + l.length * 26 + 150, 0);
    return Math.max(5200, 900 + typing + (scene.objectives?.length ? 1400 + scene.objectives.length * 180 : 0) + 1000);
  }, [holdMs, reduced, scene.lines, scene.objectives]);

  useEffect(() => {
    if (!open) return;
    lockScroll();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      done.current();
    };
    const t = window.setTimeout(finish, autoMs);
    const key = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', key);
    (window as unknown as { __admiralSkipIntro?: () => void }).__admiralSkipIntro = finish;
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', key);
      unlockScroll();
    };
  }, [open, autoMs]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="mission-intro"
          className="fixed inset-0 z-[160] cursor-pointer"
          onClick={() => (window as unknown as { __admiralSkipIntro?: () => void }).__admiralSkipIntro?.()}
          data-cursor="пропустить"
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' }}
          exit={{ clipPath: ['inset(0% 0% 0% 0%)', 'inset(49.6% 0% 49.6% 0%)', 'inset(49.6% 50% 49.6% 50%)'], transition: { duration: 0.65, times: [0, 0.6, 1], ease: QUART } }}
          transition={{ duration: 0.25 }}
        >
          <MissionScene skipHint="Пробел / клик — пропустить" {...scene} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
