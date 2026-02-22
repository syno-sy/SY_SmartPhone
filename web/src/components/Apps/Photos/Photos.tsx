import { useEffect } from 'react';
import { useMantineColorScheme } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { fetchPhotosLibrary } from '../../../stores/photosStore';
import { setStatusBarOverride } from '../../../stores/statusBar';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import AlbumsPanel from './AlbumsPanel';
import LibraryPage from './LibraryPage';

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
