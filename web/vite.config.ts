import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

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

// https://vitejs.dev/config/
export default defineConfig(() => {
  const appChunkNames = new Set<string>();

  return {
    plugins: [react(), copyStaticResourceFolders()],
    base: './',
    server: {
      port: 4444,
    },
    build: {
      outDir: 'build',
      rolldownOptions: {
        output: {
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
