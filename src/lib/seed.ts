import type { Goal, TaskCategory } from './types';
import { stableUuid, uid } from './uid';

// Начальная структура OPERATION ADMIRAL 2029.
// Это долгосрочные ориентиры: прогресс по ним не выдумывается —
// он появляется только из выполненных этапов, связанных задач или
// значения, введённого пользователем по измеримому критерию.

interface PhaseSeed {
  title: string;
  start: string;
  end: string;
  goals: [string, TaskCategory, string?][];
}

const PHASES: PhaseSeed[] = [
  {
    title: 'PHASE I — STABILIZATION',
    start: '2026-11-24',
    end: '2026-12-31',
    goals: [
      ['Улучшить организацию учёбы', 'SCHOOL', 'Все домашние задания и СОР фиксируются в системе; ни одного пропущенного дедлайна за 2 недели подряд'],
      ['Систематически работать над школьными пробелами', 'SCHOOL', 'Составлен список пробелов; закрыт каждый пункт списка'],
      ['Начать регулярные занятия C++', 'PROGRAMMING', 'Не менее 3 сессий программирования в неделю на протяжении 4 недель'],
      ['Наладить режим сна', 'HEALTH', 'Стабильное время отхода ко сну и достаточная продолжительность сна 5+ дней в неделю'],
      ['Получить медицинские рекомендации по физической активности', 'HEALTH', 'Консультация врача пройдена, рекомендации записаны'],
      ['Начать работать над самооценкой', 'PERSONAL', 'Еженедельный обзор заполняется 4 недели подряд'],
    ],
  },
  {
    title: 'PHASE II — ACADEMIC FOUNDATION',
    start: '2027-01-01',
    end: '2027-05-31',
    goals: [
      ['Подготовка к МЭСК', 'SCHOOL', 'Пройдены пробные тесты, результат зафиксирован'],
      ['Улучшение математики', 'SCHOOL', 'Рост четвертной оценки / результатов СОР и СОЧ'],
      ['Улучшение истории Казахстана', 'SCHOOL', 'Рост оценок по СОР и СОЧ'],
      ['Поддержание сильных предметов', 'SCHOOL', 'Оценки по сильным предметам не снижаются'],
      ['Регулярное олимпиадное программирование', 'PROGRAMMING', 'Участие в раундах Codeforces, рост рейтинга'],
      ['Развитие английского', 'ENGLISH', 'Регулярные занятия, измеримый прогресс по тестам'],
    ],
  },
  {
    title: 'PHASE III — TECHNICAL DEVELOPMENT',
    start: '2027-06-01',
    end: '2027-08-31',
    goals: [
      ['Создать полноценный программный проект', 'PROJECTS', 'Проект опубликован и работает'],
      ['Участвовать в подходящих хакатонах', 'PROJECTS', 'Участие минимум в одном хакатоне'],
      ['Изучать структуры данных и алгоритмы', 'PROGRAMMING', 'Пройдены ключевые темы, решены задачи по каждой'],
      ['Создать портфолио', 'PROJECTS', 'Портфолио опубликовано'],
    ],
  },
  {
    title: 'PHASE IV — ADVANCED DEVELOPMENT',
    start: '2027-09-01',
    end: '2028-05-31',
    goals: [
      ['Успешно учиться в 11 классе', 'SCHOOL', 'Итоговые оценки на целевом уровне'],
      ['Готовиться к IELTS', 'ENGLISH', 'Пробный IELTS на целевой балл'],
      ['Углублять программирование', 'PROGRAMMING', 'Рост рейтинга Codeforces'],
      ['Разрабатывать проекты', 'PROJECTS', 'Минимум один завершённый проект'],
      ['Исследовать требования университетов', 'PERSONAL', 'Составлена таблица требований выбранных университетов'],
    ],
  },
  {
    title: 'PHASE V — UNIVERSITY PREPARATION',
    start: '2028-06-01',
    end: '2028-08-31',
    goals: [
      ['Определить университеты', 'PERSONAL', 'Финальный список университетов'],
      ['Оценить необходимость SAT', 'ENGLISH', 'Решение по SAT принято и зафиксировано'],
      ['Подготовить портфолио', 'PROJECTS', 'Портфолио обновлено под требования'],
      ['Спланировать подачу документов', 'PERSONAL', 'Календарь подачи составлен'],
    ],
  },
  {
    title: 'PHASE VI — FINAL YEAR',
    start: '2028-09-01',
    end: '2029-05-31',
    goals: [
      ['Подготовиться к МЭСК', 'SCHOOL', 'Экзамен сдан'],
      ['Завершить необходимые экзамены', 'ENGLISH', 'Все нужные сертификаты получены'],
      ['Подготовить документы', 'PERSONAL', 'Пакет документов готов'],
      ['Завершить школьную программу', 'SCHOOL', 'Аттестат получен'],
      ['Подготовиться к следующему этапу образования', 'PERSONAL', 'Поступление подтверждено'],
    ],
  },
];

export function createOperationSeed(now: string, salt?: string): Goal[] {
  const goals: Goal[] = [];
  // При облачной синхронизации ID стабильны для пользователя: два устройства создадут одни и те же записи
  const id = (path: string) => (salt ? stableUuid(`seed:${salt}:${path}`) : uid());
  const base = {
    priority: 'HIGH' as const,
    manualProgress: null,
    status: 'ACTIVE' as const,
    done: false,
    createdAt: now,
    updatedAt: now,
  };
  const opId = id('OP');
  goals.push({
    ...base,
    id: opId,
    level: 'OPERATION',
    order: 0,
    title: 'OPERATION ADMIRAL 2029',
    description: 'Персональная долгосрочная операция: учёба, программирование, английский, проекты, здоровье и личное развитие.',
    category: 'PERSONAL',
    startDate: '2026-11-24',
    deadline: '2029-05-31',
    criterion: 'Все фазы операции завершены',
    priority: 'CRITICAL',
  });
  PHASES.forEach((p, pi) => {
    const phaseId = id(`P${pi}`);
    goals.push({
      ...base,
      id: phaseId,
      parentId: opId,
      level: 'PHASE',
      order: pi,
      title: p.title,
      category: 'PERSONAL',
      startDate: p.start,
      deadline: p.end,
      criterion: 'Цели фазы достигнуты',
    });
    p.goals.forEach(([title, category, criterion], gi) => {
      goals.push({
        ...base,
        id: id(`P${pi}G${gi}`),
        parentId: phaseId,
        level: 'GOAL',
        order: gi,
        title,
        category,
        startDate: p.start,
        deadline: p.end,
        criterion,
        priority: 'NORMAL',
      });
    });
  });
  return goals;
}
