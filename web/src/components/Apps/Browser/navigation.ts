import { settings as phoneSettings } from '../../../publicConfig';

export type Visit = { url: string; visited: number };
export type Tab = { id: number; pages: string[]; index: number; revision: number };
export const newTab = (id: number): Tab => ({ id, pages: [''], index: 0, revision: 0 });
export const address = (tab: Tab) => tab.pages[tab.index];
export const favorites = (
  Array.isArray(phoneSettings.browser.DefaultBookmarks)
    ? phoneSettings.browser.DefaultBookmarks
    : []
).map((item) => ({
  url: item.url,
  name: item.title,
  icon: 'solar:global-bold',
  color: '#3085eb',
}));
export const searchUrl = 'https://en.wikipedia.org/wiki/Special:Search?search=';
export function destination(input: string) {
  let raw = input.trim();
  if (!raw) return '';
  // Google search (Config.Browser.GoogleCX) shows its results on the phone's own page.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw) && (!raw.includes('.') || /\s/.test(raw)))
    raw = (
      (!phoneSettings.googleSearch && phoneSettings.browser.SearchUrl) ||
      searchUrl + '%s'
    ).replace('%s', encodeURIComponent(raw));
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw);
    const host = url.hostname;
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !host.includes('.') ||
      host.startsWith('cfx-nui-') ||
      /^(localhost|127\.|10\.|0\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)|\.(local|localhost|internal)\.?$/i.test(
        host
      )
    )
      return '';
    const matches = (domain: string) => host === domain || host.endsWith('.' + domain);
    const { BlacklistedDomains, WhitelistedDomains } = phoneSettings.browser;
    if (Array.isArray(BlacklistedDomains) && BlacklistedDomains.some(matches)) return '';
    if (WhitelistedDomains.length && !WhitelistedDomains.some(matches)) return '';
    return url.href;
  } catch {
    return '';
  }
}
export function title(url: string) {
  if (!url) return '';
  const page = new URL(url);
  return (
    favorites.find((item) => item.url === url)?.name ??
    ((page.hostname === 'en.wikipedia.org' && page.searchParams.get('search')) ||
      page.hostname.replace(/^www\./, ''))
  );
}
