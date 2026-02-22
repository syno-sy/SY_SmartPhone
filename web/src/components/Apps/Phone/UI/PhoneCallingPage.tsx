import { useMemo } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Group, Stack, Text } from '@mantine/core';
import { useLocales } from '../../../../providers/LocaleProvider';
import type { LiveCallState } from '../phone.types';
import classes from './PhonePageUI.module.css';

type Props = {
  call: LiveCallState;
  onAnswer: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onCancel: () => void;
};

function formatCallDuration(seconds: number) {
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(safeSeconds / 60)
    .toString()
    .padStart(2, '0');
  const remainder = (safeSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

export default function PhoneCallingPage({ call, onAnswer, onDecline, onEnd, onCancel }: Props) {
  const { t } = useLocales();

  const statusText = useMemo(() => {
    if (call.mode === 'incoming') return t('phone.incomingCall');
    if (call.mode === 'outgoing') return t('phone.calling');
    if (call.mode === 'ongoing') return formatCallDuration(call.time);
    return '';
  }, [call.mode, call.time, t]);

  const title = call.anonymous ? t('phone.anonymous') : call.name;
  const subtitle = call.number;

  return (
    <Box className={classes.phoneCallingPage}>
      <Stack className={classes.callingTop} gap={6} align="center" mt={50}>
        <Text className={classes.callingStatus}>{statusText}</Text>
        <Text className={classes.callingName}>{title}</Text>
        <Text className={classes.callingNumber}>{subtitle}</Text>
      </Stack>

      {/* Optional: quick actions row (mute, keypad, speaker, add, etc.) */}
      {/* <Group className={classes.callingActions} justify="center" gap={18}>
        <Box className={classes.actionPill}>
          <Text className={classes.actionPillLabel}>mute</Text>
        </Box>
        <Box className={classes.actionPill}>
          <Text className={classes.actionPillLabel}>keypad</Text>
        </Box>
        <Box className={classes.actionPill}>
          <Text className={classes.actionPillLabel}>speaker</Text>
        </Box>
      </Group> */}

      <Box className={classes.callingBottom}>
        {call.mode === 'incoming' ? (
          <Group justify="space-between" className={classes.bottomButtons}>
            <Stack align="center" gap={6}>
              <ActionIcon
                radius={999}
                size={70}
                color="red"
                className={classes.btnDecline}
                onClick={onDecline}
                aria-label={t('phone.decline')}
              >
                <Icon icon="solar:end-call-bold" width="35" height="35" />
              </ActionIcon>
              <Text className={classes.bottomLabel}>{t('phone.decline')}</Text>
            </Stack>
            <Stack align="center" gap={6}>
              <ActionIcon
                radius={999}
                size={70}
                color="green"
                className={classes.btnAnswer}
                onClick={onAnswer}
                aria-label={t('phone.answer')}
              >
                <Icon icon="solar:phone-bold" width="35" height="35" />
              </ActionIcon>
              <Text className={classes.bottomLabel}>{t('phone.answer')}</Text>
            </Stack>
          </Group>
        ) : call.mode === 'outgoing' ? (
          <Stack align="center" gap={8}>
            <ActionIcon
              radius={999}
              size={78}
              color="red"
              className={classes.btnEnd}
              onClick={onCancel}
              aria-label={t('phone.cancel')}
            >
              <Icon icon="solar:end-call-bold" width="35" height="35" />
            </ActionIcon>
            <Text className={classes.bottomLabel}>{t('phone.cancel')}</Text>
          </Stack>
        ) : call.mode === 'ongoing' ? (
          <Stack align="center" gap={8}>
            <ActionIcon
              color="red"
              radius={999}
              size={78}
              className={classes.btnEnd}
              onClick={onEnd}
              aria-label={t('phone.end')}
            >
              <Icon icon="solar:end-call-bold" width="35" height="35" />
            </ActionIcon>
            <Text className={classes.bottomLabel}>{t('phone.end')}</Text>
          </Stack>
        ) : null}
      </Box>
    </Box>
  );
}
