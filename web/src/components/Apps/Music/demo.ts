import type { Library, Request } from './api';

const key = 'sy.music.v1';
const songs = ['Midnight Drive', 'Afterglow', 'Ocean Avenue', 'First Light'].map((title, i) => ({
  title,
  url: 'demo:' + i,
  artwork: './img/backgrounds/sy_' + ['nebula', 'ember', 'lagoon', 'dune'][i] + '.webp',
  artist: ['Vinewood Nights', 'Arcade', 'Pacific', 'Sunrise'][i],
}));
const seed: Library = {
  liked: songs.slice(0, 1),
  lists: ['Night Shift', 'Golden Hour', 'Coast Radio', 'Daybreak'].map((title, i) => ({
    title,
    id: i + 1,
    author: songs[i].artist,
    likes: 42 - i * 7,
    songs: [songs[i], songs[(i + 1) % 4]],
  })),
};
export function mock(d: Request, max: number): Library {
  const lib: Library = JSON.parse(localStorage.getItem(key) || JSON.stringify(seed));
  const l = lib.lists.find((x) => x.id === d.id);
  const s = d.song;
  if (d.action === 'create' && d.title)
    lib.lists.unshift({ title: d.title, id: Date.now(), mine: true, likes: 0, songs: [] });
  if (d.action === 'heart' && s)
    lib.liked = d.on ? [s, ...lib.liked] : lib.liked.filter((t) => t.url !== s.url);
  if (l && d.action === 'favorite') {
    l.liked = d.on;
    l.likes += d.on ? 1 : -1;
  }
  if (l?.mine) {
    if (d.action === 'delete') lib.lists = lib.lists.filter((x) => x !== l);
    if (d.action === 'rename' && d.title) l.title = d.title;
    if (d.action === 'cover') l.cover = d.cover;
    if (d.action === 'add' && s) {
      if (l.songs.some((t) => t.url === s.url)) throw Error('duplicate');
      if (l.songs.length >= max) throw Error('full');
      l.songs.push(s);
    }
    if (d.action === 'remove') l.songs = l.songs.filter((t) => t.url !== s?.url);
  }
  localStorage.setItem(key, JSON.stringify(lib));
  return lib;
}

// Generate offline browser samples. Keep object URLs out of saved playlists.
export function sample(id: number) {
  const hz = 16000,
    n = hz * 32;
  const buffer = new ArrayBuffer(44 + n * 2),
    v = new DataView(buffer);
  for (const [i, x] of [
    [0, 0x52494646],
    [8, 0x57415645],
    [12, 0x666d7420],
    [36, 0x64617461],
  ])
    v.setUint32(i, x);
  for (const [i, x] of [
    [4, n * 2 + 36],
    [16, 16],
    [24, hz],
    [28, hz * 2],
    [40, n * 2],
  ])
    v.setUint32(i, x, true);
  for (const [i, x] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    v.setUint16(i, x, true);
  for (let i = 0; i < n; i++) {
    const time = i / hz,
      step = Math.floor(time * 2),
      beat = time % 0.5;
    const f =
      220 *
      2 **
        (([0, 7, 12, 15, 10, 7, 3, 7][step % 8] + id * 2 + [0, -5, -2, -7][(step >> 3) % 4]) / 12);
    v.setInt16(
      44 + i * 2,
      6800 * Math.sin(2 * Math.PI * f * beat) * Math.sin(beat * 2 * Math.PI) * Math.exp(-beat * 5),
      true
    );
  }
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}
