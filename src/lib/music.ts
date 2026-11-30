// Оригинальный генеративный саундтрек в духе военного кино-эмбиента.
// Полностью синтезируется в Web Audio: никаких аудиофайлов и чужих мелодий.
// Слои: низкий гул, струнные пэды, остинато, тайко, тиканье, рог, радиопомехи.
// Режимы: ambient (фон приложения), briefing (заставки, загрузка), focus (тихо, для концентрации).
import { create } from 'zustand';

export type MusicMode = 'ambient' | 'briefing' | 'focus';
export type Stinger = 'mission' | 'victory' | 'section';

type Layer = 'drone' | 'pad' | 'ostinato' | 'taiko' | 'ticks' | 'horn' | 'radio';

const MIX: Record<MusicMode, Record<Layer, number>> = {
  ambient: { drone: 0.55, pad: 0.55, ostinato: 0.16, taiko: 0.35, ticks: 0.2, horn: 0.45, radio: 0.5 },
  briefing: { drone: 0.75, pad: 0.6, ostinato: 0.7, taiko: 0.85, ticks: 0.45, horn: 0.5, radio: 0.6 },
  focus: { drone: 0.4, pad: 0.42, ostinato: 0, taiko: 0, ticks: 0.08, horn: 0, radio: 0 },
};

const BPM = 84;
const STEP = 60 / BPM / 4; // шестнадцатая
const STEPS_PER_CHORD = 32; // 2 такта

/** Аккорды ре-минора: корень для баса/остинато и голоса пэда */
interface Chord {
  root: number;
  pad: number[];
}
const DM: Chord = { root: 38, pad: [50, 53, 57, 62] };
const BB: Chord = { root: 34, pad: [50, 53, 58, 62] };
const GM: Chord = { root: 43, pad: [50, 55, 58, 62] };
const A7: Chord = { root: 45, pad: [52, 57, 61, 64] };
const F: Chord = { root: 41, pad: [53, 57, 60, 65] };
const C: Chord = { root: 36, pad: [52, 55, 60, 64] };
const TENSION = [DM, BB, GM, A7];
const DRIFT = [DM, BB, F, C];

// Оригинальный мотив рога (ступени ре-минора) — ноты и длительности в долях
const MOTIF: [number, number][] = [
  [57, 2],
  [62, 1],
  [60, 1],
  [58, 3],
  [57, 1],
  [53, 2],
  [55, 2],
  [57, 4],
];

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ───────── Состояние ─────────
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let bus: GainNode | null = null;
let stingBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let analyser: AnalyserNode | null = null;
const layers = {} as Record<Layer, GainNode>;
let droneNodes: AudioScheduledSourceNode[] = [];
let timer = 0;
let nextTime = 0;
let step = 0;
let enabled = false;
let unlocked = false;
let volume = 0.5;
let baseMode: MusicMode = 'ambient';
let boosts = 0;
let current: MusicMode = 'ambient';

export const useMusic = create<{ playing: boolean }>()(() => ({ playing: false }));

function build(): boolean {
  if (ctx) return true;
  if (typeof window === 'undefined') return false;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return false;
  try {
    ctx = new AC();
  } catch {
    return false;
  }
  const a = ctx;
  master = a.createGain();
  master.gain.value = 0;
  const comp = a.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.ratio.value = 4;
  comp.attack.value = 0.01;
  comp.release.value = 0.3;
  comp.connect(master).connect(a.destination);
  analyser = a.createAnalyser();
  analyser.fftSize = 2048;
  master.connect(analyser);

  bus = a.createGain();
  stingBus = a.createGain();
  stingBus.connect(bus);
  // Большой зал: импульс из затухающего шума
  const rev = a.createConvolver();
  const len = Math.floor(a.sampleRate * 3.8);
  const ir = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  rev.buffer = ir;
  const wet = a.createGain();
  wet.gain.value = 0.42;
  bus.connect(comp);
  bus.connect(rev).connect(wet).connect(comp);

  noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  (Object.keys(MIX.ambient) as Layer[]).forEach((k) => {
    const g = a.createGain();
    g.gain.value = MIX[current][k];
    g.connect(bus!);
    layers[k] = g;
  });
  return true;
}

// ───────── Инструменты ─────────
function noiseSrc(t: number, dur: number) {
  const s = ctx!.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur);
  return s;
}

function padNote(t: number, dur: number, midi: number, dest: AudioNode, level = 0.045, bright = 1100) {
  const a = ctx!;
  const filt = a.createBiquadFilter();
  filt.type = 'lowpass';
  filt.Q.value = 0.6;
  filt.frequency.setValueAtTime(380, t);
  filt.frequency.linearRampToValueAtTime(bright, t + dur * 0.55);
  filt.frequency.linearRampToValueAtTime(500, t + dur + 2.6);
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + Math.min(2.4, dur * 0.4));
  g.gain.setValueAtTime(level, t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + 2.6);
  for (const det of [-9, 7]) {
    const o = a.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = mtof(midi);
    o.detune.value = det;
    o.connect(filt);
    o.start(t);
    o.stop(t + dur + 2.7);
  }
  filt.connect(g).connect(dest);
}

function pluck(t: number, midi: number, vel: number) {
  const a = ctx!;
  const o = a.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = mtof(midi);
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 4;
  f.frequency.setValueAtTime(300 + vel * 1100, t);
  f.frequency.exponentialRampToValueAtTime(180, t + 0.16);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.11 * vel, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(f).connect(g).connect(layers.ostinato);
  o.start(t);
  o.stop(t + 0.22);
}

function taiko(t: number, vel: number, dest: AudioNode = layers.taiko) {
  const a = ctx!;
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(115, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.32);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.75 * vel, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + 1.2);
  // Удар по коже
  const n = noiseSrc(t, 0.2);
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 700;
  const ng = a.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.exponentialRampToValueAtTime(0.35 * vel, t + 0.004);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  n.connect(f).connect(ng).connect(dest);
}

function tick(t: number, vel: number) {
  const a = ctx!;
  const n = noiseSrc(t, 0.06);
  const f = a.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 6500;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09 * vel, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  n.connect(f).connect(g).connect(layers.ticks);
}

function horn(t: number, midi: number, dur: number) {
  const a = ctx!;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(260, t);
  f.frequency.linearRampToValueAtTime(1300, t + Math.min(0.5, dur * 0.4));
  f.frequency.linearRampToValueAtTime(500, t + dur + 0.6);
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.05, t + 0.25);
  g.gain.setValueAtTime(0.05, t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.7);
  for (const [type, m, det] of [
    ['sawtooth', midi, -5],
    ['sawtooth', midi, 6],
    ['triangle', midi - 12, 0],
  ] as [OscillatorType, number, number][]) {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.value = mtof(m);
    o.detune.value = det;
    o.connect(f);
    o.start(t);
    o.stop(t + dur + 0.8);
  }
  f.connect(g).connect(layers.horn);
}

/** Неразборчивые переговоры по рации */
function radio(t: number) {
  const a = ctx!;
  const dur = 0.7 + Math.random() * 1.1;
  const n = noiseSrc(t, dur + 0.1);
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1500 + Math.random() * 700;
  bp.Q.value = 3.5;
  const shape = a.createWaveShaper();
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i / 255) * 2 - 1;
    curve[i] = Math.tanh(x * 3);
  }
  shape.curve = curve;
  const g = a.createGain();
  const env = new Float32Array(48);
  let on = true;
  for (let i = 0; i < env.length; i++) {
    if (Math.random() < 0.25) on = !on;
    env[i] = on ? 0.05 + Math.random() * 0.05 : 0.004;
  }
  env[0] = 0;
  env[env.length - 1] = 0;
  g.gain.setValueAtTime(0, t);
  g.gain.setValueCurveAtTime(env, t, dur);
  n.connect(bp).connect(shape).connect(g).connect(layers.radio);
  // Щелчок шумоподавителя в конце
  const c = noiseSrc(t + dur, 0.08);
  const hp = a.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2500;
  const cg = a.createGain();
  cg.gain.setValueAtTime(0.0001, t + dur);
  cg.gain.exponentialRampToValueAtTime(0.06, t + dur + 0.005);
  cg.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.07);
  c.connect(hp).connect(cg).connect(layers.radio);
}

function startDrone() {
  const a = ctx!;
  const t = a.currentTime;
  const mk = (type: OscillatorType, midi: number, gain: number, lp: number) => {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.value = mtof(midi);
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    const g = a.createGain();
    g.gain.value = gain;
    o.connect(f).connect(g).connect(layers.drone);
    o.start(t);
    droneNodes.push(o);
    return g;
  };
  const sub = mk('sine', 26, 0.16, 400);
  mk('sawtooth', 38, 0.05, 160);
  mk('sine', 45, 0.035, 400);
  // Медленное «дыхание» гула
  const lfo = a.createOscillator();
  lfo.frequency.value = 0.07;
  const depth = a.createGain();
  depth.gain.value = 0.06;
  lfo.connect(depth).connect(sub.gain);
  lfo.start(t);
  droneNodes.push(lfo);
}

function stopDrone(at: number) {
  for (const n of droneNodes) {
    try {
      n.stop(at);
    } catch {
      /* уже остановлен */
    }
  }
  droneNodes = [];
}

// ───────── Секвенсор ─────────
function scheduleStep(s: number, t: number) {
  const mode = current;
  const cycle = Math.floor(s / (STEPS_PER_CHORD * 4));
  const prog = mode === 'briefing' || cycle % 2 === 1 ? TENSION : DRIFT;
  const chord = prog[Math.floor(s / STEPS_PER_CHORD) % 4];
  const inChord = s % STEPS_PER_CHORD;
  const inBar = s % 16;
  const bar = Math.floor(s / 16);

  if (inChord === 0) {
    const dur = STEPS_PER_CHORD * STEP;
    for (const m of chord.pad) padNote(t, dur, m, layers.pad);
    padNote(t, dur, chord.root + 12, layers.pad, 0.03, 500);
  }

  // Остинато низких струнных
  if (mode !== 'focus' && [0, 2, 3, 4, 6, 8, 10, 11, 12, 14].includes(inBar)) {
    const r = chord.root < 40 ? chord.root + 12 : chord.root;
    const accent = inBar === 0 || inBar === 8 ? 1 : inBar % 4 === 0 ? 0.8 : 0.55;
    pluck(t, inBar === 14 && bar % 2 === 1 ? r + 12 : r, accent);
  }

  // Тайко
  if (mode === 'briefing') {
    if (inBar === 0) taiko(t, 1);
    if (inBar === 6 || inBar === 10) taiko(t, 0.6);
    if (inBar === 12 && bar % 2 === 1) taiko(t, 0.8);
    if (inBar === 14 && bar % 4 === 3) taiko(t, 0.7);
  } else if (mode === 'ambient') {
    if (inBar === 0 && bar % 2 === 0) taiko(t, 0.8);
    if (inBar === 10 && bar % 4 === 3) taiko(t, 0.5);
  }

  // Тиканье
  if (mode === 'briefing' ? inBar % 2 === 0 : inBar % 4 === 0) tick(t, inBar % 8 === 0 ? 1 : 0.55);

  // Рог: мотив раз в два цикла, на тоническом аккорде
  if (mode !== 'focus' && inChord === 0 && chord === DM && cycle % 2 === 0 && s > 0) {
    let off = 0;
    for (const [m, beats] of MOTIF) {
      horn(t + off, m, beats * STEP * 4 * 0.92);
      off += beats * STEP * 4;
    }
  }

  // Рация
  if (inBar === 4 && mode !== 'focus' && Math.random() < (mode === 'briefing' ? 0.22 : 0.12)) radio(t + Math.random() * 0.5);
}

function pump() {
  if (!ctx) return;
  const ahead = document.hidden ? 1.6 : 0.4;
  if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.05;
  while (nextTime < ctx.currentTime + ahead) {
    scheduleStep(step, nextTime);
    step++;
    nextTime += STEP;
  }
}

function applyMix(fade = 2.2) {
  if (!ctx) return;
  const t = ctx.currentTime;
  (Object.keys(layers) as Layer[]).forEach((k) => layers[k].gain.setTargetAtTime(MIX[current][k], t, fade / 3));
}

function updateMode() {
  const next: MusicMode = boosts > 0 ? 'briefing' : baseMode;
  if (next === current) return;
  current = next;
  applyMix(next === 'briefing' ? 0.9 : 2.5);
}

function start() {
  if (!enabled || !unlocked || timer) return;
  if (!build() || !ctx || !master) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  current = boosts > 0 ? 'briefing' : baseMode;
  applyMix(0.01);
  step = 0;
  nextTime = ctx.currentTime + 0.12;
  startDrone();
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
  master.gain.linearRampToValueAtTime(volume * 0.95, ctx.currentTime + 2.5);
  timer = window.setInterval(pump, 60);
  pump();
  useMusic.setState({ playing: true });
}

function stop() {
  if (!timer || !ctx || !master) return;
  window.clearInterval(timer);
  timer = 0;
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(master.gain.value, t);
  master.gain.linearRampToValueAtTime(0, t + 1.2);
  stopDrone(t + 1.3);
  useMusic.setState({ playing: false });
}

// ───────── Публичный API ─────────
export function configureMusic(on: boolean, vol: number) {
  volume = Math.max(0, Math.min(1, vol));
  enabled = on;
  if (!on) return stop();
  if (timer && ctx && master) {
    master.gain.setTargetAtTime(volume * 0.95, ctx.currentTime, 0.15);
    return;
  }
  start();
}

/** Музыка стартует после первого действия пользователя (политика автозапуска) */
export function installMusicUnlock() {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    unlocked = true;
    start();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function setMusicMode(mode: MusicMode) {
  baseMode = mode;
  updateMode();
}

/** Пока заставка на экране — музыка в режиме брифинга. Возвращает функцию освобождения. */
export function holdBriefing(): () => void {
  boosts++;
  updateMode();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    boosts = Math.max(0, boosts - 1);
    updateMode();
  };
}

/** Короткие музыкальные акценты для заставок */
export function musicStinger(kind: Stinger) {
  if (!timer || !ctx || !stingBus) return;
  const a = ctx;
  const t = a.currentTime + 0.03;
  if (kind === 'section') {
    taiko(t, 0.7, stingBus);
    return;
  }
  if (kind === 'mission') {
    // Нарастающий «обратный» шум, затем удар и низкая медь
    const sw = noiseSrc(t, 1);
    const hp = a.createBiquadFilter();
    hp.type = 'bandpass';
    hp.Q.value = 0.7;
    hp.frequency.setValueAtTime(500, t);
    hp.frequency.exponentialRampToValueAtTime(6000, t + 0.9);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.88);
    g.gain.linearRampToValueAtTime(0, t + 0.92);
    sw.connect(hp).connect(g).connect(stingBus);
    const hit = t + 0.9;
    taiko(hit, 1, stingBus);
    taiko(hit + 0.03, 0.7, stingBus);
    for (const m of [26, 38, 45, 50]) padNote(hit, 0.4, m, stingBus, 0.07, 1500);
    return;
  }
  // victory: светлый ре-мажор поверх тёмного гула
  taiko(t, 0.9, stingBus);
  for (const m of [50, 54, 57, 62, 66]) padNote(t, 2.6, m, stingBus, 0.04, 1800);
  for (const m of [74, 81]) {
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.value = mtof(m);
    const g = a.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.018, t + 1.2);
    g.gain.linearRampToValueAtTime(0, t + 5);
    o.connect(g).connect(stingBus);
    o.start(t);
    o.stop(t + 5.1);
  }
}

/** Текущий уровень выхода (RMS и пик) — для отладки микса */
export function musicLevel(): { rms: number; peak: number; mode: MusicMode; state: string } | null {
  if (!analyser || !ctx) return null;
  const d = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(d);
  let sum = 0;
  let peak = 0;
  for (const x of d) {
    sum += x * x;
    peak = Math.max(peak, Math.abs(x));
  }
  return { rms: Math.sqrt(sum / d.length), peak, mode: current, state: ctx.state };
}
