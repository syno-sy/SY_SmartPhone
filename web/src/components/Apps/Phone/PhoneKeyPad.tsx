import { useCallback, useEffect } from 'react';
import { useLocales } from '../../../providers/LocaleProvider';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Center, Group, SimpleGrid, Text } from '@mantine/core';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import type { PhoneContact } from './phone.types';
import classes from './Phone.module.css';

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'] as const;

type PhoneKeyPadProps = {
  dialNumber: string;
  anonymousCall: boolean;
  quickDialContacts: PhoneContact[];
  onAppendDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onCall: () => void;
  onAnonymousCallChange: (next: boolean) => void;
  onQuickCall: (contact: PhoneContact, asAnonymous: boolean) => void;
  onCreateContact: (name: string, number: string) => Promise<boolean>;
};

function PhoneKeyPad({
  dialNumber,
  anonymousCall,
  onAppendDigit,
  onBackspace,
  onClear,
  onCall,
  onAnonymousCallChange,
  onCreateContact,
}: PhoneKeyPadProps) {
  const { t } = useLocales();
  const { openFormModal } = usePhoneModal();

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (ev.key >= '0' && ev.key <= '9') {
        ev.preventDefault();
        onAppendDigit(ev.key);
        return;
      }

      if (ev.key === '*' || ev.key === '#') {
        ev.preventDefault();
        onAppendDigit(ev.key);
        return;
      }

      if (ev.key === 'Backspace') {
        ev.preventDefault();
        onBackspace();
        return;
      }

      if (ev.key === 'Enter') {
        ev.preventDefault();
        onCall();
        return;
      }

      if (ev.key === 'Escape') {
        ev.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onAppendDigit, onBackspace, onCall]);

  const createContacts = useCallback(async () => {
    const number = dialNumber.replace(/\D/g, '');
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
          initialValue: number,
          required: true,
        },
      ],
    });

    if (result === null) {
      return;
    }

    const created = await onCreateContact(result.name ?? '', result.number ?? '');
    if (created) {
      onClear();
    }
  }, [dialNumber, onClear, onCreateContact, openFormModal, t]);

  return (
    <Box mt={34} className={classes.keyPadPanel}>
      <Group justify="space-between" mt="sm">
        <ActionIcon
          variant={anonymousCall ? 'filled' : 'subtle'}
          onClick={() => onAnonymousCallChange(!anonymousCall)}
        >
          <Icon icon="mdi:anonymous" width="18" height="18" />
        </ActionIcon>
        <ActionIcon
          type="button"
          variant="subtle"
          onClick={() => void createContacts()}
          aria-label="add-contact"
        >
          <Icon icon="solar:user-plus-bold" width="24" height="24" />
        </ActionIcon>
      </Group>
      <Text fw={500} size="40px" ta="center" mt="xs">
        {dialNumber === '' ? '0' : dialNumber}
      </Text>
      <SimpleGrid cols={3} spacing={14} className={classes.keypad}>
        {KEYPAD_DIGITS.map((digit) => (
          <Center>
            <ActionIcon
              key={digit}
              type="button"
              className={classes.keypadButton}
              onClick={() => onAppendDigit(digit)}
              aria-label={`digit-${digit}`}
            >
              <span className={classes.keypadNumber}>{digit}</span>
            </ActionIcon>
          </Center>
        ))}

        <ActionIcon className={classes.keypadButtonGhost}></ActionIcon>
        <Center>
          <ActionIcon
            type="button"
            className={classes.keypadCallButton}
            aria-label="call"
            onClick={onCall}
          >
            <Icon className={classes.keypadNumber} icon="solar:phone-bold" />
          </ActionIcon>
        </Center>
        <Center>
          <ActionIcon
            type="button"
            className={classes.keypadButton}
            onClick={onBackspace}
            aria-label="backspace"
          >
            <Icon icon="solar:backspace-broken" width="24" height="24" />
          </ActionIcon>
        </Center>
      </SimpleGrid>
    </Box>
  );
}

export default PhoneKeyPad;
