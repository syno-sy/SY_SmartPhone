import { useEffect } from 'react';
import {
  Box,
  Center,
  CheckIcon,
  Flex,
  Group,
  Image,
  Paper,
  Radio,
  Text,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { setStatusBarOverride } from '../../../../../stores/statusBar';
import SettingsModuleHeader from '../../SettingsModuleHeader';

function Display({ onBack }: { onBack: () => void }) {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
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

      <Text fw={600}>Appearance</Text>

      <Paper withBorder p="sm" shadow="lg">
        <Center>
          <Radio.Group
            value={computedColorScheme}
            onChange={(value) => setColorScheme(value as 'light' | 'dark')}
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
        </Center>
      </Paper>
    </Box>
  );
}

export default Display;
