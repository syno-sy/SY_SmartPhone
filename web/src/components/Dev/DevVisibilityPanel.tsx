import { Button, Paper, Stack, Switch } from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { useVisibility } from '../../providers/VisibilityProvider';

interface DevVisibilityPanelProps {
  style?: React.CSSProperties;
}

export default function DevVisibilityPanel({ style }: DevVisibilityPanelProps) {
  const { t } = useLocales();
  const { visible, setVisible, phoneVisible, isPeekMode, triggerPeek, clearPeek } = useVisibility();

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
          </div>
        </Stack>
        <Stack gap={4}>
          <Switch
            size="lg"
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
        </Stack>
      </Stack>
    </Paper>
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
