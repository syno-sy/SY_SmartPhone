import { useEffect } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  CheckIcon,
  Flex,
  Group,
  Image,
  Radio,
  Slider,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { useBrightnessStore } from '../../../../../stores/brightness';
import { updatePhoneUiConfig } from '../../../../../stores/phoneUiConfig';
import { setStatusBarOverride } from '../../../../../stores/statusBar';
import SettingsModuleHeader from '../../SettingsModuleHeader';
import SettingsModulePaper from '../../SettingsModulePaper';

function Display({ onBack }: { onBack: () => void }) {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const { brightness, setBrightness } = useBrightnessStore();
  const computedColorScheme = useComputedColorScheme('light', {
    getInitialValueInEffect: true,
  });

  useEffect(() => {
    setStatusBarOverride(computedColorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [computedColorScheme]);
  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      <SettingsModuleHeader title="Display" onBack={onBack} />

      <SettingsModulePaper title="Theme">
        <Radio.Group
          value={computedColorScheme}
          onChange={(value) => {
            const scheme = value === 'dark' ? 'dark' : 'light';
            setColorScheme(scheme);
            updatePhoneUiConfig({ darkMode: scheme === 'dark' });
          }}
        >
          <Group mt="xs">
            <Flex gap="md" justify="center" align="center" direction="column">
              <Box w={90} h={200}>
                <Image src="./img/backgrounds/light.png" fit="cover" h={200} radius="lg" />
              </Box>
              <Radio value="light" label="Light" icon={CheckIcon} />
            </Flex>

            <Flex gap="md" justify="center" align="center" direction="column">
              <Box w={90} h={200}>
                <Image src="./img/backgrounds/dark.png" fit="cover" h={200} radius="lg" />
              </Box>
              <Radio value="dark" label="Dark" icon={CheckIcon} />
            </Flex>
          </Group>
        </Radio.Group>
      </SettingsModulePaper>

      <SettingsModulePaper title="Brightness">
        <Group justify="space-between" w={'100%'}>
          <Icon icon="solar:sun-bold" width="24" height="24" />
          <Slider
            label={null}
            value={brightness}
            onChange={setBrightness}
            max={100}
            min={10}
            step={1}
            w="60%"
          />
          <Icon icon="solar:sun-2-bold" width="24" height="24" />
        </Group>
      </SettingsModulePaper>
    </Box>
  );
}

export default Display;
