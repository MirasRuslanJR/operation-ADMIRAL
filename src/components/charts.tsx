import { useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useReducedMotion } from '../hooks';
import { EASE, NoData, cx } from './ui';

// Общие правила: одна ось, тонкие метки, рецессивная сетка, всплывающая подсказка по наведению,
// легенда при ≥ 2 сериях, текст — только токенами текста.

const W = 640;

/** framer-motion typings reject numeric pathLength in this React types combo; runtime accepts it */
const pl = (v: number) => ({ pathLength: v }) as never;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * p;
}

function Tooltip({ x, y, children, width }: { x: number; y: number; children: ReactNode; width: number }) {
  const left = Math.min(Math.max(x, 70), width - 70);
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-bg2/95 px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg backdrop-blur"
      style={{ left: `${(left / width) * 100}%`, top: y - 8 }}
    >
      {children}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5 text-xs text-mute">
          <span className="size-2 rounded-[2px]" style={{ background: i.color }} />
          {i.label}
          {i.value && <span className="num text-ink">{i.value}</span>}
        </span>
      ))}
    </div>
  );
}

// ───────── Line ─────────
export interface LineSeries {
  name: string;
  color: string;
  values: (number | null)[];
}

export function LineChart({ labels, series, height = 200, format = (v: number) => String(Math.round(v)), yMax }: { labels: string[]; series: LineSeries[]; height?: number; format?: (v: number) => string; yMax?: number }) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const pad = { l: 36, r: 12, t: 12, b: 24 };
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  if (!all.length) return <NoData className="h-[200px]" />;
  const max = yMax ?? niceMax(Math.max(...all));
  const iw = W - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (labels.length <= 1 ? iw / 2 : (i / (labels.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, max / 2, max];
  const every = Math.ceil(labels.length / 8);

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - pad.l) / iw) * (labels.length - 1));
    setHover(Math.max(0, Math.min(labels.length - 1, i)));
  };

  return (
    <div className="relative">
      <svg ref={ref} viewBox={`0 0 ${W} ${height}`} className="w-full touch-none" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--color-line2)" strokeWidth={1} />
            <text x={pad.l - 8} y={y(t) + 3} textAnchor="end" className="num fill-dim text-[10px]">
              {format(t)}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % every === 0 || i === labels.length - 1 ? (
            <text key={i} x={x(i)} y={height - 6} textAnchor="middle" className="num fill-dim text-[10px]">
              {l}
            </text>
          ) : null,
        )}
        {series.map((s, si) => {
          const segs: string[] = [];
          let cur = '';
          s.values.forEach((v, i) => {
            if (v == null) {
              if (cur) segs.push(cur);
              cur = '';
              return;
            }
            cur += `${cur ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
          });
          if (cur) segs.push(cur);
          return (
            <g key={s.name}>
              {si === 0 && segs.length === 1 && series.length === 1 && (
                <motion.path
                  d={`${segs[0]}L${x(s.values.length - 1 - [...s.values].reverse().findIndex((v) => v != null))},${pad.t + ih}L${x(s.values.findIndex((v) => v != null))},${pad.t + ih}Z`}
                  fill={s.color}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.08 }}
                  transition={{ duration: 0.8, delay: 0.4 }}
                />
              )}
              {segs.map((d, k) => (
                <motion.path
                  key={k}
                  d={d}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  initial={reduced ? false : pl(0)}
                  animate={pl(1)}
                  transition={{ duration: 1.1, ease: EASE, delay: si * 0.15 }}
                />
              ))}
            </g>
          );
        })}
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--color-mute)" strokeWidth={1} strokeDasharray="2 3" />
            {series.map((s) =>
              s.values[hover] != null ? <circle key={s.name} cx={x(hover)} cy={y(s.values[hover]!)} r={4} fill={s.color} stroke="var(--color-card)" strokeWidth={2} /> : null,
            )}
          </g>
        )}
      </svg>
      {hover != null && (
        <Tooltip x={x(hover)} y={pad.t} width={W}>
          <div className="num mb-0.5 text-dim">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center gap-2">
              <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
              <span className="text-mute">{s.name}</span>
              <span className="num ml-auto text-ink">{s.values[hover] == null ? '—' : format(s.values[hover]!)}</span>
            </div>
          ))}
        </Tooltip>
      )}
      {series.length > 1 && (
        <div className="mt-2">
          <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />
        </div>
      )}
    </div>
  );
}

// ───────── Bars (stacked) ─────────
export interface BarSeries {
  name: string;
  color: string;
  values: number[];
}

export function BarChart({ labels, series, height = 200, format = (v: number) => String(Math.round(v)), highlight }: { labels: string[]; series: BarSeries[]; height?: number; format?: (v: number) => string; highlight?: number }) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 36, r: 12, t: 12, b: 24 };
  const totals = labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0));
  if (!totals.some((t) => t > 0)) return <NoData className="h-[200px]" />;
  const max = niceMax(Math.max(...totals));
  const iw = W - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const slot = iw / labels.length;
  const bw = Math.min(36, slot * 0.6);
  const y = (v: number) => (v / max) * ih;
  const every = Math.ceil(labels.length / 10);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" onPointerLeave={() => setHover(null)}>
        {[0, max / 2, max].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={pad.t + ih - y(t)} y2={pad.t + ih - y(t)} stroke="var(--color-line2)" />
            <text x={pad.l - 8} y={pad.t + ih - y(t) + 3} textAnchor="end" className="num fill-dim text-[10px]">
              {format(t)}
            </text>
          </g>
        ))}
        {labels.map((l, i) => {
          const cx0 = pad.l + slot * i + slot / 2;
          let acc = 0;
          const n = series.filter((s) => (s.values[i] ?? 0) > 0).length;
          let drawn = 0;
          return (
            <g key={i} onPointerEnter={() => setHover(i)}>
              <rect x={pad.l + slot * i} y={pad.t} width={slot} height={ih} fill={hover === i ? 'rgb(255 255 255 / 0.03)' : 'transparent'} />
              {series.map((s, si) => {
                const v = s.values[i] ?? 0;
                if (v <= 0) return null;
                const h = Math.max(1, y(v) - (drawn < n - 1 ? 2 : 0));
                const top = pad.t + ih - y(acc) - y(v);
                acc += v;
                drawn++;
                const isTop = drawn === n;
                return (
                  <motion.rect
                    key={s.name}
                    x={cx0 - bw / 2}
                    width={bw}
                    rx={isTop ? 4 : 0}
                    fill={s.color}
                    opacity={highlight != null && highlight !== i ? 0.55 : 1}
                    initial={reduced ? false : { y: pad.t + ih, height: 0 }}
                    animate={{ y: top, height: h }}
                    transition={{ duration: 0.7, ease: EASE, delay: i * 0.025 + si * 0.05 }}
                  />
                );
              })}
              {(i % every === 0 || i === labels.length - 1) && (
                <text x={cx0} y={height - 6} textAnchor="middle" className={cx('num text-[10px]', highlight === i ? 'fill-ink' : 'fill-dim')}>
                  {l}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <Tooltip x={pad.l + slot * hover + slot / 2} y={0} width={W}>
          <div className="num mb-0.5 text-dim">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center gap-2">
              <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
              <span className="text-mute">{s.name}</span>
              <span className="num ml-auto pl-3 text-ink">{format(s.values[hover] ?? 0)}</span>
            </div>
          ))}
        </Tooltip>
      )}
      {series.length > 1 && (
        <div className="mt-2">
          <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />
        </div>
      )}
    </div>
  );
}

// ───────── Horizontal bars ─────────
export function HBars({ items, format = (v: number) => String(v) }: { items: { label: string; value: number; color: string }[]; format?: (v: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.some((i) => i.value > 0)) return <NoData />;
  return (
    <div className="flex flex-col gap-2.5">
      {items.map((i, k) => (
        <div key={i.label} className="grid grid-cols-[120px_1fr_auto] items-center gap-3">
          <span className="flex items-center gap-2 truncate text-xs text-mute">
            <span className="size-2 shrink-0 rounded-[2px]" style={{ background: i.color }} />
            {i.label}
          </span>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.04]">
            <motion.div className="h-full rounded-full" style={{ background: i.color }} initial={{ width: 0 }} animate={{ width: `${(i.value / max) * 100}%` }} transition={{ duration: 0.8, ease: EASE, delay: k * 0.05 }} />
          </div>
          <span className="num w-16 text-right text-xs text-ink">{format(i.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ───────── Donut ─────────
export function Donut({ items, center, format = (v: number) => String(v), size = 180 }: { items: { label: string; value: number; color: string }[]; center?: ReactNode; format?: (v: number) => string; size?: number }) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const total = items.reduce((a, i) => a + i.value, 0);
  const arcs = useMemo(() => {
    let a0 = -Math.PI / 2;
    const gap = items.filter((i) => i.value > 0).length > 1 ? 0.025 : 0;
    return items.map((i) => {
      const frac = total ? i.value / total : 0;
      const a1 = a0 + frac * Math.PI * 2;
      const res = { ...i, a0: a0 + gap / 2, a1: Math.max(a0 + gap / 2, a1 - gap / 2), frac };
      a0 = a1;
      return res;
    });
  }, [items, total]);
  if (!total) return <NoData className="h-[180px]" />;
  const r = 70;
  const sw = 16;
  const arcPath = (a0: number, a1: number) => {
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M${100 + r * Math.cos(a0)},${100 + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${100 + r * Math.cos(a1)},${100 + r * Math.sin(a1)}`;
  };
  const h = hover != null ? arcs[hover] : null;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 200 200" className="size-full">
          <circle cx={100} cy={100} r={r} fill="none" stroke="rgb(255 255 255 / 0.04)" strokeWidth={sw} />
          {arcs.map((a, i) =>
            a.value > 0 ? (
              <motion.path
                key={a.label}
                d={a.frac >= 0.999 ? `M100,${100 - r} A${r},${r} 0 1 1 99.99,${100 - r}` : arcPath(a.a0, a.a1)}
                fill="none"
                stroke={a.color}
                strokeWidth={hover === i ? sw + 4 : sw}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                initial={reduced ? false : pl(0)}
                animate={pl(1)}
                transition={{ duration: 0.9, ease: EASE, delay: i * 0.08 }}
                className="cursor-pointer transition-[stroke-width]"
              />
            ) : null,
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {h ? (
            <>
              <span className="num text-xl">{Math.round(h.frac * 100)}%</span>
              <span className="max-w-[100px] truncate text-[11px] text-mute">{h.label}</span>
            </>
          ) : (
            center
          )}
        </div>
      </div>
      <ul className="flex w-full flex-col gap-1.5">
        {arcs
          .filter((a) => a.value > 0)
          .map((a) => (
            <li key={a.label} className="flex items-center gap-2 text-xs" onPointerEnter={() => setHover(arcs.indexOf(a))} onPointerLeave={() => setHover(null)}>
              <span className="size-2 shrink-0 rounded-[2px]" style={{ background: a.color }} />
              <span className="min-w-0 flex-1 truncate text-mute">{a.label}</span>
              <span className="num text-ink">{format(a.value)}</span>
              <span className="num w-10 text-right text-dim">{Math.round(a.frac * 100)}%</span>
            </li>
          ))}
      </ul>
    </div>
  );
}

// ───────── Heatmap calendar ─────────
const HEAT = ['rgb(255 255 255 / 0.04)', 'rgb(var(--accent-rgb) / 0.2)', 'rgb(var(--accent-rgb) / 0.4)', 'rgb(var(--accent-rgb) / 0.65)', 'rgb(var(--accent-rgb) / 1)'];

export function Heatmap({ days, values, weekStartsOn = 1, format }: { days: string[]; values: Record<string, number>; weekStartsOn?: 0 | 1; format: (d: string, v: number) => string }) {
  const [hover, setHover] = useState<{ d: string; i: number; j: number } | null>(null);
  const max = Math.max(0, ...days.map((d) => values[d] ?? 0));
  if (max === 0) return <NoData />;
  const first = new Date(days[0] + 'T12:00:00').getDay();
  const offset = (first - weekStartsOn + 7) % 7;
  const cells = [...Array(offset).fill(null), ...days];
  const weeks = Math.ceil(cells.length / 7);
  const level = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  const size = 12;
  const gap = 3;
  return (
    <div className="relative overflow-x-auto">
      <svg width={weeks * (size + gap)} height={7 * (size + gap)} role="img">
        {cells.map((d, k) => {
          if (!d) return null;
          const i = Math.floor(k / 7);
          const j = k % 7;
          const v = values[d] ?? 0;
          return (
            <motion.rect
              key={d}
              x={i * (size + gap)}
              y={j * (size + gap)}
              width={size}
              height={size}
              rx={3}
              fill={HEAT[level(v)]}
              stroke={hover?.d === d ? 'var(--color-ink)' : 'none'}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: i * 0.012 }}
              onPointerEnter={() => setHover({ d, i, j })}
              onPointerLeave={() => setHover(null)}
            />
          );
        })}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute z-10 rounded-md border border-line bg-bg2/95 px-2 py-1 text-xs whitespace-nowrap" style={{ left: Math.min(hover.i * (size + gap), weeks * (size + gap) - 140), top: hover.j * (size + gap) + 18 }}>
          {format(hover.d, values[hover.d] ?? 0)}
        </div>
      )}
      <div className="mt-2 flex items-center gap-1.5 text-[10px] text-dim">
        меньше
        {HEAT.map((c) => (
          <span key={c} className="size-2.5 rounded-[3px]" style={{ background: c }} />
        ))}
        больше
      </div>
    </div>
  );
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer text-mute select-none hover:text-ink">Показать таблицей</summary>
      <div className="mt-2 max-h-56 overflow-auto rounded-md border border-line2">
        <table className="w-full">
          <thead className="sticky top-0 bg-bg2">
            <tr>
              {head.map((h) => (
                <th key={h} className="label px-2 py-1.5 text-left text-[10px]">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line2">
                {r.map((c, j) => (
                  <td key={j} className="num px-2 py-1 text-ink/90">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
