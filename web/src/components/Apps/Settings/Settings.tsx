import { useEffect, useState } from 'react';
import { Box, Group, Paper, Switch, Text } from '@mantine/core';
import { setStatusBarOverride } from '../../../stores/statusBar';
import { fetchNui } from '../../../utils/fetchNui';
function Settings() {
    useEffect(() => {
        setStatusBarOverride('dark');
        return () => setStatusBarOverride(null);
    }, []);
    const [checked, setChecked] = useState(false);
    return (<Box p="sm" h="100%" w="100%" bg={'white'} pt={'xl'}>
      <Text> Settings</Text>
      <Paper p="sm" mt="md" withBorder>
        <Group justify="space-between">
          <Text>Change Phone Position</Text>
          <Switch checked={checked} onChange={(event) => {
            setChecked(event.currentTarget.checked);
            fetchNui('setPhonePosition', event.currentTarget.checked);
        }}/>
        </Group>
      </Paper>
    </Box>);
}
export default Settings;
