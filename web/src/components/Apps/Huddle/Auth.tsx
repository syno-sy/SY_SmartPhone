import { useState } from 'react';
import { Button, PasswordInput, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { appIcon } from '../registry';
import { ACCENT, huddle, type Me } from './api';
import css from './Huddle.module.css';

/** Sign in, or create an account with a username, display name and password. */
export function Auth({ onDone }: { onDone: (me: Me) => void }) {
  const { t } = useLocales();
  const [signUp, setSignUp] = useState(false);
  const [form, setForm] = useState({ username: '', name: '', password: '', again: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = !!form.username && !!form.password && (!signUp || !!form.again);
  const set = (key: keyof typeof form, value: string) => {
    setForm({ ...form, [key]: value });
    setError('');
  };
  async function submit() {
    if (busy || !ready) return;
    if (signUp && form.password !== form.again) return setError(t('huddle.errors.mismatch'));
    setBusy(true);
    const r = await huddle<{ me: Me }>(signUp ? 'signUp' : 'signIn', {
      username: form.username,
      name: form.name.trim(),
      password: form.password,
    });
    setBusy(false);
    if (r.ok && r.me) onDone(r.me);
    else setError(t(r.error ?? 'huddle.errors.failed'));
  }
  return (
    <PhoneAppPage className={css.root} background="var(--hv-chat)" inlinePadding={u(28)}>
      <Stack gap={u(12)} className={css.auth}>
        <img className={css.logo} src={appIcon('huddle')} alt="" />
        <Text ta="center" fw={800} fz={u(26)} lh={1.15}>
          {t(signUp ? 'huddle.auth.signupTitle' : 'huddle.auth.loginTitle')}
        </Text>
        <Text ta="center" className={css.muted} mb={u(8)}>
          {t(signUp ? 'huddle.auth.signupText' : 'huddle.auth.loginText')}
        </Text>
        <TextInput
          label={t('huddle.auth.username')}
          autoComplete="off"
          maxLength={20}
          value={form.username}
          onChange={(e) => set('username', e.currentTarget.value.toLowerCase().replace(/\s/g, ''))}
        />
        {signUp && (
          <TextInput
            label={t('huddle.auth.displayName')}
            autoComplete="off"
            maxLength={30}
            placeholder={form.username}
            value={form.name}
            onChange={(e) => set('name', e.currentTarget.value)}
          />
        )}
        <PasswordInput
          label={t('huddle.auth.password')}
          maxLength={72}
          value={form.password}
          onChange={(e) => set('password', e.currentTarget.value)}
          onKeyDown={(e) => !signUp && e.key === 'Enter' && void submit()}
        />
        {signUp && (
          <PasswordInput
            label={t('huddle.auth.confirm')}
            maxLength={72}
            value={form.again}
            onChange={(e) => set('again', e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
          />
        )}
        {signUp && (
          <Text fz={u(12)} className={css.muted}>
            {t('huddle.auth.rules')}
          </Text>
        )}
        {error && (
          <Text c="red" ta="center" role="alert">
            {error}
          </Text>
        )}
        <Button
          mt={u(6)}
          size="lg"
          radius="xl"
          color={ACCENT}
          loading={busy}
          disabled={!ready}
          onClick={() => void submit()}
        >
          {t(signUp ? 'huddle.auth.signup' : 'huddle.auth.login')}
        </Button>
        <Text ta="center" fz={u(14)} className={css.muted}>
          {t(signUp ? 'huddle.auth.haveAccount' : 'huddle.auth.noAccount')}{' '}
          <UnstyledButton
            className={css.switchLink}
            fz="inherit"
            onClick={() => {
              setSignUp(!signUp);
              setError('');
              setForm({ ...form, password: '', again: '' });
            }}
          >
            {t(signUp ? 'huddle.auth.login' : 'huddle.auth.signup')}
          </UnstyledButton>
        </Text>
      </Stack>
    </PhoneAppPage>
  );
}
