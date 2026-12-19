// Emoji and colour wallpapers are drawn as a small SVG and saved as a data URL, so they need no image files.
// The emoji come from the player's own emoji font (Segoe UI Emoji on Windows).

/** A solid colour, or a top-to-bottom gradient. */
export type WallpaperFill = string | readonly [string, string];
export type EmojiLayout = 'grid' | 'rings' | 'scatter';

const WIDTH = 426;
const HEIGHT = 927;
const EMOJI_FONT = `'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif`;
const HEX = /^#[0-9a-f]{6}$/i;

function fillDefs(fill: WallpaperFill) {
  if (typeof fill === 'string') return { defs: '', paint: fill };
  const [from, to] = fill;
  return {
    defs: `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`,
    paint: 'url(#g)',
  };
}

function toDataUrl(svg: string) {
  // base64 keeps the url() in inline styles valid: no quotes, spaces or brackets.
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function svg(kind: 'emoji' | 'color', fill: WallpaperFill, body = '') {
  for (const colour of typeof fill === 'string' ? [fill] : fill) {
    if (!HEX.test(colour)) throw new Error(`Invalid wallpaper colour: ${colour}`);
  }
  const { defs, paint } = fillDefs(fill);
  return toDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" data-kind="${kind}" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${defs}<rect width="100%" height="100%" fill="${paint}"/>${body}</svg>`
  );
}

/** A plain colour or gradient wallpaper. */
export function colorWallpaper(fill: WallpaperFill) {
  return svg('color', fill);
}

type Mark = { x: number; y: number; size: number; turn?: number };

/** Same seed, same picture: the scatter layout must not change between renders. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function marks(layout: EmojiLayout): Mark[] {
  const out: Mark[] = [];
  if (layout === 'grid') {
    for (let row = 0; row * 92 < HEIGHT + 46; row++) {
      for (let col = 0; col * 84 < WIDTH + 42; col++) {
        out.push({ x: col * 84 + (row % 2 ? 42 : 0), y: row * 92 + 24, size: 50 });
      }
    }
  } else if (layout === 'rings') {
    const cx = WIDTH / 2;
    const cy = HEIGHT * 0.44;
    out.push({ x: cx, y: cy, size: 96 });
    for (let ring = 1; ring <= 7; ring++) {
      const radius = ring * 78;
      const count = Math.round((2 * Math.PI * radius) / (64 + ring * 4));
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * 2 * Math.PI + ring * 0.4;
        out.push({
          x: cx + radius * Math.cos(angle),
          y: cy + radius * Math.sin(angle),
          size: 40 + ring * 3,
        });
      }
    }
  } else {
    const next = random(7);
    for (let i = 0; i < 46; i++) {
      out.push({
        x: next() * WIDTH,
        y: next() * HEIGHT,
        size: 34 + next() * 48,
        turn: (next() - 0.5) * 50,
      });
    }
  }
  // Keep only what lands on the wallpaper, so the saved string stays small.
  return out.filter(
    (m) => m.x > -m.size && m.x < WIDTH + m.size && m.y > -m.size && m.y < HEIGHT + m.size
  );
}

/** An emoji pattern on a colour, like the iOS emoji wallpaper. */
export function emojiWallpaper(emoji: readonly string[], fill: WallpaperFill, layout: EmojiLayout) {
  if (!emoji.length) return colorWallpaper(fill);
  // Only emoji from the picker get here, but never let markup into the SVG.
  const safe = emoji.map((e) => e.replace(/[<>&"']/g, ''));
  const body = marks(layout)
    .map((m, i) => {
      const turn = m.turn
        ? ` transform="rotate(${m.turn.toFixed(1)} ${m.x.toFixed(1)} ${m.y.toFixed(1)})"`
        : '';
      return `<text x="${m.x.toFixed(1)}" y="${m.y.toFixed(1)}" font-size="${m.size.toFixed(1)}"${turn}>${safe[i % safe.length]}</text>`;
    })
    .join('');
  return svg(
    'emoji',
    fill,
    `<g font-family="${EMOJI_FONT}" text-anchor="middle" dominant-baseline="central">${body}</g>`
  );
}

/** Which builder made a wallpaper, if any. */
export function wallpaperKind(src: string): 'emoji' | 'color' | undefined {
  if (!src.startsWith('data:image/svg+xml;base64,')) return undefined;
  try {
    const head = atob(src.slice(26, 26 + 200));
    return head.includes('data-kind="emoji"')
      ? 'emoji'
      : head.includes('data-kind="color"')
        ? 'color'
        : undefined;
  } catch {
    return undefined;
  }
}
