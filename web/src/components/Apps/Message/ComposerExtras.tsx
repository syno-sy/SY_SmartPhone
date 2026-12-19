import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { fetchNui } from '../../../utils/fetchNui';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { EMOJI_CATEGORIES, searchEmoji } from './emoji';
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
/** `embedded`: inside another sheet, so no grip, rounded top or sheet background of its own. */
export function EmojiPanel({
  onPick,
  embedded,
}: {
  onPick: (emoji: string) => void;
  embedded?: boolean;
}) {
  const { t } = useLocales();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(EMOJI_CATEGORIES[0].key);

  const results = useMemo(() => searchEmoji(query), [query]);
  const current = EMOJI_CATEGORIES.find((c) => c.key === category) ?? EMOJI_CATEGORIES[0];
  const list = query.trim() ? results : current.items.map((item) => item.emoji);

  return (
    <section
      className={`${classes.panel} ${classes.emojiPanel}`}
      data-embedded={embedded || undefined}
      aria-label={t('message.emoji')}
    >
      {!embedded && <span className={classes.panelGrip} aria-hidden />}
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
