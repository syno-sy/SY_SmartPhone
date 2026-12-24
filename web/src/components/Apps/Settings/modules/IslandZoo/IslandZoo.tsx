import { Box, Group, Image, Paper, SimpleGrid, Text } from '@mantine/core';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { lpx } from '../../../../../theme/theme';
import { PillSwitch } from '../../../../Switch/PillSwitch';
import { SettingsPage } from '../../SettingsList';
import SettingsModulePaper from '../../SettingsModulePaper';

const ISLAND_ZOO_ANIMALS = [
  'cat',
  'dog',
  'fox',
  'axolotl',
  'hamster',
  'rabbit',
  'penguin',
  'frog',
  'duck',
  'turtle',
  'panda',
  'bee',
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
          <SimpleGrid cols={4} spacing="sm" mt="xs">
            {ISLAND_ZOO_ANIMALS.map((animal) => {
              const selected = islandZooAnimal === animal;
              return (
                <Paper
                  key={animal}
                  component="button"
                  type="button"
                  aria-pressed={selected}
                  withBorder
                  p="xs"
                  radius="card"
                  style={{
                    cursor: 'pointer',
                    borderWidth: selected ? lpx(2) : lpx(1),
                    borderColor: selected ? 'var(--mantine-color-teal-5)' : undefined,
                    opacity: selected ? 1 : 0.85,
                  }}
                  onClick={() => updatePhoneUiConfig({ islandZooAnimal: animal })}
                >
                  <Box
                    style={{
                      aspectRatio: '1',
                      borderRadius: lpx(8),
                      overflow: 'hidden',
                    }}
                  >
                    <Image
                      src={`./img/zoo/${animal}.png`}
                      alt={t(`settings.islandZoo.animals.${animal}`)}
                      fit="contain"
                      w="100%"
                      h="100%"
                    />
                  </Box>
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
