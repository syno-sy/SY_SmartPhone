import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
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
import { createAlbum, usePhotosStore, type Album } from '../../../stores/photosStore';

type AlbumListPageProps = {
  onOpenAlbum: (album: Album) => void;
};

export default function AlbumListPage({ onOpenAlbum }: AlbumListPageProps) {
  const { t } = useLocales();
  const { openFormModal } = usePhoneModal();
  const { media, albums } = usePhotosStore();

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
      <Group justify="flex-end">
        <ActionIcon variant="light" size="lg" onClick={handleCreateAlbum}>
          <Icon icon="solar:add-circle-bold" width={24} height={24} />
        </ActionIcon>
      </Group>

      <ScrollArea h="calc(100% - 76px)" offsetScrollbars>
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
                onSelect={() => onOpenAlbum(album)}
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
  onSelect,
}: {
  album: Album;
  media: { id: string; src: string }[];
  onSelect: () => void;
}) {
  const { colorScheme } = useMantineColorScheme();
  const firstPhoto = album.photoIds[0] ? media.find((m) => m.id === album.photoIds[0]) : null;

  return (
    <UnstyledButton onClick={onSelect} style={{ width: '100%' }}>
      <Paper p="sm" withBorder radius="md">
        <Group gap="sm" wrap="nowrap">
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
          <Icon icon="solar:alt-arrow-right-linear" width={18} height={18} />
        </Group>
      </Paper>
    </UnstyledButton>
  );
}
