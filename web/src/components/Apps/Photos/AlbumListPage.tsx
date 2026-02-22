import { useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
  Button,
  Center,
  Group,
  Image,
  Paper,
  ScrollArea,
  Stack,
  Text,
  UnstyledButton,
  useMantineColorScheme,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { createAlbum, deleteAlbum, usePhotosStore, type Album } from '../../../stores/photosStore';

type AlbumListPageProps = {
  onOpenAlbum: (album: Album) => void;
};

export default function AlbumListPage({ onOpenAlbum }: AlbumListPageProps) {
  const { t } = useLocales();
  const { openFormModal } = usePhoneModal();
  const { media, albums } = usePhotosStore();
  const [isEditMode, setIsEditMode] = useState(false);

  const handleCreateAlbum = async () => {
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
    if (result?.name?.trim()) {
      await createAlbum(result.name.trim());
    }
  };

  return (
    <Box h="100%" w="100%">
      <Group justify="space-between" gap="xs" mt={'sm'}>
        <Button
          size="xs"
          variant={isEditMode ? 'filled' : 'light'}
          onClick={() => setIsEditMode((prev) => !prev)}
          aria-label={t('contacts.edit')}
        >
          Edit
        </Button>
        <ActionIcon variant="light" size="lg" onClick={handleCreateAlbum}>
          <Icon icon="solar:add-circle-bold" width={24} height={24} />
        </ActionIcon>
      </Group>

      <ScrollArea h="calc(100% - 76px)" offsetScrollbars mt={5}>
        {albums.length === 0 ? (
          <Center py="xl">
            <Text size="sm" c="dimmed">
              {t('photos.noAlbums')}
            </Text>
          </Center>
        ) : (
          <Stack gap="xs">
            {albums.map((album) => (
              <AlbumRow
                key={album.id}
                album={album}
                media={media}
                isEditMode={isEditMode}
                onSelect={() => onOpenAlbum(album)}
                onRemove={() => void deleteAlbum(album.id)}
                t={t}
              />
            ))}
          </Stack>
        )}
      </ScrollArea>
    </Box>
  );
}

function AlbumRow({
  album,
  media,
  isEditMode,
  onSelect,
  onRemove,
  t,
}: {
  album: Album;
  media: { id: string; src: string }[];
  isEditMode: boolean;
  onSelect: () => void;
  onRemove: () => void;
  t: (key: string) => string;
}) {
  const { colorScheme } = useMantineColorScheme();
  const firstPhoto = album.photoIds[0] ? media.find((m) => m.id === album.photoIds[0]) : null;

  return (
    <UnstyledButton onClick={onSelect} style={{ width: '100%' }}>
      <Paper p="sm" withBorder>
        <Group gap="sm" wrap="nowrap" justify="space-between">
          <Box
            w={56}
            h={56}
            style={{
              borderRadius: 8,
              overflow: 'hidden',
              backgroundColor:
                colorScheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
            }}
          >
            {firstPhoto ? (
              <Image src={firstPhoto.src} alt="" w="100%" h="100%" fit="cover" />
            ) : (
              <Center w="100%" h="100%">
                <Icon icon="solar:gallery-bold" width={24} height={24} opacity={0.5} />
              </Center>
            )}
          </Box>
          <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
            <Text fw={500} truncate>
              {album.name}
            </Text>
            <Text size="xs" c="dimmed">
              {album.photoIds.length} {album.photoIds.length === 1 ? 'photo' : 'photos'}
            </Text>
          </Stack>
          <Group gap="xs" onClick={(e) => e.stopPropagation()}>
            {isEditMode ? (
              <ActionIcon
                variant="subtle"
                color="red"
                size="sm"
                onClick={onRemove}
                aria-label={t('common.delete')}
              >
                <Icon icon="solar:trash-bin-trash-bold" width={18} height={18} />
              </ActionIcon>
            ) : (
              <Icon icon="solar:alt-arrow-right-linear" width={18} height={18} />
            )}
          </Group>
        </Group>
      </Paper>
    </UnstyledButton>
  );
}
