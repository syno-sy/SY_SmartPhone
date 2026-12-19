/** Collections: original SY designs. `name` is the locale key suffix (settings.wpName.<name>). */
export const WallpaperCollections = [
  'aurora',
  'citrus',
  'dune',
  'ember',
  'glacier',
  'graphite',
  'lagoon',
  'midnight',
  'monsoon',
  'nebula',
  'orchid',
  'sakura',
].map((name) => ({ name, src: `./img/backgrounds/sy_${name}.webp` }));

/** The Gradients source: soft blurred-blob designs. */
export const WallpaperMeshes = [
  'bloom',
  'tide',
  'peach',
  'mint',
  'dusk',
  'lilac',
  'coral',
  'ocean',
].map((name) => ({ name, src: `./img/backgrounds/sy_${name}.svg` }));

/** Colour swatches, also the emoji builder's backgrounds. */
export const WallpaperSolids = [
  '#000000',
  '#1c1c1e',
  '#3a3a3c',
  '#8e8e93',
  '#f2f2f7',
  '#ff3b30',
  '#ff9500',
  '#ffcc00',
  '#34c759',
  '#00c7be',
  '#30b0c7',
  '#007aff',
  '#5856d6',
  '#af52de',
  '#ff2d55',
  '#a2845e',
] as const;

export const WallpaperGradients = [
  ['#ff9a9e', '#fad0c4'],
  ['#a18cd1', '#fbc2eb'],
  ['#84fab0', '#8fd3f4'],
  ['#fccb90', '#d57eeb'],
  ['#43e97b', '#38f9d7'],
  ['#4facfe', '#00f2fe'],
  ['#fa709a', '#fee140'],
  ['#30cfd0', '#330867'],
  ['#0f2027', '#2c5364'],
  ['#232526', '#414345'],
  ['#ee0979', '#ff6a00'],
  ['#141e30', '#243b55'],
] as const;

/** The Emoji source's ready-made wallpapers; Customize opens the builder. */
export const EmojiPresets = [
  { name: 'strawberry', emoji: ['🍓', '🌸'], fill: WallpaperGradients[0], layout: 'grid' },
  { name: 'space', emoji: ['🚀', '🪐', '⭐'], fill: WallpaperGradients[11], layout: 'scatter' },
  { name: 'tropical', emoji: ['🌴', '🍍'], fill: WallpaperGradients[4], layout: 'rings' },
  { name: 'sweets', emoji: ['🍩', '🧁', '🍭'], fill: WallpaperGradients[1], layout: 'scatter' },
  { name: 'pets', emoji: ['🐶', '🐱'], fill: WallpaperGradients[6], layout: 'grid' },
  { name: 'party', emoji: ['🎉', '🎈', '✨'], fill: WallpaperGradients[3], layout: 'rings' },
] as const;

/** The Color source's ready-made wallpapers; Customize opens the colour picker. */
export const ColorPresets = [
  { name: 'sunset', fill: WallpaperGradients[6] },
  { name: 'sky', fill: WallpaperGradients[5] },
  { name: 'blush', fill: WallpaperGradients[0] },
  { name: 'forest', fill: WallpaperGradients[4] },
  { name: 'night', fill: WallpaperGradients[11] },
  { name: 'graphite', fill: '#1c1c1e' },
] as const;
