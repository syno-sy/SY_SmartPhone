import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, SimpleGrid, Text } from '@mantine/core';
import {
  clearPhoneNotifications,
  removePhoneNotification,
  usePhoneNotifications,
  type PhoneNotificationEntry,
} from '../../../stores/notifications';
import classes from './LockScreen.module.css';

const DEFAULT_PIN_LENGTH = 6;

type NotificationOpenIntent = {
  notificationId: string;
  appId: string;
};

type LockScreenProps = {
  isVisible: boolean;
  hasPassword: boolean;
  pinLength?: number;
  onUnlockWithoutPassword: () => void;
  onUnlockWithPassword: (password: string) => boolean;
  onNotificationOpen: (intent: NotificationOpenIntent) => void;
  onOpenCamera: () => void;
  onToggleTorch: () => Promise<boolean>;
};

export default function LockScreen({
  isVisible,
  hasPassword,
  pinLength = DEFAULT_PIN_LENGTH,
  onUnlockWithoutPassword,
  onUnlockWithPassword,
  onNotificationOpen,
  onOpenCamera,
  onToggleTorch,
}: LockScreenProps) {
  const [showPinEntry, setShowPinEntry] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [pendingNotificationIntent, setPendingNotificationIntent] =
    useState<NotificationOpenIntent | null>(null);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const notifications = usePhoneNotifications();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const timeLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(now),
    [now]
  );

  const dateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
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
    setPendingNotificationIntent(null);
  }, [hasPassword]);

  useEffect(() => {
    if (!isVisible) {
      setShowPinEntry(false);
      setInput('');
      setError('');
      setPendingNotificationIntent(null);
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
    setPendingNotificationIntent(null);
  }

  function tryUnlockPin(attempt: string) {
    const ok = onUnlockWithPassword(attempt);
    if (!ok) {
      setError('Incorrect PIN');
      setInput('');
      return false;
    }

    if (pendingNotificationIntent) {
      onNotificationOpen(pendingNotificationIntent);
      setPendingNotificationIntent(null);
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

  function handleNotificationPress(notification: PhoneNotificationEntry) {
    if (!notification.appId) return;

    const intent: NotificationOpenIntent = {
      notificationId: notification.id,
      appId: notification.appId,
    };

    if (hasPassword) {
      setPendingNotificationIntent(intent);
      setShowPinEntry(true);
      setInput('');
      setError('');
      return;
    }

    onNotificationOpen(intent);
    onUnlockWithoutPassword();
  }

  function clearNotification(id: string) {
    if (pendingNotificationIntent?.notificationId === id) {
      setPendingNotificationIntent(null);
    }
    removePhoneNotification(id);
  }

  function clearAll() {
    setPendingNotificationIntent(null);
    clearPhoneNotifications();
  }

  function handleOpenCamera() {
    onOpenCamera();
  }

  function handleToggleTorch() {
    void onToggleTorch()
      .then((enabled) => {
        setTorchEnabled(enabled);
      })
      .catch(() => {});
  }

  const showPasscodeView = hasPassword && showPinEntry;

  return (
    <div className={classes.root}>
      <div className={classes.topBlock}>
        {!showPasscodeView && (
          <>
            <div className={classes.clockBlock}>
              <Text className={classes.date}>{dateLabel}</Text>
              <Text className={classes.time}>{timeLabel}</Text>
            </div>
          </>
        )}
      </div>

      <div className={classes.bottomBlock}>
        {showPasscodeView ? (
          <div className={classes.passcodePanel}>
            <Text mt={35}>Enter Passcode</Text>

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
          </div>
        ) : (
          <>
            {notifications.length > 0 && (
              <div className={classes.notificationsWrap}>
                <div className={classes.notificationsHeader}>
                  <Text className={classes.notificationsLabel}>Notifications</Text>
                  <button type="button" className={classes.clearAllButton} onClick={clearAll}>
                    Clear all
                  </button>
                </div>

                <div className={classes.notificationsList}>
                  {notifications.map((notification) => {
                    const canOpen = !!notification.appId;
                    return (
                      <div
                        key={notification.id}
                        className={`${classes.notificationCard} ${canOpen ? classes.notificationCardClickable : ''}`}
                        role={canOpen ? 'button' : undefined}
                        tabIndex={canOpen ? 0 : undefined}
                        onClick={() => {
                          if (canOpen) handleNotificationPress(notification);
                        }}
                        onKeyDown={(event) => {
                          if (!canOpen) return;
                          if (event.key !== 'Enter' && event.key !== ' ') return;
                          event.preventDefault();
                          handleNotificationPress(notification);
                        }}
                      >
                        <div className={classes.notificationBody}>
                          <img
                            src={notification.iconUrl || './img/app_details/default.png'}
                            alt=""
                            className={classes.notificationIcon}
                          />
                          <div className={classes.notificationTextBlock}>
                            <Text className={classes.notificationTitle} lineClamp={1}>
                              {notification.title}
                            </Text>
                            <Text className={classes.notificationMessage} lineClamp={2}>
                              {notification.message}
                            </Text>
                          </div>
                        </div>

                        <button
                          type="button"
                          className={classes.notificationClearButton}
                          onClick={(event) => {
                            event.stopPropagation();
                            clearNotification(notification.id);
                          }}
                          aria-label="Clear notification"
                        >
                          <Icon icon="lucide:x" width="14" height="14" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* <div className={classes.promptWrap}>
              <Text className={classes.promptText}>
                {hasPassword && pendingNotificationIntent
                  ? 'Enter PIN to open notification app'
                  : hasPassword
                    ? 'Press Home to enter PIN'
                    : 'Press Home to open phone'}
              </Text>
            </div> */}

            <div className={classes.quickActions}>
              <button
                type="button"
                className={`${classes.quickActionButton} ${torchEnabled ? classes.quickActionButtonActive : ''}`}
                onClick={handleToggleTorch}
                aria-label="Toggle torch"
              >
                <Icon icon="solar:flashlight-bold" width="20" height="20" />
              </button>

              <button
                type="button"
                className={classes.quickActionButton}
                onClick={handleOpenCamera}
                aria-label="Open camera"
              >
                <Icon icon="solar:camera-bold" width="20" height="20" />
              </button>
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
