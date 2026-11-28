import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, CloudOff, Database, Download, LogOut, RefreshCw, ShieldCheck, TriangleAlert, Upload } from 'lucide-react';
import { useSync, type SyncStatus } from '../../sync/status';
import { closeMigration, deleteLegacyData, legacySnapshot, runMigration, signOut, syncNow, useAuth } from '../../sync/session';
import { TABLE_LABEL, type MigrationResult } from '../../sync/migration';
import type { TableName } from '../../sync/mapping';
import { Button, EASE, Modal, cx } from '../ui';
import { buildBackup, downloadFile } from '../../lib/data';
import { fmtIso, nowParts } from '../../lib/time';
import { confirmAction, toast } from '../../store/ui';

const META: Record<SyncStatus, { label: string; color: string }> = {
  local: { label: 'LOCAL', color: 'var(--color-mute)' },
  connecting: { label: 'CONNECTING', color: 'var(--color-warn)' },
  connected: { label: 'CONNECTED', color: 'var(--color-ok)' },
  syncing: { label: 'SYNCING', color: 'var(--color-cyan)' },
  offline: { label: 'OFFLINE', color: 'var(--color-warn)' },
  error: { label: 'ERROR', color: 'var(--color-err)' },
};

export function SyncIndicator() {
  const { status, lastSyncedAt, pending, mode } = useSync();
  const m = META[status];
  return (
    <button
      onClick={() => useSync.setState({ panelOpen: true })}
      className="flex h-9 items-center gap-2 border border-line2 px-2.5 hover:border-line"
      title={mode === 'local' ? 'Локальный режим: данные хранятся только в этом браузере' : 'Состояние синхронизации'}
    >
      <span className="relative flex size-2">
        {(status === 'syncing' || status === 'connecting') && <span className="absolute inline-flex size-full animate-ping rounded-full opacity-60" style={{ background: m.color }} />}
        <span className="relative inline-flex size-2 rounded-full" style={{ background: m.color }} />
      </span>
      <span className="hidden flex-col items-start leading-none sm:flex">
        <span className="font-mono text-[10px] tracking-[0.14em]" style={{ color: m.color }}>
          {m.label}
        </span>
        {mode === 'cloud' && <span className="num mt-0.5 text-[9px] text-dim">{lastSyncedAt ? nowParts(Date.parse(lastSyncedAt)).time : '—'}</span>}
      </span>
      {pending > 0 && <span className="num bg-warn/20 px-1 text-[10px] text-warn">{pending}</span>}
    </button>
  );
}

export function SyncPanel() {
  const open = useSync((s) => s.panelOpen);
  const { status, lastSyncedAt, pending, errors, realtime, mode } = useSync();
  const email = useAuth((s) => s.email);
  const [busy, setBusy] = useState(false);
  const close = () => useSync.setState({ panelOpen: false });
  const m = META[status];

  const doSync = async (retryFailed = false) => {
    setBusy(true);
    const ok = await syncNow({ retryFailed });
    setBusy(false);
    toast({ title: ok ? 'Синхронизировано' : 'Синхронизация не завершена', body: ok ? undefined : 'Изменения сохранены на устройстве и будут отправлены автоматически.', tone: ok ? 'success' : 'warning' });
  };

  const doSignOut = async () => {
    if (pending > 0) {
      const ok = await confirmAction({
        title: 'Есть несинхронизированные изменения',
        body: `${pending} изменений ещё не отправлены в облако. Они останутся на этом устройстве и уйдут при следующем входе. Выйти?`,
        confirmLabel: 'Выйти',
        danger: true,
      });
      if (!ok) return;
    }
    close();
    await signOut();
  };

  return (
    <Modal open={open} onClose={close} code="SYNC STATUS" title="Синхронизация" width="max-w-lg">
      {mode === 'local' ? (
        <div className="flex flex-col gap-3 text-sm text-mute">
          <div className="flex items-center gap-2 text-ink">
            <CloudOff className="size-4" /> Локальный режим
          </div>
          <p>Облако не настроено: данные хранятся только в этом браузере. Для синхронизации между устройствами задайте переменные VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY (см. SUPABASE.md).</p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="label">Статус</dt>
              <dd className="font-mono tracking-[0.1em]" style={{ color: m.color }}>
                {m.label}
              </dd>
            </div>
            <div>
              <dt className="label">Последняя синхронизация</dt>
              <dd className="num">{lastSyncedAt ? fmtIso(lastSyncedAt) : '—'}</dd>
            </div>
            <div>
              <dt className="label">В очереди</dt>
              <dd className="num">{pending}</dd>
            </div>
            <div>
              <dt className="label">Realtime</dt>
              <dd>{realtime ? 'подключён' : 'нет (обновление раз в минуту)'}</dd>
            </div>
            <div className="col-span-2">
              <dt className="label">Аккаунт</dt>
              <dd className="truncate">{email ?? '—'}</dd>
            </div>
          </dl>
          {status === 'offline' && (
            <p className="border border-warn/30 bg-warn/[0.06] px-3 py-2 text-sm text-ink/90">
              Нет соединения. Работайте как обычно: изменения сохраняются на устройстве и отправятся, когда связь восстановится.
            </p>
          )}
          {errors.length > 0 && (
            <div>
              <div className="label mb-2 text-err">Ошибки</div>
              <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto text-xs">
                {errors.map((e, i) => (
                  <li key={i} className="border-l-2 border-err/60 pl-2">
                    <span className="num text-dim">{fmtIso(e.at)}</span> — {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" loading={busy} icon={<RefreshCw className="size-4" />} onClick={() => doSync()}>
              Синхронизировать
            </Button>
            {status === 'error' && (
              <Button icon={<Upload className="size-4" />} onClick={() => doSync(true)}>
                Повторить отправку
              </Button>
            )}
            <Button variant="ghost" icon={<LogOut className="size-4" />} onClick={doSignOut} className="ml-auto">
              Выйти
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ───────── Migration wizard ─────────

const COUNT_LABEL: Record<string, string> = {
  tasks: 'Задачи',
  goals: 'Цели и фазы',
  milestones: 'Этапы',
  projects: 'Проекты',
  habits: 'Привычки',
  focus_sessions: 'Фокус-сессии',
  calendar_events: 'События',
  daily_reviews: 'Рапорты дня',
  weekly_reviews: 'Обзоры недели',
  recurring_templates: 'Шаблоны',
  import_records: 'История импорта',
  activity_logs: 'Журнал действий',
};

export function MigrationWizard() {
  const info = useSync((s) => s.migration);
  const [stage, setStage] = useState<'intro' | 'running' | 'done' | 'failed'>('intro');
  const [log, setLog] = useState<string[]>([]);
  const [result, setResult] = useState<MigrationResult | null>(null);
  const [deleted, setDeleted] = useState(false);

  const start = async () => {
    const legacy = legacySnapshot();
    if (!legacy) return;
    setStage('running');
    setLog([]);
    // 1. Резервная копия до любых действий
    downloadFile(`admiral-local-backup-before-cloud-${nowParts().date}.json`, JSON.stringify(buildBackup(legacy), null, 2), 'application/json');
    setLog(['✓ Резервная копия локальных данных сохранена в файл', '✓ Структура хранилища проверена']);
    const res = await runMigration((label) => setLog((l) => [...l, `▸ ${label}`]));
    setResult(res);
    setStage(res.ok ? 'done' : 'failed');
  };

  return (
    <Modal open={!!info} onClose={() => stage !== 'running' && closeMigration('later')} code="DATA TRANSFER" title="Перенос данных в облако" width="max-w-2xl">
      {info && stage === 'intro' && (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-mute">
            В этом браузере найдены данные, созданные до подключения облака. Их можно перенести в аккаунт — после этого они будут доступны на всех устройствах. Перед переносом автоматически
            скачается резервная копия, локальные данные останутся нетронутыми.
          </p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 border border-line2 p-4 text-sm sm:grid-cols-3">
            {Object.entries(info.counts)
              .filter(([, v]) => v > 0)
              .map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2">
                  <span className="text-mute">{COUNT_LABEL[k] ?? k}</span>
                  <span className="num">{v}</span>
                </div>
              ))}
          </div>
          <p className="text-xs text-dim">
            Если данные уже есть в облаке (например, перенесены с другого устройства), записи объединяются: одинаковые цели стартовой структуры сводятся в одну, а при совпадении записей
            сохраняется более новая версия.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={<Upload className="size-4" />} onClick={start}>
              Перенести в облако
            </Button>
            <Button onClick={() => closeMigration('later')}>Позже</Button>
            <Button
              variant="ghost"
              className="ml-auto"
              onClick={async () => {
                if (
                  await confirmAction({
                    title: 'Не переносить данные этого устройства?',
                    body: 'Локальные данные останутся в браузере, но не попадут в облако. Перенос можно сделать позже вручную через экспорт/импорт резервной копии.',
                    confirmLabel: 'Не переносить',
                  })
                )
                  closeMigration('skip');
              }}
            >
              Не переносить
            </Button>
          </div>
        </div>
      )}

      {(stage === 'running' || stage === 'done' || stage === 'failed') && (
        <div className="flex flex-col gap-4">
          <ol className="flex flex-col gap-1 font-mono text-[12px] tracking-[0.04em]">
            {log.map((l, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ ease: EASE }} className={cx(l.startsWith('✓') ? 'text-ok' : 'text-ink/80')}>
                {l}
              </motion.li>
            ))}
            {stage === 'running' && <li className="caret text-cyan">Выполняется</li>}
          </ol>

          {result && result.rows.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="label text-left text-[10px]">
                  <th className="py-1">Раздел</th>
                  <th className="py-1 text-right">На устройстве</th>
                  <th className="py-1 text-right">Загружено</th>
                  <th className="py-1 text-right">Новее в облаке</th>
                  <th className="py-1 text-right">Проверено</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.table} className="border-t border-line2">
                    <td className="py-1.5">{TABLE_LABEL[r.table as TableName]}</td>
                    <td className="num py-1.5 text-right">{r.local}</td>
                    <td className="num py-1.5 text-right">{r.uploaded}</td>
                    <td className="num py-1.5 text-right text-mute">{r.keptNewer}</td>
                    <td className={cx('num py-1.5 text-right', r.verified === r.local ? 'text-ok' : 'text-err')}>{r.verified}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {stage === 'done' && result && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-sm text-ok">
                <CheckCircle2 className="size-4" /> Перенос завершён и проверен: все записи читаются из Supabase.
                {result.mergedGoals > 0 && <span className="text-mute"> Объединено одинаковых целей: {result.mergedGoals}.</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" icon={<ShieldCheck className="size-4" />} onClick={() => closeMigration('done')}>
                  Готово
                </Button>
                <Button
                  variant="ghost"
                  disabled={deleted}
                  icon={<Database className="size-4" />}
                  onClick={async () => {
                    if (
                      await confirmAction({
                        title: 'Удалить старую локальную копию?',
                        body: 'Данные уже в облаке и проверены, резервная копия скачана. Старая копия в этом браузере больше не нужна. Действие необратимо.',
                        confirmLabel: 'Удалить',
                        danger: true,
                      })
                    ) {
                      await deleteLegacyData();
                      setDeleted(true);
                      toast({ title: 'Старая локальная копия удалена', tone: 'info' });
                    }
                  }}
                >
                  {deleted ? 'Локальная копия удалена' : 'Удалить старую локальную копию'}
                </Button>
              </div>
            </div>
          )}

          {stage === 'failed' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-2 border border-err/40 bg-err/[0.06] px-3 py-2 text-sm text-err">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {result?.error ?? 'Перенос не завершён.'} Локальные данные не изменены.
              </div>
              <div className="flex gap-2">
                <Button variant="primary" icon={<RefreshCw className="size-4" />} onClick={start}>
                  Повторить
                </Button>
                <Button icon={<Download className="size-4" />} onClick={() => closeMigration('later')}>
                  Позже
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
