import { useCallback, useEffect, useRef, useState } from 'react';
import { appDefaults, notificationVolume, resolveAppId } from '../../appConfig';
import { useNuiEvent } from '../../hooks/useNuiEvent';
import { usePhoneTime } from '../../hooks/usePhoneTime';
import { useLocales } from '../../providers/LocaleProvider';
import { useVisibility } from '../../providers/VisibilityProvider';
import { upsertPhoneNotification } from '../../stores/notifications';
import { getPhoneUiConfigSnapshot, getPhoneVolume } from '../../stores/phoneUiConfig';
import { playVibrate } from '../../utils/vibrate';
import { NotificationCard } from './NotificationCard';
import classes from './Notification.module.css';

type NotifPayload = {
  id?: string | number;
  title: string;
  message: string;
  iconUrl?: string;
  durationMs?: number;
  appId?: string;
  app?: string;
  openApp?: string;
  notice?: boolean;
};

type NotifItem = {
  id: string;
  title: string;
  message: string;
  iconUrl?: string;
  appId: string | null;
  time: string;
};

/** Banner exit transition (0.32 s). */
const LEAVE_MS = 320;
/** Screen px the banner must be pushed up to dismiss it; less springs it back. */
const SWIPE_DISMISS = 40;
/** Movement (px) after which a press is a drag, not a tap. */
const DRAG_SLOP = 5;

type NotificationOpenIntent = {
  notificationId: string;
  appId: string | null;
};

type PhoneNotificationProps = {
  onNotificationOpen?: (intent: NotificationOpenIntent) => void;
};

const DEFAULT_DURATION = 5000;
const SOUND_COOLDOWN_MS = 250;

function makeId(payload?: NotifPayload) {
  const seed = payload?.id ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return String(seed);
}

function resolvePayloadAppId(payload: NotifPayload): string | null {
  return resolveAppId(payload.appId) ?? resolveAppId(payload.app) ?? resolveAppId(payload.openApp);
}

export default function PhoneNotification({ onNotificationOpen }: PhoneNotificationProps) {
  const { t } = useLocales();
  const { isPeekMode } = useVisibility();
  const { timeLabel } = usePhoneTime();
  const [visible, setVisible] = useState(false);
  const [banner, setBanner] = useState<NotifItem | null>(null);
  const [bannerState, setBannerState] = useState<'enter' | 'shown' | 'leave'>('enter');
  const timeoutsRef = useRef<Map<string, number>>(new Map());
  const dragStart = useRef<number | null>(null);
  const [dragY, setDragY] = useState<number | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const lastSoundAtRef = useRef<number>(0);
  const [audioReady, setAudioReady] = useState(false);

  const soundSrc = './sounds/phone_notification.mp3';

  useEffect(() => {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    audioCtxRef.current = new Ctx();

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(soundSrc);
        const arr = await res.arrayBuffer();
        const buf = await audioCtxRef.current!.decodeAudioData(arr);
        if (!cancelled) bufferRef.current = buf;
      } catch {}
    })();

    return () => {
      timeoutsRef.current.forEach((t) => window.clearTimeout(t));
      timeoutsRef.current.clear();

      audioCtxRef.current?.close?.();
      audioCtxRef.current = null;
      bufferRef.current = null;
    };
  }, [soundSrc]);

  useEffect(() => {
    if (audioReady) return;

    const unlock = async () => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;

      try {
        if (ctx.state !== 'running') await ctx.resume();
        setAudioReady(true);
      } catch {}
    };

    const onUserGesture = () => unlock();

    window.addEventListener('pointerdown', onUserGesture, { passive: true });
    window.addEventListener('keydown', onUserGesture);
    return () => {
      window.removeEventListener('pointerdown', onUserGesture as any);
      window.removeEventListener('keydown', onUserGesture);
    };
  }, [audioReady]);

  const playSound = (volume: number) => {
    if (!volume) return;
    const now = Date.now();
    if (now - lastSoundAtRef.current < SOUND_COOLDOWN_MS) return;
    lastSoundAtRef.current = now;

    const ctx = audioCtxRef.current;
    const buf = bufferRef.current;
    if (!ctx || !buf) return;

    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
    }

    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      src.onended = () => gain.disconnect();
      gain.gain.value = volume * getPhoneVolume();
      src.connect(gain);
      src.start(0);
    } catch {}
  };

  /** Runs fn after ms under one named timer, replacing any earlier one. */
  const later = (name: string, ms: number, fn: () => void) => {
    window.clearTimeout(timeoutsRef.current.get(name));
    timeoutsRef.current.set(name, window.setTimeout(fn, ms));
  };

  const add = useCallback(
    (payload: NotifPayload) => {
      const id = makeId(payload);
      const durationMs = payload.durationMs ?? DEFAULT_DURATION;
      const appId = resolvePayloadAppId(payload);
      const createdAt = Date.now();
      const title = payload.notice ? t(payload.title) : (payload.title ?? t('common.notification'));
      const message = payload.notice ? t(payload.message) : (payload.message ?? '');
      const config = getPhoneUiConfigSnapshot();
      const appMode = appId ? config.appNotifications[appId] : undefined;

      // Settings > Notifications: an app turned off shows nothing; "Close All" keeps them
      // in the Notification Center only.
      if (appDefaults(appId)?.notification === false || (!payload.notice && appMode === 'off'))
        return;
      const entry = { id, title, message, iconUrl: payload.iconUrl, appId, time: timeLabel };
      upsertPhoneNotification({ ...entry, createdAt });
      if (!payload.notice && config.notificationsOff) return;

      // One banner at a time. A new one replaces the current one.
      setBanner(entry);
      setBannerState('enter');
      later('enter', 30, () => setBannerState('shown'));
      later('leave', durationMs, () => {
        setBannerState('leave');
        later('remove', LEAVE_MS, () => setBanner(null));
      });

      // Silent mode buzzes once instead of ringing, like a real phone.
      if (config.quickControls.silentMode) playVibrate(1);
      else if (config.notificationSound && appMode !== 'silent')
        playSound(notificationVolume(appId));
    },
    [t, timeLabel]
  );

  useNuiEvent<any>('phoneNotification', (data) => {
    if (!data) return;
    if (data.visible === false) {
      setVisible(false);
      return;
    }

    setVisible(true);

    const iconUrl = typeof data.iconUrl === 'string' ? data.iconUrl : undefined;
    add({
      id: data.id,
      title: data.title ?? t('common.notification'),
      message: data.message ?? '',
      iconUrl: iconUrl && /^[\w-]+$/.test(iconUrl) ? `./img/apps/${iconUrl}.png` : iconUrl,
      durationMs: data.durationMs,
      appId: data.appId,
      app: data.app,
      openApp: data.openApp ?? data.path,
      notice: data.notice === true,
    });
  });

  // A closed phone only peeks: the lock screen shows the card under the clock instead.
  if (!banner || !visible || isPeekMode) return null;

  const dismiss = () => {
    setBannerState('leave');
    later('leave', LEAVE_MS, () => setBanner(null));
  };

  return (
    <div
      className={classes.bannerWrap}
      data-state={bannerState}
      data-dragging={dragY !== null || undefined}
      // Follows the finger: freely upwards, with resistance downwards.
      style={dragY !== null ? { transform: `translate(-50%, ${dragY}px)` } : undefined}
      onPointerDown={(event) => {
        dragStart.current = event.clientY;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (dragStart.current === null) return;
        const dy = event.clientY - dragStart.current;
        if (dragY === null && Math.abs(dy) < DRAG_SLOP) return;
        setDragY(dy < 0 ? dy : dy * 0.2);
      }}
      onPointerUp={() => {
        dragStart.current = null;
        if (dragY === null) return;
        // Let the click that follows this pointerup see the drag, then reset.
        window.setTimeout(() => setDragY(null), 0);
        if (dragY < -SWIPE_DISMISS) dismiss();
      }}
      onPointerCancel={() => {
        dragStart.current = null;
        setDragY(null);
      }}
      // On the wrapper, not the card: pointer capture sends the tap's click here.
      onClick={() => {
        if (dragY !== null) return;
        onNotificationOpen?.({ notificationId: banner.id, appId: banner.appId });
        dismiss();
      }}
    >
      <NotificationCard
        variant="banner"
        role="status"
        appId={banner.appId}
        iconUrl={banner.iconUrl}
        title={banner.title}
        message={banner.message}
        time={banner.time}
      />
    </div>
  );
}
