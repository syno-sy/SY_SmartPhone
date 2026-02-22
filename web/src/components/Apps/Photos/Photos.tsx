import { useEffect } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { fetchPhotosLibrary } from '../../../stores/photosStore';
import { setStatusBarOverride } from '../../../stores/statusBar';
import { debugData } from '../../../utils/debugData';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import AlbumsPanel from './AlbumsPanel';
import LibraryPage from './LibraryPage';

debugData([
  {
    action: 'photos:libraryUpdate',
    data: {
      media: [
        { id: '1', src: 'https://r2.fivemanage.com/iuLBssTdT597lSVBqbxIw/Screenshot2026-02-08040655.png', type: 'image', createdAt: new Date().toISOString(), source: 'other' },
        { id: '2', src: 'https://r2.fivemanage.com/iuLBssTdT597lSVBqbxIw/ScreenRecording2026-02-08031932.mp4', type: 'video', createdAt: new Date().toISOString(), source: 'other' },
        { id: '3', src: 'https://picsum.photos/400/400', type: 'image', createdAt: new Date().toISOString(), source: 'camera' },
      ],
      albums: [
        { id: '1', name: 'Favorites', photoIds: ['1', '2'], createdAt: new Date().toISOString() },
        { id: '2', name: 'Screenshots', photoIds: ['1'], createdAt: new Date().toISOString() },
      ],
    },
  },
]);

function Photos() {
  const { colorScheme } = useMantineColorScheme();
  const { t } = useLocales();

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);

  useEffect(() => {
    void fetchPhotosLibrary();
  }, []);

  const tabs = createAppTabs([
    { label: t('photos.library'), icon: 'solar:gallery-bold', panel: <LibraryPage /> },
    { label: t('photos.albums'), icon: 'solar:folder-with-files-bold', panel: <AlbumsPanel /> },
  ]);

  return <AppTemplate defaultTab="library" tabs={tabs} persistKey="photos" paddingBottom={80} />;
}

export default Photos;
