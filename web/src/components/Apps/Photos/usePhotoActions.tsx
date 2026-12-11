import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Box, Button, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import {
  addPhotosToAlbum,
  createAlbum,
  getNearbyPlayers,
  setFavourite,
  shareMediaToNearby,
  usePhotosStore,
  type Album,
  type MediaItem,
} from '../../../stores/photosStore';
import { notifyAction } from '../../../utils/notify';
import { useContactPicker } from '../../ContactPicker/ContactPicker';
import { GlassDock } from '../../Glass';
import { MediaPreview } from '../../MediaGrid/MediaGrid';
import { sendMessageTo } from '../Message/composeIntent';
import classes from './Photos.module.css';

export function useCreateCollection() {
  const { t } = useLocales();
  const { openFormModal } = usePhoneModal();

  return async () => {
    const result = await openFormModal({
      title: t('photos.createCollection'),
      description: '',
      confirmLabel: t('photos.create'),
      fields: [{ key: 'name', label: t('photos.collectionName'), required: true }],
    });
    if (!result?.name) return undefined;
    const id = await createAlbum(result.name).catch(() => null);
    if (!id) return null;
    notifyAction('photos', t('apps.photos'), t('notify.created', { name: result.name }));
    return { id, name: result.name };
  };
}

export function useAddToCollection(albums: Album[]) {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();

  return (photoIds: string[], onAdded?: () => void) => {
    openDrawer({
      title: t('photos.addToCollection'),
      description: t('photos.itemCount', { count: photoIds.length }),
      icon: <Icon icon="solar:folder-with-files-bold" />,
      height: '55%',
      children: (
        <CollectionChoices
          photoIds={photoIds}
          albums={albums}
          onAdded={() => {
            closeDrawer();
            onAdded?.();
          }}
        />
      ),
    });
  };
}

function CollectionChoices({
  photoIds,
  albums,
  onAdded,
}: {
  photoIds: string[];
  albums: Album[];
  onAdded: () => void;
}) {
  const { t } = useLocales();
  const promptCreate = useCreateCollection();
  const [choices, setChoices] = useState<Pick<Album, 'id' | 'name'>[]>(albums);
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { media, albums: stored } = usePhotosStore();
  const mediaById = new Map(media.map((item) => [item.id, item]));
  const photoIdsOf = (id: string) => stored.find((album) => album.id === id)?.photoIds ?? [];

  const add = async (album: Pick<Album, 'id' | 'name'>) => {
    setPending(album.id);
    setFailed(false);
    const ok = await addPhotosToAlbum(album.id, photoIds).catch(() => false);
    setPending(null);
    if (!ok) return setFailed(true);
    notifyAction('photos', t('apps.photos'), t('notify.addedTo', { name: album.name }));
    onAdded();
  };

  const create = async () => {
    setPending('create');
    setFailed(false);
    const album = await promptCreate();
    setPending(null);
    if (album) {
      setChoices((current) => [album, ...current]);
      await add(album);
    } else if (album === null) setFailed(true);
  };

  return (
    <Stack gap="xs">
      {failed && (
        <Text c="red" size="sm" role="alert">
          {t('photos.actionFailed')}
        </Text>
      )}
      <SimpleGrid cols={3} spacing="xs" verticalSpacing="sm">
        <UnstyledButton className={classes.album} onClick={create} disabled={pending !== null}>
          <Box className={classes.cover} data-new>
            <Icon icon="solar:add-circle-bold" />
          </Box>
          <Text component="span" size="xs" fw={600} c="blue" truncate display="block">
            {t('photos.newCollection')}
          </Text>
        </UnstyledButton>
        {choices.map((album) => {
          const ids = photoIdsOf(album.id);
          const coverId = ids.find((id) => mediaById.has(id));
          return (
            <UnstyledButton
              key={album.id}
              className={classes.album}
              onClick={() => void add(album)}
              disabled={pending !== null}
              aria-busy={pending === album.id || undefined}
            >
              <Box className={classes.cover}>
                <MediaPreview item={coverId ? mediaById.get(coverId) : undefined} />
              </Box>
              <Text component="span" size="xs" fw={600} truncate display="block">
                {album.name}
              </Text>
              <Text component="span" size="xs" c="dimmed" display="block">
                {t('photos.itemCount', { count: ids.length })}
              </Text>
            </UnstyledButton>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}

/**
 * Bottom bar of the photo viewer and of selection mode (codem): Share, Message, Add and
 * Favourite, with Delete as the round red button.
 */
export function PhotoActionBar({
  items,
  albums,
  busy,
  onDelete,
  onAdded,
}: {
  items: MediaItem[];
  albums: Album[];
  busy?: boolean;
  onDelete: () => void;
  onAdded?: () => void;
}) {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const pickContact = useContactPicker();
  const addToCollection = useAddToCollection(albums);
  const [failed, setFailed] = useState(false);
  const ids = items.map(({ id }) => id);
  const disabled = busy || items.length === 0;
  const favourite = items.length > 0 && items.every((item) => item.favourite);

  const shareNearby = () =>
    openDrawer({
      title: t('photos.shareNearby'),
      icon: <Icon icon="solar:share-bold" />,
      height: '55%',
      children: <NearbyChoices items={items} onSent={closeDrawer} />,
    });

  // One message per item, in order, so the chat gets them in the order they were picked.
  const sendToContact = () =>
    pickContact(async (contact) => {
      for (const item of items) {
        if (!(await sendMessageTo(contact.number, item.src, 'media').catch(() => false)))
          return false;
      }
      notifyAction('photos', t('apps.photos'), t('notify.sentTo', { name: contact.name }));
      return true;
    });

  const toggleFavourite = async () => {
    setFailed(false);
    const ok = await setFavourite(ids, !favourite).catch(() => false);
    setFailed(!ok);
    if (ok)
      notifyAction(
        'photos',
        t('apps.photos'),
        t(favourite ? 'notify.removedFromFavourites' : 'notify.addedToFavourites')
      );
  };

  const actions = [
    { icon: 'solar:share-bold', label: t('common.share'), onClick: shareNearby },
    {
      icon: 'solar:chat-round-dots-bold',
      label: t('phone.message'),
      onClick: sendToContact,
    },
    {
      icon: 'solar:folder-with-files-bold',
      label: t('photos.add'),
      onClick: () => addToCollection(ids, onAdded),
    },
    {
      icon: favourite ? 'solar:heart-bold' : 'solar:heart-linear',
      label: t('photos.favourite'),
      onClick: () => void toggleFavourite(),
      active: favourite,
    },
  ];

  return (
    <Box className={classes.toolbar}>
      {failed && (
        <Text c="red" size="xs" ta="center" role="alert" mb={4}>
          {t('photos.actionFailed')}
        </Text>
      )}
      <GlassDock
        className={classes.viewerDock}
        action={{
          icon: 'solar:trash-bin-trash-bold',
          label: t('common.delete'),
          color: 'var(--mantine-color-red-6)',
          onClick: onDelete,
          disabled,
        }}
        tools={actions.map((tool) => ({ ...tool, disabled }))}
      />
    </Box>
  );
}
/** Nearby players for an SDrop share. */
function NearbyChoices({ items, onSent }: { items: MediaItem[]; onSent: () => void }) {
  const { t } = useLocales();
  const [recipients, setRecipients] = useState<{ id: number; label: string }[] | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getNearbyPlayers()
      .then(
        (players) =>
          active &&
          setRecipients(players.map(({ serverId, name }) => ({ id: serverId, label: name })))
      )
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, []);

  const send = async (id: number, label: string) => {
    setPending(id);
    setFailed(false);
    let ok = true;
    // One request per item, in order, so they arrive in the order they were picked.
    for (const item of items) {
      if (!(await shareMediaToNearby(id, item.src, item.type).catch(() => false))) ok = false;
    }
    if (ok) {
      notifyAction('photos', t('apps.photos'), t('notify.sharedWith', { name: label }));
      onSent();
    } else {
      setPending(null);
      setFailed(true);
    }
  };

  return (
    <Stack gap="xs">
      {failed && (
        <Text c="red" size="sm" role="alert">
          {t('photos.actionFailed')}
        </Text>
      )}
      {!failed && !recipients && (
        <Text size="sm" c="dimmed">
          {t('common.loading')}
        </Text>
      )}
      {recipients?.length === 0 && (
        <Text size="sm" c="dimmed">
          {t('photos.noNearbyPlayers')}
        </Text>
      )}
      {recipients?.map(({ id, label }) => (
        <Button
          key={id}
          variant="default"
          justify="start"
          disabled={pending !== null}
          loading={pending === id}
          onClick={() => void send(id, label)}
        >
          {label}
        </Button>
      ))}
    </Stack>
  );
}
