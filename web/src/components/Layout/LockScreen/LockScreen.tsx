import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Text, UnstyledButton } from '@mantine/core';
import { usePhoneTime } from '../../../hooks/usePhoneTime';
import { useLocales } from '../../../providers/LocaleProvider';
import { settings } from '../../../publicConfig';
import { flashIsland, useIslandFlash } from '../../../stores/islandFlash';
import { consumeFacePassTest, useFacePassTest } from '../../../stores/lockScreen';
import {
  clearPhoneNotifications,
  usePhoneNotifications,
  type PhoneNotificationEntry,
} from '../../../stores/notifications';
import { useMusicActive } from '../../../stores/nowPlaying';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { useHomeBarStyle } from '../../../stores/statusBar';
import { toggleTorch, useTorch } from '../../../stores/torch';
import { fetchNui } from '../../../utils/fetchNui';
import { lockClockStyle } from '../../../utils/lockClock';
import { NotificationCard, notificationTime } from '../../Notifications/NotificationCard';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { MusicBar } from '../MusicBar';
import classes from './LockScreen.module.css';

const DEFAULT_PIN_LENGTH = 6;
/** How far up (screen px) a drag must go to unlock. */
const SWIPE_UNLOCK = 100;
/** How long a wrong PIN stays red and shaking before the dots clear. */
const WRONG_PIN_MS = 600;
const KEYS = [
  ['1', ''],
  ['2', 'ABC'],
  ['3', 'DEF'],
  ['4', 'GHI'],
  ['5', 'JKL'],
  ['6', 'MNO'],
  ['7', 'PQRS'],
  ['8', 'TUV'],
  ['9', 'WXYZ'],
] as const;

/** Each tucked notification card sits 10u lower and is 5% smaller. At most two tucked cards are visible. */
const PILE_STEP_U = 10;
const PILE_DEPTH = 2;
const PILE_SCALE = 0.05;

/**
 * Cards that do not fit above the list's bottom edge are tucked behind the last card
 * that does, like a stacked deck, instead of being cut off. Recomputed on scroll.
 */
function pileCards(viewport: HTMLElement, slots: HTMLElement[]) {
  const u = parseFloat(getComputedStyle(viewport).getPropertyValue('--u')) || 1;
  const step = PILE_STEP_U * u;
  const limit = viewport.scrollTop + viewport.clientHeight - PILE_DEPTH * step;
  let last = 0;
  slots.forEach((slot, index) => {
    if (slot.offsetTop + slot.offsetHeight <= limit) last = index;
  });
  const anchor = slots[last];
  slots.forEach((slot, index) => {
    const { style } = slot;
    if (index <= last) {
      style.transform = style.opacity = style.clipPath = style.pointerEvents = '';
      style.zIndex = index === last ? '100' : '';
      delete slot.dataset.pile;
      return;
    }
    const depth = Math.min(index - last, PILE_DEPTH);
    style.clipPath = `inset(0 0 ${Math.max(0, slot.offsetHeight - anchor.offsetHeight)}px 0 round ${24 * u}px)`;
    style.transformOrigin = `center ${anchor.offsetHeight}px`;
    style.transform = `translateY(${anchor.offsetTop + depth * step - slot.offsetTop}px) scale(${1 - depth * PILE_SCALE})`;
    style.opacity = index - last > PILE_DEPTH ? '0' : String(1 - depth * 0.22);
    style.zIndex = String(100 - (index - last));
    style.pointerEvents = 'none';
    slot.dataset.pile = 'back';
  });
}

type NotificationOpenIntent = {
  notificationId: string;
  appId: string;
};

type LockScreenProps = {
  isVisible: boolean;
  hasPassword: boolean;
  pinLength?: number;
  onFacePass: () => void;
  onUnlockWithoutPassword: () => void;
  onUnlockWithPassword: (password: string) => boolean;
  onNotificationOpen: (intent: NotificationOpenIntent) => void;
  onOpenCamera: () => void;
};

export default function LockScreen({
  isVisible,
  hasPassword,
  pinLength = DEFAULT_PIN_LENGTH,
  onFacePass,
  onUnlockWithoutPassword,
  onUnlockWithPassword,
  onNotificationOpen,
  onOpenCamera,
}: LockScreenProps) {
  const [showPinEntry, setShowPinEntry] = useState(false);
  const [input, setInput] = useState('');
  const [wrong, setWrong] = useState(false);
  const swipeStart = useRef<number | null>(null);
  const [pendingNotificationIntent, setPendingNotificationIntent] =
    useState<NotificationOpenIntent | null>(null);
  const { t } = useLocales();
  const musicActive = useMusicActive();
  const homeBarStyle = useHomeBarStyle();
  const torchEnabled = useTorch();
  const notifications = usePhoneNotifications();
  const [clearArmed, setClearArmed] = useState(false);
  const ncViewport = useRef<HTMLDivElement>(null);
  const ncSlots = useRef<HTMLDivElement[]>([]);
  const repile = () => {
    if (ncViewport.current)
      pileCards(ncViewport.current, ncSlots.current.slice(0, notifications.length).filter(Boolean));
  };
  useLayoutEffect(repile, [notifications]);

  useEffect(() => {
    if (!clearArmed) return;
    const id = window.setTimeout(() => setClearArmed(false), 3000);
    return () => window.clearTimeout(id);
  }, [clearArmed]);
  const { hour12, timeLabel, dateLabel } = usePhoneTime();

  const effectivePinLength = useMemo(() => {
    const parsed = Number(pinLength);
    if (!Number.isFinite(parsed)) return DEFAULT_PIN_LENGTH;
    return Math.max(4, Math.min(8, Math.floor(parsed)));
  }, [pinLength]);

  useEffect(() => {
    if (hasPassword) return;
    setShowPinEntry(false);
    setInput('');
    setWrong(false);
    setPendingNotificationIntent(null);
  }, [hasPassword]);

  useEffect(() => {
    if (!isVisible) {
      setShowPinEntry(false);
      setInput('');
      setWrong(false);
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

    // Capture phase: Escape closes the keypad before the phone sees it.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [hasPassword, showPinEntry, effectivePinLength, wrong]);

  function resetPinEntry() {
    setShowPinEntry(false);
    setInput('');
    setWrong(false);
    setPendingNotificationIntent(null);
  }

  function tryUnlockPin(attempt: string) {
    const ok = onUnlockWithPassword(attempt);
    if (!ok) {
      setWrong(true);
      window.setTimeout(() => {
        setWrong(false);
        setInput('');
      }, WRONG_PIN_MS);
      return false;
    }

    if (settings.facePass && facePass) flashIsland('facePass', true);
    if (pendingNotificationIntent) {
      onNotificationOpen(pendingNotificationIntent);
      setPendingNotificationIntent(null);
    }

    setInput('');
    setWrong(false);
    return true;
  }

  const flash = useIslandFlash();
  const { facePass, homePassword, lockClock } = usePhoneUiConfigStore();
  const clockStyle = lockClockStyle(lockClock);
  const scan = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => () => scan.current?.abort(),
    [isVisible, facePass, homePassword, hasPassword]
  );

  const test = useFacePassTest();
  const runTest = useEffectEvent((masked: boolean) => {
    consumeFacePassTest();
    scan.current?.abort();
    resetPinEntry();
    void requestUnlock(null, masked);
  });

  useEffect(() => {
    if (!test || !isVisible || !hasPassword || !facePass) return;
    const timer = window.setTimeout(() => runTest(test.masked), 0);
    return () => window.clearTimeout(timer);
  }, [test, isVisible, hasPassword, facePass]);

  async function requestUnlock(intent: NotificationOpenIntent | null = null, masked = false) {
    if (scan.current && !scan.current.signal.aborted) return;
    if (settings.facePass && facePass) {
      const attempt = new AbortController();
      scan.current = attempt;
      const clearScan = flashIsland('scan', true);
      const timeout = new Promise<boolean>((resolve) => {
        const timer = window.setTimeout(() => resolve(false), 2000);
        attempt.signal.addEventListener('abort', () => {
          window.clearTimeout(timer);
          clearScan?.();
        });
      });
      const check = fetchNui<boolean>('lockScreen:facePass', {}, !masked).catch(() => false);
      const [matched] = await Promise.all([
        Promise.race([check, timeout]),
        new Promise((resolve) => window.setTimeout(resolve, 850)),
      ]);
      if (attempt.signal.aborted) return;
      flashIsland('facePass', matched === true);
      attempt.abort();
      if (matched === true) {
        onFacePass();
        if (intent) onNotificationOpen(intent);
        return;
      }
    }
    setPendingNotificationIntent(intent);
    setShowPinEntry(true);
  }

  function handleHomePress() {
    if (!hasPassword) {
      onUnlockWithoutPassword();
      return;
    }

    if (!showPinEntry) {
      void requestUnlock();
      return;
    }

    resetPinEntry();
  }

  function appendDigit(digit: string) {
    if (wrong) return;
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
  }

  function backspaceDigit() {
    if (!wrong) setInput((prev) => prev.slice(0, -1));
  }

  function handleNotificationPress(notification: PhoneNotificationEntry) {
    if (!notification.appId) return;

    const intent: NotificationOpenIntent = {
      notificationId: notification.id,
      appId: notification.appId,
    };

    if (hasPassword) {
      void requestUnlock(intent);
      setInput('');
      setWrong(false);
      return;
    }

    onNotificationOpen(intent);
    onUnlockWithoutPassword();
  }

  // The first tap reveals Clear. The second tap clears the list.
  function pressClear() {
    if (!clearArmed) {
      setClearArmed(true);
      return;
    }
    setClearArmed(false);
    setPendingNotificationIntent(null);
    clearPhoneNotifications();
  }

  function handleOpenCamera() {
    onOpenCamera();
  }

  const showPasscodeView = hasPassword && showPinEntry;

  return (
    <div
      className={classes.root}
      data-face-pass={
        ((flash?.kind === 'scan' || flash?.kind === 'facePass') && !flash.leaving) || undefined
      }
      onPointerDown={(event) => {
        swipeStart.current = showPasscodeView ? null : event.clientY;
      }}
      onPointerUp={(event) => {
        const start = swipeStart.current;
        swipeStart.current = null;
        if (start !== null && start - event.clientY > SWIPE_UNLOCK) handleHomePress();
      }}
    >
      <div className={classes.topBlock}>
        {!showPasscodeView && (
          <>
            <div className={classes.clockBlock}>
              <Text className={classes.date} style={{ ...clockStyle, fontWeight: undefined }}>
                {dateLabel}
              </Text>
              <Text className={classes.time} style={clockStyle} data-hour12={hour12 || undefined}>
                {timeLabel}
              </Text>
            </div>
          </>
        )}
      </div>

      {!showPasscodeView && (musicActive || notifications.length > 0) && (
        <section className={classes.nc} aria-label={t('lockScreen.notificationCenter')}>
          {musicActive && <MusicBar className={classes.music} />}
          {!!notifications.length && (
            <div className={classes.ncHead}>
              <Text className={classes.ncTitle}>{t('lockScreen.notificationCenter')}</Text>
              <UnstyledButton
                className={classes.ncClear}
                data-armed={clearArmed || undefined}
                aria-label={t('lockScreen.clearAll')}
                onClick={pressClear}
              >
                <Icon icon="lucide:x" className={classes.ncX} />
                <span className={classes.ncClearLabel}>{t('lockScreen.clear')}</span>
              </UnstyledButton>
            </div>
          )}
          <PhoneScrollArea
            className={classes.ncScroll}
            viewportRef={ncViewport}
            onScrollPositionChange={repile}
          >
            <div className={classes.ncList}>
              {notifications.map((notification, index) => (
                <div
                  key={notification.id}
                  className={classes.ncSlot}
                  ref={(node) => {
                    if (node) ncSlots.current[index] = node;
                  }}
                >
                  <NotificationCard
                    variant="frost"
                    className={classes.ncCard}
                    appId={notification.appId}
                    iconUrl={notification.iconUrl}
                    title={notification.title}
                    message={notification.message}
                    time={notification.time ?? notificationTime(notification.createdAt)}
                    role={notification.appId ? 'button' : undefined}
                    tabIndex={notification.appId ? 0 : undefined}
                    onClick={() => handleNotificationPress(notification)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter' && event.key !== ' ') return;
                      event.preventDefault();
                      handleNotificationPress(notification);
                    }}
                  />
                </div>
              ))}
            </div>
          </PhoneScrollArea>
        </section>
      )}

      <div className={classes.bottomBlock}>
        {showPasscodeView ? (
          <div className={classes.passcode}>
            <div className={classes.passcodeHead}>
              <Icon
                icon="solar:lock-keyhole-minimalistic-linear"
                className={classes.passcodeLock}
              />
              <Text className={classes.passcodeTitle}>{t('lockScreen.enterPasscode')}</Text>
              <div
                className={classes.passcodeDots}
                data-wrong={wrong || undefined}
                role="status"
                aria-label={wrong ? t('lockScreen.incorrectPin') : undefined}
              >
                {Array.from({ length: effectivePinLength }).map((_, index) => (
                  <span
                    key={index}
                    className={classes.passcodeDot}
                    data-filled={index < input.length || undefined}
                  />
                ))}
              </div>
            </div>

            <div className={classes.keypad}>
              {KEYS.map(([digit, letters]) => (
                <UnstyledButton
                  key={digit}
                  className={classes.key}
                  onClick={() => appendDigit(digit)}
                >
                  <span className={classes.keyNumber}>{digit}</span>
                  <span className={classes.keyLetters}>{letters || '\u00a0'}</span>
                </UnstyledButton>
              ))}
              <span />
              <UnstyledButton className={classes.key} onClick={() => appendDigit('0')}>
                <span className={classes.keyNumber}>0</span>
                <span className={classes.keyLetters}>{'\u00a0'}</span>
              </UnstyledButton>
              <UnstyledButton
                className={classes.keyAction}
                onClick={input.length > 0 ? backspaceDigit : resetPinEntry}
              >
                {t(input.length > 0 ? 'common.delete' : 'common.cancel')}
              </UnstyledButton>
            </div>
          </div>
        ) : (
          <>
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
                className={classes.quickActionButton}
                data-active={torchEnabled || undefined}
                aria-pressed={torchEnabled}
                onClick={() => void toggleTorch()}
                aria-label={t('lockScreen.toggleTorch')}
              >
                <Icon icon="mdi:flashlight" className={classes.torchIcon} />
              </button>

              <button
                type="button"
                className={classes.quickActionButton}
                onClick={handleOpenCamera}
                aria-label={t('lockScreen.openCamera')}
              >
                <Icon icon="ion:camera" className={classes.cameraIcon} />
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          className={classes.lockScreenHomeButton}
          data-dark={homeBarStyle === 'dark' || undefined}
          aria-label={t(
            hasPassword && settings.facePass && facePass
              ? 'settings.facePass'
              : hasPassword
                ? 'lockScreen.pressHomeForPin'
                : 'lockScreen.pressHomeToOpen'
          )}
          onClick={handleHomePress}
        />
      </div>
    </div>
  );
}
