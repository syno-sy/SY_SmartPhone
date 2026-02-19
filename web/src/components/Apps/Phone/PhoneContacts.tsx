import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Avatar,
  Divider,
  Flex,
  Group,
  ScrollArea,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import type { PhoneContact } from './phone.types';
import ContactPage from './UI/ContactPage';

type PhoneContactsProps = {
  contacts: PhoneContact[];
  onCallContact: (contact: PhoneContact, asAnonymous: boolean) => void;
};

function PhoneContacts({ contacts, onCallContact }: PhoneContactsProps) {
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const [search, setSearch] = useState('');

  const filteredContacts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return contacts;

    return contacts.filter((contact) => {
      const name = contact.name.toLowerCase();
      const number = contact.number.toLowerCase();
      return name.includes(query) || number.includes(query);
    });
  }, [contacts, search]);

  const openContactDrawer = (contact: PhoneContact) => {
    openDrawer({
      title: contact.name,
      height: '72%',
      children: <ContactPage contact={contact} onCall={onCallContact} onClose={closeDrawer} />,
    });
  };

  return (
    <Stack gap="xs">
      <Text ta="center">Contacts</Text>
      <TextInput
        size="xs"
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        placeholder="Search"
        leftSection={<Icon icon="heroicons:magnifying-glass-16-solid" width="16" height="16" />}
      />

      <ScrollArea h={450} type="never">
        {filteredContacts.length === 0 ? (
          <Text c="dimmed" size="sm" ta="center" mt="md">
            No contacts found
          </Text>
        ) : (
          filteredContacts.map((contact, index) => (
            <Stack key={`${contact.number}-${index}`} gap={4}>
              <Group
                justify="space-between"
                wrap="nowrap"
                onClick={() => openContactDrawer(contact)}
                style={{ cursor: 'pointer' }}
              >
                <Group wrap="nowrap">
                  <Avatar size="lg" radius="xl">
                    {(contact.name.slice(0, 1) || '#').toUpperCase()}
                  </Avatar>
                  <Flex direction="column">
                    <Text w={110} truncate fw={600}>
                      {contact.name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {contact.number}
                    </Text>
                  </Flex>
                </Group>
                <Group gap={5}>
                  <ActionIcon
                    size="lg"
                    variant="light"
                    color="green"
                    aria-label={`call-${contact.number}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onCallContact(contact, false);
                    }}
                  >
                    <Icon icon="solar:phone-calling-rounded-bold" />
                  </ActionIcon>
                  <ActionIcon
                    size="lg"
                    variant="light"
                    color="blue"
                    aria-label={`message-${contact.number}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      // onMessageContact(contact, false);
                    }}
                  >
                    <Icon icon="solar:chat-line-broken" />
                  </ActionIcon>
                </Group>
              </Group>
              <Divider ml={60} />
            </Stack>
          ))
        )}
      </ScrollArea>
    </Stack>
  );
}

export default PhoneContacts;
