import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, ClipboardCopy, ClipboardPaste, FileWarning, History, Info, RotateCcw, ShieldCheck, Undo2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { toast, confirmAction } from '../store/ui';
import { navigate, useMinute } from '../hooks';
import { Button, CategoryTag, EASE, Field, Input, PageHeader, Panel, PanelHeader, PriorityTag, Tag, Textarea, cx } from '../components/ui';
import { CHATGPT_PROMPT, normalizeTitle, parsePlan, type ParsedDay } from '../lib/parser';
import { fmtDate, fmtIso, fmtMinutes, fmtWeekday } from '../lib/time';

const EXAMPLE = `ПЛАН НА ДЕНЬ: {DATE}

ОБЯЗАТЕЛЬНЫЕ:
- [ ] (Школа) Подготовить биологию — 30 минут
- [ ] (Школа) Повторить казахский — 20 минут
- [ ] (Программирование) Решить две задачи C++

ДОПОЛНИТЕЛЬНЫЕ:
- [ ] Повторить английские слова

ПРИМЕЧАНИЕ:
Подготовиться к завтрашней контрольной.`;

export default function ImportOrders() {
  const now = useMinute();
  const tasks = useStore((s) => s.tasks);
  const imports = useStore((s) => s.imports);
  const dayMeta = useStore((s) => s.dayMeta);
  const { applyImport, undoImport } = useStore.getState();
  const [text, setText] = useState('');
  const [fallbackDate, setFallbackDate] = useState('');
  const [mode, setMode] = useState<'MERGE' | 'REPLACE'>('MERGE');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const result = useMemo(() => (text.trim() ? parsePlan(text, now.date, fallbackDate || undefined) : null), [text, now.date, fallbackDate]);
  const missingDate = !!result?.errors.some((e) => e.startsWith('Не найдена дата'));

  const conflicts = useMemo(() => {
    if (!result?.ok) return new Map<string, { total: number; done: number; imported: number; dupes: Set<string> }>();
    const m = new Map<string, { total: number; done: number; imported: number; dupes: Set<string> }>();
    for (const d of result.days) {
      const existing = tasks.filter((t) => t.date === d.date);
      if (!existing.length && !dayMeta[d.date]?.note) continue;
      const keys = new Set(existing.map((t) => `${t.kind}|${normalizeTitle(t.title)}`));
      const dupes = new Set<string>();
      for (const p of [...d.required, ...d.optional]) if (keys.has(`${p.kind}|${normalizeTitle(p.title)}`)) dupes.add(p.title);
      m.set(d.date, {
        total: existing.length,
        done: existing.filter((t) => t.status === 'COMPLETED').length,
        imported: existing.filter((t) => t.source === 'CHATGPT_IMPORT' && t.status !== 'COMPLETED' && t.status !== 'CANCELLED').length,
        dupes,
      });
    }
    return m;
  }, [result, tasks, dayMeta]);

  const total = result?.ok ? result.days.reduce((a, d) => a + d.required.length + d.optional.length, 0) : 0;
  const dupeCount = [...conflicts.values()].reduce((a, c) => a + c.dupes.size, 0);

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) return toast({ title: 'Буфер обмена пуст', tone: 'warning' });
      setText(t);
    } catch {
      toast({ title: 'Нет доступа к буферу обмена', body: 'Вставьте текст вручную: Ctrl+V или долгое нажатие → Вставить.', tone: 'warning' });
    }
  };

  const doImport = async () => {
    if (!result?.ok) return;
    if (mode === 'REPLACE' && conflicts.size) {
      const n = [...conflicts.values()].reduce((a, c) => a + c.imported, 0);
      const ok = await confirmAction({
        title: 'Заменить существующий план?',
        body: `Невыполненные импортированные задачи на выбранные даты (${n}) будут заменены новым планом.\nВыполненные и созданные вручную задачи сохранятся. Импорт можно отменить.`,
        confirmLabel: 'Заменить',
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    const out = applyImport(result.days, conflicts.size ? mode : 'MERGE', text);
    setBusy(false);
    const id = out.record.id;
    toast({
      title: 'План импортирован',
      body: `Создано задач: ${out.created}${out.skipped ? ` · дубликатов пропущено: ${out.skipped}` : ''}${out.replaced ? ` · заменено: ${out.replaced}` : ''}`,
      tone: 'success',
      action: { label: 'Отменить', run: () => undoImport(id) && toast({ title: 'Импорт отменён', tone: 'info' }) },
    });
    setText('');
    setFallbackDate('');
    setMode('MERGE');
    const first = result.days[0]?.date;
    if (first) navigate('today', { date: first });
  };

  return (
    <div>
      <PageHeader code="10 · IMPORT ORDERS" title="Import Orders" subtitle="Вставьте план, полученный от ChatGPT. Перед сохранением будет показан предварительный просмотр." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="flex flex-col gap-4 lg:col-span-6 lg:gap-5">
          <Panel brackets>
            <PanelHeader
              code="01"
              title="Текст плана"
              right={
                <>
                  <Button size="sm" variant="ghost" onClick={() => setText(EXAMPLE.replace('{DATE}', now.date))}>
                    Пример
                  </Button>
                  <Button size="sm" icon={<ClipboardPaste className="size-3.5" />} onClick={paste}>
                    Вставить
                  </Button>
                </>
              }
            />
            <div className="px-4 pb-4 sm:px-5">
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={16}
                spellCheck={false}
                placeholder={'ПЛАН НА ДЕНЬ: 2026-11-25\n\nОБЯЗАТЕЛЬНЫЕ:\n- [ ] (Школа) Подготовить биологию — 30 минут\n\nДОПОЛНИТЕЛЬНЫЕ:\n- [ ] Повторить английские слова\n\nПРИМЕЧАНИЕ:\n…'}
                className="min-h-[320px] font-mono text-[13px] leading-6"
              />
              <div className="mt-2 flex items-center justify-between text-xs text-dim">
                <span>{text ? `${text.split('\n').length} строк` : 'Ctrl+V для вставки'}</span>
                {text && (
                  <button onClick={() => setText('')} className="hover:text-ink">
                    Очистить
                  </button>
                )}
              </div>
            </div>
          </Panel>

          <Panel delay={0.05}>
            <PanelHeader
              code="GPT"
              title="Запрос для ChatGPT"
              right={
                <Button
                  size="sm"
                  icon={copied ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(CHATGPT_PROMPT);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    } catch {
                      toast({ title: 'Не удалось скопировать', body: 'Выделите текст и скопируйте вручную.', tone: 'warning' });
                    }
                  }}
                >
                  {copied ? 'Скопировано' : 'Копировать'}
                </Button>
              }
            />
            <div className="px-4 pb-4 sm:px-5">
              <p className="mb-2 text-sm text-mute">Отправьте этот текст ChatGPT вместе с вашим запросом — он вернёт план в формате, который распознаёт система.</p>
              <pre className="max-h-56 overflow-y-auto rounded-lg border border-line2 bg-bg/60 p-3 font-mono text-[12px] leading-5 whitespace-pre-wrap text-ink/80 select-all">{CHATGPT_PROMPT}</pre>
            </div>
          </Panel>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-6 lg:gap-5">
          <Panel delay={0.05}>
            <PanelHeader code="02" title="Предварительный просмотр" right={result?.ok ? <span className="num text-xs text-mute">{total} задач</span> : undefined} />
            <div className="px-4 pb-5 sm:px-5">
              {!result && (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line2 px-6 py-12 text-center">
                  <Info className="size-5 text-mute" />
                  <div className="text-sm text-mute">Вставьте текст плана слева — система сразу покажет, что будет импортировано.</div>
                </div>
              )}

              {result && result.errors.length > 0 && (
                <div className="rounded-lg border border-err/40 bg-err/[0.06] p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-err">
                    <FileWarning className="size-4" />
                    Не удалось распознать план
                  </div>
                  <ul className="flex flex-col gap-1 text-sm text-ink/90">
                    {result.errors.map((e, i) => (
                      <li key={i}>• {e}</li>
                    ))}
                  </ul>
                  {missingDate && (
                    <Field label="Дата плана" className="mt-3 max-w-[220px]">
                      <Input type="date" value={fallbackDate} onChange={(e) => setFallbackDate(e.target.value)} />
                    </Field>
                  )}
                </div>
              )}

              {result?.ok && (
                <div className="flex flex-col gap-4">
                  {result.warnings.length > 0 && (
                    <div className="rounded-lg border border-warn/30 bg-warn/[0.05] p-3 text-xs text-warn">
                      {result.warnings.map((w, i) => (
                        <div key={i}>• {w}</div>
                      ))}
                    </div>
                  )}
                  <AnimatePresence initial={false}>
                    {result.days.map((d, i) => (
                      <DayPreview key={d.date} day={d} index={i} conflict={conflicts.get(d.date)} today={now.date} />
                    ))}
                  </AnimatePresence>

                  {conflicts.size > 0 && (
                    <div className="rounded-lg border border-warn/30 p-4">
                      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-warn">
                        <AlertTriangle className="size-4" />
                        На {conflicts.size === 1 ? 'эту дату' : 'эти даты'} уже есть план
                      </div>
                      <div className="flex flex-col gap-2">
                        <ModeOption checked={mode === 'MERGE'} onSelect={() => setMode('MERGE')} title="Добавить к существующему плану" body={`Новые задачи добавятся, совпадающие (${dupeCount}) будут пропущены.`} />
                        <ModeOption
                          checked={mode === 'REPLACE'}
                          onSelect={() => setMode('REPLACE')}
                          title="Заменить импортированный план"
                          body="Невыполненные импортированные задачи будут заменены. Выполненные и ручные задачи сохранятся."
                        />
                      </div>
                    </div>
                  )}

                  <Button variant="primary" size="lg" loading={busy} icon={<ShieldCheck className="size-4" />} onClick={doImport} disabled={total === 0 && !result.days.some((d) => d.explicitNoRequired || d.note)}>
                    IMPORT DAILY ORDERS
                  </Button>
                </div>
              )}
            </div>
          </Panel>

          <Panel delay={0.1}>
            <PanelHeader code="LOG" title="История импорта" />
            <div className="px-4 pb-4 sm:px-5">
              {imports.length === 0 && <p className="py-3 text-sm text-dim">Импортов пока не было.</p>}
              <ul className="flex flex-col">
                {imports.slice(0, 10).map((r) => (
                  <li key={r.id} className="flex items-center gap-3 border-b border-line2 py-2.5 last:border-0">
                    <History className="size-4 shrink-0 text-mute" />
                    <div className="min-w-0 flex-1">
                      <div className={cx('truncate text-sm', r.undone && 'text-mute line-through')}>{r.summary}</div>
                      <div className="num text-[11px] text-dim">{fmtIso(r.at)}</div>
                    </div>
                    {r.undone ? (
                      <Tag color="var(--color-dim)">отменён</Tag>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Undo2 className="size-3.5" />}
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: 'Отменить импорт?',
                            body: 'Задачи этого импорта будут удалены (кроме уже выполненных), заменённые задачи — восстановлены.',
                            confirmLabel: 'Отменить импорт',
                          });
                          if (ok && undoImport(r.id)) toast({ title: 'Импорт отменён', tone: 'info' });
                        }}
                      >
                        Отменить
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function ModeOption({ checked, onSelect, title, body }: { checked: boolean; onSelect: () => void; title: string; body: string }) {
  return (
    <button onClick={onSelect} className={cx('flex items-start gap-3 rounded-lg border p-3 text-left transition-colors', checked ? 'border-cyan/50 bg-cyan/[0.06]' : 'border-line2 hover:border-line')}>
      <span className={cx('mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border', checked ? 'border-cyan' : 'border-line')}>
        {checked && <motion.span layoutId="mode-dot" className="size-2 rounded-full bg-cyan" />}
      </span>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-mute">{body}</span>
      </span>
    </button>
  );
}

function DayPreview({ day, index, conflict, today }: { day: ParsedDay; index: number; conflict?: { total: number; done: number; dupes: Set<string> }; today: string }) {
  const est = [...day.required, ...day.optional].reduce((a, t) => a + (t.estimatedMinutes ?? 0), 0);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: EASE, delay: index * 0.05 }}
      className="rounded-lg border border-line2 bg-bg/40"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line2 px-4 py-3">
        <div>
          <div className="num text-sm font-semibold">
            {fmtWeekday(day.date)}, {fmtDate(day.date, 'd MMMM yyyy')}
          </div>
          <div className="label text-[10px]">{day.date < today ? 'дата в прошлом' : day.date === today ? 'сегодня' : 'план'}{est ? ` · ${fmtMinutes(est)}` : ''}</div>
        </div>
        {conflict && (
          <Tag color="var(--color-warn)" solid>
            уже есть {conflict.total} · вып. {conflict.done}
          </Tag>
        )}
      </div>
      <div className="flex flex-col gap-3 px-4 py-3">
        <div>
          <div className="label mb-1.5 text-cyan/80">Обязательные · {day.required.length}</div>
          {day.required.length === 0 ? (
            <div className="rounded-md border border-dashed border-line2 px-3 py-2 text-sm text-mute">Нет обязательных задач на выбранную дату</div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {day.required.map((t) => (
                <PreviewTask key={t.line} t={t} dupe={conflict?.dupes.has(t.title)} />
              ))}
            </ul>
          )}
        </div>
        {(day.optional.length > 0 || day.explicitNoOptional) && (
          <div>
            <div className="label mb-1.5">Дополнительные · {day.optional.length}</div>
            <ul className="flex flex-col gap-1.5">
              {day.optional.map((t) => (
                <PreviewTask key={t.line} t={t} dupe={conflict?.dupes.has(t.title)} />
              ))}
            </ul>
          </div>
        )}
        {day.note && (
          <div>
            <div className="label mb-1">Примечание</div>
            <p className="text-sm whitespace-pre-wrap text-mute">{day.note}</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function PreviewTask({ t, dupe }: { t: ParsedDay['required'][number]; dupe?: boolean }) {
  return (
    <li className={cx('flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5', dupe ? 'opacity-50' : 'bg-white/[0.02]')}>
      <span className={cx('min-w-0 flex-1 text-sm', t.checked && 'text-mute line-through')}>{t.title}</span>
      <CategoryTag category={t.category} short />
      {t.priority !== 'NORMAL' && t.priority !== 'HIGH' && <PriorityTag priority={t.priority} />}
      {t.priority === 'HIGH' && t.kind === 'OPTIONAL' && <PriorityTag priority={t.priority} />}
      {t.time && <span className="num text-[11px] text-mute">{t.time}</span>}
      {t.estimatedMinutes && <span className="num text-[11px] text-mute">{fmtMinutes(t.estimatedMinutes)}</span>}
      {dupe && (
        <Tag color="var(--color-dim)">
          <RotateCcw className="size-3" />
          уже есть
        </Tag>
      )}
    </li>
  );
}
