/// <reference types="vite/client" />

declare module 'virtual:phone-apps' {
  import type { ComponentType } from 'react';
  const loaders: Record<string, () => Promise<{ default: ComponentType }>>;
  export default loaders;
}
