import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, FolderKanban, Link2, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useUI, toast, confirmAction } from '../store/ui';
import { useMinute, useRoute } from '../hooks';
import { Button, Drawer, EASE, EmptyState, Field, IconButton, Input, PageHeader, Panel, ProgressBar, Segmented, Select, Tag, Textarea, cx } from '../components/ui';
import { TaskRow } from '../components/tasks/TaskRow';
import { PROJECT_STATUSES, PROJECT_STATUS_META, PROJECT_TYPES, PROJECT_TYPE_META } from '../lib/meta';
import type { Project, ProjectStatus, ProjectType } from '../lib/types';
import { addMonthsKey, diffDays, fmtDate, fmtIso, fmtShort, monthStartKey } from '../lib/time';
import { sortTasks } from '../lib/stats';
import { uid } from '../lib/uid';

type View = 'GRID' | 'KANBAN' | 'TIMELINE';

function useProjectProgress() {
  const tasks = useStore((s) => s.tasks);
  return useMemo(() => {
    const m = new Map<string, { done: number; total: number }>();
    for (const t of tasks) {
      if (!t.projectId || t.status === 'CANCELLED') continue;
      const v = m.get(t.projectId) ?? { done: 0, total: 0 };
      v.total++;
      if (t.status === 'COMPLETED') v.done++;
      m.set(t.projectId, v);
    }
    return m;
  }, [tasks]);
}

export default function Projects() {
  const projects = useStore((s) => s.projects);
  const { query } = useRoute();
  const [view, setView] = useState<View>('GRID');
  const [openId, setOpenId] = useState<string | null>(query.get('open'));
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const progress = useProjectProgress();
  useEffect(() => {
    const q = query.get('open');
    if (q) setOpenId(q);
  }, [query]);

  const visible = projects.filter((p) => showArchived || p.status !== 'ARCHIVED');

  return (
    <div>
      <PageHeader
        code="06 · PROJECTS"
        title="Projects"
        subtitle="Хакатоны, игры, веб-разработка, программные продукты, олимпиадные проекты."
        right={
          <>
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'GRID', label: 'Карточки' },
                { value: 'KANBAN', label: 'Kanban' },
                { value: 'TIMELINE', label: 'Timeline' },
              ]}
            />
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              Проект
            </Button>
          </>
        }
      />

      {projects.length === 0 ? (
        <Panel>
          <EmptyState
            code="NO PROJECTS"
            title="Проектов пока нет"
            body="Добавьте собственный проект, хакатон или олимпиадную работу — с задачами, ссылками и историей изменений."
            icon={<FolderKanban className="size-6" />}
            action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Создать проект</Button>}
          />
        </Panel>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}>
            {view === 'GRID' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visible.map((p, i) => (
                  <ProjectCard key={p.id} p={p} index={i} progress={progress.get(p.id)} onOpen={() => setOpenId(p.id)} />
                ))}
              </div>
            )}
            {view === 'KANBAN' && <ProjectKanban projects={visible} progress={progress} onOpen={setOpenId} />}
            {view === 'TIMELINE' && <ProjectTimeline projects={visible} progress={progress} onOpen={setOpenId} />}
          </motion.div>
        </AnimatePresence>
      )}
      {projects.some((p) => p.status === 'ARCHIVED') && (
        <button className="mt-4 text-xs text-mute hover:text-ink" onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? 'Скрыть архив' : `Показать архив (${projects.filter((p) => p.status === 'ARCHIVED').length})`}
        </button>
      )}

      <ProjectDrawer id={openId} onClose={() => setOpenId(null)} />
      <CreateProject open={creating} onClose={() => setCreating(false)} onCreated={(id) => setOpenId(id)} />
    </div>
  );
}

function ProjectCard({ p, index, progress, onOpen, compact }: { p: Project; index: number; progress?: { done: number; total: number }; onOpen: () => void; compact?: boolean }) {
  const now = useMinute();
  const pct = progress?.total ? (progress.done / progress.total) * 100 : null;
  const left = p.deadline ? diffDays(p.deadline, now.date) : null;
  const m = PROJECT_STATUS_META[p.status];
  return (
    <motion.button
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE, delay: index * 0.04 }}
      onClick={onOpen}
      draggable={compact}
      onDragStartCapture={compact ? (e: React.DragEvent) => e.dataTransfer.setData('text/project-id', p.id) : undefined}
      className={cx('panel flex w-full flex-col gap-3 text-left transition-colors hover:border-cyan/40', compact ? 'p-3' : 'p-4 sm:p-5')}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="label text-[10px]">{PROJECT_TYPE_META[p.type].ru}</div>
          <div className={cx('font-bold', compact ? 'text-sm' : 'text-base')}>{p.name}</div>
        </div>
        <Tag color={m.color} solid>
          {m.label}
        </Tag>
      </div>
      {!compact && p.description && <p className="line-clamp-2 text-sm text-mute">{p.description}</p>}
      {p.technologies.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {p.technologies.slice(0, compact ? 3 : 6).map((t) => (
            <Tag key={t} color="var(--color-mute)">
              {t}
            </Tag>
          ))}
        </div>
      )}
      <div className="mt-auto">
        <div className="mb-1 flex justify-between text-[11px]">
          <span className="text-mute">{progress?.total ? `${progress.done}/${progress.total} задач` : 'нет задач'}</span>
          {left != null && <span className={cx('num', left < 0 ? 'text-err' : left <= 7 ? 'text-warn' : 'text-mute')}>{left < 0 ? `просрочен ${-left} дн.` : `до дедлайна ${left} дн.`}</span>}
        </div>
        <ProgressBar value={pct} color={m.color} />
      </div>
    </motion.button>
  );
}

function ProjectKanban({ projects, progress, onOpen }: { projects: Project[]; progress: Map<string, { done: number; total: number }>; onOpen: (id: string) => void }) {
  const updateProject = useStore((s) => s.updateProject);
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0">
      <div className="flex gap-3 lg:grid lg:grid-cols-6">
        {PROJECT_STATUSES.map((s) => {
          const items = projects.filter((p) => p.status === s);
          return (
            <div
              key={s}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(s);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData('text/project-id');
                if (id) updateProject(id, { status: s });
              }}
              className={cx('panel flex min-h-[240px] w-[240px] shrink-0 flex-col gap-2 p-3 transition-colors lg:w-auto', over === s && 'border-cyan/50 bg-cyan/[0.04]')}
            >
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="font-mono text-[10px] tracking-[0.12em]" style={{ color: PROJECT_STATUS_META[s].color }}>
                  {PROJECT_STATUS_META[s].label}
                </span>
                <span className="num text-xs text-mute">{items.length}</span>
              </div>
              {items.map((p, i) => (
                <ProjectCard key={p.id} p={p} index={i} progress={progress.get(p.id)} onOpen={() => onOpen(p.id)} compact />
              ))}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-dim">Перетащите карточку в другую колонку, чтобы изменить статус.</p>
    </div>
  );
}

function ProjectTimeline({ projects, progress, onOpen }: { projects: Project[]; progress: Map<string, { done: number; total: number }>; onOpen: (id: string) => void }) {
  const now = useMinute();
  const dated = projects.filter((p) => p.startDate || p.deadline);
  if (!dated.length)
    return (
      <Panel>
        <EmptyState title="Нет проектов с датами" body="Укажите дату старта и дедлайн проекта, чтобы увидеть его на временной шкале." />
      </Panel>
    );
  const starts = dated.map((p) => p.startDate ?? p.deadline!);
  const ends = dated.map((p) => p.deadline ?? p.startDate!);
  const min = monthStartKey([...starts, now.date].sort()[0]);
  const max = addMonthsKey(monthStartKey([...ends, now.date].sort().reverse()[0]), 1);
  const span = Math.max(1, diffDays(max, min));
  const months: string[] = [];
  for (let m = min; m < max; m = addMonthsKey(m, 1)) months.push(m);
  const todayPos = diffDays(now.date, min) / span;

  return (
    <Panel className="overflow-x-auto p-4 sm:p-5">
      <div className="min-w-[720px]">
        <div className="relative mb-2 ml-[180px] flex h-6 border-b border-line2">
          {months.map((m) => (
            <div key={m} className="label absolute text-[10px]" style={{ left: `${(diffDays(m, min) / span) * 100}%` }}>
              {fmtDate(m, 'LLL yy')}
            </div>
          ))}
        </div>
        <div className="relative flex flex-col gap-2">
          {dated.map((p, i) => {
            const s = p.startDate ?? p.deadline!;
            const e = p.deadline ?? p.startDate!;
            const l = diffDays(s, min) / span;
            const w = Math.max(0.01, diffDays(e, s) / span);
            const pr = progress.get(p.id);
            const c = PROJECT_STATUS_META[p.status].color;
            return (
              <button key={p.id} onClick={() => onOpen(p.id)} className="flex h-9 items-center text-left">
                <span className="w-[180px] shrink-0 truncate pr-3 text-sm font-semibold">{p.name}</span>
                <span className="relative h-full flex-1">
                  <motion.span
                    className="absolute top-1.5 bottom-1.5 overflow-hidden rounded-md border"
                    style={{ left: `${l * 100}%`, borderColor: c, background: `color-mix(in srgb, ${c} 12%, transparent)` }}
                    initial={{ width: 0 }}
                    animate={{ width: `${w * 100}%` }}
                    transition={{ duration: 0.8, delay: i * 0.06, ease: EASE }}
                  >
                    <motion.span
                      className="block h-full"
                      style={{ background: `color-mix(in srgb, ${c} 35%, transparent)` }}
                      initial={{ width: 0 }}
                      animate={{ width: `${pr?.total ? (pr.done / pr.total) * 100 : 0}%` }}
                      transition={{ duration: 0.8, delay: 0.3 + i * 0.06 }}
                    />
                  </motion.span>
                </span>
              </button>
            );
          })}
          <div className="pointer-events-none absolute top-0 bottom-0 ml-[180px] w-[calc(100%-180px)]">
            <div className="absolute top-0 bottom-0 w-px bg-warn" style={{ left: `${todayPos * 100}%` }} />
          </div>
        </div>
      </div>
    </Panel>
  );
}

function CreateProject({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const addProject = useStore((s) => s.addProject);
  const [name, setName] = useState('');
  const [type, setType] = useState<ProjectType>('WEB');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) {
      setName('');
      setErr('');
    }
  }, [open]);
  const submit = () => {
    if (!name.trim()) return setErr('Введите название проекта.');
    const p = addProject({ name: name.trim(), type, status: 'IDEA' });
    toast({ title: 'Проект создан', tone: 'success' });
    onClose();
    onCreated(p.id);
  };
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6" data-lenis-prevent>
          <motion.div className="absolute inset-0 bg-[#02050a]/75 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="panel panel-brackets relative w-full max-w-md bg-card p-5"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            <div className="label mb-1 text-cyan/80">NEW PROJECT</div>
            <h2 className="mb-4 text-base font-bold">Новый проект</h2>
            <div className="flex flex-col gap-3">
              <Field label="Название">
                <Input value={name} onChange={(e) => (setName(e.target.value), setErr(''))} autoFocus placeholder="Например: Telegram-бот расписания" />
                {err && <span className="text-xs text-err">{err}</span>}
              </Field>
              <Field label="Тип">
                <Select value={type} onChange={(e) => setType(e.target.value as ProjectType)}>
                  {PROJECT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {PROJECT_TYPE_META[t].ru}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Отмена
              </Button>
              <Button type="submit" variant="primary">
                Создать
              </Button>
            </div>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}

function ProjectDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const p = useStore((s) => s.projects.find((x) => x.id === id));
  const tasks = useStore((s) => s.tasks);
  const { updateProject, deleteProject } = useStore.getState();
  const openEditor = useUI((s) => s.openEditor);
  const [draft, setDraft] = useState<Partial<Project>>({});
  const [tech, setTech] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  useEffect(() => {
    if (p) setDraft({ name: p.name, description: p.description, notes: p.notes, startDate: p.startDate, deadline: p.deadline });
    setTech('');
    setLinkLabel('');
    setLinkUrl('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!p) return <Drawer open={false} onClose={onClose}>{null}</Drawer>;
  const linked = tasks.filter((t) => t.projectId === p.id).sort(sortTasks);
  const dirty =
    draft.name !== p.name || (draft.description ?? '') !== (p.description ?? '') || (draft.notes ?? '') !== (p.notes ?? '') || (draft.startDate ?? '') !== (p.startDate ?? '') || (draft.deadline ?? '') !== (p.deadline ?? '');

  const save = () => {
    if (!draft.name?.trim()) return toast({ title: 'Название не может быть пустым', tone: 'error' });
    updateProject(p.id, { ...draft, name: draft.name.trim(), startDate: draft.startDate || undefined, deadline: draft.deadline || undefined }, draft.name !== p.name || draft.description !== p.description ? 'Описание обновлено' : undefined);
    toast({ title: 'Проект сохранён', tone: 'success' });
  };

  const addLink = () => {
    let url = linkUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    updateProject(p.id, { links: [...p.links, { id: uid(), label: linkLabel.trim() || url.replace(/^https?:\/\//, ''), url }] }, 'Добавлена ссылка');
    setLinkLabel('');
    setLinkUrl('');
  };

  return (
    <Drawer open={!!id} onClose={onClose} width="sm:max-w-2xl">
      <header className="flex items-start gap-3 border-b border-line2 px-5 py-4">
        <div className="min-w-0 flex-1">
          <div className="label text-cyan/80">PROJECT · {PROJECT_TYPE_META[p.type].ru}</div>
          <h2 className="truncate text-lg font-bold">{p.name}</h2>
        </div>
        <IconButton label="Закрыть" onClick={onClose}>
          <X className="size-4" />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Название" className="col-span-2">
            <Input value={draft.name ?? ''} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
          </Field>
          <Field label="Статус">
            <Select value={p.status} onChange={(e) => updateProject(p.id, { status: e.target.value as ProjectStatus })}>
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PROJECT_STATUS_META[s].label} — {PROJECT_STATUS_META[s].ru}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Тип">
            <Select value={p.type} onChange={(e) => updateProject(p.id, { type: e.target.value as ProjectType })}>
              {PROJECT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {PROJECT_TYPE_META[t].ru}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Старт">
            <Input type="date" value={draft.startDate ?? ''} onChange={(e) => setDraft((d) => ({ ...d, startDate: e.target.value }))} />
          </Field>
          <Field label="Дедлайн">
            <Input type="date" value={draft.deadline ?? ''} onChange={(e) => setDraft((d) => ({ ...d, deadline: e.target.value }))} />
          </Field>
          <Field label="Описание" className="col-span-2">
            <Textarea rows={3} value={draft.description ?? ''} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} />
          </Field>
          <Field label="Заметки" className="col-span-2">
            <Textarea rows={3} value={draft.notes ?? ''} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
          </Field>
        </div>
        <AnimatePresence>
          {dirty && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="mt-3 flex justify-end">
                <Button variant="primary" onClick={save}>
                  Сохранить изменения
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <section className="mt-6">
          <div className="label mb-2">Технологии</div>
          <div className="flex flex-wrap gap-1.5">
            {p.technologies.map((t) => (
              <button key={t} onClick={() => updateProject(p.id, { technologies: p.technologies.filter((x) => x !== t) })} className="group" title="Удалить">
                <Tag color="var(--color-cyan)">
                  {t}
                  <X className="size-3 opacity-50 group-hover:opacity-100" />
                </Tag>
              </button>
            ))}
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const v = tech.trim();
              if (v && !p.technologies.includes(v)) updateProject(p.id, { technologies: [...p.technologies, v] });
              setTech('');
            }}
          >
            <Input value={tech} onChange={(e) => setTech(e.target.value)} placeholder="C++, React, Python…" />
            <Button type="submit" disabled={!tech.trim()}>
              Добавить
            </Button>
          </form>
        </section>

        <section className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="label">Задачи проекта</span>
            <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => openEditor({ defaults: { projectId: p.id, category: 'PROJECTS', kind: 'OPTIONAL' } })}>
              Задача
            </Button>
          </div>
          <div className="flex flex-col gap-2">
            {linked.map((t, i) => (
              <TaskRow key={t.id} task={t} index={i} compact showDate />
            ))}
            {!linked.length && <p className="text-sm text-dim">Задач пока нет.</p>}
          </div>
        </section>

        <section className="mt-6">
          <div className="label mb-2">Ссылки</div>
          <ul className="flex flex-col gap-1">
            {p.links.map((l) => (
              <li key={l.id} className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/[0.02]">
                <Link2 className="size-3.5 text-mute" />
                <a href={l.url} target="_blank" rel="noreferrer noopener" className="min-w-0 flex-1 truncate text-sm text-cyan hover:underline">
                  {l.label}
                </a>
                <ExternalLink className="size-3 text-dim" />
                <button onClick={() => updateProject(p.id, { links: p.links.filter((x) => x.id !== l.id) })} className="text-dim opacity-0 group-hover:opacity-100 hover:text-err focus:opacity-100" aria-label="Удалить ссылку">
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.5fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              addLink();
            }}
          >
            <Input value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} placeholder="Название" />
            <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="github.com/…" />
            <Button type="submit" disabled={!linkUrl.trim()}>
              Добавить
            </Button>
          </form>
        </section>

        <section className="mt-6">
          <div className="label mb-2">История изменений</div>
          <ol className="relative ml-1 border-l border-line2">
            {[...p.history].reverse().map((h, i) => (
              <li key={i} className="relative py-1.5 pl-4">
                <span className="absolute top-[12px] -left-[4px] size-[7px] rounded-full border border-cyan/60 bg-bg" />
                <div className="text-sm">{h.message}</div>
                <div className="num text-[11px] text-dim">{fmtIso(h.at)}</div>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-8 flex justify-between border-t border-line2 pt-4">
          <span className="num text-xs text-dim">создан {fmtShort(p.createdAt.slice(0, 10))}</span>
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 className="size-3.5" />}
            onClick={async () => {
              if (await confirmAction({ title: 'Удалить проект?', body: 'Задачи проекта сохранятся, но будут отвязаны. Лучше перевести проект в архив.', danger: true, confirmLabel: 'Удалить' })) {
                deleteProject(p.id);
                onClose();
              }
            }}
          >
            Удалить
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
