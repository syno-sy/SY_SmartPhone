/**
 * Base URL for assets served from FiveCDN (or any CDN).
 * Set VITE_FIVECDN_ASSETS_URL in .env to use FiveCDN for app assets.
 * @example VITE_FIVECDN_ASSETS_URL=https://cdn.example.com/assets
 */
const CDN_BASE =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_FIVECDN_ASSETS_URL) || '';

/**
 * True when the URL's host is localhost or 127.0.0.1.
 */
function isLocalhostUrl(url: string): boolean {
  try {
    const u = url.startsWith('http') ? url : 'http://' + url;
    const host = new URL(u).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

/**
 * When the page is HTTPS, rewrite http:// URLs to https:// to avoid mixed-content.
 * Skips localhost/127.0.0.1.
 */
export function ensureSecureUrl(url: string): string {
  if (!url || typeof url !== 'string') return url;
  if (typeof window === 'undefined' || window.location?.protocol !== 'https:') return url;
  if (!url.startsWith('http://')) return url;
  if (isLocalhostUrl(url)) return url;
  return 'https://' + url.slice(7);
}

/**
 * Returns the full URL for an asset path. If VITE_FIVECDN_ASSETS_URL is set,
 * the path is appended to it (FiveCDN assets); otherwise returns the path as-is
 * (local/relative assets).
 */
export function getCdnAssetUrl(path: string): string {
  if (!path) return '';
  if (!CDN_BASE) return path;
  const normalized = path.startsWith('/') ? path.slice(1) : path;
  const full = `${CDN_BASE.replace(/\/$/, '')}/${normalized}`;
  return ensureSecureUrl(full);
}
