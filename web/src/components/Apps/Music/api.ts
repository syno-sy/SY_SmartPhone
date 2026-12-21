import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type Song = { url: string; title: string; artist: string; artwork?: string; video?: string };
export type List = {
  id: number;
  title: string;
  author?: string;
  cover?: string;
  songs: Song[];
  mine?: boolean;
  liked?: boolean;
  likes: number;
};
export type Library = { lists: List[]; liked: Song[] };
export type Request = {
  action:
    'view' | 'create' | 'rename' | 'delete' | 'cover' | 'favorite' | 'add' | 'remove' | 'heart';
  id?: number;
  title?: string;
  song?: Song;
  cover?: string;
  on?: boolean;
};
export const defaults = {
  Enabled: true,
  MaxSongsPerPlaylist: 20,
  TimeUpdateInterval: 200,
  ServerUpdateInterval: 1000,
  SpeakerHosts: ['cdn.pixabay.com', 'www.soundhelix.com'],
  SpeakerYouTube: true,
};
export type Settings = typeof defaults;
export function parse(input: string): Song | undefined {
  const value = input.trim();
  try {
    const u = new URL(/^[\w-]{11}$/.test(value) ? 'https://youtu.be/' + value : value);
    if (u.protocol !== 'https:' || u.username || u.password || u.port || u.href.length > 1024)
      return;
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    if (host === 'youtube.com' || host === 'youtu.be') {
      const id =
        host === 'youtu.be'
          ? u.pathname.slice(1)
          : u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1];
      if (id && /^[\w-]{11}$/.test(id))
        return {
          url: 'https://youtu.be/' + id,
          video: id,
          title: id,
          artist: 'YouTube',
          artwork: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
        };
      return;
    }
    return {
      url: u.href,
      title: decodeURIComponent(u.pathname.split('/').pop() || u.hostname).replace(
        /\.(mp3|ogg|wav|m4a|aac|flac)$/i,
        ''
      ),
      artist: u.hostname,
    };
  } catch {
    return;
  }
}

export async function request(data: Request, max: number): Promise<Library> {
  const result = isEnvBrowser()
    ? (await import('./demo')).mock(data, max)
    : await fetchNui<Library & { error?: string }>('music:request', data);
  if ('error' in result) throw Error(String(result.error));
  return {
    lists: Array.from(result.lists).map((l) => ({ ...l, songs: Array.from(l.songs) })),
    liked: Array.from(result.liked),
  };
}
