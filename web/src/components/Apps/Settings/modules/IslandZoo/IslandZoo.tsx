import { Box, Group, Image, Paper, SimpleGrid, Text } from '@mantine/core';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { lpx } from '../../../../../theme/theme';
import { PillSwitch } from '../../../../Switch/PillSwitch';
import { SettingsPage } from '../../SettingsList';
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
  const { islandZoo, islandZooAnimal } = usePhoneUiConfigStore();

  return (
    <SettingsPage title={t('settings.islandZoo.title')} onBack={onBack}>
      <>
        <SettingsModulePaper title={t('settings.islandZoo.enable')}>
          <Group justify="space-between" w="100%">
            <Text>{t('settings.islandZoo.turnOnHint')}</Text>
            <PillSwitch
              aria-label={t('settings.islandZoo.enable')}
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
                  radius="card"
                  style={{
                    cursor: 'pointer',
                    borderWidth: selected ? lpx(2) : lpx(1),
                    borderColor: selected ? 'var(--mantine-color-teal-5)' : undefined,
                    opacity: selected ? 1 : 0.85,
                  }}
                  onClick={() => updatePhoneUiConfig({ islandZooAnimal: animal.value })}
                >
                  <Box
                    style={{
                      aspectRatio: '1',
                      borderRadius: lpx(8),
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
      </>
    </SettingsPage>
  );
}

export default IslandZoo;
