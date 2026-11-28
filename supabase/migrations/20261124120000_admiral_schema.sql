-- ════════════════════════════════════════════════════════════════════════
-- ADMIRAL COMMAND CENTER — схема облачной базы (Supabase PostgreSQL)
--
-- Принципы:
--   • У каждой строки есть владелец user_id → auth.users; RLS пускает только владельца.
--   • Удаление «мягкое» (deleted_at): удаление на одном устройстве не может
--     «воскреснуть» из устаревшего кэша другого устройства.
--   • updated_at задаёт клиент (момент изменения). Триггер отклоняет запись,
--     если в базе уже лежит более новая версия строки — старые данные не
--     перезапишут новые.
--   • server_updated_at ставит сервер; по нему клиенты забирают изменения.
--   • Скрипт идемпотентен: его можно выполнить повторно.
-- ════════════════════════════════════════════════════════════════════════

-- ───────── Общий триггер защиты записи ─────────
create or replace function public.admiral_guard_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- Строку нельзя передать другому пользователю
    new.user_id := old.user_id;
    -- Устаревшая версия: оставляем более новую строку из базы
    if new.updated_at < old.updated_at then
      return null;
    end if;
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

-- ───────── Настройки пользователя (одна строка на владельца) ─────────
create table if not exists public.user_settings (
  user_id           uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings          jsonb not null default '{}'::jsonb,
  day_meta          jsonb not null default '{}'::jsonb,
  active_focus      jsonb,
  notified          jsonb not null default '{}'::jsonb,
  seeded            boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Цели: OPERATION → PHASE → GOAL ─────────
create table if not exists public.goals (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id         uuid references public.goals (id) on delete set null deferrable initially deferred,
  level             text not null check (level in ('OPERATION', 'PHASE', 'GOAL')),
  sort_order        integer not null default 0,
  title             text not null,
  description       text,
  category          text not null default 'OTHER',
  start_date        date,
  deadline          date,
  priority          text not null default 'NORMAL' check (priority in ('CRITICAL', 'HIGH', 'NORMAL', 'LOW')),
  criterion         text,
  manual_progress   numeric(5, 2) check (manual_progress between 0 and 100),
  status            text not null default 'ACTIVE' check (status in ('ACTIVE', 'COMPLETED', 'PAUSED', 'DROPPED')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Этапы целей (MILESTONE) ─────────
create table if not exists public.milestones (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id           uuid references public.goals (id) on delete cascade deferrable initially deferred,
  sort_order        integer not null default 0,
  title             text not null,
  description       text,
  category          text not null default 'OTHER',
  start_date        date,
  deadline          date,
  priority          text not null default 'NORMAL' check (priority in ('CRITICAL', 'HIGH', 'NORMAL', 'LOW')),
  criterion         text,
  manual_progress   numeric(5, 2) check (manual_progress between 0 and 100),
  status            text not null default 'ACTIVE' check (status in ('ACTIVE', 'COMPLETED', 'PAUSED', 'DROPPED')),
  done              boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Проекты ─────────
create table if not exists public.projects (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null,
  description       text,
  status            text not null default 'IDEA' check (status in ('IDEA', 'PLANNING', 'IN_DEVELOPMENT', 'TESTING', 'COMPLETED', 'ARCHIVED')),
  type              text not null default 'OTHER',
  technologies      text[] not null default '{}',
  start_date        date,
  deadline          date,
  links             jsonb not null default '[]'::jsonb,
  notes             text,
  history           jsonb not null default '[]'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Повторяющиеся шаблоны (включает только пользователь) ─────────
create table if not exists public.recurring_templates (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title             text not null,
  category          text not null default 'OTHER',
  priority          text not null default 'NORMAL',
  kind              text not null default 'OPTIONAL' check (kind in ('REQUIRED', 'OPTIONAL', 'LONG_TERM')),
  estimated_minutes integer,
  weekdays          smallint[] not null default '{}',
  enabled           boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Задачи ─────────
create table if not exists public.tasks (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title             text not null,
  description       text,
  date              date not null,
  time              text,
  deadline          text,               -- «yyyy-MM-ddTHH:mm» в часовом поясе пользователя
  category          text not null default 'OTHER' check (category in ('SCHOOL', 'PROGRAMMING', 'ENGLISH', 'PROJECTS', 'HEALTH', 'PERSONAL', 'OTHER')),
  priority          text not null default 'NORMAL' check (priority in ('CRITICAL', 'HIGH', 'NORMAL', 'LOW')),
  status            text not null default 'NOT_STARTED' check (status in ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'POSTPONED', 'CANCELLED')),
  kind              text not null default 'OPTIONAL' check (kind in ('REQUIRED', 'OPTIONAL', 'LONG_TERM')),
  required          boolean not null default false,
  estimated_minutes integer,
  actual_minutes    integer,
  notes             text,
  tags              text[] not null default '{}',
  subtasks          jsonb not null default '[]'::jsonb,
  source            text not null default 'MANUAL' check (source in ('MANUAL', 'CHATGPT_IMPORT', 'TEMPLATE')),
  import_id         uuid,
  template_id       uuid references public.recurring_templates (id) on delete set null deferrable initially deferred,
  goal_id           uuid references public.goals (id) on delete set null deferrable initially deferred,
  project_id        uuid references public.projects (id) on delete set null deferrable initially deferred,
  postpone_count    integer not null default 0,
  history           jsonb not null default '[]'::jsonb,
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Привычки ─────────
create table if not exists public.habits (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null,
  description       text,
  category          text not null default 'PERSONAL',
  frequency         jsonb not null default '{"type":"DAILY"}'::jsonb,
  reminder_time     text,
  paused            boolean not null default false,
  log               jsonb not null default '{}'::jsonb,   -- история выполнения: {"2026-11-24": true}
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Фокус-сессии ─────────
create table if not exists public.focus_sessions (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id           uuid references public.tasks (id) on delete set null deferrable initially deferred,
  task_title        text,
  category          text not null default 'OTHER',
  mode              text not null,
  planned_minutes   integer,
  date              date not null,
  started_at        timestamptz not null,
  ended_at          timestamptz not null,
  work_seconds      integer not null default 0 check (work_seconds >= 0),
  status            text not null default 'COMPLETED' check (status in ('COMPLETED', 'CANCELLED')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Рапорты дня ─────────
create table if not exists public.daily_reviews (
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date              date not null,
  note              text not null default '',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- ───────── Еженедельные обзоры ─────────
create table if not exists public.weekly_reviews (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start        date not null,
  week_end          date not null,
  answers           jsonb not null default '[]'::jsonb,
  stats             jsonb not null default '{}'::jsonb,
  actions           jsonb not null default '[]'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── События календаря (СОР, контрольные, экзамены…) ─────────
create table if not exists public.calendar_events (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title             text not null,
  type              text not null default 'EVENT',
  date              date not null,
  time              text,
  category          text not null default 'OTHER',
  notes             text,
  done              boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Журнал действий ─────────
create table if not exists public.activity_logs (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at                timestamptz not null,
  type              text not null,
  message           text not null,
  entity_id         uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── История импортов планов (для отмены) ─────────
create table if not exists public.import_records (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at                timestamptz not null,
  dates             text[] not null default '{}',
  created_task_ids  uuid[] not null default '{}',
  removed_tasks     jsonb not null default '[]'::jsonb,
  previous_notes    jsonb not null default '{}'::jsonb,
  undone            boolean not null default false,
  summary           text not null default '',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

-- ───────── Индексы, триггеры, RLS, Realtime для всех таблиц ─────────
do $$
declare
  t text;
  tables text[] := array[
    'user_settings', 'goals', 'milestones', 'projects', 'recurring_templates', 'tasks', 'habits',
    'focus_sessions', 'daily_reviews', 'weekly_reviews', 'calendar_events', 'activity_logs', 'import_records'
  ];
begin
  foreach t in array tables loop
    -- индекс для инкрементальной загрузки изменений
    execute format('create index if not exists %I on public.%I (user_id, server_updated_at)', t || '_sync_idx', t);

    -- триггер защиты записи
    execute format('drop trigger if exists admiral_guard on public.%I', t);
    execute format('create trigger admiral_guard before insert or update on public.%I for each row execute function public.admiral_guard_write()', t);

    -- RLS: только владелец
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner_select" on public.%I', t);
    execute format('drop policy if exists "owner_insert" on public.%I', t);
    execute format('drop policy if exists "owner_update" on public.%I', t);
    execute format('drop policy if exists "owner_delete" on public.%I', t);
    execute format('create policy "owner_select" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "owner_insert" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "owner_update" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "owner_delete" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);

    -- анонимному ключу таблицы недоступны вовсе
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);

    -- Realtime: изменения приходят на другие открытые устройства
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;

-- Индексы по связям
create index if not exists goals_parent_idx on public.goals (parent_id);
create index if not exists milestones_goal_idx on public.milestones (goal_id);
create index if not exists tasks_goal_idx on public.tasks (goal_id);
create index if not exists tasks_project_idx on public.tasks (project_id);
create index if not exists tasks_template_idx on public.tasks (template_id);
create index if not exists tasks_user_date_idx on public.tasks (user_id, date);
create index if not exists focus_sessions_task_idx on public.focus_sessions (task_id);
create index if not exists activity_logs_user_at_idx on public.activity_logs (user_id, at desc);
