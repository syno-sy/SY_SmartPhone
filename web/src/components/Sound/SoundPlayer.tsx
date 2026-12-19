import { useEffect, useRef } from 'react';
import { useNuiEvent } from '../../hooks/useNuiEvent';
import { getPhoneUiConfigSnapshot, getPhoneVolume } from '../../stores/phoneUiConfig';
import { customRingtoneUrl } from '../../utils/tones';

/** How a nearby phone sounds (client/sound.lua): its side (-1 left, 1 right) and a muffle cutoff in Hz. */
type Remote = { pan?: number; lowpass?: number };
type PlayPayload = {
  id?: string;
  file?: string;
  /** 'wav' for a .wav file in web/sounds; otherwise .mp3. */
  ext?: string;
  volume?: number;
  loop?: boolean;
  maxMs?: number;
  /** Another player's custom ringtone (Config.CustomMp3). */
  url?: string;
  remote?: Remote;
};
type Graph = { panner: StereoPannerNode; filter: BiquadFilterNode };
type Playing = { audio: HTMLAudioElement; timer: number | null; graph?: Graph };

const FILE_NAME = /^[a-z0-9_]+$/;
const clamp = (value: unknown) => Math.min(1, Math.max(0, Number(value) || 0));
const isRemote = (id: string) => id.startsWith('remote:');

let context: AudioContext | null = null;

/** Routes a built-in sound through a panner and a low-pass filter. Links from other sites are left
 *  alone: without CORS headers Web Audio would play them silent. */
function connect(audio: HTMLAudioElement): Graph | undefined {
  try {
    context ??= new AudioContext();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 22050;
    const panner = context.createStereoPanner();
    context
      .createMediaElementSource(audio)
      .connect(filter)
      .connect(panner)
      .connect(context.destination);
    void context.resume();
    return { panner, filter };
  } catch {
    return undefined;
  }
}

function applyRemote(graph: Graph | undefined, remote: Remote | undefined) {
  if (!graph || !remote) return;
  graph.panner.pan.value = Math.max(-1, Math.min(1, Number(remote.pan) || 0));
  graph.filter.frequency.value = Number(remote.lowpass) > 0 ? Number(remote.lowpass) : 22050;
}

/** Your own ringtone plays the one picked in Settings; another phone's comes with its link. */
function sourceOf(data: PlayPayload, id: string) {
  if (data.file === 'phone_ringtone') {
    const url = isRemote(id) ? data.url : customRingtoneUrl(getPhoneUiConfigSnapshot());
    if (url && url.startsWith('https://')) return url;
  }
  return builtIn(data);
}

/** A sound in web/sounds: .mp3, or .wav where shared/sounds.lua says so. */
function builtIn(data: PlayPayload) {
  return `./sounds/${data.file}.${data.ext === 'wav' ? 'wav' : 'mp3'}`;
}

/** Plays the sounds Lua asks for (client/sound.lua). Renders nothing. */
export default function SoundPlayer() {
  const playing = useRef(new Map<string, Playing>());

  const stop = (id: string) => {
    const current = playing.current.get(id);
    if (!current) return;
    playing.current.delete(id);
    if (current.timer) window.clearTimeout(current.timer);
    current.audio.pause();
    current.audio.src = '';
  };

  useNuiEvent<PlayPayload>('sound:play', (data) => {
    if (!data?.id || !data.file || !FILE_NAME.test(data.file)) return;
    const id = data.id;
    stop(id);
    const src = sourceOf(data, id);
    const audio = new Audio(src);
    audio.volume = clamp(data.volume) * getPhoneVolume();
    audio.loop = data.loop === true;
    const entry: Playing = { audio, timer: null };
    if (data.remote && src.startsWith('./')) {
      entry.graph = connect(audio);
      applyRemote(entry.graph, data.remote);
    }
    if (audio.loop && data.maxMs) {
      entry.timer = window.setTimeout(() => stop(id), Math.max(1000, data.maxMs));
    } else {
      audio.addEventListener('ended', () => {
        if (playing.current.get(id) === entry) playing.current.delete(id);
      });
    }
    playing.current.set(id, entry);
    // A custom link that fails falls back to the built-in sound.
    void audio.play().catch(() => {
      if (src.startsWith('./') || playing.current.get(id) !== entry) return stop(id);
      audio.src = builtIn(data);
      void audio.play().catch(() => stop(id));
    });
  });

  useNuiEvent<{ id?: string }>('sound:stop', (data) => {
    if (data?.id) stop(data.id);
  });

  useNuiEvent<{ id?: string; volume?: number; remote?: Remote }>('sound:volume', (data) => {
    const current = data?.id ? playing.current.get(data.id) : null;
    if (!current) return;
    current.audio.volume = clamp(data?.volume) * getPhoneVolume();
    applyRemote(current.graph, data?.remote);
  });

  useEffect(() => {
    const map = playing.current;
    return () => [...map.keys()].forEach((id) => stop(id));
  }, []);

  return null;
}
