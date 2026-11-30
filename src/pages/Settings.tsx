import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Database, Download, FileJson, Trash2, Upload } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useStore, snapshotData } from '../store/useStore';
import { toast, confirmAction } from '../store/ui';
import { useMinute } from '../hooks';
import { Button, Field, Input, PageHeader, Panel, PanelHeader, Segmented, Select, Toggle } from '../components/ui';
import { TIMEZONES } from '../lib/meta';
import type { AppSettings, NotificationPrefs } from '../lib/types';
import { buildBackup, downloadFile, parseBackup, tasksToCsv } from '../lib/data';
import { storageBackend } from '../lib/storage';
import { requestNotificationPermission } from '../lib/notify';
import { fmtIso } from '../lib/time';
import { useSync } from '../sync/status';
import { signOut, syncNow, useAuth } from '../sync/session';
import { Cloud, LogOut, RefreshCw } from 'lucide-react';
import { configureMusic } from '../lib/music';

export default function SettingsPage() {
  const now = useMinute();
  const settings = useStore((s) => s.settings);
  const counts = useStore(useShallow((s) => ({ tasks: s.tasks.length, goals: s.goals.length, projects: s.projects.length, habits: s.habits.length, sessions: s.focusSessions.length, reviews: s.weeklyReviews.length })));
  const { updateSettings, replaceAll, resetAll } = useStore.getState();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(settings.projectName);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [lastBackup, setLastBackup] = useState<string | null>(() => {
    try {
      return localStorage.getItem('admiral.lastBackup');
    } catch {
      return null;
    }
  });
  useEffect(() => setName(settings.projectName), [settings.projectName]);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  const syncMode = useSync((s) => s.mode);
  const syncStatus = useSync((s) => s.status);
  const lastSyncedAt = useSync((s) => s.lastSyncedAt);
  const pendingOps = useSync((s) => s.pending);
  const email = useAuth((s) => s.email);
  const set = (patch: Partial<AppSettings>) => updateSettings(patch);
  const setN = (patch: Partial<NotificationPrefs>) => updateSettings({ notifications: { ...settings.notifications, ...patch } });

  const exportJson = () => {
    downloadFile(`admiral-backup-${now.date}.json`, JSON.stringify(buildBackup(snapshotData()), null, 2), 'application/json');
    const ts = new Date().toISOString();
    try {
      localStorage.setItem('admiral.lastBackup', ts);
    } catch {
      /* ignore */
    }
    setLastBackup(ts);
    toast({ title: 'Резервная копия сохранена', body: `admiral-backup-${now.date}.json`, tone: 'success' });
  };

  const importJson = async (file: File) => {
    try {
      const text = await file.text();
      const data = parseBackup(text);
      const ok = await confirmAction({
        title: 'Восстановить данные из копии?',
        body: `В файле: задач ${data.tasks.length}, целей ${data.goals.length}, проектов ${data.projects.length}, привычек ${data.habits.length}.\nТекущие данные будут заменены. Перед заменой будет автоматически скачана копия текущих данных.${syncMode === 'cloud' ? '\nВ облаке записи, изменённые позже даты резервной копии, сохранят более новую версию.' : ''}`,
        confirmLabel: 'Восстановить',
        danger: true,
      });
      if (!ok) return;
      downloadFile(`admiral-before-restore-${now.date}.json`, JSON.stringify(buildBackup(snapshotData()), null, 2), 'application/json');
      replaceAll(data);
      toast({ title: 'Данные восстановлены', tone: 'success' });
    } catch (e) {
      toast({ title: 'Не удалось восстановить', body: e instanceof Error ? e.message : 'Неизвестная ошибка', tone: 'error' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const wipe = async () => {
    const ok = await confirmAction({
      title: 'Удалить все данные?',
      body:
        syncMode === 'cloud'
          ? 'Будут удалены все задачи, цели, проекты, привычки, отчёты и настройки — в облаке и на всех устройствах. Рекомендуется сначала сохранить резервную копию.'
          : 'Будут удалены все задачи, цели, проекты, привычки, сессии, отчёты и история. Действие необратимо. Рекомендуется сначала сохранить резервную копию.',
      confirmLabel: 'Удалить всё',
      danger: true,
      typeToConfirm: 'УДАЛИТЬ',
    });
    if (!ok) return;
    resetAll();
    toast({ title: 'Все данные удалены', body: 'Восстановлена начальная структура операции.', tone: 'info' });
  };

  return (
    <div>
      <PageHeader code="11 · SETTINGS" title="Settings" subtitle="Изменения сохраняются автоматически." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
        <Panel>
          <PanelHeader code="01" title="Операция" />
          <div className="flex flex-col gap-3 px-4 pb-5 sm:px-5">
            <Field label="Название проекта">
              <div className="flex gap-2">
                <Input value={name} onChange={(e) => setName(e.target.value)} />
                <Button disabled={!name.trim() || name === settings.projectName} onClick={() => (set({ projectName: name.trim() }), toast({ title: 'Название сохранено', tone: 'success' }))}>
                  Сохранить
                </Button>
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Начало операции">
                <Input type="date" value={settings.operationStart} onChange={(e) => e.target.value && set({ operationStart: e.target.value })} />
              </Field>
              <Field label="Конец операции">
                <Input type="date" value={settings.operationEnd} onChange={(e) => e.target.value && e.target.value > settings.operationStart && set({ operationEnd: e.target.value })} />
              </Field>
              <Field label="Позывной" hint="Показывается в брифингах миссий">
                <Input value={settings.callsign} maxLength={24} onChange={(e) => set({ callsign: e.target.value })} placeholder="Адмирал" />
              </Field>
              <Field label="Учебная цель в день, мин">
                <Input type="number" min={0} step={15} value={settings.dailyStudyTargetMinutes} onChange={(e) => set({ dailyStudyTargetMinutes: Math.max(0, Number(e.target.value) || 0) })} />
              </Field>
              <Field label="Фокус по умолчанию">
                <Select
                  value={`${settings.focusWork}/${settings.focusBreak}`}
                  onChange={(e) => {
                    const [w, b] = e.target.value.split('/').map(Number);
                    set({ focusWork: w, focusBreak: b });
                  }}
                >
                  <option value="25/5">25 / 5</option>
                  <option value="45/10">45 / 10</option>
                  <option value="50/10">50 / 10</option>
                </Select>
              </Field>
            </div>
          </div>
        </Panel>

        <Panel delay={0.04}>
          <PanelHeader code="02" title="Регион и формат" />
          <div className="grid grid-cols-2 gap-3 px-4 pb-5 sm:px-5">
            <Field label="Часовой пояс" className="col-span-2">
              <Select value={settings.timezone} onChange={(e) => set({ timezone: e.target.value })}>
                {TIMEZONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Формат времени">
              <Segmented
                value={settings.timeFormat}
                onChange={(v) => set({ timeFormat: v })}
                options={[
                  { value: '24h', label: '24 ч' },
                  { value: '12h', label: '12 ч' },
                ]}
              />
            </Field>
            <Field label="Первый день недели">
              <Segmented
                value={String(settings.weekStartsOn) as '0' | '1'}
                onChange={(v) => set({ weekStartsOn: Number(v) as 0 | 1 })}
                options={[
                  { value: '1', label: 'Пн' },
                  { value: '0', label: 'Вс' },
                ]}
              />
            </Field>
            <Field label="Язык интерфейса" className="col-span-2">
              <div className="flex h-10 items-center text-sm text-mute">Русский</div>
            </Field>
          </div>
        </Panel>

        <Panel delay={0.08}>
          <PanelHeader code="03" title="Внешний вид и анимации" />
          <div className="flex flex-col gap-3 px-4 pb-5 sm:px-5">
            <StylePicker value={settings.style} onChange={(v) => set({ style: v })} />
            <Toggle checked={settings.sounds} onChange={(v) => set({ sounds: v })} label="Звуки интерфейса" description="Тихие сигналы меню, телетайп в брифингах, звук выполненной задачи." />
            <Toggle checked={settings.music} onChange={(v) => set({ music: v })} label="Музыка операции" description={settings.style === 'ARENA' ? 'Оригинальная героическая тема арены: бочка, бас, арпеджио, медь и струнные. На заставках нарастает, в фокусе — тихий пэд без ударных.' : 'Оригинальный синтезированный саундтрек: гул, струнные, тайко и радиопомехи. На заставках нарастает, в фокусе становится тише и без ударных.'} />
            {settings.music && <MusicVolume value={settings.musicVolume} onCommit={(v) => set({ musicVolume: v })} />}
            <Toggle checked={settings.cinematics} onChange={(v) => set({ cinematics: v })} label="Интро и заставки" description="Кинематографичные заставки разделов, брифинги, дебрифинги и «миссия выполнена». Если выключить — останутся быстрые переходы." />
            {settings.style === 'OPS' && (
            <Field label="Палитра">
              <Segmented
                value={settings.theme}
                onChange={(v) => set({ theme: v })}
                options={[
                  { value: 'TACTICAL', label: 'Tactical' },
                  { value: 'NIGHT', label: 'Night Ops' },
                  { value: 'NAVAL', label: 'Naval' },
                ]}
              />
            </Field>
            )}
            <Field label="Анимации">
              <Segmented
                value={settings.animations}
                onChange={(v) => set({ animations: v })}
                options={[
                  { value: 'FULL', label: 'Полные' },
                  { value: 'REDUCED', label: 'Минимальные' },
                ]}
              />
            </Field>
            <Field label="Reduced Motion">
              <Segmented
                value={settings.reducedMotion}
                onChange={(v) => set({ reducedMotion: v })}
                options={[
                  { value: 'SYSTEM', label: 'Как в системе' },
                  { value: 'ON', label: 'Включено' },
                  { value: 'OFF', label: 'Выключено' },
                ]}
              />
            </Field>
            <Field label="3D-сцена" hint="При отключении или недоступности WebGL показывается 2D-компас.">
              <Segmented
                value={settings.scene3d}
                onChange={(v) => set({ scene3d: v })}
                options={[
                  { value: 'AUTO', label: 'Авто' },
                  { value: 'ON', label: 'Включена' },
                  { value: 'OFF', label: 'Выключена' },
                ]}
              />
            </Field>
          </div>
        </Panel>

        <Panel delay={0.12}>
          <PanelHeader code="04" title="Напоминания" />
          <div className="flex flex-col px-4 pb-5 sm:px-5">
            <Toggle checked={settings.notifications.enabled} onChange={(v) => setN({ enabled: v })} label="Напоминания включены" description="Показываются внутри приложения, каждое — один раз." />
            <Toggle
              checked={settings.notifications.browser}
              onChange={async (v) => {
                if (v) {
                  const p = await requestNotificationPermission();
                  if (p !== 'granted') {
                    toast({ title: 'Системные уведомления недоступны', body: p === 'unsupported' ? 'Браузер их не поддерживает.' : 'Разрешение не выдано в браузере.', tone: 'warning' });
                    return;
                  }
                }
                setN({ browser: v });
              }}
              label="Системные уведомления"
              description="Когда вкладка свёрнута. Требуется разрешение браузера."
            />
            <div className="hairline my-2" />
            <Toggle checked={settings.notifications.deadlines} onChange={(v) => setN({ deadlines: v })} label="Приближается дедлайн" />
            <Toggle checked={settings.notifications.unfinished} onChange={(v) => setN({ unfinished: v })} label="Незавершённые обязательные задачи (после 19:00)" />
            <Toggle checked={settings.notifications.sessions} onChange={(v) => setN({ sessions: v })} label="Начало запланированной задачи / привычки" />
            <Toggle checked={settings.notifications.weeklyReview} onChange={(v) => setN({ weeklyReview: v })} label="Время еженедельного анализа" />
            <Toggle checked={settings.notifications.events} onChange={(v) => setN({ events: v })} label="СОР, контрольные, экзамены" />
          </div>
        </Panel>

        <Panel className="lg:col-span-2" delay={0.14}>
          <PanelHeader code="05" title="Аккаунт и синхронизация" />
          <div className="flex flex-col gap-4 px-4 pb-5 sm:px-5 md:flex-row md:items-center md:justify-between">
            {syncMode === 'cloud' ? (
              <>
                <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-4">
                  <div>
                    <div className="label">Аккаунт</div>
                    <div className="truncate">{email ?? '—'}</div>
                  </div>
                  <div>
                    <div className="label">Статус</div>
                    <div className="font-mono text-xs tracking-[0.1em]">{syncStatus.toUpperCase()}</div>
                  </div>
                  <div>
                    <div className="label">Синхронизация</div>
                    <div className="num">{lastSyncedAt ? fmtIso(lastSyncedAt) : '—'}</div>
                  </div>
                  <div>
                    <div className="label">В очереди</div>
                    <div className="num">{pendingOps}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button icon={<RefreshCw className="size-4" />} onClick={async () => toast({ title: (await syncNow()) ? 'Синхронизировано' : 'Синхронизация не завершена', tone: 'info' })}>
                    Синхронизировать
                  </Button>
                  <Button
                    variant="ghost"
                    icon={<LogOut className="size-4" />}
                    onClick={async () => {
                      const wipe = await confirmAction({
                        title: 'Выйти из аккаунта?',
                        body: pendingOps
                          ? `${pendingOps} изменений ещё не отправлены — они останутся на устройстве и уйдут при следующем входе.`
                          : 'Данные хранятся в облаке. Можно также удалить их копию с этого устройства.',
                        confirmLabel: pendingOps ? 'Выйти' : 'Выйти и очистить устройство',
                        cancelLabel: 'Отмена',
                      });
                      if (wipe) await signOut({ wipeDevice: pendingOps === 0 });
                    }}
                  >
                    Выйти
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex items-start gap-3 text-sm text-mute">
                <Cloud className="mt-0.5 size-4 shrink-0" />
                Локальный режим: облако не настроено, данные хранятся только в этом браузере. Настройка синхронизации описана в SUPABASE.md.
              </div>
            )}
          </div>
        </Panel>

        <Panel className="lg:col-span-2" delay={0.16}>
          <PanelHeader code="06" title="Данные" />
          <div className="grid grid-cols-1 gap-5 px-4 pb-5 sm:px-5 md:grid-cols-3">
            <DataBlock icon={<Database className="size-4" />} title="Хранилище">
              <p className="num text-sm text-mute">
                {syncMode === 'cloud' ? 'Supabase PostgreSQL · кэш: ' : ''}
                {storageBackend()} · {persisted == null ? 'статус неизвестен' : persisted ? 'защищено от очистки' : 'браузер может очистить при нехватке места'}
              </p>
              <p className="num text-xs text-dim">
                задач {counts.tasks} · целей {counts.goals} · проектов {counts.projects} · привычек {counts.habits} · сессий {counts.sessions} · отчётов {counts.reviews}
              </p>
              <p className="text-xs text-dim">{syncMode === 'cloud' ? 'Основная копия — в облаке; на устройстве хранится кэш для работы офлайн.' : 'Данные хранятся только в этом браузере на этом устройстве.'}</p>
            </DataBlock>
            <DataBlock icon={<FileJson className="size-4" />} title="Резервная копия">
              <p className="text-xs text-dim">Последняя: {lastBackup ? fmtIso(lastBackup) : 'не создавалась'}</p>
              <div className="flex flex-wrap gap-2">
                <Button icon={<Download className="size-4" />} onClick={exportJson}>
                  Экспорт JSON
                </Button>
                <Button icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>
                  Восстановить
                </Button>
                <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
              </div>
              <Button
                variant="ghost"
                icon={<Download className="size-4" />}
                onClick={() => downloadFile(`admiral-task-history-${now.date}.csv`, tasksToCsv(useStore.getState().tasks), 'text/csv;charset=utf-8')}
              >
                История задач в CSV
              </Button>
            </DataBlock>
            <DataBlock icon={<Trash2 className="size-4 text-err" />} title="Удаление">
              <p className="text-xs text-dim">Удаляет все пользовательские данные. Структура OPERATION ADMIRAL 2029 будет создана заново.</p>
              <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={wipe}>
                Удалить все данные
              </Button>
            </DataBlock>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function DataBlock({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line2 bg-bg/30 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        {icon}
        {title}
      </div>
      {children}
    </div>
  );
}

/** Громкость музыки: меняется сразу, в настройки сохраняется после остановки ползунка */
function MusicVolume({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [v, setV] = useState(value);
  const t = useRef(0);
  useEffect(() => setV(value), [value]);
  useEffect(() => () => window.clearTimeout(t.current), []);
  return (
    <Field label={`Громкость музыки · ${v}%`}>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={v}
        aria-label="Громкость музыки"
        className="h-2 w-full cursor-pointer accent-[var(--color-cyan)]"
        onChange={(e) => {
          const n = Number(e.target.value);
          setV(n);
          configureMusic(true, n / 100);
          window.clearTimeout(t.current);
          t.current = window.setTimeout(() => onCommit(n), 400);
        }}
      />
    </Field>
  );
}

/** Выбор стиля оформления: две карточки-превью */
function StylePicker({ value, onChange }: { value: AppSettings['style']; onChange: (v: AppSettings['style']) => void }) {
  const card = 'group relative flex min-h-[132px] flex-col justify-end overflow-hidden border p-3.5 pt-11 text-left transition-[border-color,transform] duration-300 hover:-translate-y-0.5';
  return (
    <div>
      <div className="label mb-2">Стиль оформления</div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
        <button type="button" aria-pressed={value === 'OPS'} onClick={() => onChange('OPS')} className={`${card} ${value === 'OPS' ? 'border-[#b8e04a]' : 'border-line hover:border-[#b8e04a]/50'}`} style={{ background: 'linear-gradient(160deg,#121a11,#070906)' }}>
          <svg viewBox="0 0 300 130" preserveAspectRatio="none" className="absolute inset-0 size-full opacity-60" aria-hidden>
            {[20, 34, 48, 62].map((r) => (
              <ellipse key={r} cx="215" cy="55" rx={r * 1.5} ry={r} fill="none" stroke="#b8e04a" strokeOpacity="0.22" />
            ))}
            <path d="M200 40 h-8 v8 M230 40 h8 v8 M200 70 h-8 v-8 M230 70 h8 v-8" stroke="#b8e04a" fill="none" />
          </svg>
          <span className="absolute top-3 left-3.5 font-mono text-[9px] tracking-[0.25em] text-[#b8e04a]">// CLASSIFIED</span>
          <span className="relative text-[22px] font-semibold tracking-[0.12em] text-[#e6ecdb] uppercase" style={{ fontFamily: "'Oswald Variable', sans-serif" }}>
            Операция
          </span>
          <span className="relative text-[12px] text-[#909b85]">Военный брифинг, спутниковые карты, тайко и рог</span>
          {value === 'OPS' && <span className="absolute top-3 right-3 font-mono text-[10px] tracking-[0.2em] text-[#b8e04a]">● ВЫБРАН</span>}
        </button>
        <button type="button" aria-pressed={value === 'ARENA'} onClick={() => onChange('ARENA')} className={`${card} ${value === 'ARENA' ? 'border-[#f2402f]' : 'border-line hover:border-[#f2402f]/50'}`} style={{ background: 'linear-gradient(160deg,#1b1e25,#0a0b0e)' }}>
          <span className="absolute inset-y-0 -left-6 w-[55%] -skew-x-[16deg] bg-gradient-to-br from-[#f2402f]/70 to-[#f2402f]/5 transition-transform duration-500 group-hover:translate-x-3" aria-hidden />
          <span className="absolute inset-y-0 left-[46%] w-[2px] -skew-x-[16deg] bg-white/60" aria-hidden />
          <span className="absolute top-3 left-3.5 bg-white px-2 py-0.5 text-[9px] font-bold tracking-[0.2em] text-[#0a0b0e] uppercase [clip-path:polygon(5px_0,100%_0,calc(100%-5px)_100%,0_100%)]" style={{ fontFamily: "'Roboto Condensed Variable', sans-serif" }}>
            Новый сезон
          </span>
          <span className="relative text-[26px] leading-none font-black tracking-[0.02em] text-white uppercase italic" style={{ fontFamily: "'Roboto Condensed Variable', sans-serif" }}>
            Арена
          </span>
          <span className="relative mt-1 text-[12px] text-white/70">Королевская битва: красные срезы, курсив, экран победы, электро-оркестр</span>
          {value === 'ARENA' && (
            <span className="absolute top-3 right-3 text-[10px] font-bold tracking-[0.2em] text-[#f2402f]" style={{ fontFamily: "'Roboto Condensed Variable', sans-serif" }}>
              ● ВЫБРАН
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
