import { useState, type RefObject } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Portal, Text } from '@mantine/core';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import {
  addMediaByUrl,
  fetchPhotosLibrary,
  usePhotosStore,
  type MediaType,
} from '../../../stores/photosStore';
import { GlassDialog } from '../../Glass/GlassDialog';
import { VideoPlayer, type Playback } from './VideoPlayer';
import classes from './Photos.module.css';

export function MediaPreviewDialog({
  playback,
  src,
  type,
  close,
}: {
  playback: RefObject<Playback | null>;
  src: string;
  type: MediaType;
  close: () => void;
}) {
  const { t } = useLocales();
  const clipboard = usePhoneClipboard();
  const { media } = usePhotosStore();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const inPhotos = saved || media.some((item) => item.src === src);

  async function save() {
    setSaving(true);
    setFailed(false);
    const ok = await addMediaByUrl(src, type).catch(() => false);
    setSaved(ok);
    setFailed(!ok);
    setSaving(false);
    if (ok) void fetchPhotosLibrary().catch(() => {});
  }

  return (
    <Portal>
      <GlassDialog
        opened
        onClose={close}
        classNames={{
          card: classes.previewCard,
          body: classes.previewBody,
          actions: classes.previewActions,
          action: classes.previewAction,
        }}
        styles={{ root: { position: 'fixed', background: '#090b12e8' } }}
        actions={[
          {
            label: t(clipboard.copied ? 'common.copied' : 'framez.copyLink'),
            onClick: () => void clipboard.copy(src),
          },
          {
            label: t(inPhotos ? 'photos.inLibrary' : 'framez.download'),
            disabled: inPhotos,
            loading: saving,
            onClick: () => void save(),
          },
          { label: t('common.done'), onClick: close, variant: 'primary' },
        ]}
      >
        <ActionIcon
          className={classes.previewClose}
          radius="xl"
          size="lg"
          color="dark"
          aria-label={t('common.close')}
          onClick={close}
        >
          <Icon icon="lucide:x" />
        </ActionIcon>
        {type === 'video' ? (
          <VideoPlayer src={src} playback={playback} expanded />
        ) : (
          <img src={src} alt={t('photos.image')} />
        )}
        {(failed || clipboard.error) && (
          <Text c="red" role="alert">
            {t(clipboard.error ? 'errors.copyMessageFailed' : 'photos.actionFailed')}
          </Text>
        )}
      </GlassDialog>
    </Portal>
  );
}
