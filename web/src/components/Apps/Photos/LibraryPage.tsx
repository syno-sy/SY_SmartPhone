import { useCallback, useMemo, useState } from 'react';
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
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import {
  addMediaByUrl,
  usePhotosStore,
  type MediaItem,
} from '../../../stores/photosStore';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import MediaDetailPage from './MediaDetailPage';

type FilterValue = 'all' | 'image' | 'video';

const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm', '.avi', '.mkv', '.m4v'];

function detectMediaTypeFromUrl(url: string): 'image' | 'video' {
  const lower = url.toLowerCase();
  const hasVideo = VIDEO_EXTENSIONS.some((ext) => lower.includes(ext));
  return hasVideo ? 'video' : 'image';
}

function filterMedia(media: MediaItem[], filter: FilterValue): MediaItem[] {
  if (filter === 'all') return media;
  return media.filter((m) => m.type === filter);
}

export default function LibraryPage() {
  const { colorScheme } = useMantineColorScheme();
  const { t } = useLocales();
  const { openFormModal } = usePhoneModal();
  const { media } = usePhotosStore();

  const [filter, setFilter] = useState<FilterValue>('all');
  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null);
  const filtered = useMemo(() => filterMedia(media, filter), [media, filter]);

  const handleAddByUrl = useCallback(async () => {
    const result = await openFormModal({
      title: t('photos.addByUrl'),
      description: t('photos.addByUrlDescription'),
      fields: [
        {
          key: 'url',
          label: t('photos.url'),
          placeholder: 'https://example.com/image.jpg',
          required: true,
          type: 'url',
        },
      ],
    });
    if (result?.url?.trim()) {
      const type = detectMediaTypeFromUrl(result.url.trim());
      await addMediaByUrl(result.url.trim(), type);
    }
  }, [openFormModal, t]);

  if (selectedItem) {
    return <MediaDetailPage item={selectedItem} onBack={() => setSelectedItem(null)} />;
  }

  return (
    <Box h="100%" w="100%">
      <Group justify="space-between" mb="sm" wrap="nowrap">
        <Box style={{ flex: 1 }}>
          <OffsetSegmentedControl
            fullWidth
            value={filter}
            onChange={(v) => setFilter(v as FilterValue)}
            data={[
              { label: t('photos.all'), value: 'all' },
              { label: t('photos.images'), value: 'image' },
              { label: t('photos.videos'), value: 'video' },
            ]}
            color={colorScheme === 'dark' ? 'gray' : 'blue'}
          />
        </Box>
        <ActionIcon
          variant="light"
          size="lg"
          onClick={handleAddByUrl}
          aria-label={t('photos.add')}
        >
          <Icon icon="solar:add-circle-bold" width={24} height={24} />
        </ActionIcon>
      </Group>

      <ScrollArea h="calc(100% - 76px)" offsetScrollbars>
        {filtered.length === 0 ? (
          <Center py="xl">
            <Text size="sm" c="dimmed">
              {t('photos.noPhotos')}
            </Text>
          </Center>
        ) : (
          <SimpleGrid cols={3} spacing={4}>
            {filtered.map((item) => (
              <MediaThumb key={item.id} item={item} onClick={() => setSelectedItem(item)} />
            ))}
          </SimpleGrid>
        )}
      </ScrollArea>
    </Box>
  );
}

function MediaThumb({ item, onClick }: { item: MediaItem; onClick: () => void }) {
  const { colorScheme } = useMantineColorScheme();

  return (
    <Paper
      withBorder={false}
      radius="sm"
      style={{
        aspectRatio: '1',
        overflow: 'hidden',
        cursor: 'pointer',
        backgroundColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
      }}
      onClick={onClick}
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
          <Center pos="absolute" inset={0} style={{ pointerEvents: 'none' }}>
            <Icon icon="solar:play-circle-bold" width={32} height={32} color="white" />
          </Center>
        </Box>
      )}
    </Paper>
  );
}
