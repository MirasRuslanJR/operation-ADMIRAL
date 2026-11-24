import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button, Field, Input, Modal, Segmented, Select, Textarea, EASE } from '../ui';
import { useUI, toast } from '../../store/ui';
import { useStore } from '../../store/useStore';
import { CATEGORIES, CATEGORY_META, PRIORITIES, PRIORITY_META } from '../../lib/meta';
import type { TaskCategory, TaskKind, TaskPriority } from '../../lib/types';
import { inferCategory } from '../../lib/parser';
import { todayKey } from '../../lib/time';

interface FormState {
  title: string;
  kind: TaskKind;
  date: string;
  time: string;
  deadline: string;
  category: TaskCategory;
  categoryTouched: boolean;
  priority: TaskPriority;
  estimatedMinutes: string;
  actualMinutes: string;
  description: string;
  tags: string;
  goalId: string;
  projectId: string;
}

export function TaskEditor() {
  const editor = useUI((s) => s.editor);
  const close = useUI((s) => s.closeEditor);
  const addTask = useStore((s) => s.addTask);
  const updateTask = useStore((s) => s.updateTask);
  const goals = useStore((s) => s.goals);
  const projects = useStore((s) => s.projects);
  const titleRef = useRef<HTMLInputElement>(null);
  const editing = editor?.task;
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');

  const initial = useMemo<FormState>(() => {
    const t = editor?.task;
    const d = editor?.defaults ?? {};
    return {
      title: t?.title ?? d.title ?? '',
      kind: t?.kind ?? d.kind ?? 'REQUIRED',
      date: t?.date ?? d.date ?? todayKey(),
      time: t?.time ?? d.time ?? '',
      deadline: t?.deadline ?? d.deadline ?? '',
      category: t?.category ?? d.category ?? 'SCHOOL',
      categoryTouched: !!(t || d.category),
      priority: t?.priority ?? d.priority ?? 'NORMAL',
      estimatedMinutes: String(t?.estimatedMinutes ?? d.estimatedMinutes ?? ''),
      actualMinutes: String(t?.actualMinutes ?? ''),
      description: t?.description ?? '',
      tags: (t?.tags ?? []).join(', '),
      goalId: t?.goalId ?? d.goalId ?? '',
      projectId: t?.projectId ?? d.projectId ?? '',
    };
  }, [editor]);

  const [f, setF] = useState<FormState>(initial);
  useEffect(() => {
    setF(initial);
    setError('');
    setMore(!!editor?.task);
    if (editor) setTimeout(() => titleRef.current?.focus(), 80);
  }, [initial, editor]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((p) => ({ ...p, [k]: v }));

  const submit = () => {
    const title = f.title.trim();
    if (!title) {
      setError('Введите название задачи.');
      titleRef.current?.focus();
      return;
    }
    const est = parseInt(f.estimatedMinutes, 10);
    const act = parseInt(f.actualMinutes, 10);
    const payload = {
      title,
      kind: f.kind,
      date: f.date || todayKey(),
      time: f.time || undefined,
      deadline: f.deadline || undefined,
      category: f.category,
      priority: f.priority,
      estimatedMinutes: isFinite(est) && est > 0 ? est : undefined,
      actualMinutes: isFinite(act) && act >= 0 ? act : undefined,
      description: f.description.trim() || undefined,
      tags: f.tags.split(',').map((x) => x.trim()).filter(Boolean),
      goalId: f.goalId || undefined,
      projectId: f.projectId || undefined,
    };
    if (editing) {
      updateTask(editing.id, payload);
      toast({ title: 'Задача обновлена', tone: 'success' });
    } else {
      addTask({ ...payload, source: 'MANUAL' });
      toast({ title: 'Задача добавлена', body: title, tone: 'success' });
    }
    close();
  };

  const goalOptions = goals.filter((g) => g.level !== 'OPERATION').sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));

  return (
    <Modal
      open={!!editor}
      onClose={close}
      code={editing ? 'EDIT ORDER' : 'NEW ORDER'}
      title={editing ? 'Редактирование задачи' : 'Новая задача'}
      footer={
        <>
          <span className="mr-auto hidden text-xs text-dim sm:block">Enter — сохранить</span>
          <Button variant="ghost" onClick={close}>
            Отмена
          </Button>
          <Button variant="primary" onClick={submit}>
            {editing ? 'Сохранить' : 'Добавить'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Название">
          <Input
            ref={titleRef}
            value={f.title}
            placeholder="Например: Решить 2 задачи на Codeforces"
            onChange={(e) => {
              const title = e.target.value;
              setF((p) => ({ ...p, title, category: p.categoryTouched ? p.category : inferCategory(title) === 'OTHER' ? p.category : inferCategory(title) }));
              setError('');
            }}
            aria-invalid={!!error}
          />
          {error && <span className="text-xs text-err">{error}</span>}
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className="label">Тип</span>
          <Segmented
            value={f.kind}
            onChange={(v) => set('kind', v)}
            options={[
              { value: 'REQUIRED', label: 'Обязательная' },
              { value: 'OPTIONAL', label: 'Дополнительная' },
              { value: 'LONG_TERM', label: 'Долгосрочная' },
            ]}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Дата">
            <Input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
          </Field>
          <Field label="Категория">
            <Select
              value={f.category}
              onChange={(e) => setF((p) => ({ ...p, category: e.target.value as TaskCategory, categoryTouched: true }))}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].ru}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Приоритет">
            <Select value={f.priority} onChange={(e) => set('priority', e.target.value as TaskPriority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_META[p].label} — {PRIORITY_META[p].ru}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Оценка, мин">
            <Input type="number" min={0} step={5} inputMode="numeric" value={f.estimatedMinutes} onChange={(e) => set('estimatedMinutes', e.target.value)} placeholder="30" />
          </Field>
        </div>

        <button type="button" onClick={() => setMore((m) => !m)} className="flex items-center gap-2 self-start text-xs font-semibold tracking-wide text-mute hover:text-ink">
          <motion.span animate={{ rotate: more ? 180 : 0 }}>
            <ChevronDown className="size-4" />
          </motion.span>
          {more ? 'Скрыть параметры' : 'Дедлайн, время, цель, проект, описание'}
        </button>

        <AnimatePresence initial={false}>
          {more && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-2 gap-3 pb-1">
                <Field label="Время начала">
                  <Input type="time" value={f.time} onChange={(e) => set('time', e.target.value)} />
                </Field>
                <Field label="Дедлайн">
                  <Input type="datetime-local" value={f.deadline} onChange={(e) => set('deadline', e.target.value)} />
                </Field>
                <Field label="Цель">
                  <Select value={f.goalId} onChange={(e) => set('goalId', e.target.value)}>
                    <option value="">— без цели —</option>
                    {goalOptions.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.level === 'PHASE' ? '▸ ' : g.level === 'MILESTONE' ? '   · ' : '  '}
                        {g.title}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Проект">
                  <Select value={f.projectId} onChange={(e) => set('projectId', e.target.value)}>
                    <option value="">— без проекта —</option>
                    {projects
                      .filter((p) => p.status !== 'ARCHIVED')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </Select>
                </Field>
                {editing && (
                  <Field label="Фактически, мин">
                    <Input type="number" min={0} inputMode="numeric" value={f.actualMinutes} onChange={(e) => set('actualMinutes', e.target.value)} />
                  </Field>
                )}
                <Field label="Теги (через запятую)" className={editing ? '' : 'col-span-2'}>
                  <Input value={f.tags} onChange={(e) => set('tags', e.target.value)} placeholder="сор, алгебра" />
                </Field>
                <Field label="Описание" className="col-span-2">
                  <Textarea rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} />
                </Field>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
