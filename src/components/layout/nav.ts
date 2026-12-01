import {
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  ClipboardPaste,
  Compass,
  FolderKanban,
  ListChecks,
  ListTodo,
  Repeat,
  Settings,
  Target,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import type { Route } from '../../hooks';

export interface NavItem {
  route: Route;
  label: string;
  ru: string;
  icon: LucideIcon;
  /** Строка разведданных для заставки раздела */
  brief: string;
}

export const NAV: NavItem[] = [
  { route: 'command', label: 'COMMAND CENTER', ru: 'Командный центр', icon: Compass, brief: 'Общая обстановка: все фронты, прогресс операции и приоритеты' },
  { route: 'today', label: 'TODAY', ru: 'Сегодня', icon: ListChecks, brief: 'Приказы дня: обязательные задачи и график на сегодня' },
  { route: 'progress', label: 'PROGRESS', ru: 'Прогресс', icon: Trophy, brief: 'Звание, сезон, серия дней и испытания недели' },
  { route: 'tasks', label: 'TASKS', ru: 'Задачи', icon: ListTodo, brief: 'Реестр задач операции: фильтры, статусы и сроки' },
  { route: 'calendar', label: 'CALENDAR', ru: 'Календарь', icon: CalendarDays, brief: 'Оперативная карта времени: события и задачи по дням' },
  { route: 'goals', label: 'GOALS', ru: 'Цели', icon: Target, brief: 'Стратегические цели и этапы до 31.05.2029' },
  { route: 'projects', label: 'PROJECTS', ru: 'Проекты', icon: FolderKanban, brief: 'Проекты: этапы и рабочие пакеты' },
  { route: 'analytics', label: 'ANALYTICS', ru: 'Аналитика', icon: BarChart3, brief: 'Разведсводка: статистика, серии и распределение сил' },
  { route: 'review', label: 'REVIEW', ru: 'Обзор недели', icon: ClipboardCheck, brief: 'Дебрифинг недели: что сделано и что дальше' },
  { route: 'habits', label: 'HABITS', ru: 'Привычки', icon: Repeat, brief: 'Ежедневная подготовка: привычки и серии' },
  { route: 'import', label: 'IMPORT ORDERS', ru: 'Импорт плана', icon: ClipboardPaste, brief: 'Приём приказов: загрузка плана из ChatGPT' },
  { route: 'settings', label: 'SETTINGS', ru: 'Настройки', icon: Settings, brief: 'Конфигурация командного центра и аккаунта' },
];

export const MOBILE_PRIMARY: Route[] = ['command', 'today', 'tasks', 'calendar'];
