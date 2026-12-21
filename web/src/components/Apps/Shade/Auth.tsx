import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, Stack, Text, TextInput } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { ACCENT, shade } from './api';
import css from './Shade.module.css';

/** Picks the phone's anonymous @handle. */
export function Auth({ onDone }: { onDone: (handle: string) => void }) {
  const { t } = useLocales();
  const [handle, setHandle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (busy || !handle.trim()) return;
    setBusy(true);
    const r = await shade<{ handle: string }>('register', { handle: handle.trim() });
    setBusy(false);
    if (r.ok && r.handle) onDone(r.handle);
    else setError(t(r.error ?? 'shade.errors.failed'));
  }
  return (
    <PhoneAppPage className={css.root} background="var(--sh-bg)" inlinePadding={u(28)}>
      <Stack gap={u(14)} mt={u(150)}>
        <span className={css.mark} style={{ width: u(72), height: u(72), fontSize: u(38) }}>
          <Icon icon="solar:incognito-bold" aria-hidden />
        </span>
        <Text fw={800} fz={u(32)} lh={1.1}>
          {t('shade.auth.title')}
        </Text>
        <Text className={css.muted}>{t('shade.auth.subtitle')}</Text>
        <TextInput
          mt={u(12)}
          size="lg"
          radius="xl"
          value={handle}
          maxLength={21}
          placeholder={t('shade.auth.placeholder')}
          leftSection="@"
          aria-label={t('shade.auth.placeholder')}
          error={error || undefined}
          onChange={(e) => {
            setHandle(e.currentTarget.value.replace(/^@/, ''));
            setError('');
          }}
          onKeyDown={(e) => e.key === 'Enter' && void submit()}
        />
        <Text fz={u(13)} className={css.muted}>
          {t('shade.auth.rules')}
        </Text>
        <Button
          size="lg"
          radius="xl"
          color={ACCENT}
          loading={busy}
          disabled={!handle.trim()}
          onClick={() => void submit()}
        >
          {t('shade.auth.continue')}
        </Button>
      </Stack>
    </PhoneAppPage>
  );
}
