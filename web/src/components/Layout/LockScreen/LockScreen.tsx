import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, SimpleGrid, Text } from '@mantine/core';
import classes from './LockScreen.module.css';

const DEFAULT_PIN_LENGTH = 6;

type LockScreenProps = {
  isVisible: boolean;
  hasPassword: boolean;
  pinLength?: number;
  onUnlockWithoutPassword: () => void;
  onUnlockWithPassword: (password: string) => boolean;
};

export default function LockScreen({
  isVisible,
  hasPassword,
  pinLength = DEFAULT_PIN_LENGTH,
  onUnlockWithoutPassword,
  onUnlockWithPassword,
}: LockScreenProps) {
  const [showPinEntry, setShowPinEntry] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const timeLabel = useMemo(
    () => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(now),
    [now]
  );

  const dateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).format(now),
    [now]
  );

  const effectivePinLength = useMemo(() => {
    const parsed = Number(pinLength);
    if (!Number.isFinite(parsed)) return DEFAULT_PIN_LENGTH;
    return Math.max(4, Math.min(8, Math.floor(parsed)));
  }, [pinLength]);

  useEffect(() => {
    if (hasPassword) return;
    setShowPinEntry(false);
    setInput('');
    setError('');
  }, [hasPassword]);

  useEffect(() => {
    if (!isVisible) {
      setShowPinEntry(false);
      setInput('');
      setError('');
    }
  }, [isVisible]);

  useEffect(() => {
    if (!hasPassword || !showPinEntry) return;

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
        resetPinEntry();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasPassword, showPinEntry, effectivePinLength, error]);

  function resetPinEntry() {
    setShowPinEntry(false);
    setInput('');
    setError('');
  }

  function tryUnlockPin(attempt: string) {
    const ok = onUnlockWithPassword(attempt);
    if (!ok) {
      setError('Incorrect PIN');
      setInput('');
      return false;
    }

    setInput('');
    setError('');
    return true;
  }

  function handleHomePress() {
    if (!hasPassword) {
      onUnlockWithoutPassword();
      return;
    }

    if (!showPinEntry) {
      setShowPinEntry(true);
      return;
    }

    resetPinEntry();
  }

  function appendDigit(digit: string) {
    setInput((prev) => {
      if (prev.length >= effectivePinLength) return prev;
      const next = `${prev}${digit}`.replace(/\D/g, '').slice(0, effectivePinLength);
      if (next.length === effectivePinLength) {
        window.setTimeout(() => {
          void tryUnlockPin(next);
        }, 0);
      }
      return next;
    });
    if (error) {
      setError('');
    }
  }

  function backspaceDigit() {
    setInput((prev) => prev.slice(0, -1));
    if (error) setError('');
  }

  const showPasscodeView = hasPassword && showPinEntry;

  return (
    <div className={classes.root}>
      <div className={classes.bottomBlock}>
        {showPasscodeView ? (
          <div className={classes.passcodePanel}>
            <Text mt={45}>Enter Passcode</Text>

            <div className={classes.passcodeDots}>
              {Array.from({ length: effectivePinLength }).map((_, index) => (
                <span
                  key={index}
                  className={`${classes.passcodeDot} ${index < input.length ? classes.passcodeDotFilled : ''}`}
                />
              ))}
            </div>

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
            </SimpleGrid>

            <Text className={classes.helperText}>{error}</Text>

            <Text className={classes.cancelText} onClick={resetPinEntry}>
              Cancel
            </Text>
          </div>
        ) : (
          <>
            <div className={classes.clockBlock}>
              {!showPasscodeView && (
                <>
                  <Text className={classes.time}>{timeLabel}</Text>
                  <Text className={classes.date}>{dateLabel}</Text>
                </>
              )}
            </div>
            <div className={classes.promptWrap}>
              <Text className={classes.promptText}>
                {hasPassword ? 'Press Home to enter PIN' : 'Press Home to open phone'}
              </Text>
            </div>
          </>
        )}

        <div
          className={classes.lockScreenHomeButton}
          onClick={handleHomePress}
          style={{ backgroundColor: '#ffffff', left: '50%' }}
        />
      </div>
    </div>
  );
}
