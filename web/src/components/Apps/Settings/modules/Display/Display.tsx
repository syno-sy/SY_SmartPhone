import { useEffect } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  CheckIcon,
  Flex,
  Group,
  Image,
  Radio,
  ScrollArea,
  Slider,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { useBrightnessStore } from '../../../../../stores/brightness';
import OffsetSegmentedControl from '../../../../OffsetSegmentedControl/OffsetSegmentedControl';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { setStatusBarOverride } from '../../../../../stores/statusBar';
import SettingsModuleHeader from '../../SettingsModuleHeader';
import SettingsModulePaper from '../../SettingsModulePaper';

function Display({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const { brightness, setBrightness } = useBrightnessStore();
  const { phoneScale, timeDisplay } = usePhoneUiConfigStore();
  const computedColorScheme = useComputedColorScheme('light', {
    getInitialValueInEffect: true,
  });

  useEffect(() => {
    setStatusBarOverride(computedColorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [computedColorScheme]);
  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      <SettingsModuleHeader title={t('settings.display')} onBack={onBack} />
      <ScrollArea h={550}>
        <SettingsModulePaper title={t('settings.theme')}>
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
                <Radio value="light" label={t('settings.light')} icon={CheckIcon} />
              </Flex>

              <Flex gap="md" justify="center" align="center" direction="column">
                <Box w={90} h={200}>
                  <Image src="./img/backgrounds/dark.png" fit="cover" h={200} radius="lg" />
                </Box>
                <Radio value="dark" label={t('settings.dark')} icon={CheckIcon} />
              </Flex>
            </Group>
          </Radio.Group>
        </SettingsModulePaper>

        <SettingsModulePaper title={t('settings.brightness')}>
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

        <SettingsModulePaper title={t('settings.scale')}>
          <Group justify="space-between" w="100%">
            <Icon icon="solar:minimize-square-2-bold" width="24" height="24" />
            <Slider
              value={Math.round(phoneScale * 100)}
              onChange={(v) => updatePhoneUiConfig({ phoneScale: v / 100 })}
              min={80}
              max={110}
              step={5}
              w="60%"
              label={(val) => `${val}%`}
              marks={[{ value: 80 }, { value: 90 }, { value: 100 }, { value: 110 }]}
            />
            <Icon icon="solar:maximize-square-2-bold" width="24" height="24" />
          </Group>
        </SettingsModulePaper>
        <SettingsModulePaper title={t('settings.timeDisplay')}>
          <OffsetSegmentedControl
            value={timeDisplay}
            onChange={(v: string) => updatePhoneUiConfig({ timeDisplay: v === 'game' ? 'game' : 'local' })}
            data={[
              { label: t('settings.timeLocal'), value: 'local' },
              { label: t('settings.timeGame'), value: 'game' },
            ]}
          />
        </SettingsModulePaper>
      </ScrollArea>
    </Box>
  );
}

export default Display;
