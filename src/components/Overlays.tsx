import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, Search, X, XCircle } from 'lucide-react';
import { useUI, toast } from '../store/ui';
import { useStore } from '../store/useStore';
import { Button, EASE, Field, Input, Modal, Select, Textarea, Toggle, cx } from './ui';
import { CATEGORIES, CATEGORY_META, EVENT_META, EVENT_TYPES, STATUS_META } from '../lib/meta';
import type { CalendarEventType, TaskCategory } from '../lib/types';
import { fmtShort, todayKey } from '../lib/time';
import { navigate } from '../hooks';
import { lockScroll, unlockScroll } from './fx/scroll';

// ───────── Toasts ─────────
export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  const ICON = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle };
  const COLOR = { info: 'var(--color-cyan)', success: 'var(--color-ok)', warning: 'var(--color-warn)', error: 'var(--color-err)' };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[90] flex flex-col items-center gap-2 px-4 md:right-6 md:bottom-6 md:left-auto md:items-end">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = ICON[t.tone];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }}
              transition={{ duration: 0.35, ease: EASE }}
              className="panel pointer-events-auto relative flex w-full max-w-sm items-start gap-3 overflow-hidden bg-card px-4 py-3"
              role="status"
            >
              <span className="absolute inset-y-0 left-0 w-[2px]" style={{ background: COLOR[t.tone] }} />
              <Icon className="mt-0.5 size-4 shrink-0" style={{ color: COLOR[t.tone] }} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{t.title}</div>
                {t.body && <div className="mt-0.5 text-xs break-words text-mute">{t.body}</div>}
              </div>
              {t.action && (
                <button
                  onClick={() => {
                    t.action!.run();
                    dismiss(t.id);
                  }}
                  className="shrink-0 rounded-md border border-cyan/40 px-2 py-1 font-mono text-[10px] tracking-[0.1em] text-cyan uppercase hover:bg-cyan/10"
                >
                  {t.action.label}
                </button>
              )}
              <button onClick={() => dismiss(t.id)} className="shrink-0 text-dim hover:text-ink" aria-label="Закрыть">
                <X className="size-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

// ───────── Confirm ─────────
export function ConfirmDialog() {
  const c = useUI((s) => s.confirm);
  const close = useUI((s) => s.closeConfirm);
  const [typed, setTyped] = useState('');
  useEffect(() => setTyped(''), [c]);
  const blocked = !!c?.typeToConfirm && typed.trim().toUpperCase() !== c.typeToConfirm.toUpperCase();
  return (
    <Modal
      open={!!c}
      onClose={() => close(false)}
      code="CONFIRMATION REQUIRED"
      title={c?.title ?? ''}
      width="max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={() => close(false)}>
            {c?.cancelLabel ?? 'Отмена'}
          </Button>
          <Button variant={c?.danger ? 'danger' : 'primary'} disabled={blocked} onClick={() => close(true)} autoFocus={!c?.typeToConfirm}>
            {c?.confirmLabel ?? 'Подтвердить'}
          </Button>
        </>
      }
    >
      {c?.body && <p className="text-sm whitespace-pre-line text-mute">{c.body}</p>}
      {c?.typeToConfirm && (
        <Field label={`Введите «${c.typeToConfirm}» для подтверждения`} className="mt-4">
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
        </Field>
      )}
    </Modal>
  );
}

// ───────── Event editor ─────────
export function EventEditor() {
  const state = useUI((s) => s.eventEditor);
  const close = useUI((s) => s.closeEventEditor);
  const { addEvent, updateEvent, deleteEvent } = useStore.getState();
  const ev = state?.event;
  const [title, setTitle] = useState('');
  const [type, setType] = useState<CalendarEventType>('SOR');
  const [date, setDate] = useState(todayKey());
  const [time, setTime] = useState('');
  const [category, setCategory] = useState<TaskCategory>('SCHOOL');
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!state) return;
    setTitle(ev?.title ?? '');
    setType(ev?.type ?? 'SOR');
    setDate(ev?.date ?? state.date ?? todayKey());
    setTime(ev?.time ?? '');
    setCategory(ev?.category ?? 'SCHOOL');
    setNotes(ev?.notes ?? '');
    setDone(ev?.done ?? false);
    setErr('');
  }, [state, ev]);

  const save = () => {
    if (!title.trim()) return setErr('Введите название события.');
    if (!date) return setErr('Укажите дату.');
    const payload = { title: title.trim(), type, date, time: time || undefined, category, notes: notes.trim() || undefined, done };
    if (ev) updateEvent(ev.id, payload);
    else addEvent(payload);
    toast({ title: ev ? 'Событие обновлено' : 'Событие добавлено', body: `${EVENT_META[type].ru}: ${title}`, tone: 'success' });
    close();
  };

  return (
    <Modal
      open={!!state}
      onClose={close}
      code={ev ? 'EDIT EVENT' : 'NEW EVENT'}
      title={ev ? 'Событие' : 'Новое событие'}
      footer={
        <>
          {ev && (
            <Button
              variant="danger"
              className="mr-auto"
              onClick={() => {
                deleteEvent(ev.id);
                close();
                toast({ title: 'Событие удалено' });
              }}
            >
              Удалить
            </Button>
          )}
          <Button variant="ghost" onClick={close}>
            Отмена
          </Button>
          <Button variant="primary" onClick={save}>
            Сохранить
          </Button>
        </>
      }
    >
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Название" className="col-span-2">
          <Input value={title} onChange={(e) => (setTitle(e.target.value), setErr(''))} placeholder="СОР по алгебре" autoFocus />
          {err && <span className="text-xs text-err">{err}</span>}
        </Field>
        <Field label="Тип">
          <Select value={type} onChange={(e) => setType(e.target.value as CalendarEventType)}>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {EVENT_META[t].ru}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Категория">
          <Select value={category} onChange={(e) => setCategory(e.target.value as TaskCategory)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_META[c].ru}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Дата">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Время">
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Field label="Заметки" className="col-span-2">
          <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Темы, кабинет, что повторить" />
        </Field>
        {ev && (
          <div className="col-span-2">
            <Toggle checked={done} onChange={setDone} label="Событие прошло / выполнено" />
          </div>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

// ───────── Search palette ─────────
export function SearchPalette() {
  const open = useUI((s) => s.searchOpen);
  const setOpen = useUI((s) => s.setSearchOpen);
  const openTask = useUI((s) => s.openTask);
  const tasks = useStore((s) => s.tasks);
  const goals = useStore((s) => s.goals);
  const projects = useStore((s) => s.projects);
  const events = useStore((s) => s.events);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  useEffect(() => {
    if (open) {
      setQ('');
      setTimeout(() => ref.current?.focus(), 50);
      lockScroll();
      return () => unlockScroll();
    }
  }, [open]);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const r: { kind: string; id: string; title: string; sub: string; run: () => void }[] = [];
    tasks
      .filter((t) => t.title.toLowerCase().includes(s) || t.notes?.toLowerCase().includes(s) || t.tags.some((x) => x.toLowerCase().includes(s)))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12)
      .forEach((t) =>
        r.push({ kind: 'ЗАДАЧА', id: t.id, title: t.title, sub: `${fmtShort(t.date)} · ${STATUS_META[t.status].ru}`, run: () => openTask(t.id) }),
      );
    goals
      .filter((g) => g.title.toLowerCase().includes(s))
      .slice(0, 6)
      .forEach((g) => r.push({ kind: 'ЦЕЛЬ', id: g.id, title: g.title, sub: g.level, run: () => navigate('goals', { focus: g.id }) }));
    projects
      .filter((p) => p.name.toLowerCase().includes(s))
      .slice(0, 6)
      .forEach((p) => r.push({ kind: 'ПРОЕКТ', id: p.id, title: p.name, sub: p.status, run: () => navigate('projects', { open: p.id }) }));
    events
      .filter((e) => e.title.toLowerCase().includes(s))
      .slice(0, 6)
      .forEach((e) => r.push({ kind: 'СОБЫТИЕ', id: e.id, title: e.title, sub: fmtShort(e.date), run: () => navigate('calendar', { date: e.date }) }));
    return r;
  }, [q, tasks, goals, projects, events, openTask]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[12vh]" data-lenis-prevent>
          <motion.div className="absolute inset-0 bg-[#020302]/75 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.div
            className="panel relative w-full max-w-xl overflow-hidden bg-card"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: EASE }}
          >
            <div className="flex items-center gap-3 border-b border-line2 px-4">
              <Search className="size-4 text-mute" />
              <input
                ref={ref}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Поиск задач, целей, проектов, событий"
                className="h-14 flex-1 bg-transparent text-sm outline-none placeholder:text-dim"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && results[0]) {
                    results[0].run();
                    setOpen(false);
                  }
                }}
              />
              <kbd className="label rounded border border-line px-1.5">ESC</kbd>
            </div>
            <div className="max-h-[50vh] overflow-y-auto p-2">
              {!q.trim() && <div className="px-3 py-6 text-center text-sm text-dim">Начните вводить запрос</div>}
              {q.trim() && !results.length && <div className="px-3 py-6 text-center text-sm text-dim">Ничего не найдено</div>}
              {results.map((r, i) => (
                <button
                  key={r.kind + r.id}
                  onClick={() => {
                    r.run();
                    setOpen(false);
                  }}
                  className={cx('flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left hover:bg-white/[0.04]', i === 0 && 'bg-white/[0.03]')}
                >
                  <span className="label w-16 shrink-0 text-[9px]">{r.kind}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{r.title}</span>
                  <span className="num shrink-0 text-xs text-mute">{r.sub}</span>
                </button>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
