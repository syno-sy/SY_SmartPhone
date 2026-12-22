import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Group, Text, UnstyledButton } from '@mantine/core';
import { useClickOutside } from '@mantine/hooks';
import { useLocales } from '../../providers/LocaleProvider';
import { setIslandPill } from '../../stores/islandFlash';
import { musicControls, useNowPlaying } from '../../stores/nowPlaying';
import { phoneLength as u } from '../../theme/theme';
import { WAVE_BARS } from './Island/CallWave';
import css from './Island/ClockIsland.module.css';

/** The island's sound bars: they move while a song plays and rest when it pauses. */
function RhythmBars({ playing, large = false }: { playing: boolean; large?: boolean }) {
  return (
    <span
      className={css.rhythm}
      data-playing={playing || undefined}
      data-large={large || undefined}
      aria-hidden
    >
      {WAVE_BARS.map((style, i) => (
        <i key={i} style={style} />
      ))}
    </span>
  );
}

const format = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
/**
 * The music controls: the island pill (tap to expand), or with `island` unset a frosted card
 * for the lock screen and Control Center. `onOpen` makes the card's title open the Music app.
 */
export function MusicBar({
  island = false,
  onOpen,
  className,
}: {
  island?: boolean;
  onOpen?: () => void;
  /** Extra class for the card, e.g. Control Center's tile look. */
  className?: string;
}) {
  const { track, playing, position } = useNowPlaying();
  const { t } = useLocales();
  const controls = musicControls();
  const has = !!track;
  const [expanded, setExpanded] = useState(false);
  // A paused song leaves the island after 5 seconds; playing again brings it back.
  const [idle, setIdle] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(() => setExpanded(false));
  useEffect(() => {
    if (!has) setExpanded(false);
  }, [has]);
  useEffect(() => {
    setIdle(false);
    if (!island || playing || !has) return;
    const timer = window.setTimeout(() => setIdle(true), 5000);
    return () => window.clearTimeout(timer);
  }, [island, playing, has]);
  const hidden = idle && !expanded;
  useEffect(() => {
    if (!island || !has || hidden) return;
    setIslandPill('music', true);
    return () => setIslandPill('music', false);
  }, [island, has, hidden]);
  if (!track || !controls || (island && hidden)) return null;
  const label = t(playing ? 'music.pause' : 'music.play');
  const art = (size: number) =>
    track.artwork ? (
      <img alt="" src={track.artwork} className={css.musicArt} style={{ width: u(size) }} />
    ) : (
      <Icon icon="solar:music-note-2-bold" />
    );
  if (island && !expanded)
    return (
      <UnstyledButton
        className={css.mini}
        aria-label={t('music.controls')}
        title={track.title}
        onClick={() => setExpanded(true)}
      >
        {art(26)}
        <RhythmBars playing={playing} />
      </UnstyledButton>
    );
  const open = island
    ? () => {
        setExpanded(false);
        controls.open();
      }
    : onOpen;
  const info = (
    <Group wrap="nowrap" gap="sm">
      {art(46)}
      <Box flex={1} style={{ minWidth: 0 }}>
        <Text fw={700} size="sm" truncate>
          {track.title}
        </Text>
        <Text size="xs" c="gray.5" truncate>
          {track.artist}
        </Text>
      </Box>
    </Group>
  );
  const button = (icon: string, aria: string, size: number, onClick: () => void) => (
    <ActionIcon size={u(size)} variant="transparent" c="white" aria-label={aria} onClick={onClick}>
      <Icon icon={icon} />
    </ActionIcon>
  );
  return (
    <Box
      ref={island ? ref : undefined}
      className={island ? css.musicPanel : [css.musicCard, className].filter(Boolean).join(' ')}
      data-music-expanded={island ? '' : undefined}
      onPointerDown={island ? undefined : (e) => e.stopPropagation()}
    >
      <Group gap="sm" wrap="nowrap">
        {open ? (
          <UnstyledButton
            flex={1}
            style={{ minWidth: 0 }}
            aria-label={t('music.restore')}
            onClick={open}
          >
            {info}
          </UnstyledButton>
        ) : (
          <Box flex={1} style={{ minWidth: 0 }}>
            {info}
          </Box>
        )}
        <RhythmBars playing={playing} large />
      </Group>
      <Group gap="xs" wrap="nowrap" mt={u(12)} className={css.musicTimes}>
        <span>{format(position)}</span>
        <span className={css.musicTrack}>
          <span
            style={{
              width: `${track.duration ? Math.min(100, (position / track.duration) * 100) : 0}%`,
            }}
          />
        </span>
        <span>-{format(Math.max(0, track.duration - position))}</span>
      </Group>
      <Group justify="center" wrap="nowrap" gap="xl">
        {button('solar:skip-previous-bold', t('music.previous'), 40, controls.previous)}
        {button(playing ? 'solar:pause-bold' : 'solar:play-bold', label, 44, controls.toggle)}
        {button('solar:skip-next-bold', t('music.next'), 40, controls.next)}
      </Group>
    </Box>
  );
}
