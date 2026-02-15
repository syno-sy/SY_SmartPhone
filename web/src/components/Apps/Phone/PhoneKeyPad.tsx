import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, SimpleGrid, Text } from '@mantine/core';
import classes from './Phone.module.css';

const DEFAULT_PIN_LENGTH = 12;
const pinLength = DEFAULT_PIN_LENGTH;

function PhoneKeyPad() {
  const [input, setInput] = useState('');
  const effectivePinLength = useMemo(() => {
    const parsed = Number(pinLength);
    if (!Number.isFinite(parsed)) return DEFAULT_PIN_LENGTH;
    return Math.max(4, Math.min(8, Math.floor(parsed)));
  }, [pinLength]);
  function appendDigit(digit: string) {
    setInput((prev) => {
      if (prev.length >= effectivePinLength) return prev;
      const next = `${prev}${digit}`.replace(/\D/g, '').slice(0, effectivePinLength);
      return next;
    });
  }

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key >= '0' && ev.key <= '9') {
        ev.preventDefault();
        appendDigit(ev.key);
        return;
      }

      if (ev.key === 'Backspace') {
        ev.preventDefault();
        backspaceDigit();
        return;
      }

      if (ev.key === 'Escape') {
        ev.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectivePinLength]);
  function backspaceDigit() {
    setInput((prev) => prev.slice(0, -1));
  }
  return (
    <Box mt={80}>
      <Text fw={500} size="40px" ta="center" mt="xs">
        {input === '' ? '0' : input}
      </Text>
      <SimpleGrid cols={3} spacing={14} className={classes.keypad}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <ActionIcon
            key={digit}
            type="button"
            className={classes.keypadButton}
            onClick={() => appendDigit(digit)}
            aria-label={`digit-${digit}`}
          >
            <span className={classes.keypadNumber}>{digit}</span>
          </ActionIcon>
        ))}

        <ActionIcon type="button" className={classes.keypadButtonGhost} aria-hidden>
          &nbsp;
        </ActionIcon>

        <ActionIcon
          type="button"
          className={classes.keypadButton}
          onClick={() => appendDigit('0')}
          aria-label="digit-0"
        >
          <span className={classes.keypadNumber}>0</span>
        </ActionIcon>

        <ActionIcon
          type="button"
          className={classes.keypadButton}
          onClick={backspaceDigit}
          aria-label="backspace"
        >
          <Icon icon="lucide:delete" width="24" height="24" />
        </ActionIcon>
        <ActionIcon type="button" className={classes.keypadButtonGhost} aria-hidden>
          &nbsp;
        </ActionIcon>
        <ActionIcon type="button" className={classes.keypadCallButton} aria-label="call">
          <Icon className={classes.keypadNumber} icon="solar:phone-bold" />
        </ActionIcon>
      </SimpleGrid>
    </Box>
  );
}

export default PhoneKeyPad;
