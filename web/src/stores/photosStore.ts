import { useSyncExternalStore } from 'react';
import { useNuiEvent } from '../hooks/useNuiEvent';
import { fetchNui } from '../utils/fetchNui';
import { isEnvBrowser } from '../utils/misc';

export type MediaType = 'image' | 'video';
export type MediaSource = 'camera' | 'messages' | 'instagram' | 'other';

export type MediaItem = {
  id: string;
  src: string;
  type: MediaType;
  createdAt: string;
  source?: MediaSource;
  favourite?: boolean;
};

export type Album = {
  id: string;
  name: string;
  photoIds: string[];
  createdAt: string;
};

type PhotosState = {
  media: MediaItem[];
  albums: Album[];
};

let state: PhotosState = import.meta.env.DEV
  ? {
      media: [
        {
          id: '1',
          src: './img/backgrounds/sy_aurora.webp',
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
          src: './img/backgrounds/sy_ember.webp',
          type: 'image',
          createdAt: new Date(Date.now() - 86_400_000).toISOString(),
          source: 'camera',
        },
      ],
      albums: [
        { id: '1', name: 'Favorites', photoIds: ['1', '2'], createdAt: new Date().toISOString() },
        { id: '2', name: 'Screenshots', photoIds: ['1'], createdAt: new Date().toISOString() },
      ],
    }
  : { media: [], albums: [] };
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((cb) => cb());
}

function setStateFromBackend(payload: { media?: MediaItem[]; albums?: Album[] }) {
  const media = Array.isArray(payload.media) ? payload.media : state.media;
  const albums = Array.isArray(payload.albums) ? payload.albums : state.albums;
  state = { media, albums };
  emit();
}

export function addPreviewPhoto(blob: Blob) {
  const photo: MediaItem = {
    id: crypto.randomUUID(),
    src: URL.createObjectURL(blob),
    type: 'image',
    source: 'camera',
    createdAt: new Date().toISOString(),
  };
  setStateFromBackend({ media: [photo, ...state.media] });
}

export async function fetchPhotosLibrary(preview: PhotosState = state): Promise<PhotosState> {
  const result = await fetchNui<{ media?: MediaItem[]; albums?: Album[] }>(
    'photos:getLibrary',
    {},
    preview
  );
  setStateFromBackend(result);
  return state;
}

export function usePhotosStore() {
  useNuiEvent<{ media?: MediaItem[]; albums?: Album[] }>('photos:libraryUpdate', (data) => {
    if (data && typeof data === 'object') {
      setStateFromBackend(data);
    }
  });

  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state
  );
}

export async function createAlbum(name: string): Promise<string | null> {
  const result = await fetchNui<{ ok?: boolean; albumId?: string }>(
    'photos:createAlbum',
    { name },
    { ok: false }
  );
  return result?.ok ? (result.albumId ?? null) : null;
}

export async function addPhotosToAlbum(albumId: string, photoIds: string[]): Promise<boolean> {
  const result = await fetchNui<{ ok?: boolean }>(
    'photos:addPhotosToAlbum',
    { albumId, photoIds },
    { ok: false }
  );
  return result?.ok === true;
}

export async function removePhotoFromAlbum(albumId: string, photoId: string): Promise<boolean> {
  const result = await fetchNui<{ ok?: boolean }>(
    'photos:removePhotoFromAlbum',
    { albumId, photoId },
    { ok: false }
  );
  return result?.ok === true;
}

export async function deleteAlbum(albumId: string): Promise<boolean> {
  const result = await fetchNui<{ ok?: boolean }>('photos:deleteAlbum', { albumId }, { ok: false });
  return result?.ok === true;
}

export async function setFavourite(mediaIds: string[], favourite: boolean): Promise<boolean> {
  const result = await fetchNui<{ ok?: boolean }>(
    'photos:setFavourite',
    { mediaIds, favourite },
    { ok: import.meta.env.DEV }
  );
  if (result?.ok !== true) return false;
  // Lua also pushes the library; this updates the screen at once (and in the browser preview).
  const ids = new Set(mediaIds);
  setStateFromBackend({
    media: state.media.map((item) => (ids.has(item.id) ? { ...item, favourite } : item)),
  });
  return true;
}

export async function deleteMedia(mediaId: string): Promise<boolean> {
  const result = await fetchNui<{ ok?: boolean }>('photos:deleteMedia', { mediaId }, { ok: false });
  return result?.ok === true;
}

export async function addMediaByUrl(url: string, type: MediaType): Promise<boolean> {
  const result = await fetchNui<{ ok?: boolean }>(
    'photos:addMediaByUrl',
    { url: url.trim(), type },
    { ok: import.meta.env.DEV }
  );
  if (result?.ok !== true) return false;
  // In game Lua pushes the new library; the browser preview has no Lua, so add it here.
  if (isEnvBrowser())
    setStateFromBackend({
      media: [
        {
          id: crypto.randomUUID(),
          src: url.trim(),
          type,
          source: 'other',
          createdAt: new Date().toISOString(),
        },
        ...state.media,
      ],
    });
  return true;
}

export type NearbyPlayer = { serverId: number; name: string };

export async function getNearbyPlayers(mockPlayers: NearbyPlayer[] = []): Promise<NearbyPlayer[]> {
  const result = await fetchNui<NearbyPlayer[]>('photos:getNearbyPlayers', {}, mockPlayers);
  return Array.isArray(result) ? result : [];
}

export async function shareMediaToNearby(
  targetServerId: number,
  mediaUrl: string,
  mediaType: MediaType
): Promise<boolean> {
  const result = await fetchNui<{ ok?: boolean }>(
    'photos:shareToNearby',
    { targetServerId, mediaUrl: mediaUrl.trim(), mediaType },
    { ok: false }
  );
  return result?.ok === true;
}
