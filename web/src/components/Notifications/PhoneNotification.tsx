import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar, Flex, Group, Paper, Stack, Text, Transition } from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { useNuiEvent } from '../../hooks/useNuiEvent';
import { upsertPhoneNotification } from '../../stores/notifications';
// import { debugData } from '../../utils/debugData';
import { fetchNui } from '../../utils/fetchNui';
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
};

type NotifItem = {
  id: string;
  title: string;
  message: string;
  iconUrl?: string;
  appId: string | null;
  createdAt: number;
  durationMs: number;
};

type NotificationOpenIntent = {
  notificationId: string;
  appId: string | null;
};

type PhoneNotificationProps = {
  onNotificationOpen?: (intent: NotificationOpenIntent) => void;
};

const DEFAULT_DURATION = 5000;
const MAX_STACK = 4;
const SOUND_COOLDOWN_MS = 250;

function makeId(payload?: NotifPayload) {
  const seed = payload?.id ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return String(seed);
}

function normalizeAppId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const next = value.trim().toLowerCase();
  return next.length > 0 ? next : null;
}

function resolvePayloadAppId(payload: NotifPayload): string | null {
  return (
    normalizeAppId(payload.appId) ?? normalizeAppId(payload.app) ?? normalizeAppId(payload.openApp)
  );
}

// debugData([
//   {
//     action: 'phoneNotification',
//     data: {
//       visible: true,
//       id: 'notif-1',
//       title: 'Settings',
//       message: 'Display brightness was changed',
//       iconUrl: 'settings',
//       appId: 'settings',
//       durationMs: 5000,
//     },
//   },
// ]);
//     {
//       action: 'phoneNotification',
//       data: {
//         visible: true,
//         id: 'notif-2',
//         title: 'Messages',
//         message: 'You received a new message',
//         iconUrl: './img/apps/messages.png',
//         appId: 'message',
//         durationMs: 7000,
//       },
//     },
//     {
//       action: 'phoneNotification',
//       data: {
//         visible: true,
//         id: 'notif-3',
//         title: 'Messages',
//         message: 'You received a new message',
//         iconUrl: './img/apps/messages.png',
//         appId: 'message',
//         durationMs: 7000,
//       },
//     },
//     {
//       action: 'phoneNotification',
//       data: {
//         visible: true,
//         id: 'notif-4',
//         title: 'Messages',
//         message: 'You received a new message',
//         iconUrl: './img/apps/messages.png',
//         appId: 'message',
//         durationMs: 7000,
//       },
//     },
//     {
//       action: 'phoneNotification',
//       data: {
//         visible: true,
//         id: 'notif-5',
//         title: 'Messages',
//         message: 'You received a new message',
//         iconUrl: './img/apps/messages.png',
//         appId: 'message',
//         durationMs: 7000,
//       },
//     },
//     {
//       action: 'phoneNotification',
//       data: {
//         visible: true,
//         id: 'notif-6',
//         title: 'Messages',
//         message: 'You received a new message',
//         iconUrl: './img/apps/messages.png',
//         appId: 'message',
//         durationMs: 7000,
//       },
//     },
//     {
//       action: 'phoneNotification',
//       data: {
//         visible: true,
//         id: 'notif-7',
//         title: 'Messages',
//         message: 'You received a new message',
//         iconUrl: './img/apps/messages.png',
//         appId: 'message',
//         durationMs: 7000,
//       },
//     },
//     {
//       action: 'phoneNotification',
//       data: {
//         visible: true,
//         id: 'notif-8',
//         title: 'Messages',
//         message: 'You received a new message',
//         iconUrl: './img/apps/messages.png',
//         appId: 'message',
//         durationMs: 7000,
//       },
//     },
//   ],
//   1200
// );

export default function PhoneNotification({ onNotificationOpen }: PhoneNotificationProps) {
  const { t } = useLocales();
  const [visible, setVisible] = useState(false);
  const [items, setItems] = useState<NotifItem[]>([]);
  const timeoutsRef = useRef<Map<string, number>>(new Map());

  const audioCtxRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const lastSoundAtRef = useRef<number>(0);
  const [audioReady, setAudioReady] = useState(false);

  const soundSrc = useMemo(() => new URL('', import.meta.url).href, []);

  useEffect(() => {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    audioCtxRef.current = new Ctx();

    gainRef.current = audioCtxRef.current.createGain();
    gainRef.current.gain.value = 0.6;
    gainRef.current.connect(audioCtxRef.current.destination);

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

      try {
        gainRef.current?.disconnect();
      } catch {}

      audioCtxRef.current?.close?.();
      audioCtxRef.current = null;
      gainRef.current = null;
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

  const playSound = () => {
    const now = Date.now();
    if (now - lastSoundAtRef.current < SOUND_COOLDOWN_MS) return;
    lastSoundAtRef.current = now;

    const ctx = audioCtxRef.current;
    const buf = bufferRef.current;
    const gain = gainRef.current;
    if (!ctx || !buf || !gain) return;

    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
    }

    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(gain);
      src.start(0);
    } catch {}
  };

  const remove = (id: string) => {
    const t = timeoutsRef.current.get(id);
    if (t) window.clearTimeout(t);
    timeoutsRef.current.delete(id);
    setItems((prev) => prev.filter((n) => n.id !== id));
  };

  const add = useCallback((payload: NotifPayload) => {
    const id = makeId(payload);
    const durationMs = payload.durationMs ?? DEFAULT_DURATION;
    const appId = resolvePayloadAppId(payload);
    const createdAt = Date.now();

    setItems((prev) => {
      const next: NotifItem[] = [
        {
          id,
          title: payload.title ?? t('common.notification'),
          message: payload.message ?? '',
          iconUrl: payload.iconUrl,
          appId,
          createdAt,
          durationMs,
        },
        ...prev,
      ];
      return next.slice(0, MAX_STACK);
    });

    upsertPhoneNotification({
      id,
      title: payload.title ?? t('common.notification'),
      message: payload.message ?? '',
      iconUrl: payload.iconUrl,
      appId,
      createdAt,
    });

    void fetchNui<{ ok: boolean }>(
      'phoneNotification:save',
      {
        id,
        title: payload.title ?? t('common.notification'),
        message: payload.message ?? '',
        iconUrl: payload.iconUrl,
        appId,
        createdAt,
      },
      { ok: true }
    ).catch(() => {});

    const timeoutId = window.setTimeout(() => remove(id), durationMs);
    timeoutsRef.current.set(id, timeoutId);

    playSound();
  }, [t]);

  useNuiEvent<any>('phoneNotification', (data) => {
    if (!data) return;
    if (data.visible === false) {
      setVisible(false);
      return;
    }

    setVisible(true);

    add({
      id: data.id,
      title: data.title ?? t('common.notification'),
      message: data.message ?? '',
      iconUrl: `./img/apps/${data.iconUrl}.png`,
      durationMs: data.durationMs,
      appId: data.appId,
      app: data.app,
      openApp: data.openApp,
    });
  });

  if (items.length === 0) return null;

  return (
    visible && (
      <div className={classes.stackRoot}>
        <Transition mounted={visible} transition="fade-down" duration={400} timingFunction="ease">
          {(styles) => (
            <Stack gap={2} style={{ ...styles, zIndex: 999999999999 }}>
              {items.map((n) => (
                <Paper
                  key={n.id}
                  mx={5}
                  w="97%"
                  p="xs"
                  className={classes.notificationContainer}
                  onClick={() =>
                    onNotificationOpen?.({
                      notificationId: n.id,
                      appId: n.appId,
                    })
                  }
                >
                  <Group align="flex-start" wrap="nowrap">
                    <Avatar src={n.iconUrl} radius="xl" />
                    <Flex direction="column" style={{ flex: 1 }}>
                      <Text fw={700} c={'white'} size="sm" lineClamp={1}>
                        {n.title}
                      </Text>
                      <Text size="xs" c="dimmed" lineClamp={2}>
                        {n.message}
                      </Text>
                    </Flex>
                  </Group>
                </Paper>
              ))}
            </Stack>
          )}
        </Transition>
      </div>
    )
  );
}
