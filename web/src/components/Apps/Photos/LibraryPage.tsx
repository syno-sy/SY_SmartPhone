import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  Center,
  Image,
  Paper,
  ScrollArea,
  SimpleGrid,
  Text,
  useMantineColorScheme,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { type MediaItem, usePhotosStore } from '../../../stores/photosStore';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';

type FilterValue = 'all' | 'image' | 'video';

function filterMedia(media: MediaItem[], filter: FilterValue): MediaItem[] {
  if (filter === 'all') return media;
  return media.filter((m) => m.type === filter);
}

export default function LibraryPage() {
  const { colorScheme } = useMantineColorScheme();
  const { t } = useLocales();
  const { media } = usePhotosStore();

  const [filter, setFilter] = useState<FilterValue>('all');
  const filtered = useMemo(
    () => filterMedia(media, filter),
    [media, filter]
  );

  return (
    <Box h="100%" w="100%">
      <OffsetSegmentedControl
        fullWidth
        value={filter}
        onChange={(v) => setFilter(v as FilterValue)}
        data={[
          { label: t('photos.all'), value: 'all' },
          { label: t('photos.images'), value: 'image' },
          { label: t('photos.videos'), value: 'video' },
        ]}
        mb="sm"
        color={colorScheme === 'dark' ? 'gray' : 'blue'}
      />

      <ScrollArea h="calc(100% - 48px)" offsetScrollbars>
        {filtered.length === 0 ? (
          <Center py="xl">
            <Text size="sm" c="dimmed">
              {t('photos.noPhotos')}
            </Text>
          </Center>
        ) : (
          <SimpleGrid cols={3} spacing={4}>
            {filtered.map((item) => (
              <MediaThumb key={item.id} item={item} />
            ))}
          </SimpleGrid>
        )}
      </ScrollArea>
    </Box>
  );
}

function MediaThumb({ item }: { item: MediaItem }) {
  const { colorScheme } = useMantineColorScheme();

  return (
    <Paper
      withBorder={false}
      radius="sm"
      style={{
        aspectRatio: '1',
        overflow: 'hidden',
        backgroundColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
      }}
    >
      {item.type === 'image' ? (
        <Image src={item.src} alt="" w="100%" h="100%" fit="cover" />
      ) : (
        <Box w="100%" h="100%" pos="relative" bg="dark.6" style={{ overflow: 'hidden' }}>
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
          <Center
            pos="absolute"
            inset={0}
            style={{ pointerEvents: 'none' }}
          >
            <Icon icon="solar:play-circle-bold" width={32} height={32} color="white" />
          </Center>
        </Box>
      )}
    </Paper>
  );
}
