import { useState } from 'react';
import { useLocales } from '../../../../providers/LocaleProvider';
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
  const { t } = useLocales();
  const [anonymous, setAnonymous] = useState(false);

  return (
    <Stack gap="md">
      <Group justify="space-between" wrap="nowrap">
        <ActionIcon variant="subtle" onClick={onBack} aria-label="back-to-contacts">
          <Icon icon="solar:alt-arrow-left-linear" width={18} height={18} />
        </ActionIcon>
        <Text ta={'center'} fw={600} size="sm">
          {t('contacts.contact')}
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
            {t('contacts.blocked')}
          </Text>
        ) : null}
      </Stack>

      <Switch
        checked={anonymous}
        onChange={(event) => setAnonymous(event.currentTarget.checked)}
        label={t('contacts.callAnonymous')}
      />

      <Group grow>
        <Button
          leftSection={<Icon icon="solar:phone-calling-rounded-bold" width={16} height={16} />}
          onClick={() => {
            onCall(contact, anonymous);
          }}
          disabled={contact.blocked === true}
        >
          {t('contacts.call')}
        </Button>
      </Group>

      <Group grow>
        <Button
          variant={contact.favorite ? 'filled' : 'default'}
          color={contact.favorite ? 'yellow' : 'gray'}
          leftSection={<Icon icon="solar:star-bold" width={16} height={16} />}
          onClick={onToggleFavorite}
        >
          {contact.favorite ? t('contacts.unfavourite') : t('contacts.favourite')}
        </Button>
        <Button
          variant={contact.blocked ? 'filled' : 'default'}
          color={contact.blocked ? 'red' : 'gray'}
          leftSection={<Icon icon="solar:slash-circle-bold" width={16} height={16} />}
          onClick={onToggleBlocked}
        >
          {contact.blocked ? t('contacts.unblock') : t('contacts.block')}
        </Button>
      </Group>

      <Group grow>
        <Button
          variant="default"
          leftSection={<Icon icon="solar:pen-2-bold" width={16} height={16} />}
          onClick={onEdit}
        >
          {t('contacts.edit')}
        </Button>
        <Button
          color="red"
          variant="light"
          leftSection={<Icon icon="solar:trash-bin-trash-bold" width={16} height={16} />}
          onClick={onDelete}
        >
          {t('common.delete')}
        </Button>
      </Group>
    </Stack>
  );
}

export default ContactPage;
