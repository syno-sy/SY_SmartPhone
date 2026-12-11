import { useEffect, useRef } from 'react';
import { Button, Paper, SimpleGrid, Stack } from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { useVisibility } from '../../providers/VisibilityProvider';
import { requestLockScreen } from '../../stores/lockScreen';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../stores/phoneUiConfig';
import { PillSwitch } from '../Switch/PillSwitch';

interface DevVisibilityPanelProps {
  style?: React.CSSProperties;
}

export default function DevVisibilityPanel({ style }: DevVisibilityPanelProps) {
  const { t } = useLocales();
  const sample = useRef(0);
  const sdropSample = useRef(0);
  const { visible, setVisible, phoneVisible, isPeekMode, triggerPeek, clearPeek } = useVisibility();
  const { setupFinished, homePassword } = usePhoneUiConfigStore();

  return (
    <Paper
      withBorder
      p="sm"
      shadow="lg"
      style={{
        position: 'fixed',
        top: 10,
        left: 10,
        zIndex: 999999,
        width: 220,
        ...style,
      }}
    >
      <Stack gap="xs">
        <Stack gap={4}>
          <small style={{ color: 'var(--mantine-color-dimmed)', fontWeight: 600 }}>
            Visibility
          </small>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            <StatusBadge label="visible" active={visible} />
            <StatusBadge label="phoneVisible" active={phoneVisible} />
            <StatusBadge label="isPeekMode" active={isPeekMode} />
            <StatusBadge label="inSetup" active={!setupFinished} />
          </div>
        </Stack>
        <Stack gap={4}>
          <PillSwitch
            aria-label={t('dev.showPhone')}
            checked={visible}
            onChange={(e) => setVisible(e.currentTarget.checked)}
          />
          <Button size="xs" variant={visible ? 'filled' : 'light'} onClick={() => setVisible(true)}>
            {t('dev.showPhone')}
          </Button>
          <Button
            size="xs"
            variant={!visible ? 'filled' : 'light'}
            onClick={() => setVisible(false)}
          >
            {t('dev.hidePhone')}
          </Button>
          <Button size="xs" variant="light" color="teal" onClick={() => triggerPeek(5000)}>
            Peek (5s)
          </Button>
          <Button size="xs" variant="light" color="red" onClick={clearPeek}>
            Clear peek
          </Button>
          <Button
            size="xs"
            variant={!setupFinished ? 'filled' : 'light'}
            color="violet"
            onClick={() => {
              setVisible(true);
              updatePhoneUiConfig({ setupFinished: false });
            }}
          >
            {t('dev.startSetup')}
          </Button>
          <Button
            size="xs"
            variant="light"
            color="violet"
            disabled={setupFinished}
            onClick={() => updatePhoneUiConfig({ setupFinished: true })}
          >
            {t('dev.exitSetup')}
          </Button>
          <Button
            size="xs"
            variant={homePassword ? 'filled' : 'light'}
            color="orange"
            onClick={() => {
              // Test PIN only; setting it also locks the phone so the keypad shows at once.
              updatePhoneUiConfig({ homePassword: homePassword ? '' : '1234' });
              if (!homePassword) requestLockScreen();
            }}
          >
            {t(homePassword ? 'dev.clearPin' : 'dev.setPin')}
          </Button>
          <Button
            size="xs"
            variant="light"
            onClick={() =>
              // Rotates through apps so the lock-screen list fills with different cards.
              nui('phoneNotification', SAMPLE_NOTIFICATIONS[sample.current++ % 3](t))
            }
          >
            {t('dev.testNotification')}
          </Button>
          <Button
            size="xs"
            variant="light"
            onClick={() =>
              // Alternates a 3-photo offer and a contact offer.
              nui('sdropOffer', SAMPLE_SDROP[sdropSample.current++ % 2])
            }
          >
            {t('dev.testSDrop')}
          </Button>
        </Stack>
        <DevCallButtons
          onShowPhone={() => setVisible(true)}
          onHidePhone={() => setVisible(false)}
        />
      </Stack>
    </Paper>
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
const CALLER_NAME = 'Riya Patel';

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

const CALLER = { name: CALLER_NAME, number: '5550001' };
const GROUP = [
  { id: 2, number: '5550001', name: 'Riya Patel', live: true, muted: false },
  { id: 3, number: '5550133', name: 'Taylor Reed', live: true, muted: true },
  { id: 4, number: '5550999', live: false, muted: false },
];

function DevCallButtons({
  onShowPhone,
  onHidePhone,
}: {
  onShowPhone: () => void;
  onHidePhone: () => void;
}) {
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
    <Stack gap={4}>
      <small style={{ color: 'var(--mantine-color-dimmed)', fontWeight: 600 }}>Calls</small>
      <SimpleGrid cols={2} spacing={4} verticalSpacing={4}>
        <Button size="xs" variant="light" color="green" onClick={() => ring(false)}>
          Incoming
        </Button>
        <Button size="xs" variant="light" color="green" onClick={() => ring(true)}>
          Island ring
        </Button>
        <Button
          size="xs"
          variant="light"
          onClick={() => {
            stopClock();
            onShowPhone();
            nui('SetupHomeCall', { InCall: true, CallType: 'outgoing', TargetData: CALLER });
          }}
        >
          Outgoing
        </Button>
        <Button size="xs" variant="light" onClick={() => answered([{ ...GROUP[0] }])}>
          In call
        </Button>
        <Button size="xs" variant="light" onClick={() => answered(GROUP)}>
          Group call
        </Button>
        <Button
          size="xs"
          variant="light"
          color="orange"
          onClick={() => {
            end();
            onShowPhone();
            nui('phone:voicemailOffer', { ...CALLER, anonymous: false });
          }}
        >
          Voicemail
        </Button>
      </SimpleGrid>
      <Button size="xs" variant="light" color="red" onClick={end}>
        End call
      </Button>
    </Stack>
  );
}

function StatusBadge({ label, active }: { label: string; active: boolean }) {
  return (
    <span
      style={{
        fontSize: 10,
        padding: '2px 6px',
        borderRadius: 4,
        background: active ? 'var(--mantine-color-green-6)' : 'var(--mantine-color-gray-6)',
        color: 'white',
      }}
    >
      {label}: {active ? '✓' : '−'}
    </span>
  );
}
