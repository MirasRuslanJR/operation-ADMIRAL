import { useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { KeyRound, Lock, LogIn, Mail, ShieldAlert } from 'lucide-react';
import { Button, EASE, Field, Input } from '../ui';
import { SatMap, Scramble, SplitText } from '../fx';
import { requestPasswordReset, signIn, updatePassword, useAuth } from '../../sync/session';
import { configError } from '../../lib/supabase';

function Shell({ children, code }: { children: ReactNode; code: string }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-40">
        <SatMap className="absolute top-1/2 left-1/2 h-[120vh] w-[180vh] -translate-x-1/2 -translate-y-1/2" />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_10%,var(--color-bg)_75%)]" />
      <motion.div
        className="panel relative w-full max-w-[440px] bg-card/95 p-6 sm:p-8"
        initial={{ opacity: 0, y: 30, clipPath: 'inset(20% 0 0 0)' }}
        animate={{ opacity: 1, y: 0, clipPath: 'inset(0% 0 0 0)' }}
        transition={{ duration: 0.8, ease: EASE }}
      >
        <div className="hud-corners pointer-events-none absolute -inset-px" />
        <div className="mb-6 flex items-center justify-between border-b border-line2 pb-3 font-mono text-[10px] tracking-[0.2em] text-mute uppercase">
          <span>
            <span className="mr-2 bg-err px-1.5 py-0.5 text-[9px] text-bg">RESTRICTED</span>
            <Scramble text={code} />
          </span>
          <span className="hidden sm:inline">ADMIRAL // AUTH</span>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

export function LoginScreen() {
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim()) return setError('Введите email.');
    setBusy(true);
    try {
      if (mode === 'login') {
        if (!password) throw new Error('Введите пароль.');
        await signIn(email, password);
      } else {
        await requestPasswordReset(email);
        setInfo('Если такой аккаунт существует, на почту отправлена ссылка для восстановления доступа.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell code="AUTHORIZATION REQUIRED">
      <div className="label mb-2 text-cyan">▸ {mode === 'login' ? 'ВХОД В СИСТЕМУ' : 'ВОССТАНОВЛЕНИЕ ДОСТУПА'}</div>
      <SplitText text="ADMIRAL" as="h1" className="block text-[56px] leading-[0.9] font-semibold tracking-[0.04em]" delay={0.2} />
      <SplitText text="COMMAND CENTER" as="div" className="font-display block text-[22px] leading-tight font-medium tracking-[0.2em] text-cyan" delay={0.35} />
      <p className="mt-3 text-sm text-mute">
        {mode === 'login' ? 'Доступ только для владельца операции. Данные синхронизируются между всеми устройствами.' : 'Укажите email аккаунта — придёт ссылка для установки нового пароля.'}
      </p>

      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <Field label="Email">
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
            <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" autoFocus />
          </div>
        </Field>
        <AnimatePresence initial={false}>
          {mode === 'login' && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
              <Field label="Пароль">
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
                  <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-9" />
                </div>
              </Field>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div role="alert" className="flex items-start gap-2 border border-err/40 bg-err/[0.08] px-3 py-2 text-sm text-err">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        )}
        {info && <div className="border border-cyan/30 bg-cyan/[0.06] px-3 py-2 text-sm text-ink/90">{info}</div>}

        <Button type="submit" variant="primary" size="lg" loading={busy} icon={mode === 'login' ? <LogIn className="size-4" /> : <KeyRound className="size-4" />}>
          {mode === 'login' ? 'Войти' : 'Отправить ссылку'}
        </Button>
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'login' ? 'forgot' : 'login');
            setError('');
            setInfo('');
          }}
          className="self-center text-xs text-mute hover:text-ink"
        >
          {mode === 'login' ? 'Забыли пароль?' : '← Вернуться ко входу'}
        </button>
      </form>
      <p className="mt-6 border-t border-line2 pt-3 font-mono text-[10px] leading-4 tracking-[0.08em] text-dim">Регистрация закрыта. Аккаунт владельца создаётся в Supabase Dashboard.</p>
    </Shell>
  );
}

export function RecoveryScreen() {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const email = useAuth((s) => s.email);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (pw.length < 8) return setError('Минимум 8 символов.');
    if (pw !== pw2) return setError('Пароли не совпадают.');
    setBusy(true);
    try {
      await updatePassword(pw);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell code="CREDENTIAL RESET">
      <div className="label mb-2 text-cyan">▸ НОВЫЙ ПАРОЛЬ</div>
      <h1 className="text-[40px] leading-none font-semibold tracking-[0.04em]">ВОССТАНОВЛЕНИЕ</h1>
      <p className="mt-3 text-sm text-mute">Аккаунт: {email ?? '—'}. Задайте новый пароль для входа на всех устройствах.</p>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <Field label="Новый пароль">
          <Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </Field>
        <Field label="Повторите пароль">
          <Input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </Field>
        {error && (
          <div role="alert" className="border border-err/40 bg-err/[0.08] px-3 py-2 text-sm text-err">
            {error}
          </div>
        )}
        <Button type="submit" variant="primary" size="lg" loading={busy} icon={<KeyRound className="size-4" />}>
          Сохранить пароль
        </Button>
      </form>
    </Shell>
  );
}

export function ConnectingScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="size-10 animate-spin rounded-full border-2 border-line border-t-cyan" />
        <span className="label">Проверка доступа…</span>
      </div>
    </div>
  );
}

export function MisconfiguredScreen() {
  return (
    <Shell code="CONFIGURATION ERROR">
      <h1 className="text-[32px] leading-tight font-semibold tracking-[0.04em]">ОШИБКА НАСТРОЙКИ</h1>
      <p className="mt-3 text-sm text-err">{configError}</p>
      <p className="mt-3 text-sm text-mute">Исправьте переменные окружения VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY и пересоберите приложение.</p>
    </Shell>
  );
}
