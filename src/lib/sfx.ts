// Синтезированные звуки интерфейса (Web Audio, без аудиофайлов).
// Тихие, короткие; включаются/выключаются в настройках.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let arena = false;

export function setSoundEnabled(v: boolean) {
  enabled = v;
}

/** Набор звуков под стиль оформления: OPS — военные сигналы, ARENA — резкие игровые щелчки */
export function setSfxStyle(style: 'OPS' | 'ARENA') {
  arena = style === 'ARENA';
}

function audio(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return ctx.state === 'running' ? ctx : null;
  } catch {
    return null;
  }
}

/** Разблокировать звук при первом действии пользователя (политика автозапуска браузеров) */
export function installSoundUnlock() {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    audio();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; slide?: number; delay?: number } = {}) {
  const a = audio();
  if (!a || !master) return;
  const t0 = a.currentTime + (opts.delay ?? 0);
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = opts.type ?? 'square';
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * opts.slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.03, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, opts: { gain?: number; from?: number; to?: number; delay?: number } = {}) {
  const a = audio();
  if (!a || !master) return;
  const t0 = a.currentTime + (opts.delay ?? 0);
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(opts.from ?? 400, t0);
  f.frequency.exponentialRampToValueAtTime(opts.to ?? 2400, t0 + dur);
  f.Q.value = 0.8;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.05, t0 + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

let lastTick = 0;
export const sfx = {
  /** Печать текста телетайпом */
  type() {
    const now = performance.now();
    if (now - lastTick < 34) return;
    lastTick = now;
    if (arena) tone(900 + Math.random() * 300, 0.014, { type: 'triangle', gain: 0.02 });
    else tone(1800 + Math.random() * 500, 0.018, { gain: 0.012 });
  },
  /** Наведение на пункт меню */
  hover() {
    const now = performance.now();
    if (now - lastTick < 50) return;
    lastTick = now;
    if (arena) tone(3400, 0.015, { type: 'triangle', gain: 0.014 });
    else tone(2600, 0.02, { type: 'sine', gain: 0.012 });
  },
  /** Выбор пункта */
  select() {
    if (arena) {
      tone(110, 0.09, { type: 'sine', gain: 0.08, slide: 0.5 });
      tone(620, 0.04, { type: 'square', gain: 0.016 });
      tone(1240, 0.06, { type: 'square', gain: 0.014, delay: 0.035 });
      return;
    }
    tone(1200, 0.05, { type: 'square', gain: 0.02 });
    tone(1800, 0.06, { type: 'square', gain: 0.016, delay: 0.045 });
  },
  /** Захват цели на карте */
  lock() {
    if (arena) {
      tone(1500, 0.05, { type: 'triangle', gain: 0.04 });
      tone(2250, 0.16, { type: 'triangle', gain: 0.035, delay: 0.06 });
      return;
    }
    tone(880, 0.07, { type: 'sine', gain: 0.04 });
    tone(1320, 0.12, { type: 'sine', gain: 0.035, delay: 0.08 });
  },
  /** Появление заголовка миссии */
  title() {
    if (arena) {
      tone(72, 0.7, { type: 'sine', gain: 0.16, slide: 0.45 });
      noise(0.35, { gain: 0.05, from: 5000, to: 900 });
      return;
    }
    tone(58, 1.1, { type: 'sine', gain: 0.12, slide: 0.7 });
    noise(0.9, { gain: 0.03, from: 200, to: 900 });
  },
  /** Переход / загрузка */
  whoosh() {
    if (arena) {
      noise(0.3, { gain: 0.06, from: 600, to: 7000 });
      tone(90, 0.25, { type: 'sine', gain: 0.09, slide: 0.5, delay: 0.28 });
      return;
    }
    noise(0.45, { gain: 0.04, from: 300, to: 3500 });
  },
  /** Задача выполнена */
  objective() {
    if (arena) {
      tone(988, 0.07, { type: 'triangle', gain: 0.05 });
      tone(1319, 0.07, { type: 'triangle', gain: 0.05, delay: 0.06 });
      tone(1976, 0.3, { type: 'triangle', gain: 0.045, delay: 0.12 });
      tone(2637, 0.4, { type: 'sine', gain: 0.02, delay: 0.16 });
      return;
    }
    tone(660, 0.09, { type: 'triangle', gain: 0.05 });
    tone(990, 0.14, { type: 'triangle', gain: 0.045, delay: 0.09 });
    tone(1320, 0.22, { type: 'triangle', gain: 0.04, delay: 0.18 });
  },
};

/** Звуки наведения и выбора для кнопок меню (только мышь) */
export function installUiSounds() {
  if (typeof window === 'undefined') return;
  let lastEl: Element | null = null;
  window.addEventListener(
    'pointerover',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as Element | null)?.closest?.('nav button, [role=tab], .btn-fill, .btn-line, .arena-card');
      if (el && el !== lastEl) sfx.hover();
      lastEl = el ?? null;
    },
    { passive: true },
  );
  window.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('nav button, [role=tab], .btn-fill');
      if (el) sfx.select();
    },
    { passive: true, capture: true },
  );
}
