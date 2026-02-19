import { useEffect } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Group, ScrollArea, SimpleGrid, Switch, Text } from '@mantine/core';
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
};

function PhoneKeyPad({
  dialNumber,
  anonymousCall,
  quickDialContacts,
  onAppendDigit,
  onBackspace,
  onClear,
  onCall,
  onAnonymousCallChange,
  onQuickCall,
}: PhoneKeyPadProps) {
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

  return (
    <Box mt={34}>
      <Text fw={500} size="40px" ta="center" mt="xs">
        {dialNumber === '' ? '0' : dialNumber}
      </Text>
      <SimpleGrid cols={3} spacing={14} className={classes.keypad}>
        {KEYPAD_DIGITS.map((digit) => (
          <ActionIcon
            key={digit}
            type="button"
            className={classes.keypadButton}
            onClick={() => onAppendDigit(digit)}
            aria-label={`digit-${digit}`}
          >
            <span className={classes.keypadNumber}>{digit}</span>
          </ActionIcon>
        ))}

        <ActionIcon
          type="button"
          className={classes.keypadButton}
          onClick={onBackspace}
          aria-label="backspace"
        >
          <Icon icon="lucide:delete" width="24" height="24" />
        </ActionIcon>

        <ActionIcon
          type="button"
          className={classes.keypadCallButton}
          aria-label="call"
          onClick={onCall}
        >
          <Icon className={classes.keypadNumber} icon="solar:phone-bold" />
        </ActionIcon>

        <ActionIcon
          type="button"
          className={classes.keypadButton}
          aria-label="clear"
          onClick={onClear}
        >
          <Icon icon="solar:eraser-bold" width="22" height="22" />
        </ActionIcon>
      </SimpleGrid>

      <Group justify="center" mt="sm">
        <Switch
          size="sm"
          checked={anonymousCall}
          onChange={(event) => onAnonymousCallChange(event.currentTarget.checked)}
          label="Anonymous call"
        />
      </Group>

      {/* {quickDialContacts.length > 0 ? (
        <Box mt="sm">
          <Text size="xs" c="dimmed" fw={500} mb={4}>
            Quick call
          </Text>
          <ScrollArea h={110} type="never">
            <Group gap={6}>
              {quickDialContacts.map((contact) => (
                <ActionIcon
                  key={`${contact.number}-${contact.name}`}
                  size={38}
                  radius="xl"
                  variant="light"
                  color="green"
                  aria-label={`quick-call-${contact.number}`}
                  onClick={() => onQuickCall(contact, anonymousCall)}
                >
                  <Icon icon="solar:phone-calling-rounded-bold" width={18} height={18} />
                </ActionIcon>
              ))}
            </Group>
          </ScrollArea>
        </Box>
      ) : null} */}
    </Box>
  );
}

export default PhoneKeyPad;
