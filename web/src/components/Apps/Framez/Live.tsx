import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { useCameraFeed } from '../../../hooks/useCameraFeed';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { isEnvBrowser } from '../../../utils/misc';
import { useAppActive } from '../appActive';
import MessageAvatar from '../Message/MessageAvatar';
import { framez, previewId, samplePeople, type Person } from './api';
import { colors } from './People';
import classes from './Framez.module.css';

type Line = { key: number; username?: string; avatar?: string; text?: string; joined?: boolean };
type Signal =
  | { kind: 'offer' | 'answer' | 'stop' | 'join' | 'leave'; id: number; sdp?: string }
  | ({ kind: 'chat' } & Omit<Line, 'key'>)
  | { kind: 'heart'; hearts: number }
  | { kind: 'count'; count: number };
type Config = { iceServers: RTCIceServer[]; relayOnly: boolean };
type Start = { config: Config; host: Person; viewers: number; hearts: number };

let lineKey = 0;
const clock = (seconds: number) =>
  String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');

/** Go live with the selfie camera (no `id`), or watch the live video of the profile `id`. */
export function Live({ id, back }: { id?: number; back: () => void }) {
  const { t } = useLocales();
  const active = useAppActive();
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [front, setFront] = useState(true);
  // The host sees the camera first and starts broadcasting on "Go live".
  const [startedAt, setStartedAt] = useState(id ? Date.now() : 0);
  const [now, setNow] = useState(Date.now());
  const [host, setHost] = useState<Person>();
  const [connected, setConnected] = useState(false);
  const [viewers, setViewers] = useState(0);
  const [hearts, setHearts] = useState(0);
  const [floating, setFloating] = useState<number[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [comment, setComment] = useState('');
  const receive = useRef<(s: Signal) => void>(() => {});
  useNuiEvent<Signal>('framez:live', (s) => receive.current(s));
  useCameraFeed(canvas, { active: active && !id && !error, front });
  const live = startedAt > 0;

  useEffect(() => {
    if (!live || id) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live, id]);

  useEffect(() => {
    if (!active) {
      back();
      return;
    }
    if (!live) return;
    const peers = new Map<number, RTCPeerConnection>();
    let mounted = true;
    const stream = id ? undefined : canvas.current?.captureStream(24);
    const start = framez<Start>(
      'live',
      { id },
      {
        ok: true,
        config: { iceServers: [], relayOnly: false },
        host: samplePeople.find((p) => p.id === id),
        viewers: 13,
        hearts: 0,
      }
    );
    void start.then((r) => {
      if (!mounted) return;
      if (!r.config) return setError(r.error ?? 'framez.videoOff');
      setHost(r.host);
      setViewers(r.viewers ?? 0);
      setHearts(r.hearts ?? 0);
    });
    async function handle(s: Signal) {
      if (s.kind === 'chat')
        return setLines((old) => [...old.slice(-29), { ...s, key: ++lineKey }]);
      if (s.kind === 'heart') {
        setFloating((old) => [...old.slice(-19), ++lineKey]);
        return setHearts(s.hearts);
      }
      if (s.kind === 'count') return setViewers(s.count);
      const { config } = await start;
      if (!config || !mounted) return;
      if (s.kind === 'stop') return back();
      if (s.kind === 'leave') {
        peers.get(s.id)?.close();
        peers.delete(s.id);
        return;
      }
      if (s.kind === 'answer')
        return peers.get(s.id)?.setRemoteDescription({ type: 'answer', sdp: s.sdp });
      peers.get(s.id)?.close();
      const pc = new RTCPeerConnection({
        iceServers: config.iceServers,
        iceTransportPolicy: config.relayOnly ? 'relay' : 'all',
      });
      peers.set(s.id, pc);
      pc.onicecandidate = (event) => {
        if (!event.candidate && mounted && pc.localDescription)
          void framez('relay', { id: s.id, sdp: pc.localDescription.sdp }, { ok: true });
      };
      pc.ontrack = (e) => {
        if (video.current) video.current.srcObject = e.streams[0];
        setConnected(true);
      };
      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        await pc.setLocalDescription(await pc.createOffer());
      } else {
        await pc.setRemoteDescription({ type: 'offer', sdp: s.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
      }
    }
    receive.current = (s) =>
      void handle(s).catch(() => {
        if (mounted) setError('framez.errors.failed');
      });
    return () => {
      mounted = false;
      receive.current = () => {};
      stream?.getTracks().forEach((track) => track.stop());
      peers.forEach((pc) => pc.close());
      void start.then(() => framez('live', { stop: true }, { ok: true }));
    };
  }, [active, id, live]);

  async function say(data: { text?: string; heart?: boolean }) {
    const r = await framez('liveSay', { id, ...data }, { ok: true });
    // The browser preview has no server to send the comment back.
    if (r.ok && isEnvBrowser()) {
      const me = samplePeople.find((p) => p.id === previewId);
      receive.current(
        data.heart
          ? { kind: 'heart', hearts: hearts + 1 }
          : { kind: 'chat', username: me?.username, avatar: me?.avatar, text: data.text }
      );
    }
    return r.ok;
  }
  async function send() {
    const text = comment.trim();
    if (text && (await say({ text }))) setComment('');
  }

  const eye = (
    <Group gap={u(3)} wrap="nowrap">
      <Icon icon="solar:eye-bold" fontSize={u(13)} />
      <Text fz={u(11)} fw={650}>
        {viewers}
      </Text>
    </Group>
  );
  const flip = (
    <ActionIcon
      variant="transparent"
      c="white"
      size={u(34)}
      aria-label={t('framez.flipCamera')}
      onClick={() => setFront((value) => !value)}
    >
      <Icon icon="solar:camera-rotate-bold" fontSize={u(20)} />
    </ActionIcon>
  );
  const close = (
    <ActionIcon
      variant="subtle"
      c="white"
      radius="xl"
      size={u(30)}
      bg="#00000066"
      aria-label={t('framez.closeLive')}
      onClick={back}
    >
      <Icon icon="lucide:x" fontSize={u(16)} />
    </ActionIcon>
  );

  return (
    <Box className={classes.liveRoot}>
      {id ? (
        <video ref={video} autoPlay playsInline muted className={classes.liveStream} />
      ) : (
        <canvas ref={canvas} className={classes.liveStream} />
      )}

      <Group className={classes.liveTop} justify="space-between" wrap="nowrap">
        {id ? (
          <Group gap={u(8)} wrap="nowrap" miw={0}>
            <MessageAvatar size={26} src={host?.avatar} name={host?.username ?? ''} />
            <Text fw={650} fz={u(13)} truncate>
              {host?.displayName || host?.username}
            </Text>
            {host?.badge && (
              <Icon icon="solar:verified-check-bold" color={colors[host.badge]} fontSize={u(14)} />
            )}
            <Text component="span" className={classes.liveBadge}>
              {t('framez.live')}
            </Text>
            {eye}
          </Group>
        ) : live ? (
          <Group gap={u(8)} wrap="nowrap">
            <Text component="span" className={classes.liveBadge}>
              {t('framez.live')}
            </Text>
            <Text fz={u(11)} fw={650}>
              {clock(Math.max(0, Math.floor((now - startedAt) / 1000)))}
            </Text>
            {eye}
          </Group>
        ) : (
          <span />
        )}
        {!id && live ? (
          <Button size="compact-sm" radius="xl" color="#00000066" onClick={back}>
            {t('framez.endLive')}
          </Button>
        ) : (
          close
        )}
      </Group>

      {error ? (
        <Text className={classes.liveCenter} ta="center" px={u(24)}>
          {t(error)}
        </Text>
      ) : (
        id &&
        !connected && (
          <Stack className={classes.liveCenter} align="center" gap={u(8)}>
            <MessageAvatar size={64} src={host?.avatar} name={host?.username ?? ''} />
            <Text fz={u(12)} c="#ffffffb0">
              {t('framez.connecting')}
            </Text>
          </Stack>
        )
      )}

      {floating.map((key) => (
        <Icon
          key={key}
          icon="solar:heart-bold"
          color="#ed285c"
          fontSize={u(28)}
          className={classes.liveHeart}
          // Each heart drifts on its own path.
          style={{ '--drift': (key % 5) * 9 - 18 + 'px' } as CSSProperties}
          onAnimationEnd={() => setFloating((old) => old.filter((k) => k !== key))}
        />
      ))}

      <Stack className={classes.liveBottom} gap={u(10)}>
        {live && (
          <Stack gap={u(8)} className={classes.liveChat}>
            {lines.map((line) => (
              <Group key={line.key} gap={u(8)} wrap="nowrap" align="flex-start">
                <MessageAvatar size={26} src={line.avatar} name={line.username ?? ''} />
                {line.joined ? (
                  <Text fz={u(12)} mt={u(4)}>
                    <b>{line.username}</b> <span className={classes.dim}>{t('framez.joined')}</span>
                  </Text>
                ) : (
                  <Stack gap={0} miw={0}>
                    <Text fz={u(11)} fw={650} c="#ffffffb0">
                      {line.username}
                    </Text>
                    <Text fz={u(13)} style={{ overflowWrap: 'anywhere' }}>
                      {line.text}
                    </Text>
                  </Stack>
                )}
              </Group>
            ))}
          </Stack>
        )}
        {!live ? (
          <Stack align="center" gap={u(10)} pos="relative">
            <Text fz={u(12)} c="#ffffffb0">
              {t('framez.readyLive')}
            </Text>
            <Button
              radius="xl"
              color="white"
              c="black"
              leftSection={<Box className={classes.liveDot} />}
              onClick={() => setStartedAt(Date.now())}
            >
              {t('framez.goLive')}
            </Button>
            <Box pos="absolute" right={0} bottom={u(2)}>
              {flip}
            </Box>
          </Stack>
        ) : id ? (
          <Group gap={u(8)} wrap="nowrap">
            <TextInput
              flex={1}
              radius="xl"
              value={comment}
              maxLength={120}
              placeholder={t('framez.commentLive')}
              aria-label={t('framez.commentLive')}
              onChange={(e) => setComment(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void send();
              }}
              classNames={{ input: classes.liveInput }}
              rightSection={
                comment.trim() && (
                  <ActionIcon
                    radius="xl"
                    color="white"
                    c="black"
                    size={u(26)}
                    aria-label={t('framez.send')}
                    onClick={() => void send()}
                  >
                    <Icon icon="solar:plain-bold" fontSize={u(14)} />
                  </ActionIcon>
                )
              }
            />
            <ActionIcon
              radius="xl"
              size={u(36)}
              color="#ffffff1a"
              aria-label={t('framez.sendHeart')}
              onClick={() => void say({ heart: true })}
            >
              <Icon icon="solar:heart-bold" color="#ed285c" fontSize={u(20)} />
            </ActionIcon>
          </Group>
        ) : (
          <Group justify="space-between">
            <Group gap={u(4)}>
              <Icon icon="solar:heart-bold" color="#ed285c" fontSize={u(16)} />
              <Text fz={u(12)} fw={650}>
                {hearts}
              </Text>
            </Group>
            {flip}
          </Group>
        )}
      </Stack>
    </Box>
  );
}
