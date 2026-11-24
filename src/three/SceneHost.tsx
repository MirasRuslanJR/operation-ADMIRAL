import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { SceneState } from './CommandScene';
import { useMediaQuery, useReducedMotion } from '../hooks';
import { useStore } from '../store/useStore';

const CommandScene = lazy(() => import('./CommandScene'));

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    /* WebGL context or shader failure — показываем 2D-вариант */
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const STATE_COLOR: Record<SceneState, string> = {
  ACTIVE: '#55D6E8',
  COMPLETE: '#50C99A',
  NEUTRAL: '#6F8FD8',
  WARNING: '#F3B94F',
};

/** 2D-компас: используется, если WebGL недоступен или 3D отключено */
export function CompassFallback({ state, progress }: { state: SceneState; progress: number }) {
  const reduced = useReducedMotion();
  const color = STATE_COLOR[state];
  const r = 118;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex size-full items-center justify-center">
      <svg viewBox="0 0 300 300" className="h-full max-h-[320px] w-auto">
        <circle cx="150" cy="150" r="140" fill="none" stroke="#1a2738" />
        {Array.from({ length: 72 }).map((_, i) => {
          const a = (i / 72) * Math.PI * 2;
          const major = i % 6 === 0;
          return (
            <line
              key={i}
              x1={150 + Math.cos(a) * 132}
              y1={150 + Math.sin(a) * 132}
              x2={150 + Math.cos(a) * (major ? 120 : 126)}
              y2={150 + Math.sin(a) * (major ? 120 : 126)}
              stroke={major ? color : '#243346'}
              strokeWidth="1"
              opacity={major ? 0.8 : 1}
            />
          );
        })}
        <circle cx="150" cy="150" r={r} fill="none" stroke="rgb(255 255 255 / 0.05)" strokeWidth="3" />
        <motion.circle
          cx="150"
          cy="150"
          r={r}
          fill="none"
          stroke="#50C99A"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - progress * c }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
          transform="rotate(-90 150 150)"
        />
        <motion.g
          animate={reduced ? undefined : { rotate: [0, 360] }}
          transition={{ duration: 90, repeat: Infinity, ease: 'linear' }}
          style={{ originX: '150px', originY: '150px' }}
        >
          <circle cx="150" cy="150" r="90" fill="none" stroke={color} strokeOpacity="0.35" strokeDasharray="3 7" />
        </motion.g>
        <circle cx="150" cy="150" r="60" fill="none" stroke="#243346" />
        <path d="M150 62 L161 150 L150 238 L139 150 Z" fill="#0f2a33" stroke={color} strokeWidth="1" />
        <path d="M150 62 L161 150 L139 150 Z" fill={color} opacity="0.85" />
        <circle cx="150" cy="150" r="7" fill="#0d1420" stroke={color} />
        <text x="150" y="34" textAnchor="middle" fill={color} fontFamily="JetBrains Mono Variable, monospace" fontSize="11" letterSpacing="2">
          N
        </text>
      </svg>
    </div>
  );
}

export function SceneHost({ state, progress, variant = 'panel' }: { state: SceneState; progress: number; variant?: 'panel' | 'hero' }) {
  const pref = useStore((s) => s.settings.scene3d);
  const reduced = useReducedMotion();
  const mobile = useMediaQuery('(max-width: 767px)');
  const [gl] = useState(() => webglAvailable());
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const on = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  const lowPower = mobile || (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4);
  const use3d = gl && pref !== 'OFF';
  const fallback = (
    <div className={variant === 'hero' ? 'flex size-full items-center justify-center lg:justify-end lg:pr-[12%]' : 'size-full'}>
      <div className={variant === 'hero' ? 'h-[60%] w-full max-w-[520px] opacity-80' : 'size-full'}>
        <CompassFallback state={state} progress={progress} />
      </div>
    </div>
  );

  return (
    <div ref={ref} className="relative size-full">
      {use3d ? (
        <SceneBoundary fallback={fallback}>
          <Suspense fallback={<div className="flex size-full items-center justify-center"><span className="label animate-pulse">Инициализация навигации…</span></div>}>
            <CommandScene state={state} progress={progress} reduced={reduced} lowPower={lowPower} running={visible && pageVisible} hero={variant === 'hero'} />
          </Suspense>
        </SceneBoundary>
      ) : (
        fallback
      )}
    </div>
  );
}
