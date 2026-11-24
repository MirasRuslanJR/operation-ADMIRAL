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
  type LucideIcon,
} from 'lucide-react';
import type { Route } from '../../hooks';

export interface NavItem {
  route: Route;
  label: string;
  ru: string;
  icon: LucideIcon;
}

export const NAV: NavItem[] = [
  { route: 'command', label: 'COMMAND CENTER', ru: 'Командный центр', icon: Compass },
  { route: 'today', label: 'TODAY', ru: 'Сегодня', icon: ListChecks },
  { route: 'tasks', label: 'TASKS', ru: 'Задачи', icon: ListTodo },
  { route: 'calendar', label: 'CALENDAR', ru: 'Календарь', icon: CalendarDays },
  { route: 'goals', label: 'GOALS', ru: 'Цели', icon: Target },
  { route: 'projects', label: 'PROJECTS', ru: 'Проекты', icon: FolderKanban },
  { route: 'analytics', label: 'ANALYTICS', ru: 'Аналитика', icon: BarChart3 },
  { route: 'review', label: 'REVIEW', ru: 'Обзор недели', icon: ClipboardCheck },
  { route: 'habits', label: 'HABITS', ru: 'Привычки', icon: Repeat },
  { route: 'import', label: 'IMPORT ORDERS', ru: 'Импорт плана', icon: ClipboardPaste },
  { route: 'settings', label: 'SETTINGS', ru: 'Настройки', icon: Settings },
];

export const MOBILE_PRIMARY: Route[] = ['command', 'today', 'tasks', 'calendar'];
