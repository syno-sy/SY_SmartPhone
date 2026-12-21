import { useEffect, useState } from 'react';
import { Box, Button, PasswordInput, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton } from '../../PillButton/PillButton';
import { appIcon } from '../registry';
import { chirp, type Session, type Tag } from './api';
import css from './Chirp.module.css';

type Step = 'welcome' | 'signIn' | 'signUp' | 'reset' | 'code';

/** Welcome, sign in, create an account, or reset a password with a code sent to the owner's phone. */
export function Auth({
  onDone,
  onCancel,
}: {
  onDone: (s: Session) => void;
  onCancel?: () => void;
}) {
  const { t } = useLocales();
  const [step, setStep] = useState<Step>(onCancel ? 'signIn' : 'welcome');
  const [form, setForm] = useState({ handle: '', name: '', password: '', again: '', code: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [tags, setTags] = useState<Tag[]>([]);
  useEffect(() => {
    void chirp<{ tags: Tag[] }>('trending').then((r) => setTags((r.tags ?? []).slice(0, 5)));
  }, []);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [key]: e.currentTarget.value });
    setError('');
  };
  const go = (next: Step) => {
    setStep(next);
    setError('');
    setNote('');
  };
  async function submit() {
    if (busy) return;
    if ((step === 'signUp' || step === 'code') && form.password !== form.again)
      return setError(t('chirp.errors.mismatch'));
    setBusy(true);
    const action = {
      signIn: 'signIn',
      signUp: 'signUp',
      reset: 'requestReset',
      code: 'confirmReset',
    }[step as Exclude<Step, 'welcome'>];
    const r = await chirp<Session>(action, form);
    setBusy(false);
    if (!r.ok) return setError(t(r.error ?? 'chirp.errors.failed'));
    if (step === 'reset') {
      setStep('code');
      return setNote(t('chirp.auth.codeSent'));
    }
    if (step === 'code') {
      setForm({ ...form, password: '', again: '', code: '' });
      setStep('signIn');
      return setNote(t('chirp.auth.resetDone'));
    }
    onDone(r as Session);
  }
  const enter = (e: React.KeyboardEvent) => e.key === 'Enter' && void submit();
  const handle = (
    <TextInput
      label={t('chirp.auth.handle')}
      leftSection="@"
      value={form.handle}
      maxLength={15}
      autoFocus
      autoComplete="off"
      onChange={set('handle')}
      onKeyDown={enter}
    />
  );
  const password = (key: 'password' | 'again', label: string) => (
    <PasswordInput
      label={label}
      value={form[key]}
      maxLength={72}
      onChange={set(key)}
      onKeyDown={enter}
    />
  );
  const back =
    step === 'welcome'
      ? undefined
      : step === 'code'
        ? () => go('reset')
        : step === 'reset'
          ? () => go('signIn')
          : onCancel && step === 'signIn'
            ? onCancel
            : () => go('welcome');
  const ready =
    form.handle.trim().length >= 3 &&
    (step === 'reset' || (form.password.length >= 8 && (step !== 'signUp' || form.name.trim()))) &&
    (step !== 'code' || form.code.length === 6);
  return (
    <PhoneAppPage
      background="var(--cp-bg)"
      inlinePadding={0}
      scrollable={false}
      className={css.root}
      header={
        back && (
          <Box px={u(18)}>
            <BackButton onClick={back} />
          </Box>
        )
      }
    >
      <div className={css.auth}>
        {step === 'welcome' ? (
          <>
            <img className={css.authLogo} src={appIcon('chirp')} alt="" />
            <Text className={css.authTitle} mt={u(60)}>
              {t('chirp.auth.welcome')}
            </Text>
            {tags.length > 0 && (
              <Box mt={u(26)}>
                <Text fw={700} className={css.muted} fz={u(13)} tt="uppercase">
                  {t('chirp.auth.trending')}
                </Text>
                {tags.map((tag) => (
                  <Text key={tag.tag} fw={700} fz={u(17)} mt={u(8)} className={css.blue}>
                    #{tag.tag}
                  </Text>
                ))}
              </Box>
            )}
            <Box flex={1} />
            <Stack gap={u(12)}>
              <Button radius="xl" size="lg" className={css.primary} onClick={() => go('signUp')}>
                {t('chirp.auth.create')}
              </Button>
              <Text ta="center" fz={u(14)} className={css.muted}>
                {t('chirp.auth.haveAccount')}{' '}
                <UnstyledButton className={css.link} fz="inherit" onClick={() => go('signIn')}>
                  {t('chirp.auth.signIn')}
                </UnstyledButton>
              </Text>
            </Stack>
          </>
        ) : (
          <>
            <Text className={css.authTitle}>{t('chirp.auth.' + step + 'Title')}</Text>
            <Text className={css.muted} fz={u(15)} mt={u(8)}>
              {t('chirp.auth.' + step + 'Sub')}
            </Text>
            <Stack gap={u(14)} mt={u(28)}>
              {step === 'signUp' && (
                <TextInput
                  label={t('chirp.auth.name')}
                  value={form.name}
                  maxLength={40}
                  onChange={set('name')}
                  onKeyDown={enter}
                />
              )}
              {handle}
              {step === 'code' && (
                <TextInput
                  label={t('chirp.auth.code')}
                  inputMode="numeric"
                  maxLength={6}
                  value={form.code}
                  onChange={(e) =>
                    setForm({ ...form, code: e.currentTarget.value.replace(/\D/g, '') })
                  }
                  onKeyDown={enter}
                />
              )}
              {step !== 'reset' &&
                password(
                  'password',
                  t(step === 'code' ? 'chirp.auth.newPassword' : 'chirp.auth.password')
                )}
              {(step === 'signUp' || step === 'code') &&
                password('again', t('chirp.auth.passwordAgain'))}
              {step === 'signIn' && (
                <UnstyledButton className={css.link} fz={u(14)} onClick={() => go('reset')}>
                  {t('chirp.auth.forgot')}
                </UnstyledButton>
              )}
              {note && (
                <Text fz={u(14)} className={css.blue}>
                  {note}
                </Text>
              )}
              {error && (
                <Text c="red" role="alert" fz={u(14)}>
                  {error}
                </Text>
              )}
            </Stack>
            <Box flex={1} />
            <Button
              radius="xl"
              size="lg"
              className={css.primary}
              disabled={!ready}
              loading={busy}
              onClick={() => void submit()}
            >
              {t('chirp.auth.' + step + 'Button')}
            </Button>
          </>
        )}
      </div>
    </PhoneAppPage>
  );
}
