import type {
  CalendarEventType,
  GoalLevel,
  GoalStatus,
  HabitCategory,
  ProjectStatus,
  ProjectType,
  TaskCategory,
  TaskKind,
  TaskPriority,
  TaskSource,
  TaskStatus,
} from './types';

export const COLORS = {
  bg: '#070B12',
  bg2: '#0D1420',
  card: '#111C2A',
  border: '#243346',
  text: '#EDF3FA',
  muted: '#8D9BAD',
  cyan: '#55D6E8',
  blue: '#4C83F5',
  warning: '#F3B94F',
  error: '#EF5D67',
  success: '#50C99A',
} as const;

export const CATEGORIES: TaskCategory[] = ['SCHOOL', 'PROGRAMMING', 'ENGLISH', 'PROJECTS', 'HEALTH', 'PERSONAL', 'OTHER'];

export const CATEGORY_META: Record<TaskCategory, { label: string; short: string; ru: string; color: string }> = {
  SCHOOL: { label: 'SCHOOL', short: 'SCH', ru: 'Школа', color: '#4C83F5' },
  PROGRAMMING: { label: 'COMPETITIVE PROGRAMMING', short: 'CP', ru: 'Программирование', color: '#2E9C6C' },
  ENGLISH: { label: 'ENGLISH', short: 'ENG', ru: 'Английский', color: '#8E6FE8' },
  PROJECTS: { label: 'PROJECTS', short: 'PRJ', ru: 'Проекты', color: '#1FA0B3' },
  HEALTH: { label: 'HEALTH', short: 'HLT', ru: 'Здоровье', color: '#C97A3C' },
  PERSONAL: { label: 'PERSONAL DEVELOPMENT', short: 'PD', ru: 'Личное развитие', color: '#C45EA4' },
  OTHER: { label: 'OTHER', short: 'OTH', ru: 'Другое', color: '#6B7788' },
};

export const PRIORITIES: TaskPriority[] = ['CRITICAL', 'HIGH', 'NORMAL', 'LOW'];

export const PRIORITY_META: Record<TaskPriority, { label: string; ru: string; color: string; weight: number }> = {
  CRITICAL: { label: 'CRITICAL', ru: 'Критический', color: '#EF5D67', weight: 0 },
  HIGH: { label: 'HIGH', ru: 'Высокий', color: '#F3B94F', weight: 1 },
  NORMAL: { label: 'NORMAL', ru: 'Обычный', color: 'var(--color-cyan)', weight: 2 },
  LOW: { label: 'LOW', ru: 'Низкий', color: '#8D9BAD', weight: 3 },
};

export const STATUSES: TaskStatus[] = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'POSTPONED', 'CANCELLED'];

export const STATUS_META: Record<TaskStatus, { label: string; ru: string; color: string }> = {
  NOT_STARTED: { label: 'NOT STARTED', ru: 'Не начата', color: '#8D9BAD' },
  IN_PROGRESS: { label: 'IN PROGRESS', ru: 'В работе', color: 'var(--color-cyan)' },
  COMPLETED: { label: 'COMPLETED', ru: 'Выполнена', color: '#50C99A' },
  POSTPONED: { label: 'POSTPONED', ru: 'Перенесена', color: '#F3B94F' },
  CANCELLED: { label: 'CANCELLED', ru: 'Отменена', color: '#5B6878' },
};

export const KIND_META: Record<TaskKind, { label: string; ru: string }> = {
  REQUIRED: { label: 'MANDATORY', ru: 'Обязательная' },
  OPTIONAL: { label: 'OPTIONAL', ru: 'Дополнительная' },
  LONG_TERM: { label: 'LONG-TERM', ru: 'Долгосрочная' },
};

export const SOURCE_META: Record<TaskSource, { label: string; ru: string }> = {
  MANUAL: { label: 'MANUAL', ru: 'Вручную' },
  CHATGPT_IMPORT: { label: 'CHATGPT IMPORT', ru: 'Импорт ChatGPT' },
  TEMPLATE: { label: 'TEMPLATE', ru: 'Шаблон' },
};

export const EVENT_TYPES: CalendarEventType[] = ['SOR', 'SOCH', 'CONTROL', 'EXAM', 'DEADLINE', 'HACKATHON', 'CHECKPOINT', 'EVENT'];

export const EVENT_META: Record<CalendarEventType, { label: string; ru: string; color: string }> = {
  SOR: { label: 'СОР', ru: 'СОР', color: '#F3B94F' },
  SOCH: { label: 'СОЧ', ru: 'СОЧ', color: '#F3B94F' },
  CONTROL: { label: 'КОНТРОЛЬНАЯ', ru: 'Контрольная', color: '#F3B94F' },
  EXAM: { label: 'ЭКЗАМЕН', ru: 'Экзамен', color: '#EF5D67' },
  DEADLINE: { label: 'ДЕДЛАЙН', ru: 'Дедлайн', color: '#EF5D67' },
  HACKATHON: { label: 'ХАКАТОН', ru: 'Хакатон', color: 'var(--color-cyan)' },
  CHECKPOINT: { label: 'КОНТР. ТОЧКА', ru: 'Контрольная точка', color: 'var(--color-blue)' },
  EVENT: { label: 'СОБЫТИЕ', ru: 'Событие', color: '#8D9BAD' },
};

export const GOAL_LEVEL_META: Record<GoalLevel, { label: string; ru: string }> = {
  OPERATION: { label: 'OPERATION', ru: 'Операция' },
  PHASE: { label: 'PHASE', ru: 'Фаза' },
  GOAL: { label: 'GOAL', ru: 'Цель' },
  MILESTONE: { label: 'MILESTONE', ru: 'Этап' },
};

export const GOAL_STATUS_META: Record<GoalStatus, { label: string; ru: string; color: string }> = {
  ACTIVE: { label: 'ACTIVE', ru: 'Активна', color: 'var(--color-cyan)' },
  COMPLETED: { label: 'COMPLETED', ru: 'Достигнута', color: '#50C99A' },
  PAUSED: { label: 'PAUSED', ru: 'Приостановлена', color: '#F3B94F' },
  DROPPED: { label: 'DROPPED', ru: 'Снята', color: '#5B6878' },
};

export const PROJECT_STATUSES: ProjectStatus[] = ['IDEA', 'PLANNING', 'IN_DEVELOPMENT', 'TESTING', 'COMPLETED', 'ARCHIVED'];

export const PROJECT_STATUS_META: Record<ProjectStatus, { label: string; ru: string; color: string }> = {
  IDEA: { label: 'IDEA', ru: 'Идея', color: '#8D9BAD' },
  PLANNING: { label: 'PLANNING', ru: 'Планирование', color: '#9AB6FF' },
  IN_DEVELOPMENT: { label: 'IN DEVELOPMENT', ru: 'Разработка', color: 'var(--color-cyan)' },
  TESTING: { label: 'TESTING', ru: 'Тестирование', color: '#F3B94F' },
  COMPLETED: { label: 'COMPLETED', ru: 'Завершён', color: '#50C99A' },
  ARCHIVED: { label: 'ARCHIVED', ru: 'Архив', color: '#5B6878' },
};

export const PROJECT_TYPES: ProjectType[] = ['HACKATHON', 'GAME', 'WEB', 'SOFTWARE', 'OLYMPIAD', 'OTHER'];

export const PROJECT_TYPE_META: Record<ProjectType, { ru: string }> = {
  HACKATHON: { ru: 'Хакатон' },
  GAME: { ru: 'Игровой проект' },
  WEB: { ru: 'Веб-разработка' },
  SOFTWARE: { ru: 'Программный продукт' },
  OLYMPIAD: { ru: 'Олимпиадный проект' },
  OTHER: { ru: 'Другое' },
};

export const HABIT_CATEGORIES: HabitCategory[] = ['SLEEP', 'STUDY', 'PROGRAMMING', 'ENGLISH', 'HEALTH', 'PERSONAL'];

export const HABIT_CATEGORY_META: Record<HabitCategory, { label: string; ru: string; color: string; note?: string }> = {
  SLEEP: {
    label: 'SLEEP',
    ru: 'Сон',
    color: '#9AB6FF',
    note: 'Цель — достаточный и регулярный сон (для подростков обычно 8–10 часов). Система не поощряет сокращение сна ради продуктивности.',
  },
  STUDY: { label: 'STUDY', ru: 'Учёба', color: '#4C83F5' },
  PROGRAMMING: { label: 'PROGRAMMING', ru: 'Программирование', color: '#2E9C6C' },
  ENGLISH: { label: 'ENGLISH', ru: 'Английский', color: '#9AB6FF' },
  HEALTH: {
    label: 'HEALTH',
    ru: 'Здоровье',
    color: '#50C99A',
    note: 'Нагрузку определяйте с учётом медицинских рекомендаций и ограничений. При дискомфорте — остановиться и проконсультироваться с врачом.',
  },
  PERSONAL: { label: 'PERSONAL', ru: 'Личное', color: '#F3B94F' },
};

export const WEEKDAYS_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export const REVIEW_QUESTIONS = [
  'Какие задачи были завершены?',
  'Какие задачи остались невыполненными?',
  'Почему некоторые задачи переносились?',
  'Какие направления получили недостаточно внимания?',
  'Какой результат недели наиболее важен?',
  'Что необходимо изменить на следующей неделе?',
];

export const TIMEZONES = [
  'Asia/Aqtobe',
  'Asia/Almaty',
  'Asia/Oral',
  'Asia/Qyzylorda',
  'Asia/Tashkent',
  'Europe/Moscow',
  'Europe/London',
  'UTC',
];
