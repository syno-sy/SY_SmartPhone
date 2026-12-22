import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, Group, Loader, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { fetchPhotosLibrary, usePhotosStore } from '../../stores/photosStore';
import { phoneLength as u } from '../../theme/theme';
import { ensureSecureUrl, isVideoUrl } from '../../utils/cdn';
import OffsetSegmentedControl from '../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../PhoneAppPage/PhoneScrollArea';
import { PhoneDrawer } from '../PhoneDrawer/PhoneDrawer';
import { useMountedSheet } from '../PhoneDrawer/useMountedSheet';
import classes from './GalleryPicker.module.css';

export type PickerItem = { id: string; src: string; type: 'image' | 'video' };

/**
 * "Choose Media" sheet: the Photos library (All / Photos / Videos), a pasted
 * URL, and numbered multi-select up to `max` items. `exclude` lists the sources the caller
 * already holds: they show as added and cannot be picked again.
 */
export function GalleryPicker({
  max = 1,
  immediate = false,
  imagesOnly = false,
  library,
  libraryOnly = false,
  exclude,
  onAdd,
  onClose,
}: {
  max?: number;
  immediate?: boolean;
  imagesOnly?: boolean;
  library?: PickerItem[];
  libraryOnly?: boolean;
  exclude?: string[];
  onAdd: (items: PickerItem[]) => void;
  onClose: () => void;
}) {
  const { t } = useLocales();
  const { media } = usePhotosStore();
  const [loading, setLoading] = useState(!library && media.length === 0);
  const [tab, setTab] = useState<'all' | 'image' | 'video'>('all');
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState<'' | 'invalid' | 'added'>('');
  const [extra, setExtra] = useState<PickerItem[]>([]);
  const [selected, setSelected] = useState<PickerItem[]>([]);
  const { close: closeSheet, sheetProps } = useMountedSheet(onClose);
  const close = (then?: () => void) =>
    closeSheet(() => {
      then?.();
      onClose();
    });

  useEffect(() => {
    if (!library)
      void fetchPhotosLibrary()
        .catch(() => {})
        .finally(() => setLoading(false));
  }, [library]);

  const items = useMemo<PickerItem[]>(() => {
    const available = (library ?? media)
      .filter((item) => item.src && (!imagesOnly || item.type === 'image'))
      .map((item) => ({ id: item.id, src: ensureSecureUrl(item.src), type: item.type }));
    return [...extra, ...available].filter((item) => tab === 'all' || item.type === tab);
  }, [extra, media, tab, library, imagesOnly]);

  // By source too: the library can list one file twice, and the caller holds sources.
  const taken = useMemo(() => new Set((exclude ?? []).map(ensureSecureUrl)), [exclude]);
  const same = (a: PickerItem, b: PickerItem) => a.id === b.id || a.src === b.src;

  const toggle = (item: PickerItem) =>
    setSelected((current) => {
      if (taken.has(item.src)) return current;
      if (current.some((s) => same(s, item))) return current.filter((s) => !same(s, item));
      if (current.length >= max) return current;
      return [...current, item];
    });

  const addUrl = () => {
    const value = url.trim();
    if (!/^https?:\/\/\S+$/i.test(value)) return setUrlError('invalid');
    if (taken.has(ensureSecureUrl(value))) return setUrlError('added');
    if (library || libraryOnly) {
      const match = (library ?? media).find(
        (item) => ensureSecureUrl(item.src) === ensureSecureUrl(value)
      );
      if (!match || (imagesOnly && match.type !== 'image')) return setUrlError('invalid');
      return close(() => onAdd([match]));
    }
    if (imagesOnly && isVideoUrl(value)) return setUrlError('invalid');
    const item: PickerItem = {
      id: `url:${value}`,
      src: value,
      type: isVideoUrl(value) ? 'video' : 'image',
    };
    if (immediate) return close(() => onAdd([item]));
    setExtra((current) => (current.some((c) => c.id === item.id) ? current : [item, ...current]));
    setSelected((current) =>
      current.some((s) => same(s, item)) || current.length >= max ? current : [...current, item]
    );
    setUrl('');
  };

  return (
    <PhoneDrawer
      {...sheetProps}
      styles={
        immediate
          ? { content: { colorScheme: 'light', background: '#fff', color: '#111' } }
          : undefined
      }
      height={immediate ? '74%' : '88%'}
      classNames={{
        content: immediate ? classes.content + ' ' + classes.light : classes.content,
        body: classes.body,
        header: classes.header,
        title: classes.title,
      }}
      withCloseButton={false}
      title={
        <Group justify="center" h={u(28)} pos="relative">
          <Text fw={600} fz={u(16)}>
            {t(immediate ? 'gallery.choose' : 'message.chooseMedia')}
          </Text>
          {!immediate && (
            <Text pos="absolute" left={0} fz={u(12)}>
              {selected.length}/{max}
            </Text>
          )}
          <Button
            pos="absolute"
            right={0}
            size="xs"
            h={u(28)}
            px={u(12)}
            fz={u(14)}
            fw={400}
            c={immediate ? '#111' : undefined}
            bg={immediate ? '#eeeef0' : undefined}
            radius="xl"
            color="gray"
            variant="light"
            onClick={() => close()}
          >
            {t('common.cancel')}
          </Button>
        </Group>
      }
    >
      <form
        className={classes.pickerUrl}
        data-error={urlError || undefined}
        onSubmit={(event) => {
          event.preventDefault();
          addUrl();
        }}
      >
        <Icon icon="solar:link-linear" />
        <input
          aria-label={t('message.pasteImageUrl')}
          value={url}
          placeholder={t('message.pasteImageUrl')}
          onChange={(event) => {
            setUrl(event.currentTarget.value);
            setUrlError('');
          }}
        />
        <UnstyledButton type="submit" className={classes.pickerUrlAdd} disabled={!url.trim()}>
          {t('photos.add')}
        </UnstyledButton>
      </form>

      {urlError && (
        <Text c="red" px={u(16)} fz={u(12)} role="alert">
          {t(
            urlError === 'added'
              ? 'gallery.added'
              : library
                ? 'gallery.libraryOnly'
                : 'gallery.invalid'
          )}
        </Text>
      )}
      {!imagesOnly && (
        <OffsetSegmentedControl
          className={classes.pickerTabs}
          aria-label={t('photos.filterMedia')}
          fullWidth
          value={tab}
          onChange={(value) => setTab(value as typeof tab)}
          data={[
            { label: t('photos.all'), value: 'all' },
            { label: t('photos.photos'), value: 'image' },
            { label: t('photos.videos'), value: 'video' },
          ]}
        />
      )}

      <PhoneScrollArea className={classes.pickerScroll} px={u(16)}>
        {loading && items.length === 0 ? (
          <div className={classes.center}>
            <Loader size="sm" />
          </div>
        ) : items.length === 0 ? (
          <p className={classes.panelEmpty}>{t('message.noPhotos')}</p>
        ) : (
          <div className={classes.galleryGrid}>
            {items.map((item, index) => {
              const order = selected.findIndex((s) => same(s, item));
              const added = taken.has(item.src);
              return (
                <UnstyledButton
                  key={item.id}
                  className={classes.galleryItem}
                  data-selected={order >= 0 || undefined}
                  data-added={added || undefined}
                  disabled={added}
                  aria-label={t(
                    item.type === 'image' ? 'photos.imageThumbnail' : 'photos.videoThumbnail',
                    { number: index + 1 }
                  )}
                  onClick={() => (immediate ? close(() => onAdd([item])) : toggle(item))}
                >
                  {item.type === 'video' ? (
                    <video src={item.src} muted preload="metadata" />
                  ) : (
                    <img src={item.src} alt="" draggable={false} loading="lazy" />
                  )}
                  {item.type === 'video' && (
                    <span className={classes.galleryVideo}>
                      <Icon icon="solar:videocamera-record-bold" />
                    </span>
                  )}
                  {!immediate && (
                    <span className={classes.galleryCheck}>
                      {added ? (
                        <Icon icon="solar:check-read-linear" />
                      ) : order >= 0 ? (
                        order + 1
                      ) : (
                        ''
                      )}
                    </span>
                  )}
                </UnstyledButton>
              );
            })}
          </div>
        )}
      </PhoneScrollArea>

      {selected.length > 0 && (
        <UnstyledButton className={classes.pickerAdd} onClick={() => close(() => onAdd(selected))}>
          {t('message.addItems', { count: selected.length })}
        </UnstyledButton>
      )}
    </PhoneDrawer>
  );
}
