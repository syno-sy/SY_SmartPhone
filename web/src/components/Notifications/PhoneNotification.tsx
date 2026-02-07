import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar, Flex, Group, Paper, Stack, Text, Transition } from '@mantine/core';
import { useNuiEvent } from '../../hooks/useNuiEvent';
import classes from './Notification.module.css';
type NotifPayload = {
    id?: string | number;
    title: string;
    message: string;
    iconUrl?: string;
    durationMs?: number;
};
type NotifItem = {
    id: string;
    title: string;
    message: string;
    iconUrl?: string;
    createdAt: number;
    durationMs: number;
};
const DEFAULT_DURATION = 5000;
const MAX_STACK = 4;
const SOUND_COOLDOWN_MS = 250;
function makeId(payload?: NotifPayload) {
    const seed = payload?.id ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    return String(seed);
}
export default function PhoneNotification() {
    const [visible, setVisible] = useState(false);
    const [items, setItems] = useState<NotifItem[]>([]);
    const timeoutsRef = useRef<Map<string, number>>(new Map());
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const lastSoundAtRef = useRef<number>(0);
    const [audioReady, setAudioReady] = useState(false);
    const soundSrc = useMemo(() => new URL('../../../sounds/phone_notification.mp3', import.meta.url).href, []);
    useEffect(() => {
        audioRef.current = new Audio(soundSrc);
        audioRef.current.preload = 'auto';
        audioRef.current.load();
        audioRef.current.volume = 0.6;
        return () => {
            timeoutsRef.current.forEach((t) => window.clearTimeout(t));
            timeoutsRef.current.clear();
            audioRef.current = null;
        };
    }, [soundSrc]);
    useEffect(() => {
        if (audioReady)
            return undefined;
        const unlock = async () => {
            const audio = audioRef.current;
            if (!audio)
                return;
            try {
                audio.currentTime = 0;
                await audio.play();
                audio.pause();
                audio.currentTime = 0;
                setAudioReady(true);
            }
            catch {
            }
        };
        const onUserGesture = () => {
            unlock();
        };
        window.addEventListener('pointerdown', onUserGesture);
        window.addEventListener('keydown', onUserGesture);
        return () => {
            window.removeEventListener('pointerdown', onUserGesture);
            window.removeEventListener('keydown', onUserGesture);
        };
    }, [audioReady]);
    const playSound = async () => {
        const now = Date.now();
        if (now - lastSoundAtRef.current < SOUND_COOLDOWN_MS)
            return;
        lastSoundAtRef.current = now;
        const audio = audioRef.current;
        if (!audio)
            return;
        try {
            audio.currentTime = 0;
            await audio.play();
        }
        catch {
        }
    };
    const remove = (id: string) => {
        const t = timeoutsRef.current.get(id);
        if (t)
            window.clearTimeout(t);
        timeoutsRef.current.delete(id);
        setItems((prev) => prev.filter((n) => n.id !== id));
    };
    const add = (payload: NotifPayload) => {
        const id = makeId(payload);
        const durationMs = payload.durationMs ?? DEFAULT_DURATION;
        setItems((prev) => {
            const next: NotifItem[] = [
                {
                    id,
                    title: payload.title ?? 'Notification',
                    message: payload.message ?? '',
                    iconUrl: payload.iconUrl,
                    createdAt: Date.now(),
                    durationMs,
                },
                ...prev,
            ];
            return next.slice(0, MAX_STACK);
        });
        const timeoutId = window.setTimeout(() => remove(id), durationMs);
        timeoutsRef.current.set(id, timeoutId);
        playSound();
    };
    useNuiEvent<any>('phoneNotification', (data) => {
        if (!data)
            return;
        if (data.visible === false)
            return;
        setVisible(data.visible);
        add({
            id: data.id,
            title: data.title ?? 'Notification',
            message: data.message ?? '',
            iconUrl: data.iconUrl,
            durationMs: data.durationMs,
        });
    });
    if (items.length === 0)
        return null;
    return (visible && (<div className={classes.stackRoot}>
        <Transition mounted={visible} transition="fade-down" duration={400} timingFunction="ease">
          {(styles) => (<Stack gap={2} style={{ ...styles, zIndex: 999999999999 }}>
              {items.map((n) => (<Paper key={n.id} mx={5} w="97%" p="xs" className={classes.notificationContainer}>
                  <Group align="flex-start" wrap="nowrap">
                    <Avatar src={n.iconUrl} radius="xl"/>
                    <Flex direction="column" style={{ flex: 1 }}>
                      <Text fw={700} size="sm" lineClamp={1}>
                        {n.title}
                      </Text>
                      <Text size="xs" c="dimmed" lineClamp={2}>
                        {n.message}
                      </Text>
                    </Flex>
                  </Group>
                </Paper>))}
            </Stack>)}
        </Transition>
      </div>));
}
