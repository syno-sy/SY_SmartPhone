import { useEffect, useRef } from 'react';
import { useNuiEvent } from '../../hooks/useNuiEvent';
import { getPhoneVolume } from '../../stores/phoneUiConfig';

type PlayPayload = { id?: string; file?: string; volume?: number; loop?: boolean; maxMs?: number };
type Playing = { audio: HTMLAudioElement; timer: number | null };

const FILE_NAME = /^[a-z0-9_]+$/;
const clamp = (value: unknown) => Math.min(1, Math.max(0, Number(value) || 0));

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
    const audio = new Audio(`./sounds/${data.file}.mp3`);
    audio.volume = clamp(data.volume) * getPhoneVolume();
    audio.loop = data.loop === true;
    const entry: Playing = { audio, timer: null };
    if (audio.loop && data.maxMs) {
      entry.timer = window.setTimeout(() => stop(id), Math.max(1000, data.maxMs));
    } else {
      audio.addEventListener('ended', () => {
        if (playing.current.get(id) === entry) playing.current.delete(id);
      });
    }
    playing.current.set(id, entry);
    void audio.play().catch(() => stop(id));
  });

  useNuiEvent<{ id?: string }>('sound:stop', (data) => {
    if (data?.id) stop(data.id);
  });

  useNuiEvent<{ id?: string; volume?: number }>('sound:volume', (data) => {
    const current = data?.id ? playing.current.get(data.id) : null;
    if (current) current.audio.volume = clamp(data?.volume) * getPhoneVolume();
  });

  useEffect(() => {
    const map = playing.current;
    return () => [...map.keys()].forEach((id) => stop(id));
  }, []);

  return null;
}
