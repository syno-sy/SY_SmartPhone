import { useEffect } from 'react';
import { Action } from '@dnd-kit/core/dist/store';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Group, SimpleGrid, Switch, Text } from '@mantine/core';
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
  onAppendDigit,
  onBackspace,
  onClear,
  onCall,
  onAnonymousCallChange,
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
      <Group justify="space-between" mt="sm">
        <ActionIcon
          variant={anonymousCall ? 'filled' : 'subtle'}
          onClick={() => onAnonymousCallChange(!anonymousCall)}
        >
          <Icon icon="mdi:anonymous" width="18" height="18" />
        </ActionIcon>
        <ActionIcon type="button" variant="subtle" onClick={onClear} aria-label="clear">
          <Icon icon="solar:user-plus-bold" width="24" height="24" />
        </ActionIcon>
      </Group>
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

        <ActionIcon className={classes.keypadButtonGhost}></ActionIcon>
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
          onClick={onBackspace}
          aria-label="backspace"
        >
          <Icon icon="solar:backspace-broken" width="24" height="24" />
        </ActionIcon>
      </SimpleGrid>
    </Box>
  );
}

export default PhoneKeyPad;
