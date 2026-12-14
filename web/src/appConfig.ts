import { settings } from './publicConfig';

export const configuredApps = settings.defaults.myapps;
const byId = new Map(configuredApps.map((app) => [app.name, app]));
const routes = new Map<string, string>();
for (const app of configuredApps) {
  const path = app.path?.trim().toLowerCase();
  if (path?.startsWith('/') && !routes.has(path)) routes.set(path, app.name);
}

export function resolveAppId(value: unknown) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  if (!key) return null;
  return key.startsWith('/') ? (routes.get(key) ?? null) : key;
}

export function appDefaults(id: string | null) {
  return id ? byId.get(id) : undefined;
}

export function notificationVolume(id: string | null) {
  const level = appDefaults(id)?.notificationSound;
  return typeof level === 'number' ? Math.min(1, Math.max(0, level)) : 0.6;
}
