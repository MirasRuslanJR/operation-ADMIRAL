import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Info, Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { toast, confirmAction } from '../store/ui';
import { useMinute } from '../hooks';
import { Button, EASE, EmptyState, Field, IconButton, Input, Modal, PageHeader, Panel, ProgressBar, Select, Tag, Textarea, cx } from '../components/ui';
import { HABIT_CATEGORIES, HABIT_CATEGORY_META, WEEKDAYS_SHORT } from '../lib/meta';
import type { Habit, HabitCategory, HabitFrequency } from '../lib/types';
import { habitDue, habitRate } from '../lib/stats';
import { addDaysKey, rangeKeys } from '../lib/time';

function freqLabel(f: HabitFrequency) {
  if (f.type === 'DAILY') return 'Ежедневно';
  if (f.type === 'WEEKDAYS') return [1, 2, 3, 4, 5, 6, 0].filter((d) => f.days.includes(d)).map((d) => WEEKDAYS_SHORT[d]).join(' ');
  return `${f.count} раз в неделю`;
}

export default function Habits() {
  const habits = useStore((s) => s.habits);
  const [editor, setEditor] = useState<{ habit?: Habit } | null>(null);
  const active = habits.filter((h) => !h.paused);
  const paused = habits.filter((h) => h.paused);
  return (
    <div>
      <PageHeader
        code="10 · HABITS"
        title="Habits"
        subtitle="Привычки создаются только вами. Отмечайте выполнение в любой день за последние две недели."
        right={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditor({})}>
            Привычка
          </Button>
        }
      />
      {habits.length === 0 ? (
        <Panel>
          <EmptyState
            code="NO HABITS"
            title="Привычек пока нет"
            body="Создайте привычку, выберите периодичность и, при желании, время напоминания."
            icon={<Repeat className="size-6" />}
            action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditor({})}>Создать привычку</Button>}
          />
        </Panel>
      ) : (
        <div className="flex flex-col gap-3">
          {active.map((h, i) => (
            <HabitCard key={h.id} habit={h} index={i} onEdit={() => setEditor({ habit: h })} />
          ))}
          {paused.length > 0 && <div className="label mt-4">Приостановлены</div>}
          {paused.map((h, i) => (
            <HabitCard key={h.id} habit={h} index={i} onEdit={() => setEditor({ habit: h })} />
          ))}
        </div>
      )}
      <HabitEditor state={editor} onClose={() => setEditor(null)} />
    </div>
  );
}

function HabitCard({ habit: h, index, onEdit }: { habit: Habit; index: number; onEdit: () => void }) {
  const now = useMinute();
  const { toggleHabitDay, updateHabit, deleteHabit } = useStore.getState();
  const meta = HABIT_CATEGORY_META[h.category];
  const days = rangeKeys(addDaysKey(now.date, -13), now.date);
  const rate = habitRate(h, now.date);
  return (
    <Panel delay={index * 0.04} className={cx('p-4 sm:p-5', h.paused && 'opacity-60')}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="min-w-0 lg:w-72">
          <div className="flex items-center gap-2">
            <Tag color={meta.color}>{meta.label}</Tag>
            {h.reminderTime && (
              <span className="num flex items-center gap-1 text-[11px] text-mute">
                <Bell className="size-3" />
                {h.reminderTime}
              </span>
            )}
          </div>
          <div className="mt-1.5 text-base font-bold">{h.name}</div>
          <div className="text-xs text-mute">{freqLabel(h.frequency)}</div>
          {h.description && <p className="mt-1 text-xs text-mute">{h.description}</p>}
        </div>
        <div className="flex-1 overflow-x-auto">
          <div className="flex gap-1.5">
            {days.map((d) => {
              const on = !!h.log[d];
              const due = habitDue({ ...h, paused: false }, d);
              return (
                <button
                  key={d}
                  onClick={() => toggleHabitDay(h.id, d)}
                  title={d}
                  className={cx('flex h-12 w-9 shrink-0 flex-col items-center justify-center gap-1 rounded-md border transition-colors', on ? 'border-transparent' : due ? 'border-line' : 'border-line2 border-dashed', d === now.date && 'ring-1 ring-cyan/50')}
                  style={on ? { background: `color-mix(in srgb, ${meta.color} 28%, transparent)` } : undefined}
                >
                  <span className="label text-[9px]">{WEEKDAYS_SHORT[new Date(d + 'T12:00:00').getDay()]}</span>
                  <motion.span className="num text-xs" animate={{ scale: on ? [1, 1.25, 1] : 1 }} transition={{ duration: 0.3 }} style={{ color: on ? 'var(--color-ink)' : 'var(--color-mute)' }}>
                    {Number(d.slice(8))}
                  </motion.span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-4 lg:w-56">
          <div className="min-w-0 flex-1">
            <div className="label text-[10px]">28 дней</div>
            <div className="num text-sm">{rate.rate == null ? 'нет данных' : `${rate.done} из ${rate.due} · ${Math.round(rate.rate * 100)}%`}</div>
            <ProgressBar value={rate.rate == null ? null : rate.rate * 100} color={meta.color} className="mt-1.5" />
          </div>
          <div className="flex">
            <IconButton label={h.paused ? 'Возобновить' : 'Приостановить'} onClick={() => updateHabit(h.id, { paused: !h.paused })}>
              {h.paused ? <Play className="size-4" /> : <Pause className="size-4" />}
            </IconButton>
            <IconButton label="Редактировать" onClick={onEdit}>
              <Pencil className="size-4" />
            </IconButton>
            <IconButton
              label="Удалить"
              onClick={async () => {
                if (await confirmAction({ title: 'Удалить привычку?', body: `«${h.name}» и вся история выполнения будут удалены. Можно вместо этого приостановить её.`, danger: true, confirmLabel: 'Удалить' }))
                  deleteHabit(h.id);
              }}
            >
              <Trash2 className="size-4" />
            </IconButton>
          </div>
        </div>
      </div>
      {meta.note && (
        <div className="mt-3 flex items-start gap-2 rounded-md border border-line2 bg-bg/40 px-3 py-2 text-xs text-mute">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          {meta.note}
        </div>
      )}
    </Panel>
  );
}

function HabitEditor({ state, onClose }: { state: { habit?: Habit } | null; onClose: () => void }) {
  const { addHabit, updateHabit } = useStore.getState();
  const h = state?.habit;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<HabitCategory>('STUDY');
  const [ftype, setFtype] = useState<HabitFrequency['type']>('DAILY');
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [count, setCount] = useState(3);
  const [reminder, setReminder] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!state) return;
    setName(h?.name ?? '');
    setDescription(h?.description ?? '');
    setCategory(h?.category ?? 'STUDY');
    setFtype(h?.frequency.type ?? 'DAILY');
    setDays(h?.frequency.type === 'WEEKDAYS' ? h.frequency.days : [1, 3, 5]);
    setCount(h?.frequency.type === 'TIMES_PER_WEEK' ? h.frequency.count : 3);
    setReminder(h?.reminderTime ?? '');
    setErr('');
  }, [state, h]);

  const save = () => {
    if (!name.trim()) return setErr('Введите название.');
    if (ftype === 'WEEKDAYS' && !days.length) return setErr('Выберите хотя бы один день.');
    const frequency: HabitFrequency = ftype === 'DAILY' ? { type: 'DAILY' } : ftype === 'WEEKDAYS' ? { type: 'WEEKDAYS', days } : { type: 'TIMES_PER_WEEK', count: Math.max(1, Math.min(7, count)) };
    const payload = { name: name.trim(), description: description.trim() || undefined, category, frequency, reminderTime: reminder || undefined };
    if (h) updateHabit(h.id, payload);
    else addHabit(payload);
    toast({ title: h ? 'Привычка обновлена' : 'Привычка создана', tone: 'success' });
    onClose();
  };

  const note = HABIT_CATEGORY_META[category].note;

  return (
    <Modal
      open={!!state}
      onClose={onClose}
      code={h ? 'EDIT HABIT' : 'NEW HABIT'}
      title={h ? 'Редактирование привычки' : 'Новая привычка'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={save}>
            Сохранить
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Название">
          <Input value={name} onChange={(e) => (setName(e.target.value), setErr(''))} autoFocus placeholder="Отбой до 23:00" />
          {err && <span className="text-xs text-err">{err}</span>}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Категория">
            <Select value={category} onChange={(e) => setCategory(e.target.value as HabitCategory)}>
              {HABIT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {HABIT_CATEGORY_META[c].label} — {HABIT_CATEGORY_META[c].ru}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Напоминание">
            <Input type="time" value={reminder} onChange={(e) => setReminder(e.target.value)} />
          </Field>
        </div>
        <AnimatePresence>
          {note && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ ease: EASE }} className="overflow-hidden">
              <div className="flex items-start gap-2 rounded-md border border-line2 bg-bg/40 px-3 py-2 text-xs text-mute">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                {note}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <Field label="Периодичность">
          <Select value={ftype} onChange={(e) => setFtype(e.target.value as HabitFrequency['type'])}>
            <option value="DAILY">Ежедневно</option>
            <option value="WEEKDAYS">По дням недели</option>
            <option value="TIMES_PER_WEEK">N раз в неделю</option>
          </Select>
        </Field>
        {ftype === 'WEEKDAYS' && (
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button
                type="button"
                key={d}
                onClick={() => setDays((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d]))}
                className={cx('h-9 w-11 rounded-lg border font-mono text-xs', days.includes(d) ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-line text-mute')}
              >
                {WEEKDAYS_SHORT[d]}
              </button>
            ))}
          </div>
        )}
        {ftype === 'TIMES_PER_WEEK' && (
          <Field label="Раз в неделю">
            <Input type="number" min={1} max={7} value={count} onChange={(e) => setCount(Number(e.target.value) || 1)} />
          </Field>
        )}
        <Field label="Описание">
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
