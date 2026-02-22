import { useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
  Center,
  Group,
  Image,
  Paper,
  ScrollArea,
  SimpleGrid,
  Text,
  useMantineColorScheme,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { type MediaItem, usePhotosStore } from '../../../stores/photosStore';
import MediaDetailPage from './MediaDetailPage';

type AlbumDetailPageProps = {
  albumId: string;
  onBack: () => void;
  onAddPhotos: () => void;
};

export default function AlbumDetailPage({ albumId, onBack, onAddPhotos }: AlbumDetailPageProps) {
  const { colorScheme } = useMantineColorScheme();
  const { t } = useLocales();
  const { media, albums } = usePhotosStore();
  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null);

  const album = albums.find((a) => a.id === albumId);
  if (!album) return null;

  const albumMedia = album.photoIds
    .map((id) => media.find((m) => m.id === id))
    .filter((m): m is MediaItem => !!m);

  if (selectedItem) {
    return <MediaDetailPage item={selectedItem} onBack={() => setSelectedItem(null)} />;
  }

  return (
    <Box h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'}>
      <Group mb="sm" w="100%" h={28} justify="center" pos="relative">
        <ActionIcon variant="light" onClick={onBack} pos="absolute" left={0}>
          <Icon icon="solar:alt-arrow-left-linear" width={24} height={24} />
        </ActionIcon>
        <Text size="sm" fw={400} ta="center">
          {album.name}
        </Text>
        <ActionIcon variant="light" onClick={onAddPhotos} pos="absolute" right={0}>
          <Icon icon="solar:add-circle-bold" width={22} height={22} />
        </ActionIcon>
      </Group>

      <ScrollArea h="calc(100% - 52px)" offsetScrollbars>
        {albumMedia.length === 0 ? (
          <Center py="xl">
            <Text size="sm" c="dimmed">
              {t('photos.noPhotosInAlbum')}
            </Text>
          </Center>
        ) : (
          <SimpleGrid cols={3} spacing={4}>
            {albumMedia.map((item) => (
              <Paper
                key={item.id}
                withBorder={false}
                radius="sm"
                style={{
                  aspectRatio: '1',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  backgroundColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                }}
                onClick={() => setSelectedItem(item)}
              >
                {item.type === 'image' ? (
                  <Image src={item.src} alt="" w="100%" h="100%" fit="cover" />
                ) : (
                  <Box w="100%" h="100%" pos="relative" bg="dark.6">
                    <video
                      src={item.src}
                      muted
                      playsInline
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        pointerEvents: 'none',
                      }}
                    />
                    <Center pos="absolute" inset={0} style={{ pointerEvents: 'none' }}>
                      <Icon
                        icon="solar:play-circle-bold"
                        width={28}
                        height={28}
                        color="white"
                      />
                    </Center>
                  </Box>
                )}
              </Paper>
            ))}
          </SimpleGrid>
        )}
      </ScrollArea>
    </Box>
  );
}
