import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Group, Menu, Stack, Text, Title } from '@mantine/core';
import { useEscapeClose } from '../../../hooks/useEscapeClose';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { deleteMedia, type Album, type MediaItem } from '../../../stores/photosStore';
import { lpx } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { MediaGrid } from '../../MediaGrid/MediaGrid';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import {
  filterMedia,
  groupings,
  groupMedia,
  mediaFilters,
  toggleSelection,
  type Grouping,
  type MediaFilter,
} from './photoLibrary';
import { PhotoActionBar } from './usePhotoActions';
import classes from './Photos.module.css';

/**
 * The Library tab, and (with `title` and `onBack`) a media type page such as Videos.
 */
export default function LibraryPage({
  media,
  albums,
  onOpen,
  importFailed,
  onSelectingChange,
  grouping,
  onGroupingChange,
  title,
  onBack,
}: {
  media: MediaItem[];
  albums: Album[];
  onOpen: (item: MediaItem, items: MediaItem[]) => void;
  importFailed?: boolean;
  /** Selection mode swaps the app's tab bar for the selection toolbar. */
  onSelectingChange: (selecting: boolean) => void;
  grouping: Grouping;
  onGroupingChange: (grouping: Grouping) => void;
  title?: string;
  onBack?: () => void;
}) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useEscapeClose(menuOpen, closeMenu);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);

  const visible = useMemo(() => filterMedia(media, filter), [media, filter]);
  const groups = useMemo(
    () =>
      groupMedia(visible, grouping, {
        unknownDate: t('photos.unknownDate'),
        today: t('phone.today'),
        yesterday: t('phone.yesterday'),
      }),
    [grouping, t, visible]
  );
  const selectedItems = selected ? visible.filter((item) => selected.has(item.id)) : [];
  const videos = media.filter((item) => item.type === 'video').length;
  const selecting = selected !== null;
  const allSelected = visible.length > 0 && selectedItems.length === visible.length;
  const pageTitle = title ?? t('photos.library');

  useEffect(() => {
    onSelectingChange(selecting);
    return () => onSelectingChange(false);
  }, [onSelectingChange, selecting]);

  const pickItem = (item: MediaItem) => {
    if (!selected) {
      onOpen(item, visible);
      return;
    }
    if (deleting) return;
    setSelected((current) => current && toggleSelection(current, item.id));
  };

  const deleteSelected = async () => {
    const confirmed = await openConfirmModal({
      title: t('photos.deleteItems'),
      description: t('photos.deleteItemsConfirm', { count: selectedItems.length }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!confirmed) return;

    setDeleting(true);
    setDeleteFailed(false);
    const failedIds = new Set<string>();
    for (const { id } of selectedItems) {
      if (!(await deleteMedia(id).catch(() => false))) failedIds.add(id);
    }
    setSelected(failedIds.size ? failedIds : null);
    setDeleteFailed(failedIds.size > 0);
    setDeleting(false);
    const deleted = selectedItems.length - failedIds.size;
    if (deleted > 0)
      notifyAction('photos', t('apps.photos'), t('notify.deletedCount', { count: deleted }));
  };

  const check = (on: boolean) => (on ? <Icon icon="mdi:check" aria-hidden /> : undefined);

  return (
    <>
      <Group className={classes.heading} justify="space-between" wrap="nowrap" gap="xs">
        <Group gap="sm" wrap="nowrap" miw={0}>
          {onBack && !selected && <BackButton onClick={onBack} />}
          <Stack gap={2} miw={0}>
            <Title order={1} className={classes.title}>
              {!selected
                ? pageTitle
                : selectedItems.length === 0
                  ? t('photos.selectItems')
                  : t('photos.selectedCount', { count: selectedItems.length })}
            </Title>
            <Text c="dimmed" size="xs" truncate>
              {selected
                ? pageTitle
                : title
                  ? t('photos.itemCount', { count: media.length })
                  : t('photos.libraryCount', {
                      photos: t('photos.photoCount', { count: media.length - videos }),
                      videos: t('photos.videoCount', { count: videos }),
                    })}
            </Text>
          </Stack>
        </Group>
        <Group gap={6} wrap="nowrap">
          {selected ? (
            <>
              <PillButton
                accent={allSelected}
                disabled={deleting || visible.length === 0}
                onClick={() =>
                  setSelected(new Set(allSelected ? [] : visible.map((item) => item.id)))
                }
              >
                {t(allSelected ? 'photos.clearSelection' : 'photos.selectAll')}
              </PillButton>
              <PillButton
                accent
                disabled={deleting}
                onClick={() => {
                  setSelected(null);
                  setDeleteFailed(false);
                }}
              >
                {t('common.done')}
              </PillButton>
            </>
          ) : (
            <>
              <PillButton
                disabled={visible.length === 0}
                onClick={() => {
                  setSelected(new Set());
                  setDeleteFailed(false);
                }}
              >
                {t('photos.select')}
              </PillButton>
              {!title && (
                // Rendered in place so the menu stays inside the phone screen.
                <Menu
                  opened={menuOpen}
                  onChange={setMenuOpen}
                  position="bottom-end"
                  withinPortal={false}
                  width={lpx(190)}
                  classNames={{ item: classes.menuItem }}
                >
                  <Menu.Target>
                    <PillButton icon="solar:tuning-2-linear" aria-label={t('photos.filterMedia')} />
                  </Menu.Target>
                  <Menu.Dropdown>
                    {mediaFilters.map((option) => (
                      <Menu.Item
                        fz={'xs'}
                        key={option.value}
                        data-active={filter === option.value || undefined}
                        leftSection={<Icon icon={option.icon} />}
                        rightSection={check(filter === option.value)}
                        onClick={() => setFilter(option.value)}
                      >
                        {t(option.label)}
                      </Menu.Item>
                    ))}
                    <Menu.Divider />
                    {groupings.map((option) => (
                      <Menu.Item
                        fz={'xs'}
                        key={option.value}
                        data-active={grouping === option.value || undefined}
                        leftSection={<Icon icon="solar:calendar-linear" />}
                        rightSection={check(grouping === option.value)}
                        onClick={() => onGroupingChange(option.value)}
                      >
                        {t(option.label)}
                      </Menu.Item>
                    ))}
                  </Menu.Dropdown>
                </Menu>
              )}
            </>
          )}
        </Group>
      </Group>
      {(deleteFailed || importFailed) && (
        <Text c="red" size="sm" role="alert" mb="xs">
          {t('photos.actionFailed')}
        </Text>
      )}
      <PhoneScrollArea className={classes.scroll}>
        <Stack gap="lg" className={classes.dockClearance}>
          {groups.length === 0 && <Text className={classes.empty}>{t('photos.emptyLibrary')}</Text>}
          {groups.map(({ label, items }) => (
            <Stack component="section" key={label} aria-label={label} gap="xs">
              <Group justify="space-between" wrap="nowrap">
                <Title order={2} className={classes.sectionTitle}>
                  {label}
                </Title>
                <Text component="span" size="xs" c="dimmed">
                  {t('photos.itemCount', { count: items.length })}
                </Text>
              </Group>
              <MediaGrid items={items} onPick={pickItem} selectedIds={selected ?? undefined} />
            </Stack>
          ))}
        </Stack>
      </PhoneScrollArea>
      {selected && (
        <PhotoActionBar
          items={selectedItems}
          albums={albums}
          busy={deleting}
          onDelete={deleteSelected}
          onAdded={() => setSelected(null)}
        />
      )}
    </>
  );
}
