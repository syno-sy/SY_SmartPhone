import { useEffect } from 'react';
import {
  Box,
  Group,
  Image,
  Paper,
  ScrollArea,
  SimpleGrid,
  Switch,
  Text,
  useMantineColorScheme,
} from '@mantine/core';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { setStatusBarOverride } from '../../../../../stores/statusBar';
import SettingsModuleHeader from '../../SettingsModuleHeader';
import SettingsModulePaper from '../../SettingsModulePaper';

const ISLAND_ZOO_ANIMALS = [
  { value: 'cat', labelKey: 'settings.islandZoo.animals.cat', img: './img/zoo/cat.png' },
  { value: 'dog', labelKey: 'settings.islandZoo.animals.dog', img: './img/zoo/dog.png' },

  { value: 'fox', labelKey: 'settings.islandZoo.animals.fox', img: './img/zoo/fox.png' },

  {
    value: 'axolotl',
    labelKey: 'settings.islandZoo.animals.axolotl',
    img: './img/zoo/axolotl.png',
  },

  {
    value: 'hamster',
    labelKey: 'settings.islandZoo.animals.hamster',
    img: './img/zoo/hamster.png',
  },
];

function IslandZoo({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { colorScheme } = useMantineColorScheme();
  const { islandZoo, islandZooAnimal } = usePhoneUiConfigStore();

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);

  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      <SettingsModuleHeader title={t('settings.islandZoo.title')} onBack={onBack} />

      <ScrollArea h={550}>
        <SettingsModulePaper title={t('settings.islandZoo.enable')}>
          <Group justify="space-between" w="100%">
            <Text>{t('settings.islandZoo.turnOnHint')}</Text>
            <Switch
              color="teal"
              size="md"
              checked={islandZoo}
              onChange={(e) => updatePhoneUiConfig({ islandZoo: e.currentTarget.checked })}
            />
          </Group>
        </SettingsModulePaper>

        <SettingsModulePaper title={t('settings.islandZoo.selectAnimal')}>
          <SimpleGrid cols={5} spacing="sm" mt="xs">
            {ISLAND_ZOO_ANIMALS.map((animal) => {
              const selected = islandZooAnimal === animal.value;
              return (
                <Paper
                  key={animal.value}
                  withBorder
                  p="xs"
                  radius="md"
                  style={{
                    cursor: 'pointer',
                    borderWidth: selected ? 2 : 1,
                    borderColor: selected ? 'var(--mantine-color-teal-5)' : undefined,
                    opacity: selected ? 1 : 0.85,
                  }}
                  onClick={() => updatePhoneUiConfig({ islandZooAnimal: animal.value })}
                >
                  <Box
                    style={{
                      aspectRatio: '1',
                      borderRadius: 8,
                      overflow: 'hidden',
                      // backgroundColor:
                      //   colorScheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                    }}
                  >
                    <Image
                      src={animal.img}
                      alt={t(animal.labelKey)}
                      fit="contain"
                      w="100%"
                      h="100%"
                    />
                  </Box>
                  {/* <Text size="xs" ta="center" mt={4} lineClamp={1}>
                    {t(animal.labelKey)}
                  </Text> */}
                </Paper>
              );
            })}
          </SimpleGrid>
        </SettingsModulePaper>
      </ScrollArea>
    </Box>
  );
}

export default IslandZoo;
