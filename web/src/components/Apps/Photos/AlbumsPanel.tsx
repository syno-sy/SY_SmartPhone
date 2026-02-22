import { useState } from 'react';
import { useStackNav } from '../../../hooks/useStackNav';
import type { Album } from '../../../stores/photosStore';
import AlbumDetailPage from './AlbumDetailPage';
import AlbumListPage from './AlbumListPage';
import LibrarySelectPage from './LibrarySelectPage';

type Route = 'list' | 'detail' | 'select';

export default function AlbumsPanel() {
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const { current, push, back } = useStackNav<Route>('list');

  const goToAlbum = (album: Album) => {
    setSelectedAlbumId(album.id);
    push('detail');
  };

  const goToAddPhotos = () => {
    if (selectedAlbumId) push('select');
  };

  const goBackFromDetail = () => {
    setSelectedAlbumId(null);
    back();
  };

  const goBackFromSelect = () => back();

  if (current === 'list') {
    return <AlbumListPage onOpenAlbum={goToAlbum} />;
  }

  if (current === 'detail' && selectedAlbumId) {
    return (
      <AlbumDetailPage
        albumId={selectedAlbumId}
        onBack={goBackFromDetail}
        onAddPhotos={goToAddPhotos}
      />
    );
  }

  if (current === 'select' && selectedAlbumId) {
    return (
      <LibrarySelectPage albumId={selectedAlbumId} onBack={goBackFromSelect} />
    );
  }

  return <AlbumListPage onOpenAlbum={goToAlbum} />;
}
