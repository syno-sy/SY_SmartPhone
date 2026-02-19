import { Button, Divider, Group, ScrollArea, Stack, Text } from '@mantine/core';
import {
  debugAnswerAndOngoing,
  debugClearCallState,
  debugContactsEmpty,
  debugContactsSample,
  debugDeclineIncoming,
  debugIncomingCall,
  debugOngoingThenEnd,
  debugOutgoingCallThenCancel,
  debugRecentCallsEmpty,
  debugRecentCallsSample,
} from '../../../debug/phone.debug';

export default function PhoneDebug() {
  return (
    <ScrollArea h="100%" type="never">
      <Stack gap="sm" pb="md">
        <Text fw={600} ta="center">
          Phone Debug
        </Text>
        <Text size="xs" c="dimmed">
          Trigger UI test events directly in the browser.
        </Text>

        <Divider label="Call flow" labelPosition="center" />
        <Group grow>
          <Button size="xs" onClick={debugIncomingCall}>
            Incoming
          </Button>
          <Button size="xs" onClick={debugAnswerAndOngoing}>
            Answer + Timer
          </Button>
        </Group>
        <Group grow>
          <Button size="xs" variant="light" onClick={debugDeclineIncoming}>
            Decline Incoming
          </Button>
          <Button size="xs" variant="light" onClick={debugOutgoingCallThenCancel}>
            Outgoing + Cancel
          </Button>
        </Group>
        <Group grow>
          <Button size="xs" variant="light" onClick={debugOngoingThenEnd}>
            Ongoing + End
          </Button>
          <Button size="xs" color="red" variant="outline" onClick={debugClearCallState}>
            Reset Call State
          </Button>
        </Group>

        <Divider label="Recent calls" labelPosition="center" />
        <Group grow>
          <Button size="xs" onClick={debugRecentCallsSample}>
            Fill Recents
          </Button>
          <Button size="xs" variant="light" onClick={debugRecentCallsEmpty}>
            Clear Recents
          </Button>
        </Group>

        <Divider label="Contacts" labelPosition="center" />
        <Group grow>
          <Button size="xs" onClick={debugContactsSample}>
            Fill Contacts
          </Button>
          <Button size="xs" variant="light" onClick={debugContactsEmpty}>
            Clear Contacts
          </Button>
        </Group>
      </Stack>
    </ScrollArea>
  );
}
