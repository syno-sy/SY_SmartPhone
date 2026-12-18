import { cpSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import defaults from '../config/DefaultPhoneData.json' with { type: 'json' };

const FONT_EXTENSIONS = new Set(['.ttf', '.otf', '.woff', '.woff2', '.eot']);
const IMAGE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.svg',
  '.webp',
  '.avif',
  '.ico',
]);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac']);
const APP_SOURCE_MARKER = '/src/components/Apps/';

function toPosixPath(filePath: string): string {
  return filePath.replaceAll('\\', '/');
}

function isAppSourceFile(filePath?: string | null): boolean {
  return !!filePath && toPosixPath(filePath).includes(APP_SOURCE_MARKER);
}

function copyStaticResourceFolders(): Plugin {
  let root = process.cwd();
  let outDir = 'build';

  return {
    name: 'copy-static-resource-folders',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = config.build.outDir;
    },
    closeBundle() {
      const staticCopies = [
        { source: 'img', target: 'img' },
        { source: 'sounds', target: 'sounds' },
        { source: 'sy-assets/CREDITS.txt', target: 'CREDITS.txt' },
      ];

      for (const { source, target } of staticCopies) {
        const sourcePath = path.resolve(root, source);
        if (!existsSync(sourcePath)) continue;
        const targetPath = path.resolve(root, outDir, target);
        cpSync(sourcePath, targetPath, {
          recursive: true,
          filter: (filePath) =>
            filePath !== path.join(root, 'img', 'garage') &&
            path.extname(filePath).toLowerCase() !== '.psd',
        });
      }
    },
  };
}

// Keep lazy chunks limited to the app entry points listed in the phone config.
function phoneApps(): Plugin {
  const id = 'virtual:phone-apps';
  return {
    name: 'phone-apps',
    resolveId(source) {
      if (source === id) return '\0' + id;
    },
    load(source) {
      if (source !== '\0' + id) return;
      const entries = new Set(defaults.myapps.map((app) => app.component));
      const loaders = Array.from(entries, (entry) => {
        if (!/^(?:[\w-]+\/)*[\w-]+\.tsx$/.test(entry))
          throw new Error('Invalid phone app entry: ' + entry);
        return (
          JSON.stringify(entry) +
          ': () => import(' +
          JSON.stringify(APP_SOURCE_MARKER + entry) +
          ')'
        );
      });
      return 'export default {' + loaders.join(',') + '}';
    },
  };
}

export default defineConfig(() => {
  // Browser previews have no Lua runtime. Read the avatar and active phone format for the simulator.
  const config = readFileSync(new URL('../config/Config.lua', import.meta.url), 'utf8');
  const avatar = config.match(/^\s*Config\.DefaultProfilePhoto\s*=\s*(['"])(.+?)\1/m)?.[2];
  if (!avatar) throw new Error('Config.DefaultProfilePhoto must be a quoted path or URL');

  const formatType = config.match(/^\s*Config\.PhoneFormatType\s*=\s*['"]([^'"]+)['"]/m)?.[1];
  const format = config
    .split('Config.PhoneNumberFormats')[1]
    ?.split(/\btype\s*=\s*/)
    .find((entry) => entry.match(/^['"]([^'"]+)['"]/)?.[1] === formatType);
  const pattern = format?.match(/\bpattern\s*=\s*['"]([^'"]+)['"]/)?.[1];
  const digitGroups = format
    ?.match(/digitGroups\s*=\s*\{([^}]+)\}/)?.[1]
    .match(/\d+/g)
    ?.map(Number);
  if (!pattern || !digitGroups?.length) throw new Error('Invalid Config.PhoneNumberFormats entry');

  const appChunkNames = new Set<string>();

  return {
    define: {
      'import.meta.env.VITE_DEFAULT_PROFILE_PHOTO': JSON.stringify(avatar),
      'import.meta.env.VITE_PHONE_FORMAT': JSON.stringify({ pattern, digitGroups }),
    },
    plugins: [react(), phoneApps(), copyStaticResourceFolders()],
    base: './',
    server: {
      port: 4444,
    },
    build: {
      outDir: 'build',
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 40,
              },
              { name: 'mantine', test: /[\\/]node_modules[\\/]@mantine[\\/]/, priority: 30 },
              {
                name: 'icons',
                test: /[\\/](node_modules[\\/]@iconify[\\/]|src[\\/]icons\.json$)/,
                priority: 20,
              },
              { name: 'dnd', test: /[\\/]node_modules[\\/]@dnd-kit[\\/]/, priority: 10 },
            ],
          },
          entryFileNames: 'assets/[name]-[hash].js',
          chunkFileNames: (chunkInfo) => {
            const isAppChunk =
              isAppSourceFile(chunkInfo.facadeModuleId) ||
              chunkInfo.moduleIds.some((moduleId) => isAppSourceFile(moduleId));

            if (isAppChunk) {
              appChunkNames.add(chunkInfo.name);
              return 'apps/[name]-[hash].js';
            }
            return 'assets/[name]-[hash].js';
          },
          assetFileNames: (assetInfo) => {
            const fileName = assetInfo.names?.[0] ?? assetInfo.name ?? '';
            const ext = path.extname(fileName).toLowerCase();
            const baseName = path.basename(fileName, ext);

            if (FONT_EXTENSIONS.has(ext)) return 'fonts/[name]-[hash][extname]';
            if (IMAGE_EXTENSIONS.has(ext)) return 'img/[name]-[hash][extname]';
            if (AUDIO_EXTENSIONS.has(ext)) return 'sounds/[name]-[hash][extname]';

            if (
              ext === '.css' &&
              (appChunkNames.has(baseName) ||
                assetInfo.originalFileNames?.some((name) => isAppSourceFile(name)))
            ) {
              return 'apps/[name]-[hash][extname]';
            }

            return 'assets/[name]-[hash][extname]';
          },
        },
      },
    },
  };
});
