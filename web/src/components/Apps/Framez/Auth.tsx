import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  Button,
  Center,
  Group,
  Loader,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { isEnvBrowser } from '../../../utils/misc';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { framez, samplePeople, selectPreview, type Identity, type Reply } from './api';
import classes from './Framez.module.css';

type Session = { authenticated: boolean; legacy: Identity };
type Credentials = { username: string; displayName: string; password: string };
const demoPassword = 'FramezDemo1';
let previewDigest = '';
let previewActive = false;

export async function auth(action: 'login' | 'signup' | 'logout' | 'check', fields?: Credentials) {
  let mock: Reply<Session> = { ok: true, authenticated: previewActive };
  if (isEnvBrowser()) {
    if (action === 'logout') mock.authenticated = false;
    if (fields) {
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fields.password))
        )
      ).join('.');
      const account = samplePeople.find((p) => p.username === fields.username);
      const demo = account && account.id <= 3 && fields.password === demoPassword;
      if (action === 'signup' && previewDigest) mock = { ok: false, error: 'framez.registered' };
      else if (action === 'login' && !demo && (digest !== previewDigest || account?.id !== 6))
        mock = { ok: false, error: 'framez.invalidLogin' };
      else if (action === 'signup' && account) mock = { ok: false, error: 'framez.errors.taken' };
      else mock.authenticated = true;
      const response = await framez<Session>('session', { action }, mock);
      if (response.authenticated) {
        previewActive = true;
        if (action === 'signup') {
          previewDigest = digest;
          samplePeople.push({
            id: 6,
            username: fields.username,
            displayName: fields.displayName,
            avatar: './img/backgrounds/sy_orchid.webp',
          });
        }
        selectPreview(account?.id ?? 6);
      }
      return response;
    }
  }
  const result = await framez<Session>('session', { action, ...fields }, mock);
  if (isEnvBrowser() && result.ok) previewActive = !!result.authenticated;
  return result;
}

export default function Auth({ enter }: { enter: () => void }) {
  const { t } = useLocales();
  const [mode, setMode] = useState('login');
  const signup = mode === 'signup';
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [legacy, setLegacy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mismatch = signup && !!confirm && password !== confirm;
  useEffect(() => {
    let mounted = true;
    void auth('check').then((r) => {
      if (!mounted) return;
      if (r.authenticated) return enter();
      if (r.legacy) {
        setMode('signup');
        setLegacy(true);
        setName(r.legacy.displayName || '');
        setUsername(r.legacy.username);
      }
      if (!r.ok) setError('framez.errors.failed');
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [enter]);
  async function submit() {
    if (busy || mismatch) return;
    const handle = username.trim().toLowerCase();
    if (!/^[a-z0-9_.]{3,20}$/.test(handle)) return setError('framez.errors.username');
    if (signup && !name.trim()) return setError('framez.nameRequired');
    if (Array.from(password).length < 8 || new TextEncoder().encode(password).length > 72)
      return setError('framez.passwordRule');
    setBusy(true);
    const result = await auth(signup ? 'signup' : 'login', {
      username: handle,
      displayName: name.trim(),
      password,
    }).catch(() => ({ ok: false, error: 'framez.errors.failed', authenticated: false }));
    setBusy(false);
    if (result.authenticated) return enter();
    setError(result.error ?? 'framez.errors.failed');
  }
  if (loading)
    return (
      <Center h={u(610)}>
        <Loader color="var(--fz-ink)" size="sm" />
      </Center>
    );
  const visibilityToggleButtonProps = { 'aria-label': t('framez.showPassword') };
  return (
    <Stack px={u(28)} pt={u(signup ? 36 : 76)} pb={u(44)} gap={u(18)} className={classes.auth}>
      <Stack align="center" gap={u(14)} mb={u(16)}>
        <Box className={classes.mark} data-signup={signup}>
          <Center>
            <Icon icon="solar:camera-bold" fontSize={u(48)} />
          </Center>
        </Box>
        <Title className={classes.logo} fz={u(42)} lh={1.1}>
          {t('apps.framez')}
        </Title>
      </Stack>
      <OffsetSegmentedControl
        className={classes.segments}
        value={mode}
        disabled={busy}
        onChange={(v) => {
          setMode(v);
          setError('');
          setPassword('');
          setConfirm('');
        }}
        data={['login', 'signup'].map((value) => ({ value, label: t('framez.' + value) }))}
      />
      <Stack
        component="form"
        gap={u(10)}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {legacy && signup && (
          <Text ta="center" fz={u(14)} c="dimmed">
            {t('framez.legacy')}
          </Text>
        )}
        {signup && (
          <TextInput
            required
            autoComplete="name"
            maxLength={40}
            aria-label={t('framez.display')}
            placeholder={t('framez.display')}
            leftSection={<Icon icon="solar:user-linear" />}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />
        )}
        <TextInput
          required
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          aria-label={t('framez.username')}
          placeholder={t('framez.username')}
          leftSection={<Icon icon="lucide:at-sign" />}
          value={username}
          onChange={(e) => setUsername(e.currentTarget.value)}
        />
        <PasswordInput
          required
          autoComplete={signup ? 'new-password' : 'current-password'}
          visibilityToggleButtonProps={visibilityToggleButtonProps}
          aria-label={t('framez.password')}
          placeholder={t('framez.password')}
          leftSection={<Icon icon="solar:lock-linear" />}
          value={password}
          onChange={(e) => setPassword(e.currentTarget.value)}
        />
        {signup && (
          <PasswordInput
            required
            autoComplete="new-password"
            visibilityToggleButtonProps={visibilityToggleButtonProps}
            aria-label={t('framez.confirmPassword')}
            placeholder={t('framez.confirmPassword')}
            leftSection={<Icon icon="solar:lock-linear" />}
            value={confirm}
            onChange={(e) => setConfirm(e.currentTarget.value)}
            error={mismatch ? t('framez.mismatch') : undefined}
          />
        )}
        {error && (
          <Text role="alert" fz={u(14)} c="red">
            {t(error)}
          </Text>
        )}
        <Button
          type="submit"
          radius="xl"
          mt={u(8)}
          h={u(54)}
          bg="var(--fz-ink)"
          c="var(--fz-bg)"
          fz={u(16)}
          loading={busy}
          disabled={mismatch}
        >
          {t('framez.' + mode)}
        </Button>
      </Stack>
      {isEnvBrowser() && !signup && (
        <Stack gap={u(8)}>
          <Text c="dimmed" ta="center" fz={u(13)}>
            {t('framez.demo')}
          </Text>
          <Group justify="center" gap={u(6)}>
            {samplePeople.slice(0, 3).map((p) => (
              <Button
                key={p.id}
                variant="light"
                color="gray"
                radius="xl"
                size="xs"
                disabled={busy}
                onClick={() => {
                  setUsername(p.username);
                  setPassword(demoPassword);
                  setError('');
                }}
              >
                @{p.username}
              </Button>
            ))}
          </Group>
        </Stack>
      )}
    </Stack>
  );
}
