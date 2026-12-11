import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Box } from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import {
  addMediaByUrl,
  fetchPhotosLibrary,
  usePhotosStore,
  type MediaItem,
} from '../../../stores/photosStore';
import { isVideoUrl } from '../../../utils/cdn';
import { notifyAction } from '../../../utils/notify';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import AlbumDetailPage from './AlbumDetailPage';
import AlbumListPage from './AlbumListPage';
import LibraryPage from './LibraryPage';
import LibrarySelectPage from './LibrarySelectPage';
import MediaDetailPage from './MediaDetailPage';
import type { Grouping, MediaCategory } from './photoLibrary';
import { useCreateCollection } from './usePhotoActions';
import classes from './Photos.module.css';

const previewLibrary = {
  media: [
    {
      id: '1',
      src: './img/backgrounds/b7.png',
      type: 'image',
      createdAt: new Date().toISOString(),
      source: 'other',
      favourite: true,
    },
    {
      id: '2',
      src: 'https://r2.fivemanage.com/iuLBssTdT597lSVBqbxIw/ScreenRecording2026-02-08031932.mp4',
      type: 'video',
      createdAt: new Date(Date.now() - 86_400_000).toISOString(),
      source: 'other',
    },
    {
      id: '3',
      src: './img/backgrounds/b8.png',
      type: 'image',
      createdAt: new Date(Date.now() - 86_400_000).toISOString(),
      source: 'camera',
    },
  ],
  albums: [
    { id: '1', name: 'Favorites', photoIds: ['1', '2'], createdAt: new Date().toISOString() },
    { id: '2', name: 'Screenshots', photoIds: ['1'], createdAt: new Date().toISOString() },
  ],
} satisfies Parameters<typeof fetchPhotosLibrary>[0];

type Route =
  | { kind: 'root' }
  | { kind: 'album' | 'picker'; id: string }
  | { kind: 'category'; category: MediaCategory }
  | { kind: 'media'; id: string; ids: string[] };

export default function Photos() {
  const { t } = useLocales();
  const { openFormModal } = usePhoneModal();
  const promptCreate = useCreateCollection();
  const { media, albums } = usePhotosStore();
  const { current, push, back, reset } = useStackNav<Route>({ kind: 'root' });
  const [grouping, setGrouping] = useState<Grouping>('day');
  const [importing, setImporting] = useState(false);
  const [importFailed, setImportFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const mediaById = useMemo(() => new Map(media.map((item) => [item.id, item])), [media]);

  useEffect(() => {
    void fetchPhotosLibrary(import.meta.env.DEV ? previewLibrary : undefined).catch(() =>
      setImportFailed(true)
    );
  }, []);

  const importMedia = async () => {
    setImportFailed(false);
    setImporting(true);
    const result = await openFormModal({
      title: t('photos.addByUrl'),
      description: t('photos.addByUrlDescription'),
      confirmLabel: t('photos.add'),
      fields: [{ key: 'url', label: t('photos.url'), required: true, type: 'url' }],
    });
    if (result?.url) {
      const url = result.url;
      const ok =
        /^https?:\/\/\S+$/i.test(url) &&
        (await addMediaByUrl(url, isVideoUrl(url) ? 'video' : 'image').catch(() => false));
      setImportFailed(!ok);
      if (ok) notifyAction('photos', t('apps.photos'), t('notify.imported'));
    }
    setImporting(false);
  };

  const createCollection = async () => {
    setCreateFailed(false);
    setCreating(true);
    const album = await promptCreate();
    setCreateFailed(album === null);
    setCreating(false);
  };

  const openMedia = (item: MediaItem, items: MediaItem[]) =>
    push({ kind: 'media', id: item.id, ids: items.map(({ id }) => id) });

  const tabs = createAppTabs([
    {
      label: t('photos.library'),
      icon: 'solar:gallery-bold',
      dockAction: {
        icon: 'solar:add-circle-bold',
        label: t('photos.addByUrl'),
        onClick: importMedia,
        disabled: importing,
      },
      panel: (
        <LibraryPage
          media={media}
          albums={albums}
          onOpen={openMedia}
          importFailed={importFailed}
          onSelectingChange={setSelecting}
          grouping={grouping}
          onGroupingChange={setGrouping}
        />
      ),
      fullHeight: true,
    },
    {
      label: t('photos.collections'),
      icon: 'solar:folder-with-files-bold',
      dockAction: {
        icon: 'solar:add-circle-bold',
        label: t('photos.createCollection'),
        onClick: createCollection,
        disabled: creating,
      },
      panel: (
        <AlbumListPage
          albums={albums}
          media={media}
          createFailed={createFailed}
          onOpenAlbum={(album) => push({ kind: 'album', id: album.id })}
          onOpenCategory={(category) => push({ kind: 'category', category })}
        />
      ),
      fullHeight: true,
    },
  ]);

  let subpage: ReactNode;

  if (current.kind === 'media') {
    const items = current.ids.map((id) => mediaById.get(id)).filter((item) => item !== undefined);
    subpage = (
      <MediaDetailPage initialId={current.id} items={items} albums={albums} onBack={back} />
    );
  }

  if (current.kind === 'category') {
    const items = media.filter(current.category.matches);
    subpage = (
      <PhoneAppPage scrollable={false}>
        <Box className={classes.subpageBody}>
          <LibraryPage
            media={items}
            albums={albums}
            title={t('photos.' + current.category.key)}
            onBack={back}
            onOpen={openMedia}
            onSelectingChange={setSelecting}
            grouping={grouping}
            onGroupingChange={setGrouping}
          />
        </Box>
      </PhoneAppPage>
    );
  }

  if (current.kind === 'album' || current.kind === 'picker') {
    const album = albums.find((entry) => entry.id === current.id);
    const items =
      album?.photoIds.map((id) => mediaById.get(id)).filter((item) => item !== undefined) ?? [];

    subpage =
      current.kind === 'picker' && album ? (
        <LibrarySelectPage album={album} media={media} onBack={back} />
      ) : (
        <AlbumDetailPage
          title={album?.name ?? t('photos.collectionUnavailable')}
          items={items}
          album={album}
          onBack={back}
          onOpen={(item) => openMedia(item, items)}
          onAddPhotos={() => push({ kind: 'picker', id: current.id })}
        />
      );
  }

  // The viewer and the picker have their own bottom bar; other pages keep the tabs (codem).
  const fullScreen = current.kind === 'media' || current.kind === 'picker';

  return (
    <AppTemplate
      tabs={tabs}
      persistKey="photos"
      hideDock={selecting || fullScreen}
      onTabChange={reset}
    >
      {subpage && <Box className={classes.subpage}>{subpage}</Box>}
    </AppTemplate>
  );
}
