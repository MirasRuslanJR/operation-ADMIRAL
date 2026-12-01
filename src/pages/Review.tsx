import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, FileText, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { toast, confirmAction } from '../store/ui';
import { useMinute } from '../hooks';
import { Button, IconButton, Input, Modal, NoData, PageHeader, Panel, PanelHeader, Stat, Tag, Textarea, cx } from '../components/ui';
import { HBars } from '../components/charts';
import { CATEGORIES, CATEGORY_META, REVIEW_QUESTIONS } from '../lib/meta';
import type { WeeklyReview } from '../lib/types';
import { correctiveActions, isDone, isOpen, rangeStats, sortTasks } from '../lib/stats';
import { addDaysKey, fmtIso, fmtMinutes, fmtShort, weekEndKey, weekStartKey } from '../lib/time';

export default function Review() {
  const now = useMinute();
  const tasks = useStore((s) => s.tasks);
  const sessions = useStore((s) => s.focusSessions);
  const reviews = useStore((s) => s.weeklyReviews);
  const weekStartsOn = useStore((s) => s.settings.weekStartsOn);
  const { saveWeeklyReview, deleteWeeklyReview } = useStore.getState();
  const [anchor, setAnchor] = useState(now.date);
  const ws = weekStartKey(anchor, weekStartsOn);
  const we = weekEndKey(anchor, weekStartsOn);
  const existing = reviews.find((r) => r.weekStart === ws);
  const [viewing, setViewing] = useState<WeeklyReview | null>(null);

  const stats = useMemo(() => rangeStats(tasks, sessions, ws, we), [tasks, sessions, ws, we]);
  const weekTasks = useMemo(() => tasks.filter((t) => t.date >= ws && t.date <= we && t.kind !== 'LONG_TERM' && t.status !== 'CANCELLED').sort(sortTasks), [tasks, ws, we]);
  const completed = weekTasks.filter(isDone);
  const unfinished = weekTasks.filter(isOpen);
  const postponedEntries = useMemo(
    () =>
      tasks.flatMap((t) =>
        t.history
          .filter((h) => h.type === 'DATE' && h.from && h.to && h.to > h.from && h.from >= ws && h.from <= we)
          .map((h) => ({ id: t.id + h.at, title: t.title, from: h.from!, to: h.to!, reason: h.comment })),
      ),
    [tasks, ws, we],
  );
  const auto = useMemo(() => correctiveActions(stats, tasks, ws, we), [stats, tasks, ws, we]);

  const [answers, setAnswers] = useState<string[]>(Array(6).fill(''));
  const [actions, setActions] = useState<string[]>([]);
  const [newAction, setNewAction] = useState('');

  useEffect(() => {
    if (existing) {
      setAnswers([...existing.answers, ...Array(6).fill('')].slice(0, 6));
      setActions(existing.actions);
    } else {
      setAnswers(Array(6).fill(''));
      setActions(auto);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws, existing?.id]);

  const prefill = (i: number) => {
    const lines =
      i === 0
        ? completed.map((t) => `— ${t.title}`)
        : i === 1
          ? unfinished.map((t) => `— ${t.title}`)
          : i === 2
            ? postponedEntries.map((p) => `— ${p.title}: ${p.reason && p.reason !== 'Перенос' ? p.reason : 'причина не указана'}`)
            : i === 3
              ? CATEGORIES.filter((c) => c !== 'OTHER' && !(stats.minutesByCategory[c] || stats.completedByCategory[c])).map((c) => `— ${CATEGORY_META[c].ru}`)
              : [];
    if (!lines.length) return;
    setAnswers((a) => a.map((v, k) => (k === i ? (v ? v + '\n' : '') + lines.join('\n') : v)));
  };

  const save = () => {
    const r = saveWeeklyReview({ id: existing?.id, weekStart: ws, weekEnd: we, answers, stats, actions: actions.filter((a) => a.trim()) });
    toast({ title: 'Отчёт недели сохранён', tone: 'success' });
    setViewing(r);
  };

  const filled = answers.filter((a) => a.trim()).length;
  const isCurrent = ws === weekStartKey(now.date, weekStartsOn);

  return (
    <div>
      <PageHeader
        code="09 · WEEKLY REVIEW"
        title="Weekly Review"
        subtitle="Анализ недели и конкретные корректирующие действия. Без наказаний и оценок личности."
        right={
          <div className="flex items-center gap-1 rounded-lg border border-line px-1">
            <IconButton label="Предыдущая неделя" onClick={() => setAnchor(addDaysKey(anchor, -7))}>
              <ChevronLeft className="size-4" />
            </IconButton>
            <span className="num w-36 text-center text-sm">
              {fmtShort(ws)} — {fmtShort(we)}
            </span>
            <IconButton label="Следующая неделя" onClick={() => setAnchor(addDaysKey(anchor, 7))} disabled={isCurrent}>
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="flex flex-col gap-4 lg:col-span-8 lg:gap-5">
          <Panel className="p-4 sm:p-5">
            <div className="flex flex-wrap gap-6 sm:gap-10">
              <Stat label="Запланировано" value={stats.planned} />
              <Stat label="Завершено" value={stats.completed} sub={stats.planned ? `${Math.round((stats.completed / stats.planned) * 100)}%` : undefined} />
              <Stat label="Не завершено" value={stats.unfinished} />
              <Stat label="Переносов" value={stats.postponed} />
              <Stat label="Фокус" value={stats.focusMinutes ? fmtMinutes(stats.focusMinutes) : '—'} />
            </div>
            {existing && (
              <div className="mt-4 flex items-center gap-2 text-xs text-ok">
                <CheckCircle2 className="size-4" /> Отчёт за эту неделю сохранён {fmtIso(existing.updatedAt)} — изменения перезапишут его.
              </div>
            )}
          </Panel>

          <Panel brackets>
            <PanelHeader code="Q" title="Вопросы недели" right={<span className="num text-xs text-mute">{filled}/6</span>} />
            <div className="flex flex-col gap-5 px-4 pb-5 sm:px-5">
              {REVIEW_QUESTIONS.map((q, i) => (
                <div key={i}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm font-semibold" htmlFor={`q${i}`}>
                      <span className="num text-xs text-cyan/80">{String(i + 1).padStart(2, '0')}</span>
                      {q}
                    </label>
                    {i <= 3 && (
                      <button className="shrink-0 text-xs text-mute hover:text-cyan" onClick={() => prefill(i)}>
                        Подставить данные
                      </button>
                    )}
                  </div>
                  <Textarea id={`q${i}`} rows={3} value={answers[i]} onChange={(e) => setAnswers((a) => a.map((v, k) => (k === i ? e.target.value : v)))} />
                </div>
              ))}
            </div>
          </Panel>

          <Panel>
            <PanelHeader code="ACT" title="Корректирующие действия" />
            <div className="px-4 pb-5 sm:px-5">
              <p className="mb-3 text-sm text-mute">Сформированы по данным недели. Отредактируйте, удалите лишнее, добавьте своё.</p>
              <ul className="flex flex-col gap-2">
                <AnimatePresence initial={false}>
                  {actions.map((a, i) => (
                    <motion.li key={i} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-start gap-2">
                      <span className="num mt-2.5 text-xs text-cyan/80">{i + 1}.</span>
                      <Textarea rows={2} value={a} onChange={(e) => setActions((l) => l.map((x, k) => (k === i ? e.target.value : x)))} className="min-h-0 flex-1" />
                      <IconButton label="Удалить действие" onClick={() => setActions((l) => l.filter((_, k) => k !== i))}>
                        <X className="size-4" />
                      </IconButton>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              {!actions.length && <p className="text-sm text-dim">Действий нет.</p>}
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newAction.trim()) return;
                  setActions((l) => [...l, newAction.trim()]);
                  setNewAction('');
                }}
              >
                <Input value={newAction} onChange={(e) => setNewAction(e.target.value)} placeholder="Например: СОР по алгебре — повторять 20 мин в день с понедельника" />
                <Button type="submit" icon={<Plus className="size-4" />} disabled={!newAction.trim()}>
                  Добавить
                </Button>
              </form>
              {!existing && auto.length > 0 && actions.length === 0 && (
                <button className="mt-2 text-xs text-mute hover:text-cyan" onClick={() => setActions(auto)}>
                  Вернуть сформированные действия
                </button>
              )}
            </div>
          </Panel>

          <div className="flex justify-end">
            <Button variant="primary" size="lg" icon={<FileText className="size-4" />} onClick={save}>
              {existing ? 'Обновить отчёт недели' : 'Создать отчёт недели'}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4 lg:gap-5">
          <Panel delay={0.05}>
            <PanelHeader code="DATA" title="Факты недели" />
            <div className="flex flex-col gap-4 px-4 pb-5 sm:px-5">
              <FactList title={`Завершено · ${completed.length}`} items={completed.map((t) => t.title)} icon={<CheckCircle2 className="size-3.5 text-ok" />} />
              <FactList title={`Не завершено · ${unfinished.length}`} items={unfinished.map((t) => t.title)} icon={<CircleDashed className="size-3.5 text-mute" />} />
              <div>
                <div className="label mb-2">Переносы · {postponedEntries.length}</div>
                {postponedEntries.length ? (
                  <ul className="flex flex-col gap-1.5">
                    {postponedEntries.slice(0, 10).map((p) => (
                      <li key={p.id} className="text-xs">
                        <div className="truncate text-ink">{p.title}</div>
                        <div className="num text-dim">
                          {fmtShort(p.from)} → {fmtShort(p.to)}
                          {p.reason && p.reason !== 'Перенос' && p.reason !== 'Перемещение в календаре' ? ` · ${p.reason}` : ''}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-dim">Переносов не было.</p>
                )}
              </div>
              <div>
                <div className="label mb-2">Время по направлениям</div>
                <HBars items={CATEGORIES.map((c) => ({ label: CATEGORY_META[c].ru, value: stats.minutesByCategory[c] ?? 0, color: CATEGORY_META[c].color }))} format={(v) => fmtMinutes(v)} />
              </div>
            </div>
          </Panel>

          <Panel delay={0.1}>
            <PanelHeader code="LOG" title="Предыдущие недели" />
            <div className="px-4 pb-4 sm:px-5">
              {reviews.length ? (
                <ul className="flex flex-col">
                  {[...reviews]
                    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
                    .map((r) => (
                      <li key={r.id} className="flex items-center gap-2 border-b border-line2 py-2 last:border-0">
                        <button className={cx('min-w-0 flex-1 text-left', r.weekStart === ws && 'text-cyan')} onClick={() => setViewing(r)}>
                          <div className="num text-sm">
                            {fmtShort(r.weekStart)} — {fmtShort(r.weekEnd)}
                          </div>
                          <div className="num text-[11px] text-dim">
                            {r.stats.completed}/{r.stats.planned} задач · {r.actions.length} действий
                          </div>
                        </button>
                        <IconButton
                          label="Удалить отчёт"
                          onClick={async () => {
                            if (await confirmAction({ title: 'Удалить отчёт недели?', danger: true, confirmLabel: 'Удалить' })) deleteWeeklyReview(r.id);
                          }}
                        >
                          <Trash2 className="size-4" />
                        </IconButton>
                      </li>
                    ))}
                </ul>
              ) : (
                <NoData label="Отчётов пока нет" />
              )}
            </div>
          </Panel>
        </div>
      </div>

      <Modal open={!!viewing} onClose={() => setViewing(null)} code="WEEKLY REPORT" title={viewing ? `Неделя ${fmtShort(viewing.weekStart)} — ${fmtShort(viewing.weekEnd)}` : ''} width="max-w-2xl">
        {viewing && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-6">
              <Stat label="Запланировано" value={viewing.stats.planned} />
              <Stat label="Завершено" value={viewing.stats.completed} />
              <Stat label="Обязательные" value={`${viewing.stats.requiredCompleted}/${viewing.stats.requiredPlanned}`} />
              <Stat label="Переносов" value={viewing.stats.postponed} />
              <Stat label="Фокус" value={viewing.stats.focusMinutes ? fmtMinutes(viewing.stats.focusMinutes) : '—'} />
            </div>
            {REVIEW_QUESTIONS.map((q, i) => (
              <div key={i}>
                <div className="label mb-1 text-cyan/80">
                  {String(i + 1).padStart(2, '0')} · {q}
                </div>
                <p className="text-sm whitespace-pre-wrap text-ink/90">{viewing.answers[i]?.trim() || <span className="text-dim">—</span>}</p>
              </div>
            ))}
            <div>
              <div className="label mb-2">Корректирующие действия</div>
              {viewing.actions.length ? (
                <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
                  {viewing.actions.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-dim">—</p>
              )}
            </div>
            <div className="flex justify-between">
              <Tag color="var(--color-mute)">сохранён {fmtIso(viewing.updatedAt)}</Tag>
              {viewing.weekStart !== ws && (
                <Button size="sm" onClick={() => (setAnchor(viewing.weekStart), setViewing(null))}>
                  Открыть для редактирования
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function FactList({ title, items, icon }: { title: string; items: string[]; icon: React.ReactNode }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 6);
  return (
    <div>
      <div className="label mb-2">{title}</div>
      {items.length ? (
        <ul className="flex flex-col gap-1">
          {shown.map((t, i) => (
            <li key={i} className="flex items-center gap-2 text-xs">
              {icon}
              <span className="truncate">{t}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-dim">Нет.</p>
      )}
      {items.length > 6 && (
        <button className="mt-1 text-xs text-mute hover:text-ink" onClick={() => setAll((v) => !v)}>
          {all ? 'Свернуть' : `Ещё ${items.length - 6}`}
        </button>
      )}
    </div>
  );
}
