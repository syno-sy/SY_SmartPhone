import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Button, Loader, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { useAppActive } from '../appActive';
import MessageAvatar from '../Message/MessageAvatar';
import { sparkd, type Match, type Me, type Person } from './api';
import css from './Sparkd.module.css';

/** How far (CSS px) a card must be dragged before letting go swipes it. */
const SWIPE_AT = 110;

/** The swipe deck: drag the top card, or use the buttons; a mutual like opens the match screen. */
export function Deck({
  me,
  onMatch,
}: {
  me: Me;
  onMatch: (match: Pick<Match, 'id' | 'peer'>) => void;
}) {
  const { t } = useLocales();
  const active = useAppActive();
  const [deck, setDeck] = useState<Person[]>();
  const [photo, setPhoto] = useState(0);
  const [drag, setDrag] = useState({ x: 0, y: 0, moving: false });
  const start = useRef<{ x: number; y: number; scale: number } | null>(null);
  const leaving = useRef(false);

  const load = useCallback(async () => {
    setDeck(undefined);
    const r = await sparkd<{ deck: Person[] }>('deck');
    setDeck(r.deck ?? []);
  }, []);
  useEffect(() => {
    if (active && !deck) void load();
  }, [active, deck, load]);

  const top = deck?.[0];
  async function swipe(like: boolean) {
    if (!top || leaving.current) return;
    leaving.current = true;
    // Fly out, then take the card off the deck.
    setDrag({ x: like ? 520 : -520, y: drag.y, moving: false });
    const r = await sparkd<{ match: Pick<Match, 'id' | 'peer'> }>('swipe', { id: top.id, like });
    window.setTimeout(() => {
      setDeck((d) => d?.slice(1));
      setPhoto(0);
      setDrag({ x: 0, y: 0, moving: false });
      leaving.current = false;
      if (r.match) onMatch(r.match);
    }, 220);
  }

  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (leaving.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    start.current = {
      x: e.clientX,
      y: e.clientY,
      scale: box.width / e.currentTarget.offsetWidth || 1,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    const s = start.current;
    if (!s) return;
    setDrag({ x: (e.clientX - s.x) / s.scale, y: (e.clientY - s.y) / s.scale, moving: true });
  }
  function up(e: React.PointerEvent<HTMLDivElement>) {
    const s = start.current;
    if (!s) return;
    start.current = null;
    if (Math.abs(drag.x) > SWIPE_AT) return void swipe(drag.x > 0);
    // A tap (no drag) on the left or right half steps through the photos.
    if (top && Math.abs(drag.x) < 6 && Math.abs(drag.y) < 6) {
      const box = e.currentTarget.getBoundingClientRect();
      const right = e.clientX > box.left + box.width / 2;
      setPhoto((p) => Math.min(Math.max(p + (right ? 1 : -1), 0), top.photos.length - 1));
    }
    setDrag({ x: 0, y: 0, moving: false });
  }

  if (!deck)
    return (
      <div className={css.empty}>
        <div className={css.radar}>
          <MessageAvatar size={110} src={me.photos[0]} name={me.name} />
        </div>
        <Text fw={700}>{t('sparkd.deck.lookingTitle')}</Text>
        <Text className={css.muted}>{t('sparkd.deck.lookingSub')}</Text>
        <Loader color="var(--sp-pink)" type="dots" />
      </div>
    );
  if (!top)
    return (
      <div className={css.empty}>
        <Icon
          icon="solar:hearts-bold-duotone"
          width={u(52)}
          style={{ color: 'var(--sp-pink)' }}
          aria-hidden="true"
        />
        <Text fw={700} fz={u(20)}>
          {t('sparkd.deck.emptyTitle')}
        </Text>
        <Text className={css.muted}>{t('sparkd.deck.emptySub')}</Text>
        <Button
          variant="light"
          color="var(--sp-pink)"
          radius="xl"
          leftSection={<Icon icon="solar:refresh-linear" aria-hidden="true" />}
          onClick={() => void load()}
        >
          {t('sparkd.deck.refresh')}
        </Button>
      </div>
    );
  const tilt = drag.x / 20;
  const like = Math.min(Math.max(drag.x / SWIPE_AT, 0), 1);
  const nope = Math.min(Math.max(-drag.x / SWIPE_AT, 0), 1);
  const next = deck[1];
  return (
    <div className={css.deck}>
      <div className={css.stack}>
        {next && (
          <div className={css.card} data-back>
            <img src={next.photos[0]} alt="" />
          </div>
        )}
        <div
          key={top.id}
          className={css.card}
          role="group"
          aria-label={`${top.name}, ${top.age}`}
          style={{
            transform: `translate(${drag.x}px, ${drag.y}px) rotate(${tilt}deg)`,
            transition: drag.moving ? 'none' : 'transform 220ms ease',
          }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <img src={top.photos[photo] ?? top.photos[0]} alt="" />
          {top.photos.length > 1 && (
            <div className={css.bars} aria-hidden="true">
              {top.photos.map((_, i) => (
                <span key={i} data-on={i === photo || undefined} />
              ))}
            </div>
          )}
          <span className={css.stamp} data-kind="like" style={{ opacity: like }}>
            {t('sparkd.deck.likeStamp')}
          </span>
          <span className={css.stamp} data-kind="nope" style={{ opacity: nope }}>
            {t('sparkd.deck.nopeStamp')}
          </span>
          <div className={css.info}>
            <Text className={css.name}>
              {top.name}{' '}
              <Text span fw={300} inherit>
                {top.age}
              </Text>
            </Text>
            <Text fz={u(15)} mt={u(4)} c="#ffffffd9">
              <Icon icon="solar:case-bold" aria-hidden="true" /> {top.job}
            </Text>
          </div>
        </div>
      </div>
      <div className={css.actions}>
        <ActionIcon
          className={css.round}
          data-kind="nope"
          variant="filled"
          aria-label={t('sparkd.deck.nope')}
          onClick={() => void swipe(false)}
        >
          <Icon icon="lucide:x" aria-hidden="true" />
        </ActionIcon>
        <ActionIcon
          className={css.round}
          data-kind="like"
          variant="filled"
          aria-label={t('sparkd.deck.like')}
          onClick={() => void swipe(true)}
        >
          <Icon icon="solar:heart-bold" aria-hidden="true" />
        </ActionIcon>
      </div>
    </div>
  );
}
