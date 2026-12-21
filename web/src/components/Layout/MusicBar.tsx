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
export function MusicBar({ island = false }: { island?: boolean }) {
  const { track, playing, position } = useNowPlaying();
  const { t } = useLocales();
  const controls = musicControls();
  const has = !!track;
  const [expanded, setExpanded] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(() => setExpanded(false));
  useEffect(() => {
    if (!has) setExpanded(false);
  }, [has]);
  useEffect(() => {
    if (!island || !has) return;
    setIslandPill('music', true);
    return () => setIslandPill('music', false);
  }, [island, has]);
  if (!track || !controls) return null;
  const label = t(playing ? 'music.pause' : 'music.play');
  const play = <Icon icon={playing ? 'solar:pause-bold' : 'solar:play-bold'} />;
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
  const transport = (
    <Group justify="center" wrap="nowrap" gap={island ? 'xl' : 0}>
      <ActionIcon
        size={u(island ? 40 : 32)}
        variant="transparent"
        c="white"
        aria-label={t('music.previous')}
        onClick={controls.previous}
      >
        <Icon icon="solar:skip-previous-bold" />
      </ActionIcon>
      <ActionIcon
        size={u(island ? 44 : 32)}
        variant="transparent"
        c="white"
        aria-label={label}
        onClick={controls.toggle}
      >
        {play}
      </ActionIcon>
      <ActionIcon
        size={u(island ? 40 : 32)}
        variant="transparent"
        c="white"
        aria-label={t('music.next')}
        onClick={controls.next}
      >
        <Icon icon="solar:skip-next-bold" />
      </ActionIcon>
    </Group>
  );
  if (island)
    return (
      <Box ref={ref} className={css.musicPanel} data-music-expanded="">
        <Group gap="sm" wrap="nowrap">
          <UnstyledButton
            flex={1}
            style={{ minWidth: 0 }}
            aria-label={t('music.restore')}
            onClick={() => {
              setExpanded(false);
              controls.open();
            }}
          >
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
          </UnstyledButton>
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
        {transport}
      </Box>
    );
  return (
    <Group
      mx="md"
      p="sm"
      gap="xs"
      wrap="nowrap"
      bg="#111b"
      c="white"
      style={{ borderRadius: u(24), backdropFilter: 'blur(16px)' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Text flex={1} truncate fw={600}>
        {track.title}
      </Text>
      {transport}
    </Group>
  );
}
