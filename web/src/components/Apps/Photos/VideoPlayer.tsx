import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Slider, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { formatDuration } from '../Message/attachments';
import classes from './Photos.module.css';

export type Playback = {
  src: string;
  time: number;
  playing: boolean;
  volume: number;
  muted: boolean;
};

export function VideoPlayer({
  src,
  playback,
  expanded = false,
}: {
  src: string;
  playback: RefObject<Playback | null>;
  expanded?: boolean;
}) {
  const { t } = useLocales();
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    const video = ref.current!;
    const saved = playback.current;
    if (saved?.src === src) {
      video.volume = saved.volume;
      video.muted = saved.muted;
      video.currentTime = saved.time;
      if (saved.playing) void video.play().catch(() => setPlaying(false));
    }
    return () => {
      playback.current = {
        src,
        time: video.currentTime,
        playing: !video.paused && !video.ended,
        volume: video.volume,
        muted: video.muted,
      };
      video.pause();
    };
  }, [src, playback]);

  function toggle() {
    const video = ref.current!;
    if (video.paused) void video.play().catch(() => setPlaying(false));
    else video.pause();
  }

  return (
    <div className={classes.player} data-expanded={expanded || undefined}>
      <video
        ref={ref}
        src={src}
        playsInline
        preload="metadata"
        aria-label={t('photos.video')}
        onClick={toggle}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
        onDurationChange={(e) =>
          setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)
        }
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onVolumeChange={(e) => setVolume(e.currentTarget.muted ? 0 : e.currentTarget.volume)}
      />
      <div
        className={classes.transport}
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        {failed ? (
          <Text size="sm" role="alert">
            {t('photos.mediaUnavailable')}
          </Text>
        ) : (
          <>
            <ActionIcon
              variant="white"
              radius="xl"
              c="black"
              aria-label={t(playing ? 'phone.pause' : 'phone.play')}
              onClick={toggle}
            >
              <Icon icon={playing ? 'solar:pause-bold' : 'solar:play-bold'} />
            </ActionIcon>
            <span>{formatDuration(time)}</span>
            <Slider
              flex={1}
              color="white"
              size="xs"
              thumbSize={12}
              label={formatDuration}
              thumbLabel={t('photos.seek')}
              min={0}
              max={duration || 1}
              disabled={!duration}
              step={0.01}
              value={time}
              onChange={(value) => {
                ref.current!.currentTime = value;
                setTime(value);
              }}
            />
            {expanded && (
              <>
                <span>{formatDuration(duration)}</span>
                <ActionIcon
                  variant="transparent"
                  c="white"
                  aria-label={t(volume ? 'controlCenter.mute' : 'controlCenter.unmute')}
                  onClick={() => {
                    const video = ref.current!;
                    video.muted = !!volume;
                    if (!video.volume) video.volume = 1;
                  }}
                >
                  <Icon icon={volume ? 'lucide:volume-2' : 'lucide:volume-x'} />
                </ActionIcon>
                <Slider
                  w="15%"
                  color="white"
                  size="xs"
                  thumbSize={12}
                  label={null}
                  thumbLabel={t('controlCenter.volume')}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(value) => {
                    ref.current!.muted = false;
                    ref.current!.volume = value;
                  }}
                />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
