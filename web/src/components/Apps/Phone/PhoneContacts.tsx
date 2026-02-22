import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocales } from '../../../providers/LocaleProvider';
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
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import type { PhoneContact } from './phone.types';
import ContactPage from './UI/ContactPage';

type UpdateContactPayload = {
  currentNumber: string;
  name?: string;
  number?: string;
  favorite?: boolean;
  blocked?: boolean;
};

type DeleteContactPayload = {
  number: string;
};

type PhoneContactsProps = {
  contacts: PhoneContact[];
  onCallContact: (contact: PhoneContact, asAnonymous: boolean) => void;
  onCreateContact: (name: string, number: string) => Promise<boolean>;
  onUpdateContact: (payload: UpdateContactPayload) => Promise<boolean>;
  onDeleteContact: (payload: DeleteContactPayload) => Promise<boolean>;
};

const MESSAGE_COMPOSE_INTENT_KEY = 'syphone:message:compose:intent';

function toContactKey(value: string) {
  const digits = value.replace(/\D/g, '');
  if (digits.length > 0) return digits;
  return value.trim().toLowerCase();
}

function openMessageAppForContact(contact: PhoneContact) {
  try {
    sessionStorage.setItem(
      MESSAGE_COMPOSE_INTENT_KEY,
      JSON.stringify({
        targetPhone: contact.number,
        targetName: contact.name,
        createdAt: Date.now(),
      })
    );
  } catch {}

  window.dispatchEvent(
    new CustomEvent('syphone:open-app', {
      detail: {
        appId: 'message',
      },
    })
  );
}

function PhoneContacts({
  contacts,
  onCallContact,
  onCreateContact,
  onUpdateContact,
  onDeleteContact,
}: PhoneContactsProps) {
  const { t } = useLocales();
  const { openFormModal, openTextModal } = usePhoneModal();
  const [search, setSearch] = useState('');
  const [selectedContactKey, setSelectedContactKey] = useState<string | null>(null);

  const selectedContact = useMemo(() => {
    if (!selectedContactKey) return null;
    return contacts.find((contact) => toContactKey(contact.number) === selectedContactKey) ?? null;
  }, [contacts, selectedContactKey]);

  useEffect(() => {
    if (!selectedContactKey) return;
    if (selectedContact) return;
    setSelectedContactKey(null);
  }, [selectedContact, selectedContactKey]);

  const filteredContacts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return contacts;

    return contacts.filter((contact) => {
      const name = contact.name.toLowerCase();
      const number = contact.number.toLowerCase();
      return name.includes(query) || number.includes(query);
    });
  }, [contacts, search]);

  const createContact = useCallback(async () => {
    const result = await openFormModal({
      title: t('contacts.newContact'),
      description: t('contacts.setDetails'),
      confirmLabel: t('common.save'),
      cancelLabel: t('common.cancel'),
      fields: [
        {
          key: 'name',
          label: t('setup.name'),
          placeholder: t('contacts.contactName'),
          initialValue: '',
        },
        {
          key: 'number',
          label: t('contacts.phoneNumber'),
          placeholder: t('contacts.phoneNumber'),
          initialValue: '',
          required: true,
        },
      ],
    });

    if (result === null) return;
    await onCreateContact(result.name ?? '', result.number ?? '');
  }, [onCreateContact, openFormModal, t]);

  const editContact = useCallback(async () => {
    if (!selectedContact) return;
    const result = await openFormModal({
      title: t('contacts.editContact'),
      description: t('contacts.updateDetails'),
      confirmLabel: t('common.save'),
      cancelLabel: t('common.cancel'),
      fields: [
        {
          key: 'name',
          label: t('setup.name'),
          placeholder: t('contacts.contactName'),
          initialValue: selectedContact.name,
        },
        {
          key: 'number',
          label: t('contacts.phoneNumber'),
          placeholder: t('contacts.phoneNumber'),
          initialValue: selectedContact.number,
          required: true,
        },
      ],
    });

    if (result === null) return;

    const nextNumber = result.number ?? selectedContact.number;
    const updated = await onUpdateContact({
      currentNumber: selectedContact.number,
      name: result.name ?? selectedContact.name,
      number: nextNumber,
    });

    if (updated) {
      setSelectedContactKey(toContactKey(nextNumber));
    }
  }, [onUpdateContact, openFormModal, selectedContact, t]);

  const toggleFavorite = useCallback(async () => {
    if (!selectedContact) return;
    await onUpdateContact({
      currentNumber: selectedContact.number,
      favorite: selectedContact.favorite !== true,
    });
  }, [onUpdateContact, selectedContact]);

  const toggleBlocked = useCallback(async () => {
    if (!selectedContact) return;
    await onUpdateContact({
      currentNumber: selectedContact.number,
      blocked: selectedContact.blocked !== true,
    });
  }, [onUpdateContact, selectedContact]);

  const deleteContact = useCallback(async () => {
    if (!selectedContact) return;

    const confirmation = await openTextModal({
      title: t('contacts.deleteContact'),
      description: t('contacts.typeDeleteToRemove', { name: selectedContact.name }),
      placeholder: 'DELETE',
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
    });

    if (confirmation === null) return;
    if (confirmation.trim().toUpperCase() !== 'DELETE') return;

    const deleted = await onDeleteContact({ number: selectedContact.number });
    if (deleted) {
      setSelectedContactKey(null);
    }
  }, [onDeleteContact, openTextModal, selectedContact, t]);

  if (selectedContact) {
    return (
      <ContactPage
        contact={selectedContact}
        onCall={onCallContact}
        onBack={() => setSelectedContactKey(null)}
        onToggleFavorite={() => void toggleFavorite()}
        onToggleBlocked={() => void toggleBlocked()}
        onEdit={() => void editContact()}
        onDelete={() => void deleteContact()}
      />
    );
  }

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="center" wrap="nowrap">
        <Text fw={600} size="sm">
          {t('phone.contacts')}
        </Text>
        <ActionIcon variant="subtle" onClick={() => void createContact()} aria-label="add-contact">
          <Icon icon="solar:user-plus-bold" width={18} height={18} />
        </ActionIcon>
      </Group>
      <TextInput
        size="xs"
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        placeholder={t('common.search')}
        leftSection={<Icon icon="heroicons:magnifying-glass-16-solid" width="16" height="16" />}
      />

      <ScrollArea h="100%" type="never">
        {filteredContacts.length === 0 ? (
          <Text c="dimmed" size="sm" ta="center" mt="md">
            {t('contacts.noContactsFound')}
          </Text>
        ) : (
          filteredContacts.map((contact, index) => (
            <Stack key={`${contact.number}-${index}`} gap={4}>
              <Group
                justify="space-between"
                wrap="nowrap"
                onClick={() => setSelectedContactKey(toContactKey(contact.number))}
                style={{ cursor: 'pointer' }}
              >
                <Group wrap="nowrap">
                  <Avatar size="lg" radius="xl">
                    {(contact.name.slice(0, 1) || '#').toUpperCase()}
                  </Avatar>
                  <Flex direction="column" style={{ minWidth: 0 }}>
                    <Group gap={4} wrap="nowrap">
                      <Text w={110} truncate fw={600}>
                        {contact.name}
                      </Text>
                      {contact.favorite ? (
                        <Icon
                          icon="solar:star-bold"
                          width={14}
                          height={14}
                          color="var(--mantine-color-yellow-6)"
                        />
                      ) : null}
                      {contact.blocked ? (
                        <Icon
                          icon="solar:slash-circle-bold"
                          width={14}
                          height={14}
                          color="var(--mantine-color-red-6)"
                        />
                      ) : null}
                    </Group>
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
                      openMessageAppForContact(contact);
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
