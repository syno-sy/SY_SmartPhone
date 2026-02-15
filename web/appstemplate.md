
```tsx
import { useEffect } from 'react';
import { Box, Text, useMantineColorScheme } from '@mantine/core';
import { setStatusBarOverride } from '../../../stores/statusBar';

function Phone() {
  const { colorScheme } = useMantineColorScheme();
  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);
  return (
    <>
      <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
        <Text ta={'center'}>Phone</Text>
      </Box>
    </>
  );
}

export default Phone;

```