import { useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Avatar, Button, Group, Stack, Switch, Text } from '@mantine/core';
import type { PhoneContact } from '../phone.types';

type ContactPageProps = {
  contact: PhoneContact;
  onCall: (contact: PhoneContact, asAnonymous: boolean) => void;
  onBack: () => void;
  onToggleFavorite: () => void;
  onToggleBlocked: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

function ContactPage({
  contact,
  onCall,
  onBack,
  onToggleFavorite,
  onToggleBlocked,
  onEdit,
  onDelete,
}: ContactPageProps) {
  const [anonymous, setAnonymous] = useState(false);

  return (
    <Stack gap="md">
      <Group justify="space-between" wrap="nowrap">
        <ActionIcon variant="subtle" onClick={onBack} aria-label="back-to-contacts">
          <Icon icon="solar:alt-arrow-left-linear" width={18} height={18} />
        </ActionIcon>
        <Text ta={'center'} fw={600} size="sm">
          Contact
        </Text>
        <div></div>
      </Group>

      <Group justify="center">
        <Avatar size={74} radius="xl" color={contact.favorite ? 'yellow' : 'blue'}>
          {(contact.name.slice(0, 1) || '#').toUpperCase()}
        </Avatar>
      </Group>

      <Stack gap={2} ta="center">
        <Text fw={700}>{contact.name}</Text>
        <Text c="dimmed" size="sm">
          {contact.number}
        </Text>
        {contact.blocked ? (
          <Text size="xs" c="red">
            Blocked
          </Text>
        ) : null}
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
          }}
          disabled={contact.blocked === true}
        >
          Call
        </Button>
      </Group>

      <Group grow>
        <Button
          variant={contact.favorite ? 'filled' : 'default'}
          color={contact.favorite ? 'yellow' : 'gray'}
          leftSection={<Icon icon="solar:star-bold" width={16} height={16} />}
          onClick={onToggleFavorite}
        >
          {contact.favorite ? 'Unfavourite' : 'Favourite'}
        </Button>
        <Button
          variant={contact.blocked ? 'filled' : 'default'}
          color={contact.blocked ? 'red' : 'gray'}
          leftSection={<Icon icon="solar:slash-circle-bold" width={16} height={16} />}
          onClick={onToggleBlocked}
        >
          {contact.blocked ? 'Unblock' : 'Block'}
        </Button>
      </Group>

      <Group grow>
        <Button
          variant="default"
          leftSection={<Icon icon="solar:pen-2-bold" width={16} height={16} />}
          onClick={onEdit}
        >
          Edit
        </Button>
        <Button
          color="red"
          variant="light"
          leftSection={<Icon icon="solar:trash-bin-trash-bold" width={16} height={16} />}
          onClick={onDelete}
        >
          Delete
        </Button>
      </Group>
    </Stack>
  );
}

export default ContactPage;
