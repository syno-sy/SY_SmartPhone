import { useEffect, useRef } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  Button,
  Divider,
  Group,
  Paper,
  ScrollArea,
  SimpleGrid,
  Slider,
  Stack,
  Text,
} from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { useVisibility } from '../../providers/VisibilityProvider';
import { useBattery } from '../../stores/battery';
import { requestLockScreen } from '../../stores/lockScreen';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../stores/phoneUiConfig';
import { useSignalLevel } from '../../stores/signal';
import { demoUsers } from '../../utils/demoUser';
import classes from './DevVisibilityPanel.module.css';

const Control = Button.withProps({
  size: 'xs',
  radius: 'md',
  variant: 'default',
  fw: 500,
  px: 6,
  h: 34,
});
function Section({ icon, title }: { icon: string; title: string }) {
  return (
    <Group gap={7}>
      <Icon icon={'solar:' + icon + '-linear'} width={16} />
      <Text size="sm" fw={600}>
        {title}
      </Text>
    </Group>
  );
}

export default function DevVisibilityPanel() {
  const { t } = useLocales();
  const sample = useRef(0);
  const sdropSample = useRef(0);
  const { visible, setVisible, phoneVisible, isPeekMode, triggerPeek, clearPeek } = useVisibility();
  const { setupFinished, homePassword, darkMode } = usePhoneUiConfigStore();

  function testFacePass(masked: boolean) {
    setVisible(true);
    updatePhoneUiConfig({ facePass: true, homePassword: homePassword || '1234' });
    requestLockScreen({ masked });
  }

  return (
    <Paper
      className={classes.panel}
      withBorder
      radius="lg"
      shadow="sm"
      pos="fixed"
      top={16}
      left={10}
      w="min(282px, calc(100vw - 32px))"
      style={{ zIndex: 999999 }}
    >
      <ScrollArea.Autosize mah="calc(100dvh - 34px)" type="never">
        <Stack gap={14} p={16}>
          <Group justify="space-between" gap={6} wrap="nowrap">
            <Group gap={8}>
              <Icon
                icon="solar:code-square-linear"
                width={21}
                color="var(--mantine-color-blue-5)"
              />
              <Text size="sm" fw={600}>
                {t('dev.simulator')}
              </Text>
            </Group>
            <Control
              px={9}
              color="blue"
              variant={visible ? 'light' : 'filled'}
              onClick={() => setVisible(!visible)}
            >
              {t(visible ? 'dev.hidePhone' : 'dev.showPhone')}
            </Control>
          </Group>
          <SimpleGrid cols={2} spacing={8} verticalSpacing={6}>
            {(
              [
                ['visible', visible],
                ['phoneVisible', phoneVisible],
                ['peekMode', isPeekMode],
                ['setup', !setupFinished],
              ] as const
            ).map(([key, active]) => (
              <Group key={key} gap={7}>
                <Box
                  aria-hidden
                  w={7}
                  h={7}
                  bg={active ? 'teal.5' : 'var(--mantine-color-dimmed)'}
                  style={{ borderRadius: '50%' }}
                />
                <Text size="xs" c={active ? undefined : 'dimmed'}>
                  {t('dev.' + key)} · {t(active ? 'dev.on' : 'dev.off')}
                </Text>
              </Group>
            ))}
          </SimpleGrid>
          <Divider />
          <Stack gap={8}>
            <Group justify="space-between">
              <Section icon="smartphone" title={t('dev.device')} />
              <Control
                aria-label={t('settings.theme')}
                aria-pressed={darkMode}
                px={10}
                leftSection={
                  <Icon icon={darkMode ? 'solar:moon-linear' : 'solar:sun-linear'} width={16} />
                }
                onClick={() => updatePhoneUiConfig({ darkMode: !darkMode, appearanceAuto: false })}
              >
                {t('settings.theme')} · {t(darkMode ? 'settings.dark' : 'settings.light')}
              </Control>
            </Group>
            <SimpleGrid cols={2} spacing={8}>
              <Control onClick={() => triggerPeek(5000)}>{t('dev.peek')}</Control>
              <Control onClick={clearPeek}>{t('dev.clearPeek')}</Control>
              <Control
                onClick={() => {
                  setVisible(true);
                  requestLockScreen();
                }}
              >
                {t('dev.lock')}
              </Control>
              <Control
                onClick={() =>
                  SAMPLE_NOTIFICATIONS.forEach((make) => nui('phoneNotification', make(t)))
                }
              >
                {t('dev.burst')}
              </Control>
              <Control
                onClick={() => {
                  setVisible(true);
                  updatePhoneUiConfig({ setupFinished: false });
                }}
              >
                {t('dev.startSetup')}
              </Control>
              <Control
                disabled={setupFinished}
                onClick={() => updatePhoneUiConfig({ setupFinished: true })}
              >
                {t('dev.exitSetup')}
              </Control>
            </SimpleGrid>
            <Control
              leftSection={<Icon icon="solar:lock-keyhole-linear" width={15} />}
              onClick={() => {
                updatePhoneUiConfig({ homePassword: homePassword ? '' : '1234' });
                if (!homePassword) requestLockScreen();
              }}
            >
              {t(homePassword ? 'dev.clearPin' : 'dev.setPin')}
            </Control>
            <Section icon="lock-keyhole" title={t('dev.facePass')} />
            <SimpleGrid cols={2} spacing={8}>
              <Control disabled={!setupFinished} onClick={() => testFacePass(false)}>
                {t('dev.noMask')}
              </Control>
              <Control disabled={!setupFinished} onClick={() => testFacePass(true)}>
                {t('dev.withMask')}
              </Control>
            </SimpleGrid>
          </Stack>
          <Divider />
          <BatteryControls show={() => setVisible(true)} />
          <Divider />
          <Stack gap={8}>
            <Section icon="bell" title={t('dev.alerts')} />
            <SimpleGrid cols={2} spacing={8}>
              <Control
                onClick={() =>
                  nui(
                    'phoneNotification',
                    SAMPLE_NOTIFICATIONS[sample.current++ % SAMPLE_NOTIFICATIONS.length](t)
                  )
                }
              >
                {t('dev.testNotification')}
              </Control>
              <Control
                onClick={() =>
                  nui('sdropOffer', SAMPLE_SDROP[sdropSample.current++ % SAMPLE_SDROP.length])
                }
              >
                {t('dev.testSDrop')}
              </Control>
            </SimpleGrid>
          </Stack>
          <Divider />
          <DevCallButtons
            onShowPhone={() => setVisible(true)}
            onHidePhone={() => setVisible(false)}
          />
        </Stack>
      </ScrollArea.Autosize>
    </Paper>
  );
}
function BatteryControls({ show }: { show: () => void }) {
  const { t } = useLocales();
  const { level, charging } = useBattery();
  const signal = useSignalLevel();
  const apply = (percent: number, plugged = false) => {
    show();
    nui('batteryCharging', Number(plugged));
    nui('batteryUpdate', percent);
  };
  useEffect(() => {
    if (!charging) return;
    if (level >= 100) {
      nui('batteryCharging', 0);
      return;
    }
    const timer = window.setTimeout(() => nui('batteryUpdate', Math.min(100, level + 2)), 1000);
    return () => window.clearTimeout(timer);
  }, [level, charging]);
  return (
    <Stack gap={9}>
      <Group justify="space-between">
        <Section icon="battery-charge" title={t('settings.battery')} />
        <Text size="xs" fw={600} aria-live="polite">
          {charging ? t('widgets.charging') + ' · ' : ''}
          {level}%
        </Text>
      </Group>
      <Slider
        aria-label={t('settings.battery')}
        thumbLabel={t('settings.battery')}
        radius="md"
        mx={6}
        size="sm"
        color={charging ? 'teal' : level <= 20 ? 'red' : 'blue'}
        value={level}
        onChange={(value) => apply(value)}
        label={(value) => value + '%'}
      />
      <SimpleGrid cols={2} spacing={8}>
        {(
          [
            [100, 'full'],
            [20, 'low'],
            [15, 'below'],
            [5, 'critical'],
            [0, 'dead'],
          ] as const
        ).map(([value, label]) => (
          <Control
            key={value}
            variant={!charging && level === value ? 'light' : 'default'}
            aria-pressed={!charging && level === value}
            onClick={() => apply(value)}
          >
            {t('dev.' + label)} · {value}%
          </Control>
        ))}
        <Control
          variant={charging ? 'light' : 'default'}
          aria-pressed={charging}
          onClick={() => apply(!charging && level === 100 ? 15 : level, !charging)}
        >
          {t(charging ? 'dev.unplug' : 'dev.charge')}
        </Control>
      </SimpleGrid>
      <Divider my={4} />
      <Section icon="signal" title={t('dev.signal')} />
      <SimpleGrid cols={3} spacing={8}>
        {(
          [
            [0, 'offline'],
            [1, 'weak'],
            [4, 'full'],
          ] as const
        ).map(([value, label]) => (
          <Control
            key={value}
            aria-pressed={signal === value}
            variant={signal === value ? 'light' : 'default'}
            onClick={() => nui('signalUpdate', value)}
          >
            {t('dev.' + label)}
          </Control>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
const SAMPLE_NOTIFICATIONS = [
  (t: (key: string) => string) => ({
    title: CALLER_NAME,
    message: t('dev.sampleMessage'),
    appId: 'message',
  }),
  (t: (key: string) => string) => ({
    title: t('apps.banking'),
    message: t('dev.sampleBank'),
    appId: 'banking',
  }),
  (t: (key: string) => string) => ({
    title: t('apps.valet'),
    message: t('dev.sampleValet'),
    appId: 'valet',
  }),
];
const CALLER_NAME = demoUsers.riya.name;

const SAMPLE_SDROP = [
  {
    kind: 'photo',
    name: CALLER_NAME,
    items: [1, 2, 3].map((n) => ({
      url: `https://picsum.photos/seed/sdrop${n}/160`,
      type: 'image',
    })),
  },
  { kind: 'contact', name: CALLER_NAME, items: [{}] },
];

const nui = (action: string, data: unknown) => window.postMessage({ action, data }, '*');

const CALLER = { name: CALLER_NAME, number: demoUsers.riya.number };
const GROUP = [
  { id: 2, number: demoUsers.riya.number, name: demoUsers.riya.name, live: true, muted: false },
  { id: 3, number: demoUsers.taylor.number, name: demoUsers.taylor.name, live: true, muted: true },
  { id: 4, number: demoUsers.jordan.number, live: false, muted: false },
];

function DevCallButtons({
  onShowPhone,
  onHidePhone,
}: {
  onShowPhone: () => void;
  onHidePhone: () => void;
}) {
  const { t } = useLocales();
  const timer = useRef<number | null>(null);

  const stopClock = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };

  // Lua ticks UpdateCallTime once a second while a call is answered.
  const startClock = () => {
    stopClock();
    let time = 0;
    timer.current = window.setInterval(
      () => nui('UpdateCallTime', { Time: ++time, Name: CALLER.name }),
      1000
    );
  };

  useEffect(() => stopClock, []);

  const ring = (onIsland: boolean) => {
    stopClock();
    if (onIsland) onHidePhone();
    else onShowPhone();
    nui('SetupHomeCall', { InCall: true, CallType: 'incoming', TargetData: CALLER });
    if (onIsland)
      nui('IncomingCallAlert', { CallData: CALLER, Canceled: false, AnonymousCall: false });
  };

  const answered = (members: unknown[]) => {
    onShowPhone();
    nui('SetupHomeCall', {
      InCall: true,
      CallType: 'ongoing',
      AnsweredCall: true,
      TargetData: CALLER,
    });
    nui('phone:callMembers', members);
    startClock();
  };

  const end = () => {
    stopClock();
    nui('IncomingCallAlert', { Canceled: true });
    nui('CancelOngoingCall', {});
    nui('SetupHomeCall', { InCall: false });
  };

  return (
    <Stack gap={8}>
      <Section icon="phone" title={t('dev.calls')} />
      <SimpleGrid cols={2} spacing={8}>
        <Control onClick={() => ring(false)}>{t('dev.incoming')}</Control>
        <Control onClick={() => ring(true)}>{t('dev.island')}</Control>
        <Control
          onClick={() => {
            stopClock();
            onShowPhone();
            nui('SetupHomeCall', { InCall: true, CallType: 'outgoing', TargetData: CALLER });
          }}
        >
          {t('dev.outgoing')}
        </Control>
        <Control onClick={() => answered([{ ...GROUP[0] }])}>{t('dev.inCall')}</Control>
        <Control onClick={() => answered(GROUP)}>{t('dev.group')}</Control>
        <Control
          onClick={() => {
            end();
            onShowPhone();
            nui('phone:voicemailOffer', { ...CALLER, anonymous: false });
          }}
        >
          {t('dev.voicemail')}
        </Control>
      </SimpleGrid>
      <Control
        variant="light"
        color="red"
        leftSection={<Icon icon="solar:end-call-linear" width={16} />}
        onClick={end}
      >
        {t('dev.end')}
      </Control>
    </Stack>
  );
}
