import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Avatar, Button, Group, Stack, Switch, Text } from '@mantine/core';
import type { PhoneContact } from '../phone.types';

type ContactPageProps = {
  contact: PhoneContact;
  onCall: (contact: PhoneContact, asAnonymous: boolean) => void;
  onClose?: () => void;
};

function ContactPage({ contact, onCall, onClose }: ContactPageProps) {
  const [anonymous, setAnonymous] = useState(false);

  return (
    <Stack gap="md">
      <Group justify="center">
        <Avatar size={74} radius="xl" color="blue">
          {(contact.name.slice(0, 1) || '#').toUpperCase()}
        </Avatar>
      </Group>

      <Stack gap={2} ta="center">
        <Text fw={700}>{contact.name}</Text>
        <Text c="dimmed" size="sm">
          {contact.number}
        </Text>
      </Stack>

      <Switch
        checked={anonymous}
        onChange={(event) => setAnonymous(event.currentTarget.checked)}
        label="Call as anonymous"
      />

      <Group grow>
        <Button
          leftSection={<Icon icon="solar:phone-calling-rounded-bold" width={16} height={16} />}
          onClick={() => {
            onCall(contact, anonymous);
            onClose?.();
          }}
        >
          Call
        </Button>
        <Button variant="default" onClick={onClose}>
          Close
        </Button>
      </Group>
    </Stack>
  );
}

export default ContactPage;
