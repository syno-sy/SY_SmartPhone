import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, Group, NumberInput, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { ContactPicker } from '../../ContactPicker/ContactPicker';
import { PhoneNumber } from '../../PhoneNumber';
import { formatMoney } from '../Message/attachments';
import MessageAvatar from '../Message/MessageAvatar';
import type { PhoneContact } from '../Phone/phone.types';
import { FILL, RED } from './parts';
import classes from './Banking.module.css';

const PRESETS = [100, 500, 1000];
/** MAX_MONEY_AMOUNT in server/apps/message.lua. */
const LIMIT = 1_000_000;
const CHIP = { color: FILL, radius: 'xl', h: u(38), px: u(15), fz: u(14) };

/** The Send Money sheet: who, then how much. */
export default function SendMoney({ balance, onSent }: { balance: number; onSent: () => void }) {
  const { t } = useLocales();
  const [to, setTo] = useState<PhoneContact | null>(null);
  const [amount, setAmount] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!to) {
    return (
      <ContactPicker
        allowNumber
        className={classes.picker}
        send={async (contact) => {
          setTo(contact);
          return true;
        }}
      />
    );
  }

  const over = amount > balance;

  const send = async () => {
    setSending(true);
    setError(null);
    const result = await fetchNui<{ ok: boolean; error?: string }>(
      'bank:transfer',
      { target: to.number, amount },
      { ok: true }
    ).catch(() => ({ ok: false, error: undefined }));
    if (!result.ok) {
      setSending(false);
      setError(t(result.error ?? 'bank.unavailable'));
      return;
    }
    notifyAction(
      'banking',
      t('apps.banking'),
      t('bank.sent', { amount: formatMoney(amount), name: to.name })
    );
    onSent();
  };

  return (
    <Stack align="center" gap={0} pb={u(24)}>
      <UnstyledButton
        w="100%"
        p={u(8)}
        bg={FILL}
        bdrs={u(20)}
        disabled={sending}
        onClick={() => setTo(null)}
      >
        <Group wrap="nowrap" gap={u(12)} pr={u(6)}>
          <MessageAvatar name={to.name} size={42} />
          <Box flex={1} miw={0}>
            <Text fz={u(15)} fw={500} truncate>
              <PhoneNumber value={to.name} />
            </Text>
            <Text fz={u(12.5)} c="dimmed">
              <PhoneNumber value={to.number} />
            </Text>
          </Box>
          <Icon icon="solar:alt-arrow-right-linear" aria-hidden />
        </Group>
      </UnstyledButton>

      <NumberInput
        variant="unstyled"
        mt={u(36)}
        w="100%"
        inputMode="numeric"
        prefix={phoneSettings.currency}
        placeholder={phoneSettings.currency + '0'}
        aria-label={t('bank.amount')}
        thousandSeparator=","
        allowDecimal={false}
        allowNegative={false}
        hideControls
        max={LIMIT}
        clampBehavior="strict"
        value={amount || ''}
        onChange={(value) => setAmount(Number(value))}
        styles={{
          input: {
            height: u(78),
            fontSize: u(64),
            fontWeight: 300,
            textAlign: 'center',
            color: over ? RED : undefined,
            caretColor: RED,
          },
        }}
      />
      <Text fz={u(13.5)} c="dimmed" role="status">
        {error ?? (over ? t('bank.over') : t('bank.amount'))}
      </Text>

      <Group wrap="nowrap" gap={u(8)} mt={u(20)} mb={u(16)}>
        {PRESETS.map((preset) => (
          <Button
            key={preset}
            {...CHIP}
            onClick={() => setAmount(Math.min(amount + preset, LIMIT))}
          >
            +{formatMoney(preset)}
          </Button>
        ))}
        <Button {...CHIP} onClick={() => setAmount(Math.min(balance, LIMIT))}>
          {t('bank.max')}
        </Button>
      </Group>

      <Button
        fullWidth
        h={u(56)}
        radius={u(28)}
        fz={u(17)}
        color={RED}
        leftSection={<Icon icon="solar:plain-bold" aria-hidden />}
        disabled={sending || over || amount < 1}
        onClick={() => void send()}
      >
        {amount > 0 ? t('bank.sendAmount', { amount: formatMoney(amount) }) : t('bank.send')}
      </Button>
    </Stack>
  );
}
