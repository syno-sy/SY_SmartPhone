import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { fetchPhotosLibrary, usePhotosStore } from '../../../stores/photosStore';
import { ensureSecureUrl, isVideoUrl } from '../../../utils/cdn';
import { fetchNui } from '../../../utils/fetchNui';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { EMOJI_CATEGORIES, searchEmoji } from './emoji';
import { MessageSheet, useMountedSheet } from './MessageSheet';
import classes from './Messages.module.css';

export type PendingMedia = { src: string; type: 'image' | 'video' };

export const MAX_PENDING_MEDIA = 10;

/** Photos waiting above the composer; each has a remove button. */
export function PendingMediaRail({
  items,
  onRemove,
}: {
  items: PendingMedia[];
  onRemove: (index: number) => void;
}) {
  const { t } = useLocales();
  if (items.length === 0) return null;
  return (
    <div className={classes.pending}>
      {items.map((item, index) => (
        <span key={`${item.src}:${index}`} className={classes.pendingItem}>
          {item.type === 'video' ? (
            <>
              <video src={item.src} muted preload="metadata" />
              <span className={classes.pendingPlay}>
                <Icon icon="solar:play-bold" />
              </span>
            </>
          ) : (
            <img src={item.src} alt="" draggable={false} />
          )}
          <UnstyledButton
            className={classes.pendingClose}
            aria-label={t('common.delete')}
            onClick={() => onRemove(index)}
          >
            <Icon icon="mingcute:close-line" />
          </UnstyledButton>
        </span>
      ))}
    </div>
  );
}

/** Emoji grid with search and a category bar, shown under the composer. */
export function EmojiPanel({ onPick }: { onPick: (emoji: string) => void }) {
  const { t } = useLocales();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(EMOJI_CATEGORIES[0].key);

  const results = useMemo(() => searchEmoji(query), [query]);
  const current = EMOJI_CATEGORIES.find((c) => c.key === category) ?? EMOJI_CATEGORIES[0];
  const list = query.trim() ? results : current.items.map((item) => item.emoji);

  return (
    <section className={`${classes.panel} ${classes.emojiPanel}`} aria-label={t('message.emoji')}>
      <span className={classes.panelGrip} aria-hidden />
      <label className={classes.panelSearch}>
        <Icon icon="mingcute:search-line" />
        <input
          value={query}
          placeholder={t('message.searchEmoji')}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      <PhoneScrollArea className={classes.emojiScroll}>
        {list.length === 0 ? (
          <p className={classes.panelEmpty}>{t('message.noResults')}</p>
        ) : (
          <div className={classes.emojiGrid}>
            {list.map((emoji, index) => (
              <UnstyledButton
                key={`${emoji}:${index}`}
                className={classes.emojiItem}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onPick(emoji)}
              >
                {emoji}
              </UnstyledButton>
            ))}
          </div>
        )}
      </PhoneScrollArea>
      <div className={classes.emojiTabs}>
        {EMOJI_CATEGORIES.map((item) => (
          <UnstyledButton
            key={item.key}
            className={classes.emojiTab}
            data-on={(!query.trim() && item.key === category) || undefined}
            aria-label={t(`message.emojiCategory.${item.key}`)}
            onClick={() => {
              setQuery('');
              setCategory(item.key);
            }}
          >
            {item.icon}
          </UnstyledButton>
        ))}
      </div>
    </section>
  );
}

type Gif = { url: string; preview: string };

// Browser preview only.
const MOCK_GIFS: Gif[] = [1, 2, 3, 4, 5, 6]
  .map((n) => `https://picsum.photos/seed/gif${n}/240/${140 + n * 20}`)
  .map((url) => ({ url, preview: url }));

function parseGifs(value: unknown): Gif[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const url = 'url' in entry && typeof entry.url === 'string' ? entry.url : '';
    const preview = 'preview' in entry && typeof entry.preview === 'string' ? entry.preview : url;
    return /^https:\/\//.test(url) ? [{ url, preview }] : [];
  });
}

/** GIF search (Tenor or Giphy, set on the server) shown under the composer. Picking one sends it. */
export function GifPanel({ onPick }: { onPick: (url: string) => void }) {
  const { t } = useLocales();
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState<Gif[]>([]);
  const [provider, setProvider] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Trending first, then a search 400 ms after typing stops.
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(
      () => {
        setLoading(true);
        void fetchNui<{ ok?: boolean; gifs?: unknown; provider?: string; error?: string }>(
          'message:searchGifs',
          { query: query.trim() },
          { ok: true, provider: 'tenor', gifs: MOCK_GIFS }
        )
          .catch(() => null)
          .then((response) => {
            if (!live) return;
            setLoading(false);
            if (response?.ok !== true) {
              setError(response?.error || t('message.noGifs'));
              return;
            }
            setError(null);
            setProvider(response.provider ?? null);
            setGifs(parseGifs(response.gifs));
          });
      },
      query.trim() ? 400 : 0
    );
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [query, t]);

  return (
    <section className={`${classes.panel} ${classes.gifPanel}`} aria-label={t('message.gif')}>
      <span className={classes.panelGrip} aria-hidden />
      <label className={classes.panelSearch}>
        <Icon icon="mingcute:search-line" />
        <input
          value={query}
          placeholder={t('message.searchGifs')}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        {loading && <Loader size={14} />}
      </label>
      <PhoneScrollArea className={classes.emojiScroll}>
        {error || (!loading && gifs.length === 0) ? (
          <p className={classes.panelEmpty}>{error ?? t('message.noGifs')}</p>
        ) : (
          <div className={classes.gifGrid}>
            {gifs.map((gif) => (
              <UnstyledButton
                key={gif.url}
                className={classes.gifItem}
                onClick={() => onPick(gif.url)}
              >
                <img src={gif.preview} alt="" loading="lazy" draggable={false} />
              </UnstyledButton>
            ))}
          </div>
        )}
      </PhoneScrollArea>
      {provider && (
        <span className={classes.gifPowered}>
          {t('message.gifPoweredBy', { provider: provider === 'giphy' ? 'GIPHY' : 'Tenor' })}
        </span>
      )}
    </section>
  );
}

/** Whether the server has GIFs turned on (asked once). */
let gifEnabled: Promise<boolean> | null = null;
export function loadGifEnabled() {
  gifEnabled ??= fetchNui<{ enable?: boolean }>('message:gifConfig', {}, { enable: true })
    .then((response) => response?.enable === true)
    .catch(() => false);
  return gifEnabled;
}

type PickerItem = { id: string; src: string; type: 'image' | 'video' };

/**
 * "Choose Media" sheet: the Photos library (All / Photos / Videos), a pasted
 * URL, and numbered multi-select up to `max` items.
 */
export function MediaPicker({
  max,
  onAdd,
  onClose,
}: {
  max: number;
  onAdd: (items: PendingMedia[]) => void;
  onClose: () => void;
}) {
  const { t } = useLocales();
  const { media } = usePhotosStore();
  const [loading, setLoading] = useState(media.length === 0);
  const [tab, setTab] = useState<'all' | 'image' | 'video'>('all');
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState(false);
  const [extra, setExtra] = useState<PickerItem[]>([]);
  const [selected, setSelected] = useState<PickerItem[]>([]);
  const { close: closeSheet, sheetProps } = useMountedSheet(onClose);
  const close = (then?: () => void) =>
    closeSheet(() => {
      then?.();
      onClose();
    });

  useEffect(() => {
    void fetchPhotosLibrary().finally(() => setLoading(false));
  }, []);

  const items = useMemo<PickerItem[]>(() => {
    const library = media
      .filter((item) => item.src)
      .map((item) => ({ id: item.id, src: ensureSecureUrl(item.src), type: item.type }));
    return [...extra, ...library].filter((item) => tab === 'all' || item.type === tab);
  }, [extra, media, tab]);

  const toggle = (item: PickerItem) =>
    setSelected((current) => {
      if (current.some((s) => s.id === item.id)) return current.filter((s) => s.id !== item.id);
      if (current.length >= max) return current;
      return [...current, item];
    });

  const addUrl = () => {
    const value = url.trim();
    if (!/^https?:\/\/\S+$/i.test(value)) {
      setUrlError(true);
      return;
    }
    const item: PickerItem = {
      id: `url:${value}`,
      src: value,
      type: isVideoUrl(value) ? 'video' : 'image',
    };
    setExtra((current) => (current.some((c) => c.id === item.id) ? current : [item, ...current]));
    setSelected((current) =>
      current.some((s) => s.id === item.id) || current.length >= max ? current : [...current, item]
    );
    setUrl('');
  };

  return (
    <MessageSheet
      {...sheetProps}
      top={110}
      title={t('message.chooseMedia')}
      description={t('message.selectedOf', { count: selected.length, max })}
    >
      <form
        className={classes.pickerUrl}
        data-error={urlError || undefined}
        onSubmit={(event) => {
          event.preventDefault();
          addUrl();
        }}
      >
        <Icon icon="solar:link-linear" />
        <input
          value={url}
          placeholder={t('message.pasteImageUrl')}
          onChange={(event) => {
            setUrl(event.currentTarget.value);
            setUrlError(false);
          }}
        />
        <UnstyledButton type="submit" className={classes.pickerUrlAdd} disabled={!url.trim()}>
          {t('photos.add')}
        </UnstyledButton>
      </form>

      <OffsetSegmentedControl
        className={classes.pickerTabs}
        aria-label={t('photos.filterMedia')}
        fullWidth
        value={tab}
        onChange={(value) => setTab(value as typeof tab)}
        data={[
          { label: t('photos.all'), value: 'all' },
          { label: t('photos.images'), value: 'image' },
          { label: t('photos.videos'), value: 'video' },
        ]}
      />

      <PhoneScrollArea className={classes.pickerScroll}>
        {loading && items.length === 0 ? (
          <div className={classes.center}>
            <Loader size="sm" />
          </div>
        ) : items.length === 0 ? (
          <p className={classes.panelEmpty}>{t('message.noPhotos')}</p>
        ) : (
          <div className={classes.galleryGrid}>
            {items.map((item) => {
              const order = selected.findIndex((s) => s.id === item.id);
              return (
                <UnstyledButton
                  key={item.id}
                  className={classes.galleryItem}
                  data-selected={order >= 0 || undefined}
                  onClick={() => toggle(item)}
                >
                  {item.type === 'video' ? (
                    <video src={item.src} muted preload="metadata" />
                  ) : (
                    <img src={item.src} alt="" draggable={false} loading="lazy" />
                  )}
                  {item.type === 'video' && (
                    <span className={classes.galleryVideo}>
                      <Icon icon="solar:videocamera-record-bold" />
                    </span>
                  )}
                  <span className={classes.galleryCheck}>{order >= 0 ? order + 1 : ''}</span>
                </UnstyledButton>
              );
            })}
          </div>
        )}
      </PhoneScrollArea>

      {selected.length > 0 && (
        <UnstyledButton
          className={classes.pickerAdd}
          onClick={() =>
            close(() => onAdd(selected.map((item) => ({ src: item.src, type: item.type }))))
          }
        >
          {t('message.addItems', { count: selected.length })}
        </UnstyledButton>
      )}
    </MessageSheet>
  );
}
