import { createElement, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence, motion, useInView, useMotionValue, useSpring } from 'framer-motion';
import { useMediaQuery, useReducedMotion } from '../../hooks';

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
            className="num text-[44px] leading-[0.8] font-light text-transparent sm:text-[72px]"
            style={{ WebkitTextStroke: '1px rgb(85 214 232 / 0.55)' }}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 1, ease: EXPO }}
          >
            {index}
          </motion.span>
          <div className="min-w-0 pb-1">
            {kicker && <Scramble text={kicker} className="label block text-cyan/80" />}
            <SplitText text={title} as="h2" inView className="text-[22px] leading-7 font-extrabold tracking-[0.06em] uppercase sm:text-[30px] sm:leading-9" />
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
          <span className="px-6 text-[28px] font-extrabold tracking-[0.08em] whitespace-nowrap text-ink/90 uppercase sm:px-10 sm:text-[44px]">{t}</span>
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-cyan sm:size-7" aria-hidden>
            <path d="M12 2 L14 12 L12 22 L10 12 Z" fill="currentColor" />
            <path d="M2 12 L12 10 L22 12 L12 14 Z" fill="currentColor" opacity="0.4" />
          </svg>
        </span>
      ))}
    </div>
  );
  return (
    <div className="relative overflow-hidden border-y border-line2 bg-bg2/40 py-5 sm:py-7" aria-hidden>
      <div className="flex w-max" style={reduced ? undefined : { animation: `marquee ${speed}s linear infinite` }}>
        {row}
        {row}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-bg to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-bg to-transparent" />
    </div>
  );
}

// ───────── Grain + vignette ─────────
export function Grain() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[95] mix-blend-overlay">
      <div className="grain absolute -inset-[50%] opacity-[0.07]" />
    </div>
  );
}

// ───────── Custom cursor + spotlight на панелях ─────────
export function Cursor() {
  const fine = useMediaQuery('(pointer: fine)');
  const reduced = useReducedMotion();
  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const rx = useSpring(x, { stiffness: 420, damping: 38, mass: 0.6 });
  const ry = useSpring(y, { stiffness: 420, damping: 38, mass: 0.6 });
  const [mode, setMode] = useState<'default' | 'hover' | 'text' | 'hidden'>('hidden');
  const [label, setLabel] = useState('');
  const [down, setDown] = useState(false);

  useEffect(() => {
    // Подсветка панелей под курсором работает и без кастомного курсора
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
      setMode(lab || interactive ? 'hover' : 'default');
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
  const size = mode === 'hover' ? (label ? 72 : 44) : mode === 'text' ? 6 : 28;
  return (
    <>
      <motion.div
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-[200] flex items-center justify-center rounded-full border mix-blend-difference"
        style={{ x: reduced ? x : rx, y: reduced ? y : ry, translateX: '-50%', translateY: '-50%', borderColor: 'rgba(255,255,255,0.9)' }}
        animate={{
          width: size,
          height: size,
          opacity: mode === 'hidden' || mode === 'text' ? 0 : 1,
          backgroundColor: mode === 'hover' ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0)',
          scale: down ? 0.82 : 1,
        }}
        transition={{ duration: 0.35, ease: EXPO }}
      >
        <AnimatePresence>
          {label && mode === 'hover' && (
            <motion.span
              key={label}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="font-mono text-[10px] font-bold tracking-[0.14em] text-black uppercase"
            >
              {label}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
      <motion.div
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-[201] size-1.5 rounded-full bg-cyan"
        style={{ x, y, translateX: '-50%', translateY: '-50%' }}
        animate={{ opacity: mode === 'hidden' || mode === 'hover' ? 0 : 1 }}
        transition={{ duration: 0.15 }}
      />
    </>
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

// ───────── Preloader ─────────
const BOOT_LINES = ['INITIALIZING NAVIGATION GRID', 'SYNCING OPERATION DATA', 'CALIBRATING COMPASS', 'LOADING DAILY ORDERS', 'SYSTEM READY'];

export function Preloader({ ready, onDone, onLeave }: { ready: boolean; onDone: () => void; onLeave?: () => void }) {
  const [count, setCount] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const started = useRef(performance.now());

  useEffect(() => {
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started.current) / 1700);
      const eased = 1 - Math.pow(1 - t, 3);
      const cap = ready ? 100 : 86;
      setCount(Math.min(cap, Math.round(eased * 100)));
      if (t < 1 || !ready) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  useEffect(() => {
    if (count >= 100 && ready && !leaving) {
      const t = setTimeout(() => setLeaving(true), 250);
      return () => clearTimeout(t);
    }
  }, [count, ready, leaving]);

  useEffect(() => {
    if (leaving) {
      onLeave?.();
      const t = setTimeout(onDone, 1100);
      return () => clearTimeout(t);
    }
  }, [leaving, onDone]);

  const lines = Math.min(BOOT_LINES.length, Math.floor((count / 100) * BOOT_LINES.length) + 1);
  const cols = 6;

  return (
    <div className="fixed inset-0 z-[150]" onClick={() => ready && setLeaving(true)} data-cursor="skip">
      <div className="absolute inset-0 flex">
        {Array.from({ length: cols }).map((_, i) => (
          <motion.div
            key={i}
            className="h-full flex-1 border-r border-line2/60 bg-bg last:border-r-0"
            style={{ transformOrigin: 'top' }}
            initial={{ scaleY: 1 }}
            animate={leaving ? { scaleY: 0 } : { scaleY: 1 }}
            transition={{ duration: 0.9, ease: QUART, delay: leaving ? 0.15 + Math.abs(i - (cols - 1) / 2) * 0.06 : 0 }}
          />
        ))}
      </div>
      <motion.div className="absolute inset-0 flex flex-col justify-between p-6 sm:p-12" animate={leaving ? { opacity: 0, y: -30 } : { opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EXPO }}>
        <div className="flex items-start justify-between">
          <div>
            <Scramble text="ADMIRAL COMMAND CENTER" className="block text-xs font-extrabold tracking-[0.3em] text-ink" />
            <Scramble text="OPERATION ADMIRAL 2029" className="label mt-1 block text-[10px]" delay={0.2} />
          </div>
          <span className="label hidden text-[10px] sm:block">ASIA/AQTOBE</span>
        </div>
        <div className="flex flex-col gap-1">
          {BOOT_LINES.slice(0, lines).map((l, i) => (
            <motion.div key={l} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, ease: EXPO }} className="font-mono text-[11px] tracking-[0.14em] text-mute">
              <span className={i === lines - 1 && count < 100 ? 'text-cyan' : 'text-ok'}>{i === lines - 1 && count < 100 ? '▸' : '✓'}</span> {l}
            </motion.div>
          ))}
        </div>
        <div className="flex items-end justify-between gap-6">
          <div className="max-w-xs text-xs text-dim">DISCIPLINE. EXECUTION. PROGRESS.</div>
          <div className="num text-[96px] leading-[0.8] font-light tracking-tight text-ink sm:text-[180px]">
            {String(count).padStart(3, '0')}
          </div>
        </div>
        <div className="absolute right-0 bottom-0 left-0 h-[2px] bg-line2">
          <div className="h-full bg-cyan shadow-[0_0_12px_#55D6E8]" style={{ width: `${count}%`, transition: 'width 0.1s linear' }} />
        </div>
      </motion.div>
    </div>
  );
}

// ───────── Route curtain ─────────
export function RouteCurtain({ phase, index, title }: { phase: 'idle' | 'cover' | 'reveal'; index: string; title: string }) {
  const cols = 5;
  const covering = phase === 'cover';
  const chars = useMemo(() => [...title], [title]);
  return (
    <AnimatePresence>
      {phase !== 'idle' && (
        <motion.div key="curtain" className="pointer-events-none fixed inset-0 z-[140]" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.01 } }}>
          <div className="absolute inset-0 flex">
            {Array.from({ length: cols }).map((_, i) => (
              <motion.div
                key={i}
                className="relative h-full flex-1 bg-bg2"
                style={{ transformOrigin: covering ? 'bottom' : 'top' }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: covering ? 1 : 0 }}
                transition={{ duration: covering ? 0.5 : 0.6, ease: QUART, delay: i * 0.04 }}
              >
                <span className="absolute inset-x-0 top-0 h-px bg-cyan/40" />
              </motion.div>
            ))}
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
            <div className="overflow-hidden">
              <motion.div
                className="num text-sm tracking-[0.3em] text-cyan"
                initial={{ y: '110%' }}
                animate={{ y: covering ? '0%' : '-110%' }}
                transition={{ duration: 0.45, ease: EXPO, delay: covering ? 0.2 : 0 }}
              >
                {index}
              </motion.div>
            </div>
            <div className="flex overflow-hidden">
              {chars.map((c, i) => (
                <motion.span
                  key={i}
                  className="inline-block text-[34px] font-extrabold tracking-[0.12em] text-ink sm:text-[56px]"
                  initial={{ y: '110%' }}
                  animate={{ y: covering ? '0%' : '-110%' }}
                  transition={{ duration: 0.5, ease: EXPO, delay: (covering ? 0.18 : 0) + i * 0.018 }}
                >
                  {c === ' ' ? ' ' : c}
                </motion.span>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
