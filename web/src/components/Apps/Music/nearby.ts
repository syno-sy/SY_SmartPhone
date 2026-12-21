import { youtube, type Video } from './player';

type Mix = {
  src: number;
  url: string;
  volume: number;
  position: number;
  pan: number;
  rate: number;
  muffle: number;
  reverb: number;
};
export type Nearby = { items: Mix[]; drift: number };
let context: AudioContext | undefined;
function channel(item: Mix) {
  const ctx = (context ??= new AudioContext());
  if (ctx.state === 'suspended') void ctx.resume();
  const audio = new Audio();
  audio.crossOrigin = 'anonymous';
  audio.src = item.url;
  const source = ctx.createMediaElementSource(audio),
    low = ctx.createBiquadFilter(),
    pan = ctx.createStereoPanner(),
    wet = ctx.createGain(),
    delay = ctx.createDelay(),
    feedback = ctx.createGain();
  low.type = 'lowpass';
  delay.delayTime.value = 0.065;
  feedback.gain.value = 0.35;
  source.connect(low).connect(pan).connect(ctx.destination);
  pan.connect(delay).connect(feedback).connect(delay);
  delay.connect(wet).connect(ctx.destination);
  audio.preservesPitch = false;
  let ended = false;
  audio.onended = () => {
    ended = true;
  };
  audio.onloadedmetadata = () => {
    audio.currentTime = item.position;
  };
  void audio.play().catch(() => {});
  return {
    url: item.url,
    close() {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      for (const n of [source, low, pan, wet, delay, feedback]) n.disconnect();
    },
    adjust(m: Mix, drift: number) {
      if (audio.readyState && Math.abs(audio.currentTime - m.position) > drift) {
        audio.currentTime = m.position;
        if (ended) {
          ended = false;
          void audio.play().catch(() => {});
        }
      }
      audio.volume = m.volume;
      audio.playbackRate = m.rate;
      pan.pan.setTargetAtTime(m.pan, ctx.currentTime, 0.05);
      low.frequency.setTargetAtTime(18000 * Math.pow(0.025, m.muffle), ctx.currentTime, 0.05);
      wet.gain.setTargetAtTime(m.reverb, ctx.currentTime, 0.05);
    },
  };
}
type Channel = ReturnType<typeof channel>;

/**
 * A nearby YouTube song: a hidden player kept in time with the sharer's. The iframe's sound
 * cannot go through Web Audio, so only the volume follows distance and windows.
 */
function videoChannel(item: Mix, id: string): Channel {
  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:-10000px;top:0;width:200px;height:200px;opacity:0;pointer-events:none';
  const el = document.createElement('div');
  host.append(el);
  document.body.append(host);
  let player: Video | undefined,
    closed = false,
    last = item;
  void youtube()
    .then((api) => {
      if (closed) return;
      new api.Player(el, {
        width: '200',
        height: '200',
        videoId: id,
        playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0 },
        events: {
          onReady: ({ target }: { target: Video }) => {
            if (closed) return target.destroy();
            player = target;
            target.setVolume(last.volume * 100);
            target.seekTo(last.position, true);
            target.playVideo();
          },
        },
      });
    })
    .catch(() => {});
  return {
    url: item.url,
    close() {
      closed = true;
      player?.destroy();
      host.remove();
    },
    adjust(m: Mix, drift: number) {
      last = m;
      if (!player) return;
      if (Math.abs(player.getCurrentTime() - m.position) > drift) player.seekTo(m.position, true);
      player.setVolume(m.volume * 100);
    },
  };
}
const videoId = (url: string) => url.match(/^https:\/\/youtu\.be\/([\w-]{11})$/)?.[1];

const channels = new Map<number, Channel>();
export function mix({ items, drift }: Nearby) {
  const list = Array.isArray(items) ? items : [];
  for (const [id, c] of channels)
    if (!list.some((m) => m.src === id && m.url === c.url)) {
      c.close();
      channels.delete(id);
    }
  for (const item of list) {
    const id = videoId(item.url);
    const c = channels.get(item.src) ?? (id ? videoChannel(item, id) : channel(item));
    channels.set(item.src, c);
    c.adjust(item, drift);
  }
}
