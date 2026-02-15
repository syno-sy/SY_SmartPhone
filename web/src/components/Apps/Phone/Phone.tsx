import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Flex, FloatingIndicator, Tabs, Text, useMantineColorScheme } from '@mantine/core';
import { setStatusBarOverride } from '../../../stores/statusBar';
import PhoneContacts from './PhoneContacts';
import PhoneKeyPad from './PhoneKeyPad';
import PhoneRecent from './PhoneRecent';
import classes from './Phone.module.css';

function Phone() {
  const { colorScheme } = useMantineColorScheme();

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);

  const [rootRef, setRootRef] = useState<HTMLDivElement | null>(null);
  const [value, setValue] = useState<string | null>('1');
  const [controlsRefs, setControlsRefs] = useState<Record<string, HTMLButtonElement | null>>({});
  const setControlRef = (val: string) => (node: HTMLButtonElement) => {
    controlsRefs[val] = node;
    setControlsRefs(controlsRefs);
  };

  return (
    <Box
      p="sm"
      h="100%"
      w="100%"
      pt="xl"
      bg={colorScheme === 'dark' ? 'black' : 'white'}
      style={{ position: 'relative' }}
    >
      <Tabs variant="light" value={value} onChange={setValue} h="100%">
        <Box mt={8} style={{ height: '100%', paddingBottom: 100 }}>
          <Tabs.Panel value="1" style={{ height: '100%' }}>
            <PhoneRecent />
          </Tabs.Panel>

          <Tabs.Panel value="2" style={{ height: '100%' }}>
            <PhoneContacts />
          </Tabs.Panel>

          <Tabs.Panel value="3" style={{ height: '100%' }}>
            <PhoneKeyPad />
          </Tabs.Panel>
        </Box>

        {/* Bottom bar */}
        <Tabs.List ref={setRootRef} className={classes.list}>
          <Tabs.Tab value="1" ref={setControlRef('1')} className={classes.tab}>
            <Flex justify="center" align="center" direction="column" gap={2}>
              <Icon icon="solar:clock-circle-broken" width="18" height="18" />
              <Text size="xs">Recent</Text>
            </Flex>
          </Tabs.Tab>

          <Tabs.Tab value="2" ref={setControlRef('2')} className={classes.tab}>
            <Flex justify="center" align="center" direction="column" gap={2}>
              <Icon icon="solar:user-bold" width="18" height="18" />
              <Text size="xs">Contacts</Text>
            </Flex>
          </Tabs.Tab>

          <Tabs.Tab value="3" ref={setControlRef('3')} className={classes.tab}>
            <Flex justify="center" align="center" direction="column" gap={2}>
              <Icon icon="eva:keypad-fill" width="18" height="18" />
              <Text size="xs">KeyPad</Text>
            </Flex>
          </Tabs.Tab>

          <FloatingIndicator
            target={value ? controlsRefs[value] : null}
            parent={rootRef}
            className={classes.indicator}
          />
        </Tabs.List>
      </Tabs>
    </Box>
  );
}

export default Phone;
