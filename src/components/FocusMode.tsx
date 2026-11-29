import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Coffee, Pause, Play, Square, X } from 'lucide-react';
import { useUI, toast, confirmAction, playCinematic } from '../store/ui';
import { useStore, getFocusElapsed } from '../store/useStore';
import { useNow, useReducedMotion } from '../hooks';
import { Button, EASE, Field, Input, Select, cx } from './ui';
import { CATEGORIES, CATEGORY_META } from '../lib/meta';
import type { FocusMode as Mode, FocusSession, TaskCategory } from '../lib/types';
import { fmtDuration, fmtMinutes } from '../lib/time';
import { isOpen, sortTasks } from '../lib/stats';
import { notify } from '../lib/notify';
import { lockScroll, unlockScroll } from './fx/scroll';
import { SplitText } from './fx';
import { MissionIntro } from './fx/MissionIntro';
import { briefingLines, dayNumber } from '../lib/briefing';
import { sfx } from '../lib/sfx';
import { todayKey } from '../lib/time';
import type { ActiveFocus } from '../lib/types';

type FocusConfig = Omit<ActiveFocus, 'phase' | 'accumulated' | 'runningSince' | 'workBanked' | 'startedAt'>;
type FocusResult = { session: FocusSession | null; taskId?: string; title?: string; category: TaskCategory; mode: Mode };

const PRESETS: { mode: Mode; work: number; brk: number; label: string }[] = [
  { mode: '25/5', work: 25, brk: 5, label: '25 / 5' },
  { mode: '45/10', work: 45, brk: 10, label: '45 / 10' },
  { mode: '50/10', work: 50, brk: 10, label: '50 / 10' },
  { mode: 'FREE', work: 0, brk: 0, label: 'Свободный' },
];

export function FocusMode() {
  const open = useUI((s) => s.focusOpen);
  const preset = useUI((s) => s.focusPreset);
  const close = useUI((s) => s.closeFocus);
  const active = useStore((s) => s.activeFocus);
  const settings = useStore((s) => s.settings);
  const sessions = useStore((s) => s.focusSessions);
  const startFocus = useStore((s) => s.startFocus);
  const [intro, setIntro] = useState<(FocusConfig & { lines: string[]; objectives: string[]; code: string }) | null>(null);
  const [introOpen, setIntroOpen] = useState(false);
  const [result, setResult] = useState<FocusResult | null>(null);

  useEffect(() => {
    if (!open) return;
    lockScroll();
    return () => unlockScroll();
  }, [open]);

  useEffect(() => {
    if (!open) setResult(null);
  }, [open]);

  const sessionNo = sessions.filter((x) => x.date === todayKey()).length + 1;

  return (
    <>
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[75] overflow-y-auto bg-bg"
          data-lenis-prevent
          initial={{ clipPath: 'circle(0% at 50% 50%)' }}
          animate={{ clipPath: 'circle(150% at 50% 50%)' }}
          exit={{ clipPath: 'circle(0% at 50% 50%)', transition: { duration: 0.6, ease: [0.76, 0, 0.24, 1] } }}
          transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}
        >
          <div aria-hidden className="pointer-events-none fixed inset-0">
            <div className="absolute inset-0 bg-[radial-gradient(800px_500px_at_50%_40%,rgb(var(--accent-rgb)/0.07),transparent_70%)]" />
            <div className="bg-grid absolute inset-0 opacity-60" />
          </div>
          <div className="relative mx-auto flex min-h-full max-w-3xl flex-col px-4 py-6 sm:px-6">
            <div className="flex items-center justify-between">
              <div className="label flex items-center gap-2 text-cyan/80">
                <span className="h-px w-6 bg-cyan/60" />
                FOCUS MODE
              </div>
              <button onClick={close} className="flex items-center gap-2 rounded-lg border border-line2 px-3 py-2 text-xs text-mute hover:text-ink" aria-label="Свернуть фокус">
                <X className="size-4" />
                <span className="hidden sm:inline">{active ? 'Свернуть (таймер продолжит работу)' : 'Закрыть'}</span>
              </button>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center py-8">
              {result ? (
                <Debrief result={result} />
              ) : active ? (
                <ActiveView
                  onFinished={(r) => {
                    setResult(r);
                    if (r.session && settings.cinematics) {
                      const todayMin = Math.round(sessions.filter((x) => x.date === r.session!.date).reduce((a, x) => a + x.workSeconds, 0) / 60) + Math.round(r.session.workSeconds / 60);
                      playCinematic({
                        kind: 'debrief',
                        kicker: `Focus operation // сессия ${String(sessionNo).padStart(2, '0')}`,
                        title: 'Миссия выполнена',
                        subtitle: r.title ?? CATEGORY_META[r.category].ru,
                        stats: [
                          ['Время в фокусе', fmtMinutes(Math.round(r.session.workSeconds / 60))],
                          ['Направление', CATEGORY_META[r.category].ru],
                          ['Режим', r.mode === 'FREE' ? 'Свободный' : r.mode === 'CUSTOM' ? 'Свой' : r.mode],
                          ['Фокус за день', fmtMinutes(todayMin)],
                        ],
                        objectives: [
                          { text: r.title ? `Работа: ${r.title}` : `Работа: ${CATEGORY_META[r.category].ru}`, done: true },
                          { text: 'Сессия сохранена в статистике', done: true },
                        ],
                      });
                    }
                  }}
                />
              ) : (
                <SetupView
                  presetTaskId={preset?.taskId}
                  onStart={(cfg) => {
                    if (!settings.cinematics) {
                      startFocus(cfg);
                      return;
                    }
                    setIntro({
                      ...cfg,
                      lines: briefingLines(settings),
                      code: `Операция ${String(dayNumber(settings)).padStart(3, '0')} · сессия ${String(sessionNo).padStart(2, '0')}`,
                      objectives: [
                        cfg.taskTitle ? `Выполнить: ${cfg.taskTitle}` : `Работать: ${CATEGORY_META[cfg.category].ru}`,
                        cfg.workMinutes ? `Удержать фокус ${cfg.workMinutes} минут` : 'Работать до команды FINISH',
                        'Телефон и уведомления — в сторону',
                        ...(cfg.breakMinutes ? [`Перерыв ${cfg.breakMinutes} минут после интервала`] : []),
                      ],
                    });
                    setIntroOpen(true);
                  }}
                />
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
      {intro && (
        <MissionIntro
          open={introOpen}
          sound={settings.sounds}
          kicker="Focus operation"
          code={intro.code}
          title={intro.taskTitle ?? 'Свободная работа'}
          subtitle={CATEGORY_META[intro.category].label}
          lines={intro.lines}
          objectives={intro.objectives}
          onDone={() => {
            const { lines: _l, objectives: _o, code: _c, ...cfg } = intro;
            startFocus(cfg);
            setIntroOpen(false);
          }}
        />
      )}
    </>
  );
}

function SetupView({ presetTaskId, onStart }: { presetTaskId?: string; onStart: (cfg: FocusConfig) => void }) {
  const tasks = useStore((s) => s.tasks);
  const settings = useStore((s) => s.settings);
  const open = useMemo(() => tasks.filter((t) => isOpen(t)).sort(sortTasks), [tasks]);
  const [taskId, setTaskId] = useState(presetTaskId ?? '');
  const [mode, setMode] = useState<Mode>('45/10');
  const [work, setWork] = useState(settings.focusWork);
  const [brk, setBrk] = useState(settings.focusBreak);
  const [category, setCategory] = useState<TaskCategory>('PROGRAMMING');
  const task = open.find((t) => t.id === taskId);

  useEffect(() => {
    if (presetTaskId) setTaskId(presetTaskId);
  }, [presetTaskId]);

  const pick = (p: (typeof PRESETS)[number]) => {
    setMode(p.mode);
    if (p.mode !== 'FREE') {
      setWork(p.work);
      setBrk(p.brk);
    }
  };

  const start = () => {
    const isFree = mode === 'FREE';
    const isCustom = !isFree && !PRESETS.some((p) => p.mode === mode && p.work === work && p.brk === brk);
    onStart({
      taskId: task?.id,
      taskTitle: task?.title,
      category: task?.category ?? category,
      mode: isCustom ? 'CUSTOM' : mode,
      workMinutes: isFree ? 0 : Math.max(1, Math.min(240, work)),
      breakMinutes: isFree ? 0 : Math.max(0, Math.min(60, brk)),
    });
  };

  return (
    <motion.div className="w-full max-w-xl" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
      <SplitText text="НОВАЯ СЕССИЯ" as="h1" delay={0.35} className="block text-center text-[40px] leading-none font-extrabold tracking-[0.04em] sm:text-[64px]" />
      <p className="mt-2 text-center text-sm text-mute">Выберите задачу и режим. Паузы не учитываются как рабочее время.</p>
      <div className="panel mt-8 flex flex-col gap-5 p-5 sm:p-6">
        <Field label="Задача">
          <Select value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">— без задачи (свободная работа) —</option>
            {open.map((t) => (
              <option key={t.id} value={t.id}>
                {t.date} · {t.title}
              </option>
            ))}
          </Select>
        </Field>
        {!task && (
          <Field label="Направление">
            <Select value={category} onChange={(e) => setCategory(e.target.value as TaskCategory)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].ru}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div>
          <div className="label mb-2">Режим</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRESETS.map((p) => {
              const on = mode === p.mode;
              return (
                <button
                  key={p.mode}
                  onClick={() => pick(p)}
                  className={cx('h-12 rounded-lg border font-mono text-sm transition-colors', on ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-line text-mute hover:text-ink')}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
        {mode !== 'FREE' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Работа, мин">
              <Input type="number" min={1} max={240} value={work} onChange={(e) => setWork(Number(e.target.value) || 0)} />
            </Field>
            <Field label="Перерыв, мин">
              <Input type="number" min={0} max={60} value={brk} onChange={(e) => setBrk(Number(e.target.value) || 0)} />
            </Field>
          </div>
        )}
        <Button variant="primary" size="lg" icon={<Play className="size-4" />} onClick={start} disabled={mode !== 'FREE' && work < 1}>
          START
        </Button>
      </div>
    </motion.div>
  );
}

function ActiveView({ onFinished }: { onFinished: (r: FocusResult) => void }) {
  const f = useStore((s) => s.activeFocus)!;
  const { pauseFocus, resumeFocus, startBreak, finishFocus, cancelFocus, nextCycle } = useStore.getState();
  const task = useStore((s) => (f.taskId ? s.tasks.find((t) => t.id === f.taskId) : undefined));
  const now = useNow();
  const reduced = useReducedMotion();
  const notifiedPhase = useRef<string>('');

  const elapsed = getFocusElapsed(f, now.epoch);
  const target = f.phase === 'WORK' ? f.workMinutes * 60 : f.breakMinutes * 60;
  const isFree = f.workMinutes === 0;
  const reached = target > 0 && elapsed >= target;
  const display = isFree ? elapsed : Math.max(0, target - elapsed);
  const progress = isFree ? (elapsed % 3600) / 3600 : Math.min(1, elapsed / Math.max(1, target));
  const totalWork = f.workBanked + (f.phase === 'WORK' ? (isFree ? elapsed : Math.min(elapsed, target)) : 0);
  const color = f.phase === 'BREAK' ? 'var(--color-ok)' : 'var(--color-cyan)';

  // Фаза закончилась — останавливаем таймер и уведомляем один раз
  useEffect(() => {
    if (!reached || !f.runningSince) return;
    const key = `${f.startedAt}-${f.phase}-${f.workBanked}`;
    if (notifiedPhase.current === key) return;
    notifiedPhase.current = key;
    pauseFocus();
    if (f.phase === 'WORK') notify('Рабочий интервал завершён', f.breakMinutes ? `Время перерыва: ${f.breakMinutes} мин.` : 'Можно завершить сессию.');
    else notify('Перерыв окончен', 'Можно начать следующий интервал.');
  }, [reached, f, pauseFocus]);

  const size = 300;
  const r = 130;
  const c = 2 * Math.PI * r;

  return (
    <div className="flex w-full flex-col items-center">
      <div className="label mb-2" style={{ color }}>
        {f.phase === 'WORK' ? (isFree ? 'FREE TIMER' : `WORK · ${f.workMinutes} MIN`) : `BREAK · ${f.breakMinutes} MIN`}
      </div>
      <h1 className="max-w-xl text-center text-xl font-bold sm:text-2xl">{task?.title ?? f.taskTitle ?? 'Свободная работа'}</h1>
      <div className="mt-2 font-mono text-xs tracking-[0.12em] uppercase" style={{ color: CATEGORY_META[f.category].color }}>
        {CATEGORY_META[f.category].label}
      </div>

      <div className="relative my-8" style={{ width: size, height: size, maxWidth: '80vw', maxHeight: '80vw' }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90">
          {Array.from({ length: 120 }).map((_, i) => {
            const a = (i / 120) * Math.PI * 2;
            const lit = i / 120 <= progress;
            const r1 = 146;
            const r2 = i % 10 === 0 ? 138 : 142;
            return (
              <line
                key={i}
                x1={150 + Math.cos(a) * r1}
                y1={150 + Math.sin(a) * r1}
                x2={150 + Math.cos(a) * r2}
                y2={150 + Math.sin(a) * r2}
                stroke={lit ? color : 'var(--color-line)'}
                strokeWidth={1.2}
                opacity={lit ? 0.9 : 0.6}
              />
            );
          })}
          <circle cx={150} cy={150} r={r} fill="none" stroke="rgb(255 255 255 / 0.05)" strokeWidth={4} />
          <motion.circle
            cx={150}
            cy={150}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray={c}
            initial={false}
            animate={{ strokeDashoffset: c - progress * c }}
            transition={{ duration: reduced ? 0 : 0.9, ease: 'linear' }}
            style={{ filter: `drop-shadow(0 0 8px ${color})` }}
          />
          <circle cx={150} cy={150} r={112} fill="none" stroke="var(--color-line2)" strokeWidth={1} strokeDasharray="2 6" />
        </svg>
        {!reduced && f.runningSince && (
          <motion.div
            className="absolute inset-[18%] rounded-full border"
            style={{ borderColor: color, opacity: 0.12 }}
            animate={{ scale: [1, 1.04, 1], opacity: [0.12, 0.22, 0.12] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="num text-[56px] leading-none font-medium tracking-tight sm:text-[64px]">{fmtDuration(display)}</div>
          <div className="label mt-3">{f.runningSince ? (isFree ? 'прошло' : 'осталось') : reached ? 'интервал завершён' : 'пауза'}</div>
        </div>
      </div>

      <div className="num mb-6 text-sm text-mute">
        Время работы в сессии: <span className="text-ink">{fmtDuration(totalWork)}</span>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {reached && f.phase === 'WORK' && f.breakMinutes > 0 && (
          <Button variant="success" icon={<Coffee className="size-4" />} onClick={startBreak}>
            Перерыв {f.breakMinutes} мин
          </Button>
        )}
        {reached && f.phase === 'BREAK' && (
          <Button variant="primary" icon={<Play className="size-4" />} onClick={nextCycle}>
            Следующий интервал
          </Button>
        )}
        {!reached &&
          (f.runningSince ? (
            <Button size="lg" icon={<Pause className="size-4" />} onClick={pauseFocus}>
              Pause
            </Button>
          ) : (
            <Button size="lg" variant="primary" icon={<Play className="size-4" />} onClick={resumeFocus}>
              Resume
            </Button>
          ))}
        {f.phase === 'BREAK' && !reached && (
          <Button size="lg" icon={<Play className="size-4" />} onClick={nextCycle}>
            Пропустить перерыв
          </Button>
        )}
        <Button
          size="lg"
          variant="success"
          icon={<Square className="size-4" />}
          onClick={() => {
            const taskId = f.taskId;
            const title = task?.title ?? f.taskTitle;
            const info = { category: f.category, mode: f.mode };
            const session = finishFocus();
            onFinished({ session, taskId: taskId && task && task.status !== 'COMPLETED' ? taskId : undefined, title, ...info });
          }}
        >
          Finish
        </Button>
        <Button
          size="lg"
          variant="ghost"
          icon={<X className="size-4" />}
          onClick={async () => {
            const ok = await confirmAction({
              title: 'Отменить сессию?',
              body: 'Время этой сессии не будет сохранено.',
              confirmLabel: 'Отменить сессию',
              danger: true,
            });
            if (ok) cancelFocus();
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** Итоги сессии в стиле экрана завершения миссии */
function Debrief({ result }: { result: FocusResult }) {
  const setStatus = useStore((s) => s.setStatus);
  const sounds = useStore((s) => s.settings.sounds);
  const minutes = result.session ? Math.round(result.session.workSeconds / 60) : 0;
  const ok = !!result.session;
  useEffect(() => {
    if (ok && sounds) sfx.objective();
  }, [ok, sounds]);
  const close = () => useUI.getState().closeFocus();
  const rows: [string, string][] = [
    ['Время в фокусе', ok ? fmtMinutes(minutes) : '< 30 сек'],
    ['Режим', result.mode === 'FREE' ? 'Свободный' : result.mode === 'CUSTOM' ? 'Свой' : result.mode],
    ['Направление', CATEGORY_META[result.category].ru],
    ['Задача', result.title ?? '—'],
  ];
  return (
    <motion.div className="w-full max-w-xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
      <div className="label text-center text-cyan">▸ Mission debrief</div>
      <motion.h1
        className="mt-3 text-center text-[clamp(44px,9vw,96px)] leading-[0.9] font-semibold tracking-[0.04em] uppercase"
        style={{ color: ok ? 'var(--color-ink)' : 'var(--color-warn)', textShadow: '0 0 30px rgb(var(--accent-rgb) / 0.35)' }}
        initial={{ opacity: 0, letterSpacing: '0.4em', filter: 'blur(8px)' }}
        animate={{ opacity: 1, letterSpacing: '0.04em', filter: 'blur(0px)' }}
        transition={{ duration: 1, ease: EASE }}
      >
        {ok ? 'Сессия завершена' : 'Сессия не засчитана'}
      </motion.h1>
      <p className="mt-2 text-center text-sm text-mute">{ok ? 'Время сохранено в статистике.' : 'Сессии короче 30 секунд не сохраняются.'}</p>
      <div className="panel mt-8 divide-y divide-line2">
        {rows.map(([k, v], i) => (
          <motion.div
            key={k}
            className="flex items-center justify-between gap-6 px-5 py-3"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.5 + i * 0.18, duration: 0.4, ease: EASE }}
          >
            <span className="label">{k}</span>
            <span className="font-display truncate text-right text-[20px] tracking-[0.04em]">{v}</span>
          </motion.div>
        ))}
      </div>
      <motion.div className="mt-6 flex flex-col items-center gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }}>
        {result.taskId ? (
          <>
            <p className="text-sm">Отметить задачу «{result.title}» выполненной?</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="success"
                icon={<CheckCircle2 className="size-4" />}
                onClick={() => {
                  setStatus(result.taskId!, 'COMPLETED');
                  toast({ title: 'Задача выполнена', body: result.title, tone: 'success' });
                  close();
                }}
              >
                Да, выполнена
              </Button>
              <Button onClick={close}>Нет, продолжу позже</Button>
            </div>
          </>
        ) : (
          <Button onClick={close}>Закрыть</Button>
        )}
      </motion.div>
    </motion.div>
  );
}
