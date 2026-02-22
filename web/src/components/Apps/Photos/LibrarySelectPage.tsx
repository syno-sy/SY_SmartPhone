import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  Button,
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
import { addPhotosToAlbum, usePhotosStore, type MediaItem } from '../../../stores/photosStore';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import SettingsModuleHeader from '../Settings/SettingsModuleHeader';

type FilterValue = 'all' | 'image' | 'video';

function filterMedia(media: MediaItem[], filter: FilterValue): MediaItem[] {
  if (filter === 'all') return media;
  return media.filter((m) => m.type === filter);
}

type LibrarySelectPageProps = {
  albumId: string;
  onBack: () => void;
};

export default function LibrarySelectPage({ albumId, onBack }: LibrarySelectPageProps) {
  const { colorScheme } = useMantineColorScheme();
  const { t } = useLocales();
  const { media } = usePhotosStore();

  const [filter, setFilter] = useState<FilterValue>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => filterMedia(media, filter), [media, filter]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDone = async () => {
    if (selected.size > 0) {
      await addPhotosToAlbum(albumId, Array.from(selected));
    }
    onBack();
  };

  return (
    <Box h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'}>
      <SettingsModuleHeader title={t('photos.addToAlbum')} onBack={onBack} />

      <Group mb="sm" justify="space-between">
        <OffsetSegmentedControl
          value={filter}
          onChange={(v) => setFilter(v as FilterValue)}
          data={[
            { label: t('photos.all'), value: 'all' },
            { label: t('photos.images'), value: 'image' },
            { label: t('photos.videos'), value: 'video' },
          ]}
          color={colorScheme === 'dark' ? 'gray' : 'blue'}
        />
        <Button variant="light" size="xs" onClick={handleDone} disabled={selected.size === 0}>
          {t('photos.done')} {selected.size > 0 ? `(${selected.size})` : ''}
        </Button>
      </Group>

      <ScrollArea h="calc(100% - 96px)" offsetScrollbars>
        {filtered.length === 0 ? (
          <Center py="xl">
            <Text size="sm" c="dimmed">
              {t('photos.noPhotos')}
            </Text>
          </Center>
        ) : (
          <SimpleGrid cols={3} spacing={4}>
            {filtered.map((item) => (
              <SelectableThumb
                key={item.id}
                item={item}
                selected={selected.has(item.id)}
                onToggle={() => toggleSelect(item.id)}
              />
            ))}
          </SimpleGrid>
        )}
      </ScrollArea>
    </Box>
  );
}

function SelectableThumb({
  item,
  selected,
  onToggle,
}: {
  item: MediaItem;
  selected: boolean;
  onToggle: () => void;
}) {
  const { colorScheme } = useMantineColorScheme();

  return (
    <Paper
      withBorder={false}
      radius="sm"
      style={{
        aspectRatio: '1',
        overflow: 'hidden',
        position: 'relative',
        cursor: 'pointer',
        border: selected ? '3px solid var(--mantine-color-blue-5)' : 'none',
        backgroundColor: colorScheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
      }}
      onClick={onToggle}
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
            <Icon icon="solar:play-circle-bold" width={32} height={32} color="white" />
          </Center>
        </Box>
      )}
      {selected && (
        <Center
          pos="absolute"
          top={4}
          right={4}
          w={22}
          h={22}
          style={{
            borderRadius: '50%',
            backgroundColor: 'var(--mantine-color-blue-5)',
          }}
        >
          <Icon icon="solar:check-read-bold" width={14} height={14} color="white" />
        </Center>
      )}
    </Paper>
  );
}
