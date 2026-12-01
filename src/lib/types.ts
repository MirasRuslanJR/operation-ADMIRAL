// ─────────────────────────────────────────────────────────────
// ADMIRAL COMMAND CENTER — data model
// All dates are wall-clock strings in the configured time zone:
//   DateKey  = "yyyy-MM-dd"
//   DateTime = "yyyy-MM-ddTHH:mm"
// ─────────────────────────────────────────────────────────────

export type DateKey = string;
export type DateTimeKey = string;

export type TaskCategory =
  | 'SCHOOL'
  | 'PROGRAMMING'
  | 'ENGLISH'
  | 'PROJECTS'
  | 'HEALTH'
  | 'PERSONAL'
  | 'OTHER';

export type TaskPriority = 'CRITICAL' | 'HIGH' | 'NORMAL' | 'LOW';

export type TaskStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'POSTPONED' | 'CANCELLED';

/** REQUIRED — обязательная задача дня, OPTIONAL — дополнительная, LONG_TERM — долгосрочная */
export type TaskKind = 'REQUIRED' | 'OPTIONAL' | 'LONG_TERM';

export type TaskSource = 'MANUAL' | 'CHATGPT_IMPORT' | 'TEMPLATE';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export type TaskHistoryType =
  | 'CREATED'
  | 'STATUS'
  | 'DATE'
  | 'DEADLINE'
  | 'PRIORITY'
  | 'NOTE'
  | 'EDIT'
  | 'TIME';

export interface TaskHistoryEntry {
  at: string; // ISO
  type: TaskHistoryType;
  from?: string;
  to?: string;
  comment?: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;

  date: DateKey;
  time?: string; // "HH:mm" — запланированное время начала
  deadline?: DateTimeKey;

  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;

  kind: TaskKind;
  required: boolean; // kind === 'REQUIRED'
  estimatedMinutes?: number;
  actualMinutes?: number;

  notes?: string;
  tags: string[];
  subtasks: Subtask[];

  source: TaskSource;
  importId?: string;
  templateId?: string;
  goalId?: string;
  projectId?: string;

  postponeCount: number;
  history: TaskHistoryEntry[];

  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export type GoalLevel = 'OPERATION' | 'PHASE' | 'GOAL' | 'MILESTONE';
export type GoalStatus = 'ACTIVE' | 'COMPLETED' | 'PAUSED' | 'DROPPED';

export interface Goal {
  id: string;
  level: GoalLevel;
  parentId?: string;
  order: number;
  title: string;
  description?: string;
  category: TaskCategory;
  startDate?: DateKey;
  deadline?: DateKey;
  priority: TaskPriority;
  /** Измеримый критерий завершения */
  criterion?: string;
  /** Прогресс, введённый вручную по измеримому критерию (0–100). null — не задан. */
  manualProgress: number | null;
  status: GoalStatus;
  /** Для MILESTONE — выполнен ли этап */
  done: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Milestone — частный случай Goal с level = 'MILESTONE' */
export type Milestone = Goal & { level: 'MILESTONE' };

export type ProjectStatus = 'IDEA' | 'PLANNING' | 'IN_DEVELOPMENT' | 'TESTING' | 'COMPLETED' | 'ARCHIVED';
export type ProjectType = 'HACKATHON' | 'GAME' | 'WEB' | 'SOFTWARE' | 'OLYMPIAD' | 'OTHER';

export interface ProjectLink {
  id: string;
  label: string;
  url: string;
}

export interface ProjectHistoryEntry {
  at: string;
  message: string;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  status: ProjectStatus;
  type: ProjectType;
  technologies: string[];
  startDate?: DateKey;
  deadline?: DateKey;
  links: ProjectLink[];
  notes?: string;
  history: ProjectHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export type HabitCategory = 'SLEEP' | 'STUDY' | 'PROGRAMMING' | 'ENGLISH' | 'HEALTH' | 'PERSONAL';

export type HabitFrequency =
  | { type: 'DAILY' }
  | { type: 'WEEKDAYS'; days: number[] } // 0 = воскресенье … 6 = суббота
  | { type: 'TIMES_PER_WEEK'; count: number };

export interface Habit {
  id: string;
  name: string;
  description?: string;
  category: HabitCategory;
  frequency: HabitFrequency;
  reminderTime?: string; // HH:mm
  paused: boolean;
  log: Record<DateKey, boolean>;
  createdAt: string;
  updatedAt: string;
}

export type FocusMode = '25/5' | '45/10' | '50/10' | 'FREE' | 'CUSTOM';

export interface FocusSession {
  id: string;
  taskId?: string;
  taskTitle?: string;
  category: TaskCategory;
  mode: FocusMode;
  plannedMinutes?: number;
  date: DateKey;
  startedAt: string;
  endedAt: string;
  workSeconds: number;
  status: 'COMPLETED' | 'CANCELLED';
}

export interface ActiveFocus {
  taskId?: string;
  taskTitle?: string;
  category: TaskCategory;
  mode: FocusMode;
  workMinutes: number; // 0 = свободный таймер
  breakMinutes: number;
  phase: 'WORK' | 'BREAK';
  /** Накопленные секунды текущей фазы без учёта паузы */
  accumulated: number;
  /** epoch ms, если таймер идёт; null — пауза */
  runningSince: number | null;
  /** Общее рабочее время сессии (секунды) — фиксируется при переходе в перерыв */
  workBanked: number;
  startedAt: string;
}

export interface DailyReview {
  date: DateKey;
  note: string;
  updatedAt: string;
}

export interface WeeklyReviewStats {
  planned: number;
  completed: number;
  postponed: number;
  unfinished: number;
  requiredPlanned: number;
  requiredCompleted: number;
  focusMinutes: number;
  minutesByCategory: Partial<Record<TaskCategory, number>>;
  completedByCategory: Partial<Record<TaskCategory, number>>;
}

export interface WeeklyReview {
  id: string;
  weekStart: DateKey;
  weekEnd: DateKey;
  answers: string[]; // 6 ответов
  stats: WeeklyReviewStats;
  actions: string[]; // корректирующие действия
  createdAt: string;
  updatedAt: string;
}

export type CalendarEventType = 'SOR' | 'SOCH' | 'CONTROL' | 'EXAM' | 'DEADLINE' | 'HACKATHON' | 'CHECKPOINT' | 'EVENT';

export interface CalendarEvent {
  id: string;
  title: string;
  type: CalendarEventType;
  date: DateKey;
  time?: string;
  category: TaskCategory;
  notes?: string;
  done: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ActivityType =
  | 'TASK_CREATED'
  | 'TASK_COMPLETED'
  | 'TASK_REOPENED'
  | 'TASK_POSTPONED'
  | 'TASK_DELETED'
  | 'TASK_UPDATED'
  | 'IMPORT'
  | 'IMPORT_UNDONE'
  | 'GOAL_CREATED'
  | 'GOAL_UPDATED'
  | 'PROJECT_CREATED'
  | 'PROJECT_UPDATED'
  | 'EVENT_CREATED'
  | 'FOCUS_COMPLETED'
  | 'REVIEW_SAVED'
  | 'HABIT'
  | 'SYSTEM';

export interface ActivityLog {
  id: string;
  at: string;
  type: ActivityType;
  message: string;
  entityId?: string;
}

export interface RecurringTemplate {
  id: string;
  title: string;
  category: TaskCategory;
  priority: TaskPriority;
  kind: TaskKind;
  estimatedMinutes?: number;
  weekdays: number[]; // 0 = вс
  enabled: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ImportRecord {
  id: string;
  at: string;
  dates: DateKey[];
  createdTaskIds: string[];
  /** Задачи, удалённые при замене плана — для отмены */
  removedTasks: Task[];
  /** Заметки дня до импорта — для отмены */
  previousNotes: Record<DateKey, string | null>;
  undone: boolean;
  summary: string;
  updatedAt?: string;
}

export interface NotificationPrefs {
  enabled: boolean;
  browser: boolean;
  deadlines: boolean;
  unfinished: boolean;
  sessions: boolean;
  weeklyReview: boolean;
  events: boolean;
}

export interface AppSettings {
  projectName: string;
  timezone: string;
  language: 'ru';
  theme: 'TACTICAL' | 'NIGHT' | 'NAVAL';
  /** Стиль оформления: OPS — военный, ARENA — арена королевской битвы */
  style: 'OPS' | 'ARENA';
  /** Награды сезонов: id цвета, эмблемы и музыкальной темы ('DEFAULT' — стандартные) */
  accent: string;
  emblem: string;
  musicTheme: string;
  animations: 'FULL' | 'REDUCED';
  reducedMotion: 'SYSTEM' | 'ON' | 'OFF';
  scene3d: 'AUTO' | 'ON' | 'OFF';
  timeFormat: '24h' | '12h';
  weekStartsOn: 0 | 1;
  dailyStudyTargetMinutes: number;
  focusWork: number;
  focusBreak: number;
  notifications: NotificationPrefs;
  operationStart: DateKey;
  operationEnd: DateKey;
  /** Позывной для брифингов */
  callsign: string;
  /** Звуки интерфейса */
  sounds: boolean;
  /** Интро разделов и заставки событий */
  cinematics: boolean;
  music: boolean;
  /** 0–100 */
  musicVolume: number;
}

export interface DayPlanMeta {
  /** План на этот день явно указал «ОБЯЗАТЕЛЬНЫЕ: НЕТ» */
  explicitNoRequired?: boolean;
  /** ПРИМЕЧАНИЕ из импортированного плана */
  note?: string;
}

export interface PersistedData {
  tasks: Task[];
  goals: Goal[];
  projects: Project[];
  habits: Habit[];
  focusSessions: FocusSession[];
  activeFocus: ActiveFocus | null;
  dailyReviews: DailyReview[];
  weeklyReviews: WeeklyReview[];
  events: CalendarEvent[];
  activity: ActivityLog[];
  templates: RecurringTemplate[];
  imports: ImportRecord[];
  dayMeta: Record<DateKey, DayPlanMeta>;
  settings: AppSettings;
  notified: Record<string, string>;
  seeded: boolean;
}
