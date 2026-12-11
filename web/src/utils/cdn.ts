export const isVideoUrl = (url: string) => /\.(mp4|webm|mov|m4v|avi|mkv)(\?|#|$)/i.test(url);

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
