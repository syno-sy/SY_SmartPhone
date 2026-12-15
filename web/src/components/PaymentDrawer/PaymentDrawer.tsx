import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, Group, Image, Paper, Stack, Text } from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../publicConfig';
import { phoneLength as u } from '../../theme/theme';
import { appIcon } from '../Apps/registry';
import { PhoneDrawer } from '../PhoneDrawer/PhoneDrawer';
import { readBalance } from '../Widgets/WidgetData';
import classes from './PaymentDrawer.module.css';

type PaymentDrawerProps = {
  opened: boolean;
  onClose: () => void;
  accountName: string;
  source?: { label: string; balance: number };
  items: readonly { label: string; amount: number }[];
  disabled?: boolean;
  onConfirm: () => Promise<string | void>;
};
export function PaymentDrawer({
  opened,
  onClose,
  accountName,
  source,
  items,
  disabled,
  onConfirm,
}: PaymentDrawerProps) {
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  const unavailable = disabled || !Number.isFinite(total) || total <= 0;
  const { t } = useLocales();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [balance, setBalance] = useState<number | null>(null);
  useEffect(() => {
    if (!opened) return;
    setError('');
    if (source) {
      setBalance(source.balance);
      return;
    }
    let active = true;
    setBalance(null);
    readBalance()
      .then((value) => {
        if (active) setBalance(value);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [opened, source?.balance]);
  async function pay() {
    if (loading || unavailable) return;
    setLoading(true);
    setError('');
    try {
      const message = await onConfirm();
      if (message) setError(message);
      else onClose();
    } catch {
      setError(t('payment.requestFailed'));
    } finally {
      setLoading(false);
    }
  }
  return (
    <PhoneDrawer
      opened={opened}
      onClose={() => {
        if (!loading) {
          setError('');
          onClose();
        }
      }}
      title={t('payment.pay')}
      icon={<Icon icon="solar:wallet-bold" />}
      classNames={{ content: classes.paySheet, header: classes.payHeader, body: classes.payBody }}
      styles={{ badge: { width: u(40), height: u(40), fontSize: u(21) } }}
    >
      <Stack gap={u(13)}>
        <Stack align="center" gap={0} mb={u(6)}>
          <Text tt="uppercase" fz={u(12)} fw={600} opacity={0.48}>
            {t('payment.total')}
          </Text>
          <Group gap={u(3)} align="center" fw={600}>
            <Text inherit opacity={0.5} fz={u(26)}>
              $
            </Text>
            <Text inherit fz={u(42)} lh={1.2}>
              {total.toFixed(2).replace('.', ',')}
            </Text>
          </Group>
        </Stack>
        <Paper className={classes.account} radius="card">
          <Group gap={u(12)} wrap="nowrap">
            <Image src={appIcon('banking')} alt="" w={u(50)} h={u(50)} />
            <Stack flex={1} miw={0} gap={0}>
              <Text fz={u(12)} opacity={0.6}>
                {source?.label ?? t('payment.fromBankAccount')}
              </Text>
              <Text fw={600} fz={u(15)} truncate>
                {accountName}
              </Text>
            </Stack>
            <Stack ta="right" gap={0}>
              <Text fz={u(11)} opacity={0.6}>
                {t('payment.balance')}
              </Text>
              <Text fw={600} fz={u(14)}>
                {balance === null ? '—' : phoneSettings.currency + balance.toLocaleString('de-DE')}
              </Text>
            </Stack>
          </Group>
        </Paper>
        <Paper className={classes.fees} radius="card">
          {items.map(({ label, amount }) => (
            <Group key={label} justify="space-between" h={u(43)}>
              <Text fz={u(14)} opacity={0.65}>
                {label}
              </Text>
              <Text fz={u(14)} fw={600}>
                {phoneSettings.currency}
                {amount.toFixed(2).replace('.', ',')}
              </Text>
            </Group>
          ))}
        </Paper>
        {error && (
          <Text c="red" role="alert">
            {error}
          </Text>
        )}
        <Button
          radius="xl"
          variant="gradient"
          gradient={{ from: '#3894ff', to: '#0965dc', deg: 180 }}
          h={u(58)}
          mt={u(3)}
          fz={u(16)}
          leftSection={<Icon icon="solar:shield-check-bold" fontSize="1.25em" />}
          loading={loading}
          disabled={unavailable}
          onClick={pay}
        >
          {t('payment.confirmAndPay')}
        </Button>
      </Stack>
    </PhoneDrawer>
  );
}
