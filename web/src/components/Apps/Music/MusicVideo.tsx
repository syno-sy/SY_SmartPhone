import { useLayoutEffect, useRef } from 'react';
import { Box } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { PillButton } from '../../PillButton/PillButton';
import * as player from './player';
import css from './Music.module.css';

function VideoBox({ shown }: { shown: boolean }) {
  const { t } = useLocales();
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => player.mountVideo(root.current!), []);
  return (
    <Box className={css.video} data-shown={shown || undefined}>
      <div ref={root} className={css.videoFrame} />
      <span className={css.heroFade} />
      {shown && (
        <PillButton
          className={css.collapse}
          icon="solar:alt-arrow-down-linear"
          aria-label={t('music.close')}
          onClick={() => player.expand(false)}
        />
      )}
    </Box>
  );
}

/**
 * The YouTube player, mounted by PhoneLayout so a video song keeps playing when the app is
 * minimised, the phone is locked or put away. Over the Now Playing artwork while that page is
 * in front; otherwise hidden.
 */
export default function MusicVideo() {
  const { song, videoShown } = player.usePlayer();
  return song?.video ? <VideoBox shown={videoShown} /> : null;
}
