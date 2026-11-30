import { forwardRef, useEffect, useId, useImperativeHandle, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { Loader2, X } from 'lucide-react';
import { CATEGORY_META, PRIORITY_META, STATUS_META } from '../../lib/meta';
import type { TaskCategory, TaskPriority, TaskStatus } from '../../lib/types';
import { useArena, useReducedMotion } from '../../hooks';
import { DrawLine, Scramble, SplitText, useMagnetic } from '../fx';
import { lockScroll, unlockScroll } from '../fx/scroll';

export function cx(...c: unknown[]) {
  return c.filter((x): x is string => typeof x === 'string' && x.length > 0).join(' ');
}

export const EASE = [0.16, 1, 0.3, 1] as const;

// ───────── Panel ─────────
export function Panel({
  children,
  className,
  brackets,
  as = 'section',
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  brackets?: boolean;
  as?: 'section' | 'div' | 'article';
  delay?: number;
}) {
  const reduced = useReducedMotion();
  const arena = useArena();
  const M = motion[as];
  return (
    <M
      initial={reduced ? false : arena ? { opacity: 0, x: -36, skewX: -5 } : { opacity: 0, y: 40, clipPath: 'inset(18% -40px -40px -40px round 10px)' }}
      whileInView={arena ? { opacity: 1, x: 0, skewX: 0 } : { opacity: 1, y: 0, clipPath: 'inset(-40px -40px -40px -40px round 10px)' }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: arena ? 0.6 : 0.9, ease: EASE, delay: reduced ? 0 : delay }}
      className={cx('panel', brackets ? 'panel-brackets' : 'panel-lock', className)}
    >
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px overflow-hidden">
        <span className="panel-trace" style={{ animationDelay: `${(delay * 1.7) % 6}s` }} />
      </span>
      {children}
    </M>
  );
}

export function PanelHeader({ code, title, right, className }: { code?: string; title: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <header className={cx('relative mb-3 flex items-center justify-between gap-4 border-b border-line2 bg-gradient-to-r from-white/[0.045] via-white/[0.01] to-transparent px-4 py-3 sm:px-5', className)}>
      <span className="absolute inset-y-0 left-0 w-[3px] bg-cyan shadow-[0_0_12px_rgb(var(--accent-rgb)/0.6)]" />
      <span className="pointer-events-none absolute top-0 right-0 h-full w-24 stripes opacity-40 [mask-image:linear-gradient(90deg,transparent,black)]" />
      <div className="flex min-w-0 items-center gap-3">
        {code && <Scramble text={`[${code}]`} className="label text-cyan" />}
        {typeof title === 'string' ? (
          <SplitText text={title} as="h2" by="word" inView stagger={0.05} className="truncate text-[16px] font-medium tracking-[0.1em] text-ink uppercase" />
        ) : (
          <h2 className="truncate text-[16px] font-medium tracking-[0.1em] text-ink uppercase">{title}</h2>
        )}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </header>
  );
}

// ───────── Button ─────────
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-cyan text-on-accent hover:brightness-110 border border-cyan shadow-[0_0_18px_rgb(var(--accent-rgb)/0.25)]',
  secondary: 'border border-line bg-bg2/80 text-ink hover:border-cyan/50 hover:bg-card2',
  ghost: 'border border-transparent text-mute hover:text-ink hover:bg-white/[0.04]',
  danger: 'border border-err/50 bg-err/10 text-err hover:bg-err/20',
  success: 'border border-ok/50 bg-ok/10 text-ok hover:bg-ok/20',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, loading, className, children, disabled, ...rest },
  ref,
) {
  const sizes = { sm: 'h-8 px-3 text-[12px] gap-1.5', md: 'h-10 px-4 text-[13px] gap-2', lg: 'h-12 px-6 text-[15px] gap-2' };
  const mag = useMagnetic<HTMLButtonElement>(variant === 'primary' ? 0.3 : 0.15, variant === 'primary' ? 8 : 4);
  useImperativeHandle(ref, () => mag.current as HTMLButtonElement);
  return (
    <button
      ref={mag}
      disabled={disabled || loading}
      className={cx(
        'btn-brackets font-display inline-flex shrink-0 items-center justify-center rounded-lg font-medium tracking-[0.08em] whitespace-nowrap uppercase select-none disabled:opacity-50',
        variant === 'primary' || variant === 'success' || variant === 'danger' ? 'btn-fill' : 'btn-line',
        sizes[size],
        BTN[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-mute transition-colors hover:border-line hover:bg-white/[0.04] hover:text-ink',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

// ───────── Tags ─────────
export function Tag({ color, children, className, solid }: { color: string; children: ReactNode; className?: string; solid?: boolean }) {
  return (
    <span
      className={cx('inline-flex h-5 items-center gap-1 rounded-md border px-1.5 font-mono text-[10px] leading-none font-medium tracking-[0.08em] whitespace-nowrap uppercase', className)}
      style={{
        color,
        borderColor: `color-mix(in srgb, ${color} 35%, transparent)`,
        background: solid ? `color-mix(in srgb, ${color} 14%, transparent)` : 'transparent',
      }}
    >
      {children}
    </span>
  );
}

export function CategoryTag({ category, short }: { category: TaskCategory; short?: boolean }) {
  const m = CATEGORY_META[category];
  return (
    <Tag color={m.color}>
      <span className="size-1.5 rounded-full" style={{ background: m.color }} />
      {short ? m.short : m.ru}
    </Tag>
  );
}

export function PriorityTag({ priority }: { priority: TaskPriority }) {
  const m = PRIORITY_META[priority];
  return <Tag color={m.color}>{m.label}</Tag>;
}

export function StatusTag({ status }: { status: TaskStatus }) {
  const m = STATUS_META[status];
  return (
    <Tag color={m.color} solid>
      {m.label}
    </Tag>
  );
}

// ───────── Form fields ─────────
export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="text-xs text-dim">{hint}</span>}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx('field', className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx('field resize-y', className)} {...rest} />;
});

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx('field', className)} {...rest}>
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <div className="text-sm text-ink">{label}</div>
        {description && <div className="text-xs text-mute">{description}</div>}
      </label>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative h-6 w-11 shrink-0 rounded-full border transition-colors', checked ? 'border-cyan/60 bg-cyan/25' : 'border-line bg-bg2')}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 36 }}
          className={cx('absolute top-0.5 size-[18px] rounded-full', checked ? 'right-0.5 bg-cyan' : 'left-0.5 bg-mute')}
        />
      </button>
    </div>
  );
}

// ───────── Segmented control ─────────
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  size?: 'sm' | 'md';
  className?: string;
}) {
  const id = useId();
  return (
    <div role="tablist" className={cx('inline-flex max-w-full overflow-x-auto rounded-lg border border-line bg-bg2/80 p-0.5', className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative shrink-0 rounded-md font-mono tracking-[0.08em] uppercase transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-[10px]' : 'h-8 px-3 text-[11px]',
              active ? 'text-ink' : 'text-mute hover:text-ink',
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-md border border-cyan/40 bg-cyan/10"
                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
              />
            )}
            <span className="relative flex items-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ───────── Progress ─────────
export function ProgressBar({ value, color = 'var(--color-cyan)', className, height = 4 }: { value: number | null; color?: string; className?: string; height?: number }) {
  const reduced = useReducedMotion();
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div className={cx('w-full overflow-hidden rounded-full bg-white/[0.06]', className)} style={{ height }}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: color, boxShadow: `0 0 12px ${color}` }}
        initial={reduced ? false : { width: 0 }}
        animate={{ width: `${v}%` }}
        transition={{ duration: reduced ? 0 : 0.9, ease: EASE }}
      />
    </div>
  );
}

export function ProgressRing({
  value,
  size = 120,
  stroke = 6,
  color = 'var(--color-cyan)',
  children,
  ticks = true,
}: {
  value: number | null;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
  ticks?: boolean;
}) {
  const reduced = useReducedMotion();
  const r = (size - stroke) / 2 - 6;
  const c = 2 * Math.PI * r;
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {ticks &&
          Array.from({ length: 60 }).map((_, i) => {
            const a = (i / 60) * Math.PI * 2;
            const r1 = size / 2 - 1;
            const r2 = size / 2 - (i % 5 === 0 ? 5 : 3);
            return (
              <line
                key={i}
                x1={size / 2 + Math.cos(a) * r1}
                y1={size / 2 + Math.sin(a) * r1}
                x2={size / 2 + Math.cos(a) * r2}
                y2={size / 2 + Math.sin(a) * r2}
                stroke="var(--color-line)"
                strokeWidth={1}
              />
            );
          })}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduced ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (v / 100) * c }}
          transition={{ duration: reduced ? 0 : 1.1, ease: EASE }}
          style={{ filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

// ───────── Animated number ─────────
export function AnimatedNumber({ value, decimals = 0, suffix = '', className }: { value: number; decimals?: number; suffix?: string; className?: string }) {
  const reduced = useReducedMotion();
  const mv = useMotionValue(reduced ? value : 0);
  const text = useTransform(mv, (v) => v.toFixed(decimals) + suffix);
  const first = useRef(true);
  useEffect(() => {
    if (reduced) {
      mv.set(value);
      return;
    }
    const ctrl = animate(mv, value, { duration: first.current ? 1.1 : 0.6, ease: EASE });
    first.current = false;
    return () => ctrl.stop();
  }, [value, reduced, mv]);
  return <motion.span className={cx('num', className)}>{text}</motion.span>;
}

// ───────── Stat ─────────
export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="label truncate">{label}</span>
      <span className="num text-2xl leading-8 font-medium" style={{ color: tone }}>
        {value}
      </span>
      {sub && <span className="truncate text-xs text-mute">{sub}</span>}
    </div>
  );
}

// ───────── Empty state ─────────
export function EmptyState({ code, title, body, icon, action }: { code?: string; title: string; body?: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      {icon && (
        <div className="relative mb-1 flex size-14 items-center justify-center rounded-full border border-line text-mute">
          <span className="absolute inset-[-6px] rounded-full border border-dashed border-line2" />
          {icon}
        </div>
      )}
      {code && <span className="label text-cyan/70">{code}</span>}
      <div className="text-base font-semibold text-ink">{title}</div>
      {body && <div className="max-w-md text-sm text-mute">{body}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function NoData({ label = 'Недостаточно данных', className }: { label?: string; className?: string }) {
  return (
    <div className={cx('flex h-full min-h-24 items-center justify-center rounded-lg border border-dashed border-line2 px-4 text-center', className)}>
      <span className="label">{label}</span>
    </div>
  );
}

// ───────── Modal ─────────
export function Modal({
  open,
  onClose,
  title,
  code,
  children,
  footer,
  width = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  code?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    lockScroll();
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockScroll();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[85] flex items-end justify-center sm:items-center sm:p-6" data-lenis-prevent>
          <motion.div
            className="absolute inset-0 bg-[#020302]/75 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={cx('panel panel-brackets relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-b-none bg-card sm:rounded-b-[10px]', width)}
            initial={{ opacity: 0, y: 60, clipPath: 'inset(30% 0% 0% 0% round 10px)' }}
            animate={{ opacity: 1, y: 0, clipPath: 'inset(0% 0% 0% 0% round 10px)' }}
            exit={{ opacity: 0, y: 30, clipPath: 'inset(0% 0% 40% 0% round 10px)', transition: { duration: 0.3, ease: EASE } }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <header className="flex items-center justify-between gap-4 border-b border-line2 px-5 py-4">
              <div className="flex min-w-0 flex-col">
                {code && <span className="label text-cyan/80">{code}</span>}
                <h2 className="truncate text-[20px] font-medium tracking-[0.06em] uppercase">{title}</h2>
              </div>
              <IconButton label="Закрыть" onClick={onClose}>
                <X className="size-4" />
              </IconButton>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
            {footer && <footer className="safe-bottom flex flex-wrap items-center justify-end gap-2 border-t border-line2 px-5 py-4">{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

// ───────── Drawer (right side) ─────────
export function Drawer({ open, onClose, children, width = 'sm:max-w-lg' }: { open: boolean; onClose: () => void; children: ReactNode; width?: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    lockScroll();
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockScroll();
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex justify-end" data-lenis-prevent>
          <motion.div className="absolute inset-0 bg-[#020302]/60 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            className={cx('relative flex h-full w-full flex-col border-l border-line bg-bg2 shadow-2xl', width)}
            initial={{ x: '100%', clipPath: 'inset(0 0 0 30%)' }}
            animate={{ x: 0, clipPath: 'inset(0 0 0 0%)' }}
            exit={{ x: '100%', transition: { duration: 0.35, ease: [0.76, 0, 0.24, 1] } }}
            transition={{ duration: 0.7, ease: EASE }}
          >
            {children}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

// ───────── Animated checkbox ─────────
export function CheckCircle({ checked, onToggle, color = 'var(--color-ok)', size = 22, label }: { checked: boolean; onToggle: () => void; color?: string; size?: number; label: string }) {
  return (
    <button
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="group relative flex shrink-0 items-center justify-center p-2 -m-2"
    >
      <motion.span
        className="relative flex items-center justify-center rounded-[2px] border transition-colors"
        style={{ width: size, height: size, borderColor: checked ? color : 'var(--color-line)' }}
        whileTap={{ scale: 0.85 }}
        transition={{ duration: 0.2 }}
      >
        <motion.span className="absolute inset-0 rounded-[1px]" style={{ background: color }} initial={false} animate={{ opacity: checked ? 0.2 : 0 }} transition={{ duration: 0.2 }} />
        <svg viewBox="0 0 24 24" className="relative size-[70%]" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <motion.path
            d="M5 12.5l4.5 4.5L19 7.5"
            initial={false}
            variants={{ on: { pathLength: 1, opacity: 1 } as never, off: { pathLength: 0, opacity: 0 } as never }}
            animate={checked ? 'on' : 'off'}
            transition={{ duration: 0.3, ease: EASE }}
          />
        </svg>
        <AnimatePresence>
          {checked && (
            <motion.span
              key="pulse"
              className="absolute inset-0 rounded-[2px]"
              style={{ border: `1px solid ${color}` }}
              initial={{ scale: 1, opacity: 0.8 }}
              animate={{ scale: 2.2, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          )}
        </AnimatePresence>
      </motion.span>
      {!checked && <span className="absolute inset-2 bg-white/0 transition-colors group-hover:bg-white/[0.04]" />}
    </button>
  );
}

export function PageHeader({ code, title, subtitle, right }: { code: string; title: string; subtitle?: ReactNode; right?: ReactNode }) {
  const index = /^\d+/.exec(code)?.[0];
  const arena = useArena();
  return (
    <div className="relative isolate mb-8 sm:mb-10">
      {index && (
        <motion.span
          aria-hidden
          className="index-outline font-display pointer-events-none absolute -top-8 right-0 -z-10 text-[clamp(120px,20vw,300px)] leading-none font-bold select-none"
          initial={{ opacity: 0, x: 60, filter: 'blur(10px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          transition={{ duration: 1.4, ease: EASE, delay: 0.2 }}
        >
          {index}
        </motion.span>
      )}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {arena ? (
            <motion.div className="mb-3 flex items-center gap-3" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: EASE, delay: 0.1 }}>
              <span className="arena-skew font-display bg-cyan px-3.5 py-1 text-[12px] font-bold tracking-[0.16em] text-white uppercase" style={{ ['--cut' as string]: '8px' }}>
                {code}
              </span>
              <span className="h-[2px] w-16 bg-gradient-to-r from-cyan to-transparent" />
            </motion.div>
          ) : (
            <div className="label mb-3 flex items-center gap-2 text-cyan/80">
              <motion.span className="h-px w-8 bg-cyan/60" style={{ transformOrigin: 'left' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.8, ease: EASE, delay: 0.1 }} />
              <Scramble text={code} delay={0.1} />
            </div>
          )}
          <div className="rgb-split">
            <SplitText text={title} as="h1" delay={0.15} stagger={0.03} className="text-[clamp(40px,7vw,104px)] leading-[0.92] font-semibold tracking-[0.02em] uppercase" />
          </div>
          {subtitle && (
            <motion.div className="mt-3 max-w-2xl text-sm text-mute" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.45 }}>
              {subtitle}
            </motion.div>
          )}
        </div>
        {right && (
          <motion.div className="flex flex-wrap items-center gap-2" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.35 }}>
            {right}
          </motion.div>
        )}
      </div>
      <DrawLine className="mt-6 h-px w-full bg-gradient-to-r from-cyan/40 via-line to-transparent" delay={0.2} />
    </div>
  );
}
