import { useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Group, Stack, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { deleteMedia, type Album, type MediaItem } from '../../../stores/photosStore';
import { ensureSecureUrl } from '../../../utils/cdn';
import { notifyAction } from '../../../utils/notify';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton } from '../../PillButton/PillButton';
import { ImageEditor } from './ImageEditor';
import { MediaPreviewDialog } from './MediaPreviewDialog';
import { formatMediaDate } from './photoLibrary';
import { PhotoActionBar } from './usePhotoActions';
import { VideoPlayer, type Playback } from './VideoPlayer';
import classes from './Photos.module.css';

const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

export default function MediaDetailPage({
  initialId,
  items,
  albums,
  onBack,
}: {
  initialId: string;
  items: MediaItem[];
  albums: Album[];
  onBack: () => void;
}) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const [activeId, setActiveId] = useState(initialId);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState(false);
  const [editing, setEditing] = useState(false);
  const playback = useRef<Playback | null>(null);
  const swipeStart = useRef<number | null>(null);
  const index = Math.max(
    0,
    items.findIndex(({ id }) => id === activeId)
  );
  const item = items[index];

  const header = (title: string, subtitle?: string) => (
    <Group className={classes.viewerHeader} wrap="nowrap" justify="center">
      <BackButton className={classes.viewerBack} onClick={onBack} disabled={deleting} />
      <Stack gap={0} align="center" miw={0}>
        <Text className={classes.viewerDate} truncate>
          {title}
        </Text>
        {subtitle && <Text className={classes.viewerTime}>{subtitle}</Text>}
      </Stack>
      {item && (
        <Group className={classes.viewerActions} gap={4} wrap="nowrap">
          {item.type === 'image' && (
            <ActionIcon
              radius="xl"
              size="sm"
              variant="light"
              color="gray"
              aria-label={t('common.edit')}
              onClick={() => setEditing(true)}
            >
              <Icon icon="solar:pen-bold" width={14} height={14} />
            </ActionIcon>
          )}
          <ActionIcon
            size="sm"
            radius="xl"
            variant="light"
            color="gray"
            aria-label={t('photos.fullscreen')}
            onClick={() => setPreview(true)}
          >
            <Icon icon="lucide:maximize" width={14} height={14} />
          </ActionIcon>
        </Group>
      )}
    </Group>
  );

  if (!item) {
    return (
      <PhoneAppPage header={header(t('photos.media'))}>
        <Text className={classes.empty}>{t('photos.mediaUnavailable')}</Text>
      </PhoneAppPage>
    );
  }

  const remove = async () => {
    const confirmed = await openConfirmModal({
      title: t('photos.deleteItems'),
      description: t('photos.deleteItemsConfirm', { count: 1 }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!confirmed) return;
    setDeleting(true);
    setFailed(false);
    if (await deleteMedia(item.id).catch(() => false)) {
      notifyAction('photos', t('apps.photos'), t('notify.deletedCount', { count: 1 }));
      onBack();
    } else {
      setFailed(true);
      setDeleting(false);
    }
  };

  const goTo = (next: number) => {
    if (deleting || next < 0 || next >= items.length) return;
    setActiveId(items[next].id);
    setFailed(false);
  };

  const src = ensureSecureUrl(item.src);
  if (editing) return <ImageEditor onSaved={onBack} src={src} close={() => setEditing(false)} />;

  const unknown = t('photos.unknownDate');
  const day = formatMediaDate(item.createdAt, dayFormat, unknown);
  const time = formatMediaDate(item.createdAt, timeFormat, unknown);

  return (
    <PhoneAppPage
      scrollable={false}
      inlinePadding={0}
      bottomInset={72}
      header={header(day, time === unknown ? undefined : time)}
      footer={<PhotoActionBar items={[item]} albums={albums} busy={deleting} onDelete={remove} />}
    >
      {/* Swipe or arrow keys move between items. */}
      <Box
        className={classes.viewer}
        tabIndex={0}
        aria-label={t('photos.position', { index: index + 1, total: items.length })}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') goTo(index - 1);
          if (event.key === 'ArrowRight') goTo(index + 1);
        }}
        onPointerDown={(event) => {
          swipeStart.current = event.clientX;
        }}
        onPointerUp={(event) => {
          const start = swipeStart.current;
          swipeStart.current = null;
          if (start === null) return;
          const distance = event.clientX - start;
          if (Math.abs(distance) > 40) goTo(distance < 0 ? index + 1 : index - 1);
        }}
      >
        {item.type === 'video' ? (
          !preview && <VideoPlayer key={item.id} src={src} playback={playback} />
        ) : (
          <img src={src} alt={t('photos.image')} draggable={false} />
        )}
      </Box>
      {preview && (
        <MediaPreviewDialog
          playback={playback}
          src={src}
          type={item.type}
          close={() => setPreview(false)}
        />
      )}
      {failed && (
        <Text c="red" size="sm" ta="center" role="alert">
          {t('photos.actionFailed')}
        </Text>
      )}
    </PhoneAppPage>
  );
}
