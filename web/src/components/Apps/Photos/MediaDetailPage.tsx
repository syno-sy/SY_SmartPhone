import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Stack,
  Text,
  UnstyledButton,
  useMantineColorScheme,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import {
  addPhotosToAlbum,
  createAlbum,
  deleteMedia,
  getNearbyPlayers,
  sendMediaToContact,
  shareMediaToNearby,
  usePhotosStore,
  type MediaItem,
} from '../../../stores/photosStore';
import { fetchNui } from '../../../utils/fetchNui';
import type { PhoneContact } from '../Phone/phone.types';
import SettingsModuleHeader from '../Settings/SettingsModuleHeader';

type MediaDetailPageProps = {
  item: MediaItem;
  onBack: () => void;
};

function normalizeContacts(value: unknown): PhoneContact[] {
  if (!Array.isArray(value)) return [];
  const normalized: PhoneContact[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const number = typeof e.number === 'string' ? e.number.trim() : '';
    if (!number) continue;
    normalized.push({
      name: typeof e.name === 'string' && e.name.trim() ? e.name.trim() : number,
      number,
    });
  }
  return normalized;
}

export default function MediaDetailPage({ item, onBack }: MediaDetailPageProps) {
  const { colorScheme } = useMantineColorScheme();
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { albums } = usePhotosStore();

  const handleShare = useCallback(() => {
    openDrawer({
      title: t('photos.share'),
      height: '50%',
      children: (
        <ShareDrawerContent mediaUrl={item.src} mediaType={item.type} onClose={closeDrawer} />
      ),
    });
  }, [item.src, item.type, openDrawer, closeDrawer, t]);

  const handleMessage = useCallback(() => {
    openDrawer({
      title: t('photos.sendToContact'),
      height: '55%',
      children: (
        <MessageDrawerContent mediaUrl={item.src} mediaType={item.type} onClose={closeDrawer} />
      ),
    });
  }, [item.src, item.type, openDrawer, closeDrawer, t]);

  const handleAdd = useCallback(() => {
    openDrawer({
      title: t('photos.addToAlbum'),
      height: '55%',
      children: <AddToAlbumDrawerContent photoId={item.id} albums={albums} onClose={closeDrawer} />,
    });
  }, [item.id, albums, openDrawer, closeDrawer, t]);

  const handleDelete = useCallback(async () => {
    const ok = await deleteMedia(item.id);
    if (ok) onBack();
  }, [item.id, onBack]);

  return (
    <Box
      h="100%"
      w="100%"
      bg={colorScheme === 'dark' ? 'black' : 'white'}
      style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
    >
      <SettingsModuleHeader title={t('photos.media')} onBack={onBack} />

      <Box
        style={{
          flex: 1,
          minHeight: 0,
          width: '100%',
          position: 'relative',
          padding: 8,
        }}
      >
        {item.type === 'image' ? (
          <Box
            component="img"
            src={item.src}
            alt=""
            style={{
              position: 'absolute',
              inset: 8,
              width: 'calc(100% - 16px)',
              height: 'calc(100% - 16px)',
              objectFit: 'contain',
            }}
          />
        ) : (
          <video
            src={item.src}
            controls
            autoPlay
            playsInline
            muted
            style={{
              position: 'absolute',
              inset: 8,
              width: 'calc(100% - 16px)',
              height: 'calc(100% - 16px)',
              objectFit: 'contain',
            }}
          />
        )}
      </Box>

      <Group
        grow
        px="md"
        py="sm"
        gap="xs"
        style={{
          flexShrink: 0,
          borderTop: `1px solid ${colorScheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'}`,
          backgroundColor: colorScheme === 'dark' ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.5)',
        }}
      >
        <ActionIcon variant="light" size="lg" onClick={handleShare} aria-label={t('photos.share')}>
          <Icon icon="solar:share-bold" width={22} height={22} />
        </ActionIcon>
        <ActionIcon
          variant="light"
          size="lg"
          onClick={handleMessage}
          aria-label={t('photos.message')}
        >
          <Icon icon="solar:chat-round-bold" width={22} height={22} />
        </ActionIcon>
        <ActionIcon variant="light" size="lg" onClick={handleAdd} aria-label={t('photos.add')}>
          <Icon icon="solar:add-circle-bold" width={22} height={22} />
        </ActionIcon>
        <ActionIcon
          variant="light"
          color="red"
          size="lg"
          onClick={handleDelete}
          aria-label={t('common.delete')}
        >
          <Icon icon="solar:trash-bin-trash-bold" width={22} height={22} />
        </ActionIcon>
      </Group>
    </Box>
  );
}

type ShareDrawerContentProps = {
  mediaUrl: string;
  mediaType: 'image' | 'video';
  onClose: () => void;
};

function ShareDrawerContent({ mediaUrl, mediaType, onClose }: ShareDrawerContentProps) {
  const { t } = useLocales();
  const [players, setPlayers] = useState<{ serverId: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getNearbyPlayers().then((list) => {
      if (active) {
        setPlayers(list);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleShareTo = useCallback(
    async (serverId: number) => {
      const ok = await shareMediaToNearby(serverId, mediaUrl, mediaType);
      if (ok) onClose();
    },
    [mediaUrl, mediaType, onClose]
  );

  return (
    <Box>
      {loading ? (
        <Text size="sm" c="dimmed">
          {t('common.loading')}
        </Text>
      ) : players.length === 0 ? (
        <Text size="sm" c="dimmed">
          {t('photos.noNearbyPlayers')}
        </Text>
      ) : (
        <Stack gap="xs">
          {players.map((p) => (
            <UnstyledButton
              key={p.serverId}
              onClick={() => handleShareTo(p.serverId)}
              style={{
                padding: 8,
                borderRadius: 8,
                background: 'var(--mantine-color-default-hover)',
              }}
            >
              <Group gap="sm">
                <Text size="sm" fw={500}>
                  {p.name}
                </Text>
                <Text size="xs" c="dimmed">
                  #{p.serverId}
                </Text>
              </Group>
            </UnstyledButton>
          ))}
        </Stack>
      )}
    </Box>
  );
}

type MessageDrawerContentProps = {
  mediaUrl: string;
  mediaType: 'image' | 'video';
  onClose: () => void;
};

function MessageDrawerContent({ mediaUrl, mediaType, onClose }: MessageDrawerContentProps) {
  const { t } = useLocales();
  const [contacts, setContacts] = useState<PhoneContact[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchNui<PhoneContact[]>('phone:getContacts', {}, []).then((raw) => {
      if (active) {
        setContacts(normalizeContacts(raw));
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSendTo = useCallback(
    async (phoneNumber: string) => {
      const ok = await sendMediaToContact(phoneNumber, mediaUrl, mediaType);
      if (ok) onClose();
    },
    [mediaUrl, mediaType, onClose]
  );

  return (
    <Box>
      {loading ? (
        <Text size="sm" c="dimmed">
          {t('common.loading')}
        </Text>
      ) : contacts.length === 0 ? (
        <Text size="sm" c="dimmed">
          {t('contacts.noContactsFound')}
        </Text>
      ) : (
        <Stack gap="xs">
          {contacts.map((c) => (
            <UnstyledButton
              key={c.number}
              onClick={() => handleSendTo(c.number)}
              style={{
                padding: 8,
                borderRadius: 8,
                background: 'var(--mantine-color-default-hover)',
              }}
            >
              <Group gap="sm">
                <Text size="sm" fw={500}>
                  {c.name}
                </Text>
                <Text size="xs" c="dimmed">
                  {c.number}
                </Text>
              </Group>
            </UnstyledButton>
          ))}
        </Stack>
      )}
    </Box>
  );
}

type AddToAlbumDrawerContentProps = {
  photoId: string;
  albums: { id: string; name: string }[];
  onClose: () => void;
};

function AddToAlbumDrawerContent({ photoId, albums, onClose }: AddToAlbumDrawerContentProps) {
  const { t } = useLocales();
  const { openFormModal } = usePhoneModal();
  const [creating, setCreating] = useState(false);

  const handleAddToExisting = useCallback(
    async (albumId: string) => {
      const ok = await addPhotosToAlbum(albumId, [photoId]);
      if (ok) onClose();
    },
    [photoId, onClose]
  );

  const handleCreateNew = useCallback(async () => {
    const result = await openFormModal({
      title: t('photos.createAlbum'),
      description: '',
      fields: [
        {
          key: 'name',
          label: t('photos.albumName'),
          placeholder: t('photos.albumName'),
          required: true,
        },
      ],
    });
    if (!result?.name?.trim()) return;
    setCreating(true);
    const albumId = await createAlbum(result.name.trim());
    setCreating(false);
    if (albumId) {
      await addPhotosToAlbum(albumId, [photoId]);
      onClose();
    }
  }, [photoId, openFormModal, t, onClose]);

  return (
    <Stack gap="md">
      <Button
        variant="light"
        leftSection={<Icon icon="solar:add-circle-bold" width={20} height={20} />}
        onClick={handleCreateNew}
        loading={creating}
      >
        {t('photos.createAlbum')}
      </Button>
      {albums.length > 0 && (
        <>
          <Text size="sm" c="dimmed">
            {t('photos.existingAlbums')}
          </Text>
          <Stack gap="xs">
            {albums.map((album) => (
              <UnstyledButton
                key={album.id}
                onClick={() => handleAddToExisting(album.id)}
                style={{
                  padding: 8,
                  borderRadius: 8,
                  background: 'var(--mantine-color-default-hover)',
                }}
              >
                <Text size="sm" fw={500}>
                  {album.name}
                </Text>
              </UnstyledButton>
            ))}
          </Stack>
        </>
      )}
    </Stack>
  );
}
