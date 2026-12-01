// Оригинальный генеративный саундтрек. Полностью синтезируется в Web Audio:
// никаких аудиофайлов и чужих мелодий. Две партитуры под два стиля оформления:
//  OPS   — военный кино-эмбиент: гул, струнные пэды, остинато, тайко, тиканье, рог, радиопомехи.
//  ARENA — героический электро-оркестр: бочка с «качанием», бас, арпеджио, медь, спиккато, клэп.
// Режимы: ambient (фон приложения), briefing (заставки, загрузка), focus (тихо, для концентрации).
import { create } from 'zustand';

export type MusicMode = 'ambient' | 'briefing' | 'focus';
export type Stinger = 'mission' | 'victory' | 'section';
export type MusicStyle = 'OPS' | 'ARENA';

type Layer = 'drone' | 'pad' | 'ostinato' | 'taiko' | 'ticks' | 'horn' | 'radio';

const MIX: Record<MusicMode, Record<Layer, number>> = {
  ambient: { drone: 0.55, pad: 0.55, ostinato: 0.16, taiko: 0.35, ticks: 0.2, horn: 0.45, radio: 0.5 },
  briefing: { drone: 0.75, pad: 0.6, ostinato: 0.7, taiko: 0.85, ticks: 0.45, horn: 0.5, radio: 0.6 },
  focus: { drone: 0.4, pad: 0.42, ostinato: 0, taiko: 0, ticks: 0.08, horn: 0, radio: 0 },
};

const BPM = 84;
const OPS_STEP = 60 / BPM / 4; // шестнадцатая
let STEP = OPS_STEP;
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

// Музыкальная тема (награда сезона): сдвиг тональности и темпа
let transpose = 0;
let tempo = 1;
const mtof = (m: number) => 440 * Math.pow(2, (m + transpose - 69) / 12);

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
let style: MusicStyle = 'OPS';
let switching = 0;
let dry: GainNode | null = null;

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
    g.gain.value = style === 'OPS' ? MIX[current][k] : 0;
    g.connect(bus!);
    layers[k] = g;
  });

  // ARENA: сухая шина для ударных и «качание» (сайдчейн) для мелодических слоёв
  dry = a.createGain();
  dry.connect(comp);
  const drySend = a.createGain();
  drySend.gain.value = 0.22;
  dry.connect(drySend).connect(rev);
  duck = a.createGain();
  duck.connect(bus);
  arpDelay = a.createDelay(1);
  arpDelay.delayTime.value = ((60 / ARENA_BPM) * 0.75) / tempo;
  const fb = a.createGain();
  fb.gain.value = 0.32;
  const dlp = a.createBiquadFilter();
  dlp.type = 'lowpass';
  dlp.frequency.value = 2600;
  arpDelay.connect(dlp).connect(fb).connect(arpDelay);
  dlp.connect(duck);
  (Object.keys(ARENA_MIX.ambient) as ArenaLayer[]).forEach((k) => {
    const g = a.createGain();
    g.gain.value = style === 'ARENA' ? ARENA_MIX[current][k] : 0;
    g.connect(DUCKED.includes(k) ? duck! : k === 'kick' || k === 'hats' || k === 'bass' ? dry! : bus!);
    arena[k] = g;
  });
  arena.arp.connect(arpDelay);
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
  if (style === 'ARENA') return arenaStep(s, t);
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
  const ops = style === 'OPS';
  (Object.keys(layers) as Layer[]).forEach((k) => layers[k].gain.setTargetAtTime(ops ? MIX[current][k] : 0, t, fade / 3));
  (Object.keys(arena) as ArenaLayer[]).forEach((k) => arena[k].gain.setTargetAtTime(ops ? 0 : ARENA_MIX[current][k], t, fade / 3));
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
  STEP = baseStep();
  nextTime = ctx.currentTime + 0.12;
  if (style === 'OPS') startDrone();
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
  window.clearTimeout(switching);
  switching = 0;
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

/** Сменить партитуру под стиль оформления: короткое затухание и старт новой темы */
export function setMusicStyle(next: MusicStyle) {
  if (next === style) return;
  if (!timer || !ctx || !master) {
    style = next;
    STEP = baseStep();
    applyMix(0.01);
    return;
  }
  const a = ctx;
  const m = master;
  const t = a.currentTime;
  m.gain.cancelScheduledValues(t);
  m.gain.setValueAtTime(m.gain.value, t);
  m.gain.linearRampToValueAtTime(0, t + 0.6);
  window.clearTimeout(switching);
  switching = window.setTimeout(() => {
    switching = 0;
    if (!timer) return;
    const now = a.currentTime;
    stopDrone(now);
    style = next;
    STEP = baseStep();
    step = 0;
    nextTime = now + 0.1;
    applyMix(0.01);
    if (style === 'OPS') startDrone();
    m.gain.cancelScheduledValues(now);
    m.gain.setValueAtTime(0, now);
    m.gain.linearRampToValueAtTime(volume * 0.95, now + 1.8);
  }, 700);
}

function baseStep() {
  return (style === 'ARENA' ? ARENA_STEP : OPS_STEP) / tempo;
}

const THEMES: Record<string, { transpose: number; tempo: number }> = {
  DEFAULT: { transpose: 0, tempo: 1 },
  storm: { transpose: 2, tempo: 1.12 },
  night: { transpose: -3, tempo: 0.9 },
  summit: { transpose: 3, tempo: 1.06 },
};

/** Музыкальная тема — награда сезона: другая тональность и темп у обеих партитур */
export function setMusicTheme(id: string) {
  const th = THEMES[id] ?? THEMES.DEFAULT;
  if (th.transpose === transpose && th.tempo === tempo) return;
  transpose = th.transpose;
  tempo = th.tempo;
  STEP = baseStep();
  if (ctx && arpDelay) arpDelay.delayTime.setTargetAtTime(((60 / ARENA_BPM) * 0.75) / tempo, ctx.currentTime, 0.1);
  if (timer && ctx && style === 'OPS' && !switching) {
    stopDrone(ctx.currentTime + 0.5);
    startDrone();
  }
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
  if (style === 'ARENA') return arenaStinger(kind, t);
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

// ═════════════════════════════════════════════════════════════
// ARENA — героическая электро-оркестровая партитура (до-минор, 100 BPM)
// ═════════════════════════════════════════════════════════════
type ArenaLayer = 'pad' | 'bass' | 'arp' | 'strings' | 'kick' | 'snare' | 'hats' | 'brass' | 'fx';
const DUCKED: ArenaLayer[] = ['pad', 'arp', 'strings'];

const ARENA_MIX: Record<MusicMode, Record<ArenaLayer, number>> = {
  ambient: { pad: 0.6, bass: 0.55, arp: 0.5, strings: 0.3, kick: 0.5, snare: 0.4, hats: 0.35, brass: 0.5, fx: 0.5 },
  briefing: { pad: 0.65, bass: 0.8, arp: 0.6, strings: 0.75, kick: 0.85, snare: 0.75, hats: 0.6, brass: 0.65, fx: 0.7 },
  focus: { pad: 0.85, bass: 0.32, arp: 0.45, strings: 0, kick: 0, snare: 0, hats: 0.06, brass: 0, fx: 0 },
};

const ARENA_BPM = 100;
const ARENA_STEP = 60 / ARENA_BPM / 4;
const ARENA_CHORD_STEPS = 32;

const A_CM: Chord = { root: 36, pad: [55, 60, 63, 67] };
const A_AB: Chord = { root: 32, pad: [56, 60, 63, 68] };
const A_EB: Chord = { root: 39, pad: [55, 58, 63, 67] };
const A_BB: Chord = { root: 34, pad: [53, 58, 62, 65] };
const A_FM: Chord = { root: 41, pad: [56, 60, 65, 68] };
const A_G: Chord = { root: 43, pad: [55, 59, 62, 67] };
const HERO = [A_CM, A_AB, A_EB, A_BB];
const BATTLE = [A_CM, A_AB, A_FM, A_G];

// Оригинальная тема меди: «зов» на до-миноре и ответ на ля-бемоль мажоре (ноты, доли)
const CALL: [number, number][] = [
  [67, 1.5],
  [72, 0.5],
  [72, 1],
  [74, 1],
  [75, 2],
  [74, 1],
  [70, 1],
];
const ANSWER: [number, number][] = [
  [72, 1.5],
  [68, 0.5],
  [68, 1],
  [70, 1],
  [72, 3],
  [67, 1],
];
const ARP = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 2];

const arena = {} as Record<ArenaLayer, GainNode>;
let duck: GainNode | null = null;
let arpDelay: DelayNode | null = null;

function kick(t: number, vel: number, dest: AudioNode = arena.kick) {
  const a = ctx!;
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(165, t);
  o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.95 * vel, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + 0.55);
  const n = noiseSrc(t, 0.03);
  const hp = a.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 3000;
  const ng = a.createGain();
  ng.gain.setValueAtTime(0.12 * vel, t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
  n.connect(hp).connect(ng).connect(dest);
  // «Качание» мелодических слоёв от бочки
  if (duck && dest === arena.kick) {
    duck.gain.cancelScheduledValues(t);
    duck.gain.setValueAtTime(0.32, t);
    duck.gain.linearRampToValueAtTime(1, t + 0.28);
  }
}

function snare(t: number, vel: number, dest: AudioNode = arena.snare) {
  const a = ctx!;
  // Клэп: три быстрых всплеска шума
  for (const [off, lv] of [
    [0, 0.6],
    [0.011, 0.5],
    [0.022, 1],
  ] as [number, number][]) {
    const n = noiseSrc(t + off, 0.25);
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1700;
    bp.Q.value = 0.9;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t + off);
    g.gain.exponentialRampToValueAtTime(0.26 * vel * lv, t + off + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + off + (lv === 1 ? 0.2 : 0.012));
    n.connect(bp).connect(g).connect(dest);
  }
  const o = a.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(210, t);
  o.frequency.exponentialRampToValueAtTime(150, t + 0.1);
  const og = a.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.2 * vel, t + 0.003);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(og).connect(dest);
  o.start(t);
  o.stop(t + 0.14);
}

function hat(t: number, vel: number, open = false) {
  const a = ctx!;
  const len = open ? 0.16 : 0.035;
  const n = noiseSrc(t, len + 0.02);
  const hp = a.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7500;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.1 * vel, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  n.connect(hp).connect(g).connect(arena.hats);
}

function crash(t: number, vel: number, dest: AudioNode = arena.fx) {
  const a = ctx!;
  const n = noiseSrc(t, 2.6);
  const hp = a.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 4200;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09 * vel, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
  n.connect(hp).connect(g).connect(dest);
}

function riser(t: number, dur: number, vel: number, dest: AudioNode = arena.fx) {
  const a = ctx!;
  const n = noiseSrc(t, dur + 0.05);
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(400, t);
  bp.frequency.exponentialRampToValueAtTime(7000, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.12 * vel, t + dur * 0.95);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
  n.connect(bp).connect(g).connect(dest);
  const o = a.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(180, t);
  o.frequency.exponentialRampToValueAtTime(1400, t + dur);
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2200;
  const og = a.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.025 * vel, t + dur * 0.95);
  og.gain.linearRampToValueAtTime(0, t + dur + 0.02);
  o.connect(lp).connect(og).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function supersaw(t: number, dur: number, midi: number, dest: AudioNode, level: number, cutoff = 1500, release = 1.2) {
  const a = ctx!;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 0.7;
  f.frequency.setValueAtTime(cutoff * 0.4, t);
  f.frequency.linearRampToValueAtTime(cutoff, t + Math.min(1.2, dur * 0.4));
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + Math.min(0.9, dur * 0.3));
  g.gain.setValueAtTime(level, t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + release);
  for (const det of [-14, 0, 12]) {
    const o = a.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = mtof(midi);
    o.detune.value = det;
    o.connect(f);
    o.start(t);
    o.stop(t + dur + release + 0.05);
  }
  f.connect(g).connect(dest);
}

function bassNote(t: number, midi: number, vel: number) {
  const a = ctx!;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 3;
  f.frequency.setValueAtTime(200 + 700 * vel, t);
  f.frequency.exponentialRampToValueAtTime(140, t + 0.18);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.2 * vel, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  for (const [type, m] of [
    ['sawtooth', midi],
    ['square', midi - 12],
  ] as [OscillatorType, number][]) {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.value = mtof(m);
    o.connect(f);
    o.start(t);
    o.stop(t + 0.26);
  }
  f.connect(g).connect(arena.bass);
}

function arpNote(t: number, midi: number, cutoff: number, vel: number) {
  const a = ctx!;
  const o = a.createOscillator();
  o.type = 'square';
  o.frequency.value = mtof(midi);
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 5;
  f.frequency.setValueAtTime(cutoff, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.25), t + 0.12);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.06 * vel, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  o.connect(f).connect(g).connect(arena.arp);
  o.start(t);
  o.stop(t + 0.16);
}

function spiccato(t: number, midi: number, vel: number) {
  const a = ctx!;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1100;
  bp.Q.value = 0.8;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.07 * vel, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  for (const det of [-8, 8]) {
    const o = a.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = mtof(midi);
    o.detune.value = det;
    o.connect(bp);
    o.start(t);
    o.stop(t + 0.18);
  }
  bp.connect(g).connect(arena.strings);
}

function brassNote(t: number, midi: number, dur: number, level = 0.045, dest: AudioNode = arena.brass) {
  const a = ctx!;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 1.4;
  f.frequency.setValueAtTime(300, t);
  f.frequency.linearRampToValueAtTime(2400, t + 0.07);
  f.frequency.linearRampToValueAtTime(1500, t + 0.3);
  f.frequency.linearRampToValueAtTime(700, t + dur + 0.4);
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + 0.05);
  g.gain.setValueAtTime(level, t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.45);
  const vib = a.createOscillator();
  vib.frequency.value = 5.2;
  const vd = a.createGain();
  vd.gain.setValueAtTime(0, t);
  vd.gain.linearRampToValueAtTime(dur > 0.8 ? 9 : 0, t + Math.min(dur, 0.8));
  vib.connect(vd);
  vib.start(t);
  vib.stop(t + dur + 0.5);
  for (const [type, m, det] of [
    ['sawtooth', midi, -6],
    ['sawtooth', midi, 7],
    ['sawtooth', midi - 12, 0],
    ['square', midi - 5, 0],
  ] as [OscillatorType, number, number][]) {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.value = mtof(m);
    o.detune.value = det;
    vd.connect(o.detune);
    const og = a.createGain();
    og.gain.value = type === 'square' ? 0.35 : 1;
    o.connect(og).connect(f);
    o.start(t);
    o.stop(t + dur + 0.5);
  }
  f.connect(g).connect(dest);
}

function playPhrase(t: number, phrase: [number, number][]) {
  const beat = STEP * 4;
  let off = 0;
  for (const [m, beats] of phrase) {
    brassNote(t + off, m, beats * beat * 0.9);
    off += beats * beat;
  }
}

function arenaStep(s: number, t: number) {
  const mode = current;
  const cycleLen = ARENA_CHORD_STEPS * 4;
  const cycle = Math.floor(s / cycleLen);
  const prog = cycle % 2 === 1 ? BATTLE : HERO;
  const chord = prog[Math.floor(s / ARENA_CHORD_STEPS) % 4];
  const inChord = s % ARENA_CHORD_STEPS;
  const inBar = s % 16;
  const inCycle = s % cycleLen;
  const full = mode === 'briefing';

  // Пэд и бас-подложка
  if (inChord === 0) {
    const dur = ARENA_CHORD_STEPS * STEP;
    for (const m of chord.pad) supersaw(t, dur, m, arena.pad, 0.022, mode === 'focus' ? 900 : 1700);
    supersaw(t, dur, chord.root + 12, arena.pad, 0.018, 500);
  }
  if (inCycle === 0 && s > 0) crash(t, full ? 1 : 0.6);

  // Арпеджио: фильтр раскрывается за цикл
  const sweep = 0.5 - 0.5 * Math.cos((2 * Math.PI * inCycle) / cycleLen);
  const tones = [chord.pad[1], chord.pad[2], chord.pad[3], chord.pad[1] + 12];
  const cutoff = mode === 'focus' ? 600 + sweep * 700 : 900 + sweep * 2600;
  if (mode !== 'focus' || inBar % 2 === 0) arpNote(t, tones[ARP[inBar]], cutoff, inBar % 4 === 0 ? 1 : 0.7);

  // Бас
  if (mode === 'focus') {
    if (inBar === 0 || inBar === 8) bassNote(t, chord.root + 12, 0.7);
  } else if ([0, 3, 4, 6, 8, 11, 12, 14].includes(inBar)) {
    bassNote(t, inBar === 6 || inBar === 14 ? chord.root + 24 : chord.root + 12, inBar % 4 === 0 ? 1 : 0.75);
  }

  // Ударные
  const lastBarOfCycle = inCycle >= cycleLen - 16;
  if (mode === 'briefing') {
    if (inBar % 4 === 0) kick(t, 1);
    if (inBar === 4 || inBar === 12) snare(t, 1);
    if (lastBarOfCycle && inBar >= 8) snare(t, 0.35 + (inBar - 8) * 0.08);
    hat(t, inBar % 4 === 2 ? 1 : 0.45, inBar % 4 === 2);
  } else if (mode === 'ambient') {
    if (inBar === 0 || inBar === 10) kick(t, 0.95);
    if (inBar === 8) snare(t, 0.9);
    if (inBar % 4 === 2) hat(t, 0.8, inBar === 14);
  } else if (inBar === 0 && duck) {
    duck.gain.cancelScheduledValues(t);
    duck.gain.setValueAtTime(1, t);
  }
  if (mode !== 'focus' && inCycle === cycleLen - 16) riser(t, 16 * STEP, full ? 1 : 0.55);

  // Спиккато струнных восьмыми
  if (mode !== 'focus' && inBar % 2 === 0) {
    const order = [0, 2, 1, 2, 0, 3, 1, 2];
    spiccato(t, chord.pad[order[inBar / 2]] - 12, inBar % 8 === 0 ? 1 : 0.7);
  }

  // Медь: зов на первом аккорде, ответ на втором (в фоне через цикл, на брифинге каждый цикл)
  if (mode !== 'focus' && (full || cycle % 2 === 0) && s > 0) {
    if (inCycle === 0) playPhrase(t, CALL);
    if (inCycle === ARENA_CHORD_STEPS) playPhrase(t, ANSWER);
  }
}

function arenaStinger(kind: Stinger, t: number) {
  const a = ctx!;
  const out = stingBus!;
  if (kind === 'section') {
    riser(t, 0.32, 0.8, out);
    kick(t + 0.34, 0.9, out);
    crash(t + 0.34, 0.7, out);
    return;
  }
  if (kind === 'mission') {
    riser(t, 1.15, 1.2, out);
    // Нарастающая дробь
    for (let i = 0; i < 12; i++) snare(t + 0.3 + i * 0.07, 0.2 + i * 0.06, out);
    const hit = t + 1.18;
    kick(hit, 1.2, out);
    crash(hit, 1.2, out);
    const sub = a.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(72, hit);
    sub.frequency.exponentialRampToValueAtTime(30, hit + 1.6);
    const sg = a.createGain();
    sg.gain.setValueAtTime(0.3, hit);
    sg.gain.exponentialRampToValueAtTime(0.0001, hit + 1.7);
    sub.connect(sg).connect(out);
    sub.start(hit);
    sub.stop(hit + 1.75);
    for (const m of [48, 55, 60, 63, 67]) brassNote(hit, m, 0.55, 0.04, out);
    return;
  }
  // victory: фанфара в до-мажоре — светлое разрешение минорной темы
  kick(t, 1, out);
  crash(t, 1, out);
  [60, 64, 67, 72].forEach((m, i) => brassNote(t + i * 0.13, m, 0.12, 0.045, out));
  for (const m of [60, 64, 67, 72, 76]) brassNote(t + 0.55, m, 2.2, 0.03, out);
  kick(t + 0.55, 0.9, out);
  for (const m of [84, 91]) {
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.value = mtof(m);
    const g = a.createGain();
    g.gain.setValueAtTime(0, t + 0.55);
    g.gain.linearRampToValueAtTime(0.016, t + 1.2);
    g.gain.linearRampToValueAtTime(0, t + 4.5);
    o.connect(g).connect(out);
    o.start(t + 0.55);
    o.stop(t + 4.6);
  }
}
