import { useState } from 'react';
import { Button, Group, Stack, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { addPhotosToAlbum, type Album, type MediaItem } from '../../../stores/photosStore';
import { MediaGrid } from '../../MediaGrid/MediaGrid';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import SettingsModuleHeader from '../Settings/SettingsModuleHeader';
import { filterMedia, mediaFilters, toggleSelection, type MediaFilter } from './photoLibrary';
import classes from './Photos.module.css';

export default function LibrarySelectPage({
  album,
  media,
  onBack,
}: {
  album: Album;
  media: MediaItem[];
  onBack: () => void;
}) {
  const { t } = useLocales();
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [selected, setSelected] = useState(new Set<string>());
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  const included = new Set(album.photoIds);
  const available = media.filter((item) => !included.has(item.id));
  const visible = filterMedia(available, filter);
  const selectedIds = available.filter((item) => selected.has(item.id)).map((item) => item.id);

  const save = async () => {
    setAdding(true);
    setFailed(false);
    const ok = await addPhotosToAlbum(album.id, selectedIds).catch(() => false);
    if (ok) onBack();
    else {
      setFailed(true);
      setAdding(false);
    }
  };

  return (
    <PhoneAppPage
      header={
        <>
          <SettingsModuleHeader title={t('photos.addItems')} onBack={adding ? undefined : onBack} />
          <Group justify="space-between" mb="sm">
            <Text size="sm" c="dimmed">
              {t('photos.selectedCount', { count: selectedIds.length })}
            </Text>
            <Button
              size="compact-sm"
              onClick={save}
              disabled={selectedIds.length === 0}
              loading={adding}
            >
              {t('photos.add')}
            </Button>
          </Group>
          <OffsetSegmentedControl
            mb="sm"
            fullWidth
            aria-label={t('photos.filterMedia')}
            value={filter}
            onChange={(value) => setFilter(value as MediaFilter)}
            data={mediaFilters.map(({ value, label }) => ({ value, label: t(label) }))}
          />
        </>
      }
    >
      <Stack gap="xs">
        {failed && (
          <Text c="red" size="sm" role="alert">
            {t('photos.actionFailed')}
          </Text>
        )}
        {visible.length === 0 ? (
          <Text className={classes.empty}>{t('photos.noItemsToAdd')}</Text>
        ) : (
          <MediaGrid
            items={visible}
            selectedIds={selected}
            onPick={({ id }) => {
              if (adding) return;
              setSelected((current) => toggleSelection(current, id));
            }}
          />
        )}
      </Stack>
    </PhoneAppPage>
  );
}
