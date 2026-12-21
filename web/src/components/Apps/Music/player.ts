import { useSyncExternalStore } from 'react';
import { setMusicControls, setNowPlaying } from '../../../stores/nowPlaying';
import { networkBlock } from '../../../stores/signal';
import { fetchNui } from '../../../utils/fetchNui';
import { defaults, type Settings, type Song } from './api';

const audio = new Audio();
let config = defaults;
let queue: Song[] = [],
  index = 0,
  sampleUrl = '',
  blocked = false,
  sending = false;
let state = {
  song: undefined as Song | undefined,
  volume: 0.65,
  speaker: true,
  error: '',
  expanded: false,
  /** The Music app's Now Playing page is in front: MusicVideo shows the video over it. */
  videoShown: false,
  playing: false,
  position: 0,
  duration: 0,
};
const listeners = new Set<() => void>();
function update(change: Partial<typeof state>) {
  state = { ...state, ...change };
  const { song, playing, position, duration } = state;
  setNowPlaying({
    track: song ? { ...song, duration } : undefined,
    playing: !!song && playing,
    position,
  });
  listeners.forEach((fn) => fn());
}
export function usePlayer() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state
  );
}
export function canShare(song: Song) {
  if (song.video) return config.SpeakerYouTube;
  return !song.url.startsWith('demo:') && config.SpeakerHosts.includes(new URL(song.url).hostname);
}
function broadcast() {
  const { song, playing, volume, speaker } = state;
  const share = playing && speaker && song && canShare(song);
  if (!share && !sending) return;
  sending = !!share;
  void fetchNui(
    'music:speaker',
    share
      ? {
          url: song.url,
          volume,
          position: song.video ? (video?.getCurrentTime() ?? state.position) : audio.currentTime,
        }
      : {},
    {}
  ).catch(() => {});
}
let clock: number, relay: number;
export function configure(settings: Settings) {
  config = settings;
  clearInterval(clock);
  clearInterval(relay);
  clock = window.setInterval(() => {
    if (!state.playing) return;
    if (networkBlock('music:request')) {
      pause();
      return;
    }
    if (state.song?.video) {
      if (video) update({ position: video.getCurrentTime(), duration: video.getDuration() });
    } else
      update({
        position: audio.currentTime,
        duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      });
  }, config.TimeUpdateInterval);
  relay = window.setInterval(broadcast, config.ServerUpdateInterval);
}
function mark(playing: boolean) {
  update({ playing });
  broadcast();
}
function fail() {
  mark(false);
  update({ error: 'playError' });
}
audio.onplaying = () => {
  if (blocked) pause();
  else if (!state.song?.video) mark(true);
};
audio.onpause = () => {
  if (!state.song?.video && audio.paused) mark(false);
};
audio.onerror = () => {
  if (audio.error && !state.song?.video) fail();
};
audio.onended = () => next(1, true);
function pause() {
  audio.pause();
  video?.pauseVideo();
  mark(false);
}
/** A call, airplane mode, no signal or a flat battery stop playback; a hidden phone does not. */
export function interrupt(value: boolean) {
  blocked = value;
  if (blocked) pause();
}
export function expand(expanded: boolean) {
  update({ expanded });
}
export function showVideo(videoShown: boolean) {
  if (videoShown !== state.videoShown) update({ videoShown });
}
export function toggle() {
  if (state.playing) {
    pause();
    return;
  }
  if (!state.song || blocked || networkBlock('music:request')) {
    update({ error: 'offline' });
    return;
  }
  update({ error: '' });
  if (state.song.video) video?.playVideo();
  else
    void audio.play().catch((e) => {
      if (e.name !== 'AbortError') fail();
    });
}
export async function start(songs: Song[], at = 0, expanded = true) {
  const song = songs[at];
  if (!song) return;
  if (blocked || networkBlock('music:request')) {
    update({ error: 'offline' });
    return;
  }
  pause();
  queue = songs;
  index = at;
  audio.removeAttribute('src');
  audio.load();
  if (sampleUrl) {
    URL.revokeObjectURL(sampleUrl);
    sampleUrl = '';
  }
  update({
    song,
    position: 0,
    duration: 0,
    error: '',
    expanded,
  });
  if (song.video) {
    if (video) video.loadVideoById(song.video);
    return;
  }
  if (song.url.startsWith('demo:')) {
    const { sample } = await import('./demo');
    if (state.song !== song || blocked) return;
    sampleUrl = sample(Number(song.url.slice(5)));
  }
  audio.src = sampleUrl || song.url;
  audio.volume = state.volume;
  toggle();
}
export function next(step: number, auto = false) {
  if (!queue.length) return;
  if (auto && index + 1 >= queue.length) {
    pause();
    seek(0);
    return;
  }
  const target = (index + step + queue.length) % queue.length;
  void start(queue, target, state.expanded);
}
export function seek(position: number) {
  if (state.song?.video) video?.seekTo(position, true);
  else audio.currentTime = position;
  update({ position });
  broadcast();
}
export function volume(value: number) {
  audio.volume = value;
  video?.setVolume(value * 100);
  update({ volume: value });
  broadcast();
}
export function output() {
  update({ speaker: !state.speaker });
  broadcast();
}
setMusicControls({ open, stop, next: () => next(1), previous: () => next(-1), toggle });

export type Video = {
  playVideo(): void;
  pauseVideo(): void;
  destroy(): void;
  loadVideoById(id: string): void;
  getCurrentTime(): number;
  getDuration(): number;
  setVolume(value: number): void;
  seekTo(time: number, allow: boolean): void;
  getVideoData(): { title: string; author: string };
};
type Api = { Player: new (el: HTMLElement, opts: object) => Video };
let video: Video | undefined;
let loading: Promise<Api> | undefined;
export function youtube() {
  const host = window as Window & { YT?: Api; onYouTubeIframeAPIReady?: () => void };
  if (host.YT?.Player) return Promise.resolve(host.YT);
  return (loading ??= new Promise<Api>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    const previous = host.onYouTubeIframeAPIReady;
    host.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (host.YT) resolve(host.YT);
    };
    script.onerror = reject;
    document.head.append(script);
    window.setTimeout(() => reject(Error('timeout')), 15000);
  }));
}
function open() {
  window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: 'music' } }));
  expand(true);
}
function stop() {
  pause();
  queue = [];
  audio.removeAttribute('src');
  audio.load();
  if (sampleUrl) {
    URL.revokeObjectURL(sampleUrl);
    sampleUrl = '';
  }
  update({ song: undefined, expanded: false, position: 0, duration: 0, error: '' });
}
export function mountVideo(root: HTMLElement) {
  let disposed = false,
    player: Video | undefined;
  void youtube()
    .then((api) => {
      if (disposed || !state.song?.video) return;
      const el = document.createElement('div');
      root.append(el);
      player = new api.Player(el, {
        width: '100%',
        height: '100%',
        videoId: state.song.video,
        // The app draws its own controls over the video.
        playerVars: {
          playsinline: 1,
          controls: 0,
          disablekb: 1,
          rel: 0,
          start: Math.floor(state.position),
        },
        events: {
          onReady: ({ target }: { target: Video }) => {
            if (disposed) return;
            video = target;
            target.setVolume(state.volume * 100);
            if (!blocked) target.playVideo();
          },
          onStateChange: ({ data }: { data: number }) => {
            if (disposed || !state.song?.video) return;
            if (data === 0) next(1, true);
            if (data === 2) mark(false);
            if (data === 1 && video) {
              if (blocked) {
                pause();
                return;
              }
              const info = video.getVideoData();
              update({
                song: {
                  ...state.song,
                  title: info.title || state.song.title,
                  artist: info.author || 'YouTube',
                },
                error: '',
              });
              mark(true);
            }
          },
          onError: () => {
            if (!disposed) fail();
          },
        },
      });
    })
    .catch(() => {
      loading = undefined;
      if (!disposed) fail();
    });
  return () => {
    disposed = true;
    if (player && player === video && state.song?.video && state.playing) {
      update({ position: player.getCurrentTime(), playing: false });
    }
    player?.destroy();
    if (video === player) video = undefined;
    if (state.song?.video) mark(false);
  };
}
