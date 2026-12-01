import type { ReactNode } from 'react';

const GOLD = 'var(--color-warn)';

function star(cx: number, cy: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)},${(cy + Math.sin(a) * rr).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** Знак звания: пластина-щит, шевроны / полосы / звёзды по ступени */
export function RankInsignia({ index, className, glow = true }: { index: number; className?: string; glow?: boolean }) {
  const flag = index >= 11;
  const color = flag ? GOLD : 'var(--color-cyan)';
  const parts: ReactNode[] = [];

  if (index === 0) {
    parts.push(<rect key="b" x="17" y="30" width="14" height="2.5" fill={color} opacity="0.8" />);
  } else if (index <= 4) {
    const n = Math.min(3, index);
    for (let i = 0; i < n; i++) {
      const y = 15 + i * 7;
      parts.push(<path key={'c' + i} d={`M14 ${y} L24 ${y + 6} L34 ${y} L34 ${y + 3.2} L24 ${y + 9.2} L14 ${y + 3.2} Z`} fill={color} />);
    }
    if (index === 4) parts.push(<rect key="bar" x="15" y="37" width="18" height="2.2" fill={color} opacity="0.7" />);
  } else {
    const tier = Math.floor((index - 5) / 3); // 0 — младшие офицеры, 1 — старшие, 2 — адмиралы
    const n = ((index - 5) % 3) + 1;
    const r = tier === 0 ? 4.2 : tier === 1 ? 4.8 : 5.2;
    const xs = n === 1 ? [24] : n === 2 ? [18, 30] : [14.5, 24, 33.5];
    // Полосы сверху: одна у младших офицеров, две у старших и адмиралов
    parts.push(<rect key="l1" x="12" y="11" width="24" height="2.2" fill={color} opacity="0.9" />);
    if (tier >= 1) parts.push(<rect key="l2" x="12" y="15" width="24" height="2.2" fill={color} opacity="0.9" />);
    const sy = tier === 2 ? 25 : 27;
    xs.forEach((x, i) => parts.push(<polygon key={'s' + i} points={star(x, sy, r)} fill={color} />));
    if (tier === 2) {
      parts.push(
        <g key="anc" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round">
          <path d="M24 33 V40 M21.5 34.5 H26.5 M19.5 37.5 Q24 42 28.5 37.5" />
        </g>,
      );
    }
  }

  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <linearGradient id={`rk-${index}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-card2)" />
          <stop offset="1" stopColor="var(--color-bg)" />
        </linearGradient>
      </defs>
      <path
        d="M8 6 H40 V30 Q40 40 24 46 Q8 40 8 30 Z"
        fill={`url(#rk-${index})`}
        stroke={color}
        strokeWidth="1.6"
        style={glow ? { filter: `drop-shadow(0 0 6px ${flag ? 'rgb(255 178 46 / 0.45)' : 'rgb(var(--accent-rgb) / 0.4)'})` } : undefined}
      />
      <path d="M11 9 H37" stroke={color} strokeWidth="0.8" opacity="0.4" />
      {parts}
    </svg>
  );
}

/** Эмблемы-награды сезонов (оригинальные рисунки) */
export function RewardEmblem({ id, className }: { id: string; className?: string }) {
  const c = 'var(--color-cyan)';
  const b = 'var(--color-blue)';
  const ring = <circle cx="20" cy="20" r="18" fill="none" stroke="var(--color-line)" strokeWidth="1.5" />;
  let body: ReactNode;
  switch (id) {
    case 'anchor':
      body = (
        <g fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="20" cy="10.5" r="2.6" />
          <path d="M20 13 V31 M14 17 H26 M10.5 24 Q12 31.5 20 31.5 Q28 31.5 29.5 24" />
          <path d="M8.5 25.5 L10.5 23.5 L12.5 25.5 M27.5 25.5 L29.5 23.5 L31.5 25.5" stroke={b} />
        </g>
      );
      break;
    case 'wings':
      body = (
        <g>
          <path d="M20 15 L5 12 Q7 19 13 21 L8 22 Q12 26 18 25 Z" fill={c} />
          <path d="M20 15 L35 12 Q33 19 27 21 L32 22 Q28 26 22 25 Z" fill={c} />
          <path d="M20 13 L23 20 L20 30 L17 20 Z" fill={b} />
        </g>
      );
      break;
    case 'trident':
      body = (
        <g fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 7 V33 M12 10 V17 Q12 22 20 22 Q28 22 28 17 V10" />
          <path d="M10.5 12 L12 9 L13.5 12 M18.5 9.5 L20 6.5 L21.5 9.5 M26.5 12 L28 9 L29.5 12" stroke={b} />
        </g>
      );
      break;
    case 'polaris':
      body = (
        <g>
          <path d="M20 4 L22.5 17.5 L36 20 L22.5 22.5 L20 36 L17.5 22.5 L4 20 L17.5 17.5 Z" fill={c} />
          <path d="M20 10 L21.2 18.8 L30 20 L21.2 21.2 L20 30 L18.8 21.2 L10 20 L18.8 18.8 Z" fill={b} />
        </g>
      );
      break;
    case 'laurel':
      body = (
        <g>
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <ellipse cx={11 + i * 0.6} cy={28 - i * 4.2} rx="2.2" ry="4" transform={`rotate(${-35 + i * 8} ${11 + i * 0.6} ${28 - i * 4.2})`} fill={c} />
              <ellipse cx={29 - i * 0.6} cy={28 - i * 4.2} rx="2.2" ry="4" transform={`rotate(${35 - i * 8} ${29 - i * 0.6} ${28 - i * 4.2})`} fill={c} />
            </g>
          ))}
          <polygon points={star(20, 19, 5)} fill={b} />
        </g>
      );
      break;
    default:
      body = (
        <g>
          <circle cx="20" cy="20" r="12" fill="none" stroke={c} strokeWidth="1" strokeDasharray="2 3" opacity="0.8" />
          <path d="M20 5 L23.5 20 L20 35 L16.5 20 Z" fill={c} />
          <path d="M20 20 L23.5 20 L20 35 L16.5 20 Z" fill={b} />
        </g>
      );
  }
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      {ring}
      {body}
    </svg>
  );
}
