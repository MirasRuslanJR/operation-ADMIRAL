import { createElement, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence, motion, useInView, useMotionValue, useSpring } from 'framer-motion';
import { useArena, useMediaQuery, useReducedMotion } from '../../hooks';
import { MissionScene, TerrainMap } from './MissionIntro';
import { ArenaLoadBar, ArenaMissionScene } from './arena';
import { sfx } from '../../lib/sfx';
import { musicStinger } from '../../lib/music';

export const EXPO = [0.16, 1, 0.3, 1] as const;
export const QUART = [0.76, 0, 0.24, 1] as const;

// ───────── Split text: символы поднимаются из-под маски ─────────
export function SplitText({
  text,
  as = 'span',
  className,
  delay = 0,
  stagger = 0.022,
  duration = 0.9,
  inView = false,
  by = 'char',
}: {
  text: string;
  as?: 'span' | 'h1' | 'h2' | 'h3' | 'div' | 'p';
  className?: string;
  delay?: number;
  stagger?: number;
  duration?: number;
  inView?: boolean;
  by?: 'char' | 'word';
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  // Видимость отслеживается по всей строке: сами символы спрятаны под маской
  const seen = useInView(ref, { once: true, margin: '0px 0px -40px 0px' });
  const show = !inView || seen;
  const words = text.split(' ');
  let i = 0;
  const animProps = (k: number) => {
    if (reduced) return {};
    return {
      initial: { y: '115%', rotate: 4 },
      animate: show ? { y: '0%', rotate: 0 } : { y: '115%', rotate: 4 },
      transition: { duration, ease: EXPO, delay: delay + k * stagger },
    };
  };
  return createElement(
    as,
    { className, 'aria-label': text, ref },
    words.map((w, wi) => (
      <span key={wi} aria-hidden className="inline-block whitespace-nowrap">
        {by === 'word' ? (
          <span className="inline-block overflow-hidden pb-[0.08em] align-bottom">
            <motion.span className="inline-block origin-bottom-left will-change-transform" {...animProps(i++)}>
              {w}
            </motion.span>
          </span>
        ) : (
          [...w].map((ch, ci) => (
            <span key={ci} className="inline-block overflow-hidden pb-[0.08em] align-bottom">
              <motion.span className="inline-block origin-bottom-left will-change-transform" {...animProps(i++)}>
                {ch}
              </motion.span>
            </span>
          ))
        )}
        {wi < words.length - 1 && <span className="inline-block">&nbsp;</span>}
      </span>
    )),
  );
}

// ───────── Scramble: текст «расшифровывается» ─────────
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/<>_+=';

export function useScramble(text: string, run: number, duration = 700) {
  const reduced = useReducedMotion();
  const [out, setOut] = useState(text);
  useEffect(() => {
    if (reduced) {
      setOut(text);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const revealed = Math.floor(p * text.length);
      let s = '';
      for (let k = 0; k < text.length; k++) {
        const c = text[k];
        if (k < revealed || c === ' ' || c === '·' || c === '—') s += c;
        else s += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      setOut(s);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, run, duration, reduced]);
  return out;
}

export function Scramble({ text, className, hover, delay = 0, style }: { text: string; className?: string; hover?: boolean; delay?: number; style?: CSSProperties }) {
  const [run, setRun] = useState(-1);
  useEffect(() => {
    const t = setTimeout(() => setRun(0), delay * 1000);
    return () => clearTimeout(t);
  }, [delay]);
  const out = useScramble(text, run);
  return (
    <span className={className} style={style} aria-label={text} onPointerEnter={hover ? () => setRun((r) => r + 1) : undefined}>
      <span aria-hidden>{run < 0 ? text.replace(/[^\s·—]/g, ' ') : out}</span>
    </span>
  );
}

// ───────── Reveal: блок проявляется при прокрутке ─────────
export function Reveal({ children, className, delay = 0, y = 48 }: { children: ReactNode; className?: string; delay?: number; y?: number }) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, clipPath: 'inset(22% -40px -40px -40px)' }}
      whileInView={{ opacity: 1, y: 0, clipPath: 'inset(-40px -40px -40px -40px)' }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 1, ease: EXPO, delay }}
    >
      {children}
    </motion.div>
  );
}

// ───────── Line that draws itself ─────────
export function DrawLine({ className, delay = 0 }: { className?: string; delay?: number }) {
  return (
    <motion.div
      className={className ?? 'h-px w-full bg-line'}
      style={{ transformOrigin: 'left' }}
      initial={{ scaleX: 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 1.4, ease: EXPO, delay }}
    />
  );
}

// ───────── Section head: крупный индекс + заголовок ─────────
export function SectionHead({ index, title, kicker, right }: { index: string; title: string; kicker?: string; right?: ReactNode }) {
  return (
    <div className="mb-6 sm:mb-8">
      <div className="flex items-end justify-between gap-4">
        <div className="flex min-w-0 items-end gap-4 sm:gap-6">
          <motion.span
            className="font-display text-[52px] leading-[0.8] font-light text-transparent sm:text-[88px]"
            style={{ WebkitTextStroke: '1px rgb(var(--accent-rgb) / 0.55)' }}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 1, ease: EXPO }}
          >
            {index}
          </motion.span>
          <div className="min-w-0 pb-1">
            {kicker && <Scramble text={`▸ ${kicker}`} className="label block text-cyan" />}
            <SplitText text={title} as="h2" inView className="text-[28px] leading-8 font-semibold tracking-[0.06em] uppercase sm:text-[40px] sm:leading-[44px]" />
          </div>
        </div>
        {right && <div className="shrink-0 pb-1">{right}</div>}
      </div>
      <DrawLine className="mt-4 h-px w-full bg-gradient-to-r from-cyan/50 via-line to-transparent" delay={0.1} />
    </div>
  );
}

// ───────── Marquee ─────────
export function Marquee({ items, speed = 40 }: { items: string[]; speed?: number }) {
  const reduced = useReducedMotion();
  const row = (
    <div className="flex shrink-0 items-center">
      {items.map((t, i) => (
        <span key={i} className="flex items-center">
          <span className="font-display px-6 text-[32px] font-semibold tracking-[0.12em] whitespace-nowrap text-ink/90 uppercase sm:px-10 sm:text-[52px]">{t}</span>
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-cyan sm:size-7" aria-hidden>
            <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12 1 V8 M12 16 V23 M1 12 H8 M16 12 H23" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </span>
      ))}
    </div>
  );
  return (
    <div className="stripes relative overflow-hidden border-y border-line py-5 sm:py-7" aria-hidden>
      <div className="flex w-max" style={reduced ? undefined : { animation: `marquee ${speed}s linear infinite` }}>
        {row}
        {row}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-bg to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-bg to-transparent" />
    </div>
  );
}

// ───────── Grain + scanlines + vignette ─────────
export function Grain() {
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[94] scanlines" />
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[95] mix-blend-overlay">
        <div className="grain absolute -inset-[50%] opacity-[0.08]" />
      </div>
    </>
  );
}

// ───────── Прицел вместо курсора + подсветка панелей ─────────
export function Cursor() {
  const fine = useMediaQuery('(pointer: fine)');
  const reduced = useReducedMotion();
  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const rx = useSpring(x, { stiffness: 520, damping: 40, mass: 0.5 });
  const ry = useSpring(y, { stiffness: 520, damping: 40, mass: 0.5 });
  const [mode, setMode] = useState<'default' | 'hover' | 'text' | 'hidden'>('hidden');
  const [label, setLabel] = useState('');
  const [down, setDown] = useState(false);

  useEffect(() => {
    const spot = (e: PointerEvent) => {
      const panel = (e.target as Element | null)?.closest?.('.panel') as HTMLElement | null;
      if (panel) {
        const r = panel.getBoundingClientRect();
        panel.style.setProperty('--mx', `${e.clientX - r.left}px`);
        panel.style.setProperty('--my', `${e.clientY - r.top}px`);
      }
    };
    window.addEventListener('pointermove', spot, { passive: true });
    return () => window.removeEventListener('pointermove', spot);
  }, []);

  useEffect(() => {
    if (!fine) return;
    document.documentElement.classList.add('custom-cursor');
    const move = (e: PointerEvent) => {
      x.set(e.clientX);
      y.set(e.clientY);
      const t = e.target as Element | null;
      if (!t?.closest) return;
      if (t.closest('input:not([type=checkbox]):not([type=range]), textarea, [contenteditable=true]')) {
        setMode('text');
        return;
      }
      const lab = t.closest('[data-cursor]') as HTMLElement | null;
      const interactive = t.closest('a, button, [role=button], [role=checkbox], [role=switch], [role=tab], select, label, summary, [draggable=true]');
      setLabel(lab?.dataset.cursor ?? '');
      setMode(interactive ? 'hover' : lab ? 'default' : 'default');
    };
    const leave = () => setMode('hidden');
    const dn = () => setDown(true);
    const up = () => setDown(false);
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    window.addEventListener('pointerdown', dn);
    window.addEventListener('pointerup', up);
    return () => {
      document.documentElement.classList.remove('custom-cursor');
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
      window.removeEventListener('pointerdown', dn);
      window.removeEventListener('pointerup', up);
    };
  }, [fine, x, y]);

  if (!fine) return null;
  const hover = mode === 'hover';
  const gap = hover ? 9 : down ? 3 : 5;
  const len = hover ? 5 : 7;
  const hidden = mode === 'hidden' || mode === 'text';
  const ease = { duration: 0.25, ease: EXPO };
  const c = 'var(--color-cyan)';
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-[200]"
      style={{ x: reduced ? x : rx, y: reduced ? y : ry }}
      animate={{ opacity: hidden ? 0 : 1 }}
      transition={{ duration: 0.15 }}
    >
      <motion.div className="relative" animate={{ rotate: hover ? 45 : 0, scale: down ? 0.85 : 1 }} transition={ease}>
        {/* перекрестие */}
        <motion.span className="absolute h-px" style={{ background: c, top: 0, right: 0 }} animate={{ width: len, x: -gap }} transition={ease} />
        <motion.span className="absolute h-px" style={{ background: c, top: 0, left: 0 }} animate={{ width: len, x: gap }} transition={ease} />
        <motion.span className="absolute w-px" style={{ background: c, left: 0, bottom: 0 }} animate={{ height: len, y: -gap }} transition={ease} />
        <motion.span className="absolute w-px" style={{ background: c, left: 0, top: 0 }} animate={{ height: len, y: gap }} transition={ease} />
        <span className="absolute -top-px -left-px size-[3px]" style={{ background: c }} />
        {/* скобки цели при наведении */}
        <motion.span
          className="absolute -top-[15px] -left-[15px] size-[31px]"
          style={{ border: `1px solid ${c}`, clipPath: 'polygon(0 0,35% 0,35% 1px,1px 1px,1px 35%,0 35%,0 65%,1px 65%,1px calc(100% - 1px),35% calc(100% - 1px),35% 100%,65% 100%,65% calc(100% - 1px),calc(100% - 1px) calc(100% - 1px),calc(100% - 1px) 65%,100% 65%,100% 35%,calc(100% - 1px) 35%,calc(100% - 1px) 1px,65% 1px,65% 0)' }}
          animate={{ opacity: hover ? 1 : 0, scale: hover ? 1 : 1.6 }}
          transition={ease}
        />
      </motion.div>
      <AnimatePresence>
        {label && (
          <motion.span
            key={label}
            initial={{ opacity: 0, x: 6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            className="absolute top-3 left-4 font-mono text-[10px] tracking-[0.16em] whitespace-nowrap uppercase"
            style={{ color: c }}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ───────── Magnetic: элемент тянется к курсору ─────────
export function useMagnetic<T extends HTMLElement>(strength = 0.25, max = 8) {
  const ref = useRef<T>(null);
  const fine = useMediaQuery('(pointer: fine)');
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || !fine || reduced) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = Math.max(-max, Math.min(max, (e.clientX - (r.left + r.width / 2)) * strength));
      const dy = Math.max(-max, Math.min(max, (e.clientY - (r.top + r.height / 2)) * strength));
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    };
    const leave = () => {
      el.style.transform = '';
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [fine, reduced, strength, max]);
  return ref;
}

// ───────── Typewriter ─────────
export function Typewriter({ text, delay = 0, speed = 28, className, caret }: { text: string; delay?: number; speed?: number; className?: string; caret?: boolean }) {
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
        if (i >= text.length) window.clearInterval(iv);
      }, speed);
    }, delay * 1000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(iv);
    };
  }, [text, delay, speed, reduced]);
  return (
    <span className={cx(className, caret && n < text.length && 'caret')} aria-label={text}>
      <span aria-hidden>{text.slice(0, n)}</span>
    </span>
  );
}

function cx(...c: unknown[]) {
  return c.filter((x): x is string => typeof x === 'string' && x.length > 0).join(' ');
}

// ───────── Спутниковая карта (процедурная) ─────────
function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function SatMap({ className }: { className?: string }) {
  const contours = useMemo(() => {
    const r = rand(29);
    const out: string[] = [];
    const centers = [
      [140, 160],
      [330, 250],
      [250, 90],
    ];
    for (const [cx0, cy0] of centers) {
      for (let k = 1; k <= 7; k++) {
        const base = k * 17 + r() * 6;
        const pts: string[] = [];
        const ph = r() * 6;
        for (let a = 0; a <= 64; a++) {
          const t = (a / 64) * Math.PI * 2;
          const rr = base * (1 + 0.18 * Math.sin(t * 3 + ph) + 0.08 * Math.sin(t * 7 + ph * 2));
          pts.push(`${(cx0 + Math.cos(t) * rr * 1.25).toFixed(1)},${(cy0 + Math.sin(t) * rr).toFixed(1)}`);
        }
        out.push(pts.join(' '));
      }
    }
    return out;
  }, []);
  return (
    <svg viewBox="0 0 480 320" className={className} aria-hidden>
      <rect width="480" height="320" fill="rgb(var(--accent-rgb) / 0.03)" />
      {contours.map((p, i) => (
        <polyline key={i} points={p} fill="none" stroke="rgb(var(--accent-rgb) / 0.22)" strokeWidth="0.8" />
      ))}
      <path d="M0 210 C 80 190, 140 240, 220 215 S 360 170, 480 190" fill="none" stroke="rgb(var(--blue-rgb) / 0.55)" strokeWidth="2" />
      <path d="M60 0 L 120 320 M 300 0 L 260 320 M 0 120 L 480 140" stroke="rgb(255 255 255 / 0.08)" strokeWidth="1" />
      {Array.from({ length: 13 }).map((_, i) => (
        <line key={'v' + i} x1={i * 40} y1="0" x2={i * 40} y2="320" stroke="rgb(var(--accent-rgb) / 0.08)" />
      ))}
      {Array.from({ length: 9 }).map((_, i) => (
        <line key={'h' + i} x1="0" y1={i * 40} x2="480" y2={i * 40} stroke="rgb(var(--accent-rgb) / 0.08)" />
      ))}
      <g>
        <circle cx="262" cy="168" r="26" fill="none" stroke="var(--color-cyan)" strokeWidth="1" />
        <circle cx="262" cy="168" r="3" fill="var(--color-cyan)" />
        <path d="M262 130 V150 M262 186 V206 M224 168 H244 M280 168 H300" stroke="var(--color-cyan)" strokeWidth="1" />
        <circle cx="262" cy="168" r="44" fill="none" stroke="var(--color-cyan)" strokeWidth="0.6" strokeDasharray="3 5" opacity="0.6" />
      </g>
      <text x="300" y="160" fill="var(--color-cyan)" fontFamily="JetBrains Mono Variable, monospace" fontSize="9" letterSpacing="1">
        AQTOBE
      </text>
      <text x="300" y="172" fill="rgb(255 255 255 / 0.5)" fontFamily="JetBrains Mono Variable, monospace" fontSize="8">
        50°17′N 57°10′E
      </text>
    </svg>
  );
}

// ───────── Preloader: интро миссии при запуске ─────────
const ARENA_TIPS = [
  'Начинай день с самой тяжёлой обязательной задачи — остальное пойдёт легче.',
  'Фокус-сессия на 45 минут без телефона стоит трёх часов «между делом».',
  'Не успел — перенеси честно. Перенос лучше, чем тихо забытая задача.',
  'Еженедельный дебрифинг показывает, где ты теряешь время.',
  'Маленький шаг каждый день сильнее редкого рывка.',
  'Импортируй план на неделю целиком — меньше решений каждое утро.',
];

export function Preloader({
  ready,
  onDone,
  onLeave,
  briefing,
  objectives = [],
  sound = true,
}: {
  ready: boolean;
  onDone: () => void;
  onLeave?: () => void;
  briefing: string[];
  objectives?: string[];
  sound?: boolean;
}) {
  const [count, setCount] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const started = useRef(performance.now());
  const cb = useRef({ onDone, onLeave });
  cb.current = { onDone, onLeave };
  // Строки брифинга фиксируются в момент запуска, чтобы телетайп не перепечатывал их
  const [lines] = useState(briefing);
  const DURATION = 4200;
  const arena = useArena();
  const [tip, setTip] = useState(() => Math.floor(Math.random() * ARENA_TIPS.length));
  useEffect(() => {
    if (!arena) return;
    const iv = window.setInterval(() => setTip((i) => (i + 1) % ARENA_TIPS.length), 3200);
    return () => window.clearInterval(iv);
  }, [arena]);

  useEffect(() => {
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started.current) / DURATION);
      const eased = 1 - Math.pow(1 - t, 1.6);
      const cap = ready ? 100 : 86;
      setCount(Math.min(cap, Math.round(eased * 100)));
      if (t < 1 || !ready) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  useEffect(() => {
    if (count >= 100 && ready && !leaving) {
      const t = setTimeout(() => setLeaving(true), 1400);
      return () => clearTimeout(t);
    }
  }, [count, ready, leaving]);

  useEffect(() => {
    if (leaving) {
      cb.current.onLeave?.();
      const t = setTimeout(() => cb.current.onDone(), 800);
      return () => clearTimeout(t);
    }
  }, [leaving]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') && ready) setLeaving(true);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [ready]);

  const segs = 32;
  const lit = Math.round((count / 100) * segs);
  if (arena) {
    return (
      <motion.div
        className="fixed inset-0 z-[150] bg-black"
        onClick={() => ready && setLeaving(true)}
        data-cursor="пропустить"
        initial={{ clipPath: 'polygon(-40% 0%, 140% 0%, 140% 100%, -40% 100%)' }}
        animate={leaving ? { clipPath: 'polygon(-40% 0%, -20% 0%, -40% 100%, -60% 100%)' } : { clipPath: 'polygon(-40% 0%, 140% 0%, 140% 100%, -40% 100%)' }}
        transition={leaving ? { duration: 0.75, ease: [0.7, 0, 0.2, 1] } : { duration: 0 }}
      >
        <ArenaMissionScene
          kicker="Подготовка к высадке"
          code="Operation Admiral 2029"
          title="Операция «Адмирал»"
          subtitle="Командный центр"
          lines={lines}
          objectives={objectives}
          sound={sound}
          footer={<ArenaLoadBar count={count} ready={ready} tip={ARENA_TIPS[tip]} />}
        />
      </motion.div>
    );
  }
  return (
    <motion.div
      className="fixed inset-0 z-[150] bg-black"
      onClick={() => ready && setLeaving(true)}
      data-cursor="пропустить"
      initial={{ clipPath: 'inset(0% 0% 0% 0%)' }}
      animate={
        leaving
          ? { clipPath: ['inset(0% 0% 0% 0%)', 'inset(49.6% 0% 49.6% 0%)', 'inset(49.6% 50% 49.6% 50%)'] }
          : { clipPath: 'inset(0% 0% 0% 0%)' }
      }
      transition={leaving ? { duration: 0.7, times: [0, 0.6, 1], ease: QUART } : { duration: 0 }}
    >
      <MissionScene
        kicker="Intel briefing"
        code="Classified // Operation Admiral 2029"
        title="Операция «Адмирал»"
        subtitle="Command center"
        lines={lines}
        objectives={objectives}
        sound={sound}
        footer={
          <div className="px-5 pb-3 sm:px-10">
            <div className="mb-1.5 flex justify-between font-mono text-[10px] tracking-[0.2em] text-ink/55 uppercase">
              <span className="flicker">{count < 100 || !ready ? 'Loading' : 'Ready — пробел или клик'}</span>
              <span className="num">{String(count).padStart(3, '0')}%</span>
            </div>
            <div className="flex gap-[2px]">
              {Array.from({ length: segs }).map((_, i) => (
                <span key={i} className="h-1 flex-1" style={{ background: i < lit ? 'var(--color-cyan)' : 'rgb(255 255 255 / 0.08)', boxShadow: i < lit ? '0 0 8px rgb(var(--accent-rgb) / 0.5)' : 'none' }} />
              ))}
            </div>
          </div>
        }
      />
    </motion.div>
  );
}

// ───────── Переход между разделами: «загрузка уровня» ─────────
export interface RouteCurtainProps {
  phase: 'idle' | 'cover' | 'reveal';
  /** Номер раздела, например 04 */
  num: number;
  total: number;
  title: string;
  ru?: string;
  brief?: string;
  /** Полная кинематографичная заставка (иначе — быстрая шторка) */
  full?: boolean;
}

/** Заставка раздела: шторка закрывает экран, камера «падает» на карту сектора, прицел берёт цель, печатаются разведданные */
export function RouteCurtain({ phase, num, total, title, ru, brief, full = true }: RouteCurtainProps) {
  const bands = 7;
  const covering = phase === 'cover';
  const chars = useMemo(() => [...title], [title]);
  const index = `${String(num).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  const seed = 1987 + num * 7919;
  const coords = useMemo(() => {
    const r = rand(seed);
    const lat = (40 + r() * 15).toFixed(4);
    const lon = (50 + r() * 15).toFixed(4);
    return { lat, lon, rx: 52 + r() * 22, ry: 26 + r() * 30, alt: Math.round(800 + r() * 4000) };
  }, [seed]);

  useEffect(() => {
    if (phase !== 'cover') return;
    sfx.whoosh();
    if (!full) return;
    musicStinger('section');
    const t = window.setTimeout(() => sfx.lock(), 720);
    return () => window.clearTimeout(t);
  }, [phase, full]);

  return (
    <AnimatePresence>
      {phase !== 'idle' && (
        <motion.div key="curtain" className="pointer-events-none fixed inset-0 z-[140] overflow-hidden" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.01 } }}>
          <div className="absolute inset-0 flex flex-col">
            {Array.from({ length: bands }).map((_, i) => (
              <motion.div
                key={i}
                className="relative w-full flex-1 bg-bg"
                style={{ transformOrigin: covering ? (i % 2 ? 'right' : 'left') : i % 2 ? 'left' : 'right' }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: covering ? 1 : 0 }}
                transition={{ duration: covering ? 0.42 : 0.5, ease: QUART, delay: i * 0.035 }}
              >
                <span className={`absolute inset-y-0 w-px bg-cyan/60 shadow-[0_0_10px_rgb(var(--accent-rgb)/0.8)] ${i % 2 ? 'left-0' : 'right-0'}`} />
              </motion.div>
            ))}
          </div>
          <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: covering ? 1 : 0 }} transition={{ duration: covering ? 0.25 : 0.15, delay: covering ? 0.22 : 0 }}>
            {/* Карта сектора: камера опускается */}
            <motion.div
              className="absolute inset-0"
              initial={{ scale: full ? 2.2 : 1.15, x: full ? '4%' : 0, rotate: full ? -2 : 0 }}
              animate={{ scale: full ? 1.18 : 1.05, x: 0, rotate: 0 }}
              transition={{ duration: full ? 1.3 : 0.6, ease: EXPO, delay: 0.2 }}
            >
              <TerrainMap className="absolute inset-0 size-full opacity-45" seed={seed} />
            </motion.div>
            <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/55 to-bg/25" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgb(0_0_0/0.7)_100%)]" />
            <div className="bg-grid absolute inset-0 opacity-50" />
            <div className="scanlines absolute inset-0" />

            {full && (
              <>
                {/* Сканирующий луч */}
                <motion.div
                  className="absolute inset-x-0 h-24"
                  style={{ background: 'linear-gradient(180deg, transparent, rgb(var(--accent-rgb) / 0.10) 80%, rgb(var(--accent-rgb) / 0.45) 99%, transparent)' }}
                  initial={{ top: '-15%' }}
                  animate={{ top: '115%' }}
                  transition={{ duration: 1.1, ease: 'easeInOut', delay: 0.25 }}
                />
                {/* Огромный номер сектора */}
                <motion.div
                  className="index-outline font-display absolute -right-4 top-1/2 -translate-y-1/2 text-[clamp(180px,38vw,520px)] leading-none font-bold"
                  initial={{ opacity: 0, x: 120 }}
                  animate={{ opacity: covering ? 1 : 0, x: covering ? 0 : -60 }}
                  transition={{ duration: 0.9, ease: EXPO, delay: covering ? 0.3 : 0 }}
                >
                  {String(num).padStart(2, '0')}
                </motion.div>
                {/* Прицел берёт цель */}
                <div className="absolute" style={{ left: `${coords.rx}%`, top: `${coords.ry}%` }}>
                  <motion.div className="relative -translate-x-1/2 -translate-y-1/2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }}>
                    {[0, 1, 2, 3].map((k) => (
                      <motion.span
                        key={k}
                        className="absolute size-5 border-cyan"
                        style={{
                          borderTopWidth: k < 2 ? 2 : 0,
                          borderBottomWidth: k >= 2 ? 2 : 0,
                          borderLeftWidth: k % 2 === 0 ? 2 : 0,
                          borderRightWidth: k % 2 === 1 ? 2 : 0,
                        }}
                        initial={{ x: (k % 2 ? 1 : -1) * 90 - 10, y: (k < 2 ? -1 : 1) * 90 - 10 }}
                        animate={{ x: (k % 2 ? 1 : -1) * 26 - 10, y: (k < 2 ? -1 : 1) * 26 - 10 }}
                        transition={{ duration: 0.5, ease: EXPO, delay: 0.4 }}
                      />
                    ))}
                    <motion.span className="absolute -left-1 -top-1 size-2 rounded-full bg-err" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.72 }} />
                    <motion.span className="ping-ring absolute -left-6 -top-6 size-12 rounded-full border border-err" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.72 }} />
                    <motion.div
                      className={`absolute top-10 font-mono text-[10px] leading-4 tracking-[0.18em] whitespace-nowrap text-cyan uppercase ${coords.rx > 50 ? 'right-10 text-right' : 'left-10'}`}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.75 }}
                    >
                      <div className="bg-cyan px-1.5 text-on-accent">Цель захвачена</div>
                      <div className="mt-1 text-ink/70">
                        {coords.lat}N {coords.lon}E
                      </div>
                      <div className="text-ink/50">ALT {coords.alt} M</div>
                    </motion.div>
                  </motion.div>
                </div>
              </>
            )}

            <div className="absolute bottom-10 left-6 max-w-[calc(100vw-48px)] sm:bottom-14 sm:left-14">
              <div className="mb-2 flex items-center gap-3 font-mono text-[11px] tracking-[0.24em] text-cyan">
                <span className="size-1.5 animate-pulse bg-cyan" />
                <Scramble text={`SECTOR ${index}`} />
                <span className="text-ink/40">// LOADING</span>
              </div>
              <div className="flex overflow-hidden">
                {chars.map((ch, i) => (
                  <motion.span
                    key={i}
                    className="font-display inline-block text-[44px] leading-none font-semibold tracking-[0.04em] text-ink sm:text-[96px]"
                    style={{ textShadow: '0 0 40px rgb(var(--accent-rgb) / 0.35)' }}
                    initial={{ y: '110%' }}
                    animate={{ y: covering ? '0%' : '-110%' }}
                    transition={{ duration: 0.45, ease: EXPO, delay: (covering ? 0.25 : 0) + i * 0.015 }}
                  >
                    {ch === ' ' ? ' ' : ch}
                  </motion.span>
                ))}
              </div>
              {full && ru && (
                <motion.div className="font-display mt-1 text-[18px] tracking-[0.22em] text-cyan uppercase sm:text-[24px]" initial={{ opacity: 0, x: -14 }} animate={{ opacity: covering ? 1 : 0, x: 0 }} transition={{ delay: covering ? 0.45 : 0, duration: 0.4 }}>
                  {ru}
                </motion.div>
              )}
              {full && brief && covering && <Typewriter text={`> ${brief}`} delay={0.55} speed={11} caret className="mt-3 block max-w-xl font-mono text-[12px] leading-5 text-ink/75 sm:text-[13px]" />}
              <div className="mt-4 flex w-[min(420px,80vw)] gap-[3px]">
                {Array.from({ length: 16 }).map((_, i) => (
                  <motion.span
                    key={i}
                    className="h-1.5 flex-1 bg-cyan"
                    initial={{ opacity: 0.12 }}
                    animate={{ opacity: covering ? 1 : 0.12 }}
                    transition={{ duration: 0.05, delay: covering ? 0.3 + i * (full ? 0.045 : 0.02) : 0 }}
                  />
                ))}
              </div>
            </div>
            <div className="absolute top-24 right-6 text-right font-mono text-[10px] leading-4 tracking-[0.2em] text-mute sm:right-14">
              <div>
                GRID {coords.lat} / {coords.lon}
              </div>
              <div className="hud-tick">SIGNAL ▮▮▮▮▯</div>
              {full && <div className="text-cyan/70">UPLINK SECURE</div>}
            </div>
            {full && (
              <div className="absolute top-24 left-6 font-mono text-[10px] leading-4 tracking-[0.2em] text-mute sm:left-14">
                <div className="flex items-center gap-2 text-err">
                  <span className="size-1.5 animate-pulse rounded-full bg-err" /> LIVE FEED
                </div>
                <div>OP. ADMIRAL 2029</div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ───────── Баннер «OBJECTIVE COMPLETE» ─────────
export interface HudMessage {
  id: string;
  kicker: string;
  title: string;
  sub?: string;
  tone?: 'ok' | 'warn';
}

export function HudBanner({ message }: { message: HudMessage | null }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-[96] flex justify-center px-4" aria-live="polite">
      <AnimatePresence mode="wait">
        {message && (
          <motion.div key={message.id} className="flex flex-col items-center bg-[radial-gradient(ellipse_at_center,rgb(0_0_0/0.85)_30%,transparent_72%)] px-20 py-6 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.3 } }}>
            <div className="flex items-center gap-3">
              <motion.span className="h-px w-16 bg-cyan sm:w-28" style={{ transformOrigin: 'right' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, ease: EXPO }} />
              <Scramble text={message.kicker} className="font-mono text-[11px] tracking-[0.3em] text-cyan" />
              <motion.span className="h-px w-16 bg-cyan sm:w-28" style={{ transformOrigin: 'left' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, ease: EXPO }} />
            </div>
            <motion.div
              className="font-display mt-1 text-[30px] leading-tight font-semibold tracking-[0.08em] uppercase sm:text-[44px]"
              style={{ color: message.tone === 'warn' ? 'var(--color-warn)' : 'var(--color-ink)', textShadow: '0 0 24px rgb(var(--accent-rgb) / 0.45)' }}
              initial={{ opacity: 0, scale: 1.25, filter: 'blur(6px)' }}
              animate={{ opacity: [0, 1, 0.6, 1], scale: 1, filter: 'blur(0px)' }}
              transition={{ duration: 0.5, ease: EXPO }}
            >
              {message.title}
            </motion.div>
            {message.sub && (
              <motion.div className="mt-1 max-w-md truncate font-mono text-[12px] tracking-[0.08em] text-mute" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
                {message.sub}
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
