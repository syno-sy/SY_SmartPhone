import { useEffect } from 'react';
import { Box, Text, useMantineColorScheme } from '@mantine/core';
import { setStatusBarOverride } from '../../../stores/statusBar';
import { IosSwitch } from '../../ui/IosSwitch';

function Valet() {
  const { colorScheme } = useMantineColorScheme();
  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);
  return (
    <>
      <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
        <Text ta={'center'}>Valet</Text>
        <IosSwitch />
      </Box>
    </>
  );
}

export default Valet;
