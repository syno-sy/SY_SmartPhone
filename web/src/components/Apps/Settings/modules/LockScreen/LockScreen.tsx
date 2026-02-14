import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Center, Group, PinInput, Text, useMantineColorScheme } from '@mantine/core';
import { requestLockScreen } from '../../../../../stores/lockScreen';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { setStatusBarOverride } from '../../../../../stores/statusBar';
import SettingsModuleHeader from '../../SettingsModuleHeader';
import SettingsModulePaper from '../../SettingsModulePaper';

const PIN_LENGTH = 4;

function normalizePin(value: string) {
  return value.replace(/\D/g, '').slice(0, PIN_LENGTH);
}

function LockScreen({ onBack }: { onBack: () => void }) {
  const { colorScheme } = useMantineColorScheme();
  const { homePassword } = usePhoneUiConfigStore();
  const [pin, setPin] = useState(homePassword);

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);

  useEffect(() => {
    setPin(normalizePin(homePassword));
  }, [homePassword]);

  const current = normalizePin(homePassword);
  const next = normalizePin(pin);
  const hasChanges = useMemo(() => current !== next, [current, next]);
  const isValidPin = next.length === PIN_LENGTH || next.length === 0;

  function savePin() {
    if (!isValidPin) return;
    updatePhoneUiConfig({ homePassword: next });
  }

  function clearPin() {
    updatePhoneUiConfig({ homePassword: '' });
  }

  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      <SettingsModuleHeader title="Lock Screen" onBack={onBack} />

      <SettingsModulePaper title="PIN">
        <Box w="100%">
          <Center>
            <PinInput
              value={pin}
              onChange={(value) => setPin(normalizePin(value))}
              type="number"
              length={PIN_LENGTH}
              oneTimeCode
              inputType="password"
              mask
              size="lg"
              gap={8}
              aria-label="Lock screen PIN"
            />
          </Center>
          <Group mt="md" grow>
            <Button onClick={savePin} disabled={!hasChanges || !isValidPin}>
              Save
            </Button>
            <Button variant="light" onClick={clearPin} disabled={!current}>
              Clear
            </Button>
          </Group>

          <Text size="xs" c="dimmed" mt="sm">
            {current
              ? `Lock screen is enabled with a ${PIN_LENGTH}-digit PIN.`
              : `Set a ${PIN_LENGTH}-digit PIN. Leave empty to disable lock screen.`}
          </Text>
        </Box>
      </SettingsModulePaper>

      <SettingsModulePaper title="Actions">
        <Box w="100%">
          <Button fullWidth onClick={requestLockScreen}>
            Lock Screen
          </Button>
        </Box>
      </SettingsModulePaper>
    </Box>
  );
}

export default LockScreen;
