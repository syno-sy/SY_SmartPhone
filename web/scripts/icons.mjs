// Saves the Iconify icons the UI uses into src/icons.json, so the phone never fetches them at
// runtime (FiveM players may be offline, and fetched icons pop in late). Run `pnpm icons` after
// adding an icon; a name built at runtime (`solar:${x}`) is not found and still loads online.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const names = new Map();
const collect = (path) => {
  for (const [, prefix, name] of readFileSync(path, 'utf8').matchAll(
    /['"`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*):([a-z0-9]+(?:-[a-z0-9]+)*)['"`]/g
  )) {
    if (!names.has(prefix)) names.set(prefix, new Set());
    names.get(prefix).add(name);
  }
};
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.tsx?$/.test(entry)) collect(path);
  }
};
walk(root);
// Icons the server config sends the UI, such as the Services business logos.
const configDir = join(root, '../../config');
for (const file of readdirSync(configDir)) {
  if (file.endsWith('.lua')) collect(join(configDir, file));
}

const sets = [];
for (const [prefix, icons] of [...names].sort()) {
  const response = await fetch(
    `https://api.iconify.design/${prefix}.json?icons=${[...icons].sort().join(',')}`
  );
  // Not an icon set (a locale key such as "message:send"), or none of these names exist.
  if (!response.ok) continue;
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== 'object' || !data.icons || !Object.keys(data.icons).length) continue;
  const { not_found: missing, ...set } = data;
  sets.push(set);
  console.log(prefix, Object.keys(data.icons).length, missing ? `missing: ${missing}` : '');
}
writeFileSync(join(root, 'icons.json'), JSON.stringify(sets));
