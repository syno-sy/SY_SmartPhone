import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
  Group,
  Image,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { Glass } from '../../Glass';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import { useAppActive } from '../appActive';
import MessageAvatar from '../Message/MessageAvatar';
import { accountSheet } from './Account';
import { framez, samplePeople, type Person } from './api';
import { sendDm } from './Conversation';
import { Name, Row } from './People';
import { markSeen, type Story } from './Stories';
import classes from './Framez.module.css';

type Watcher = Person & { date: number };
/** Stories this phone already told the server it watched, so each view is sent once. */
const reported = new Set<number>();

export function Viewer({
  items,
  openProfile,
  start,
  back,
  me,
}: {
  openProfile: (id: number) => void;
  items: Story[];
  start: number;
  back: () => void;
  me?: number;
}) {
  const [index, setIndex] = useState(start);
  const item = items[index];
  function advance(step: number) {
    if (index + step >= items.length) return back();
    setIndex(Math.max(index + step, 0));
  }
  return (
    <Slide
      key={item.storyId}
      me={me}
      openProfile={() => openProfile(item.id)}
      openPerson={openProfile}
      item={item}
      group={items.filter((s) => s.id === item.id)}
      own={me === item.id}
      advance={advance}
      back={back}
    />
  );
}

function Slide({
  item,
  group,
  me,
  openProfile,
  openPerson,
  own,
  advance,
  back,
}: {
  item: Story;
  group: Story[];
  me?: number;
  openProfile: () => void;
  openPerson: (id: number) => void;
  own: boolean;
  advance: (step: number) => void;
  back: () => void;
}) {
  const { t } = useLocales();
  const active = useAppActive();
  const [reply, setReply] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [held, setHeld] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const pressed = useRef({ x: 0, y: 0, time: 0 });
  const [watchers, setWatchers] = useState<Watcher[] | null>(null);
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    if (!me || !ready || !active) return;
    markSeen(me, item.storyId);
    if (own || reported.has(item.storyId)) return;
    reported.add(item.storyId);
    void framez('storySeen', { id: item.storyId }, { ok: true });
  }, [me, own, ready, active, item.storyId]);
  useEffect(() => {
    if (!own) return;
    let mounted = true;
    const now = Math.floor(Date.now() / 1000);
    void framez<{ viewers: Watcher[] }>(
      'storyViewers',
      { id: item.storyId },
      {
        ok: true,
        viewers: samplePeople
          .filter((p) => !p.mine)
          .slice(0, 3)
          .map((p, i) => ({ ...p, date: now - 420 * (i + 1) - 3600 * i })),
      }
    ).then((r) => {
      if (mounted && r.ok) setWatchers(r.viewers ?? []);
    });
    return () => {
      mounted = false;
    };
  }, [own, item.storyId]);
  const paused = !active || held || focused || busy || !!reply || sheet;
  const current = group.indexOf(item);
  const ago = (date: number) => {
    const minutes = Math.max(1, Math.floor((Date.now() / 1000 - date) / 60));
    return t(minutes >= 60 ? 'framez.hours' : 'framez.minutes', {
      count: minutes >= 60 ? Math.floor(minutes / 60) : minutes,
    });
  };
  const placeholder = t('framez.reply', { name: item.username });
  useEffect(() => {
    const media = video.current;
    if (!media) return;
    if (paused) media.pause();
    else
      void media.play().catch(() => {
        if (!media.paused || media.error) setFailed(true);
      });
  }, [paused]);
  async function send() {
    if (!reply.trim() || busy) return;
    setBusy(true);
    const result = await sendDm(item.id, { body: reply.trim() });
    setBusy(false);
    if (result.ok) setReply('');
    setStatus(t(result.ok ? 'framez.replySent' : (result.error ?? 'framez.errors.failed')));
  }
  return (
    <Stack h="100%" gap={u(13)} px={u(6)} pb={u(31)}>
      <Box flex={1} mih={0} className={classes.viewer}>
        {failed ? (
          <Text ta="center" mt={u(140)}>
            {t('framez.unavailable')}
          </Text>
        ) : item.kind === 'image' ? (
          <Image
            src={item.src}
            alt={item.caption}
            h="100%"
            onLoad={() => setReady(true)}
            onError={() => setFailed(true)}
          />
        ) : (
          <video
            ref={video}
            src={item.src}
            onPlaying={() => setReady(true)}
            muted
            playsInline
            className={classes.stream}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration) setProgress(v.currentTime / v.duration);
            }}
            onEnded={() => advance(1)}
            onError={() => setFailed(true)}
          />
        )}
        <Group className={classes.tap} gap={0} wrap="nowrap">
          {[-1, 1].map((step) => (
            <UnstyledButton
              key={step}
              h="100%"
              flex={step < 0 ? 1 : 2}
              aria-label={t(step < 0 ? 'framez.previous' : 'framez.next')}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                pressed.current = { time: Date.now(), x: e.clientX, y: e.clientY };
                setHeld(true);
              }}
              onPointerCancel={() => setHeld(false)}
              onPointerUp={(e) => {
                setHeld(false);
                const { x, y, time } = pressed.current;
                const dx = e.clientX - x,
                  dy = e.clientY - y;
                if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) advance(dx < 0 ? 1 : -1);
                else if (Math.hypot(dx, dy) < 10 && Date.now() - time < 300) advance(step);
              }}
              onClick={(e) => {
                if (!e.detail) advance(step);
              }}
            />
          ))}
        </Group>
        <Stack className={classes.viewerHead} gap={u(12)}>
          <Group gap={u(4)} px={u(5)} wrap="nowrap">
            {group.map((s, i) => (
              <Box key={s.storyId} flex={1} className={classes.track}>
                <Box
                  h="100%"
                  bg="white"
                  style={{
                    transformOrigin: 'left',
                    transform: 'scaleX(' + (i < current ? 1 : i === current ? progress : 0) + ')',
                    animationPlayState: paused ? 'paused' : 'running',
                  }}
                  className={
                    i === current && ((ready && item.kind === 'image') || failed)
                      ? classes.timer
                      : undefined
                  }
                  onAnimationEnd={() => advance(1)}
                />
              </Box>
            ))}
          </Group>
          <Group wrap="nowrap" gap={u(10)}>
            <UnstyledButton miw={0} onClick={openProfile} aria-label={item.username}>
              <Group gap={u(10)} wrap="nowrap">
                <MessageAvatar src={item.avatar} name={item.username} size={40} />
                <Stack gap={0} miw={0}>
                  <Name person={item} />
                  <Text fz={u(12)}>{ago(item.date)}</Text>
                </Stack>
              </Group>
            </UnstyledButton>
            <ActionIcon
              aria-label={t('common.close')}
              onClick={back}
              ml="auto"
              radius="xl"
              size={u(40)}
              bg="#0007"
              c="white"
            >
              <Icon icon="lucide:x" fontSize={u(20)} />
            </ActionIcon>
          </Group>
        </Stack>
        {(status || item.caption) && (
          <Text className={classes.caption}>{status || item.caption}</Text>
        )}
      </Box>
      {own && (
        <Group px={u(6)}>
          <Glass px={u(16)} h={u(46)}>
            <UnstyledButton
              h="100%"
              c="white"
              disabled={!watchers?.length}
              onClick={() => setSheet(true)}
            >
              <Group gap={u(8)} wrap="nowrap">
                <Icon icon="solar:eye-bold" fontSize={u(20)} aria-hidden />
                <Text fz={u(15)} fw={600}>
                  {watchers?.length
                    ? t('framez.views', { count: watchers.length })
                    : t('framez.noViews')}
                </Text>
              </Group>
            </UnstyledButton>
          </Glass>
        </Group>
      )}
      <PhoneDrawer
        opened={sheet}
        onClose={() => setSheet(false)}
        title={t('framez.viewers')}
        styles={accountSheet}
      >
        <Stack gap={u(12)} pb={u(12)}>
          {watchers?.map((p) => (
            <Row
              key={p.id}
              person={p}
              detail={ago(p.date)}
              onClick={() => {
                setSheet(false);
                openPerson(p.id);
              }}
            />
          ))}
        </Stack>
      </PhoneDrawer>
      {!own && (
        <Group px={u(6)} wrap="nowrap" gap={u(8)}>
          <Glass flex={1} px={u(16)}>
            <TextInput
              variant="unstyled"
              aria-label={placeholder}
              placeholder={placeholder}
              value={reply}
              maxLength={500}
              disabled={busy}
              onChange={(e) => {
                setStatus('');
                setReply(e.currentTarget.value);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send();
              }}
            />
          </Glass>
          <ActionIcon
            size={u(46)}
            radius="xl"
            loading={busy}
            disabled={!reply.trim()}
            aria-label={t('framez.sendDm')}
            onClick={send}
          >
            <Icon icon="solar:plain-bold" fontSize={u(20)} />
          </ActionIcon>
        </Group>
      )}
    </Stack>
  );
}
