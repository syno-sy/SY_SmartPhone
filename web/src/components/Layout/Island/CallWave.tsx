import { useState } from 'react';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import classes from './CallWave.module.css';

type Talk = { id: 'me' | number; talking: boolean };

// Each bar bounces at its own speed and phase, so the row reads as a waveform.
export const WAVE_BARS = Array.from({ length: 12 }, (_, i) => ({
  animationDuration: `${0.5 + ((i * 7) % 5) * 0.11}s`,
  animationDelay: `${-((i * 3) % 7) * 0.09}s`,
}));

/**
 * A waveform of thin bars on the call pill, driven by voice: orange while you talk, green while someone
 * else does, both colours mixed when you talk together. Still bars when nobody talks.
 */
export function CallWave() {
  const [me, setMe] = useState(false);
  const [peers, setPeers] = useState<number[]>([]);

  useNuiEvent<Talk>('phone:callTalk', (data) => {
    if (!data) return;
    if (data.id === 'me') return setMe(data.talking === true);
    const id = Number(data.id);
    if (!Number.isFinite(id)) return;
    setPeers((was) => {
      const rest = was.filter((peer) => peer !== id);
      return data.talking === true ? [...rest, id] : rest;
    });
  });

  // Someone who left the call stops talking.
  useNuiEvent<{ id: number }[]>('phone:callMembers', (list) => {
    if (!Array.isArray(list)) return;
    setPeers((was) => was.filter((peer) => list.some((member) => member.id === peer)));
  });

  return (
    <span
      className={classes.bars}
      data-me={me || undefined}
      data-peer={peers.length > 0 || undefined}
      aria-hidden="true"
    >
      {WAVE_BARS.map((style, i) => (
        <i key={i} style={style} />
      ))}
    </span>
  );
}
