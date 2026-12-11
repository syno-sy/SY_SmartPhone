import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, Group, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { deleteAlbum, type Album, type MediaItem } from '../../../stores/photosStore';
import { lpx } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { MediaGrid } from '../../MediaGrid/MediaGrid';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import classes from './Photos.module.css';

export default function AlbumDetailPage({
  title,
  items,
  album,
  onBack,
  onOpen,
  onAddPhotos,
}: {
  title: string;
  items: MediaItem[];
  album?: Album;
  onBack: () => void;
  onOpen: (item: MediaItem) => void;
  onAddPhotos?: () => void;
}) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  const remove = async () => {
    if (!album) return;
    const confirmed = await openConfirmModal({
      title: t('photos.deleteCollection'),
      description: t('photos.deleteAlbumConfirm', { name: album.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!confirmed) return;
    setDeleting(true);
    const ok = await deleteAlbum(album.id).catch(() => false);
    if (ok) {
      notifyAction('photos', t('apps.photos'), t('notify.deletedName', { name: album.name }));
      onBack();
    } else {
      setFailed(true);
      setDeleting(false);
    }
  };

  const showOptions = () =>
    openDrawer({
      title,
      icon: <Icon icon="solar:folder-with-files-bold" />,
      children: (
        <Stack gap="xs">
          <Button
            variant="light"
            leftSection={<Icon icon="solar:add-circle-bold" />}
            onClick={() => {
              closeDrawer();
              onAddPhotos?.();
            }}
          >
            {t('photos.addItems')}
          </Button>
          <Button
            variant="light"
            color="red"
            leftSection={<Icon icon="solar:trash-bin-trash-bold" />}
            onClick={() => {
              closeDrawer();
              void remove();
            }}
          >
            {t('photos.deleteCollectionAction')}
          </Button>
        </Stack>
      ),
    });

  return (
    <PhoneAppPage
      header={
        <Group className={classes.heading} wrap="nowrap" gap="sm">
          <BackButton onClick={onBack} disabled={deleting} />
          <Stack gap={2} miw={0} flex={1}>
            <Title order={1} className={classes.title} lineClamp={1}>
              {title}
            </Title>
            <Text c="dimmed" size="xs">
              {t('photos.itemCount', { count: items.length })}
            </Text>
          </Stack>
          {album && (
            <PillButton
              icon="solar:menu-dots-bold"
              onClick={showOptions}
              disabled={deleting}
              aria-label={t('photos.collectionOptions')}
            />
          )}
        </Group>
      }
    >
      {failed && (
        <Text c="red" size="sm" role="alert" mb="xs">
          {t('photos.actionFailed')}
        </Text>
      )}
      {items.length === 0 ? (
        <Stack className={classes.emptyState} align="center" gap={6}>
          <ThemeIcon variant="light" size={lpx(48)} radius="md">
            <Icon icon="solar:gallery-bold" style={{ width: lpx(24), height: lpx(24) }} />
          </ThemeIcon>
          <Text fw={700} size="sm" mt={6}>
            {t('photos.emptyCollection')}
          </Text>
          {album && (
            <Text c="dimmed" size="xs">
              {t('photos.emptyCollectionHint')}
            </Text>
          )}
        </Stack>
      ) : (
        <MediaGrid
          items={items}
          onPick={(item) => {
            if (!deleting) onOpen(item);
          }}
        />
      )}
    </PhoneAppPage>
  );
}
