import type { CSSProperties } from 'react';
import { Icon } from '@iconify/react';
import { Avatar } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { settings } from '../../../publicConfig';
import { PhoneNumber } from '../../PhoneNumber';
import { holderName, type Card } from './api';
import css from './Cards.module.css';

const GRADIENTS: Record<string, [string, string]> = {
  id_card: ['#3478f6', '#1d3f9e'],
  driver: ['#14a37f', '#0a6650'],
  weapon: ['#d0453a', '#7d1f15'],
  business: ['#e0a422', '#a0620b'],
  business_card: ['#2c2c30', '#111114'],
};

/** A colour pair for a card: its own colour, a known licence type, or one derived from the name. */
function gradient(card: Card): [string, string] {
  if (card.color) return [card.color, `color-mix(in srgb, ${card.color} 55%, #000)`];
  const known = GRADIENTS[card.licenseType ?? card.type];
  if (known) return known;
  let hue = 0;
  for (const char of card.licenseType ?? card.type) hue = (hue * 31 + char.charCodeAt(0)) % 360;
  return [`hsl(${hue} 60% 46%)`, `hsl(${hue} 65% 26%)`];
}

/** The card's name: "ID Card", a licence label, the job, or the pass title. */
export function useCardTitle() {
  const { t } = useLocales();
  return (card: Card) => {
    if (card.type === 'id_card') return t('cards.idCard');
    if (card.type === 'business_card') return card.job || t('cards.businessCard');
    if (card.type !== 'license') return card.title || '';
    if (card.label) return card.label;
    const key = `cards.license_${card.licenseType}`;
    const known = t(key);
    if (known !== key) return known;
    const words = (card.licenseType || 'license').replace(/_/g, ' ');
    return t('cards.licenseNamed', { name: words.replace(/\b\w/g, (c) => c.toUpperCase()) });
  };
}

export function dateTime(ms: number, withTime = true) {
  return new Date(ms).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime && { hour: '2-digit', minute: '2-digit' }),
  });
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

/** Decorative bars drawn from a code: the same code always gives the same bars. Nothing scans them. */
function Barcode({ value, className }: { value: string; className?: string }) {
  const bars: [number, number][] = [];
  let x = 0;
  for (const char of value + value) {
    const code = char.charCodeAt(0);
    for (let bit = 0; bit < 4; bit++) {
      const width = (code >> bit) & 1 ? 2 : 1;
      if (bit % 2 === 0) bars.push([x, width]);
      x += width;
    }
  }
  return (
    <svg className={className} viewBox={`0 0 ${x} 1`} preserveAspectRatio="none" aria-hidden>
      {bars.map(([left, width]) => (
        <rect key={left} x={left} width={width} height={1} />
      ))}
    </svg>
  );
}

/** One card, drawn like the physical card or pass it stands for. */
export function WalletCard({ card }: { card: Card }) {
  const { t } = useLocales();
  const title = useCardTitle()(card);
  const [from, to] = gradient(card);
  const style = {
    '--card-from': from,
    '--card-to': to,
    ...(card.image && { '--card-image': `url("${card.image}")` }),
  } as CSSProperties;
  const name = card.type === 'business_card' ? card.name || '' : holderName(card.holder);
  const photo = (
    <Avatar
      className={css.photo}
      src={card.photo || settings.defaultProfilePhoto}
      radius="md"
      alt=""
    >
      {initials(name)}
    </Avatar>
  );

  if (card.type === 'ticket' || card.type === 'coupon')
    return (
      <div className={css.card} data-kind={card.type} style={style}>
        <div className={css.cardTop}>
          <span className={css.cardKicker}>
            <Icon
              icon={card.type === 'ticket' ? 'solar:ticket-bold' : 'solar:sale-bold'}
              aria-hidden
            />
            {card.type === 'ticket' ? t('cards.ticket') : card.subtitle || t('cards.coupon')}
          </span>
        </div>
        <div className={css.cardMain}>
          <span className={css.cardTitle}>{title}</span>
          {card.type === 'ticket' && card.subtitle && (
            <span className={css.cardLine}>{card.subtitle}</span>
          )}
          {card.place && <span className={css.cardLine}>{card.place}</span>}
        </div>
        <div className={css.cardBottom}>
          {card.at ? (
            <span>
              {card.type === 'coupon'
                ? t('cards.validUntilDate', { date: dateTime(card.at, false) })
                : dateTime(card.at)}
            </span>
          ) : (
            <span />
          )}
          {card.code && (
            <span className={css.passCode}>
              <Barcode className={css.barcode} value={card.code} />
              <span className={css.code}>{card.code}</span>
            </span>
          )}
        </div>
      </div>
    );

  if (card.type === 'business_card')
    return (
      <div className={css.card} data-kind="business_card" style={style}>
        <div className={css.cardTop}>
          <span className={css.cardKicker}>{t('cards.businessCard')}</span>
          <Icon className={css.cardMark} icon="solar:case-round-bold" aria-hidden />
        </div>
        <div className={css.cardMain}>
          <span className={css.cardTitle}>{title}</span>
          {card.role && <span className={css.cardLine}>{card.role}</span>}
        </div>
        <div className={css.cardBottom}>
          <span className={css.holder}>
            {photo}
            <span>{name}</span>
          </span>
          {card.phone && <PhoneNumber value={card.phone} />}
        </div>
      </div>
    );

  const fields: [string, string | undefined][] = [
    [t('cards.dobShort'), card.holder?.dob],
    [t('cards.gender'), card.holder?.gender && t(`cards.${card.holder.gender}`)],
    [t('cards.height'), card.holder?.height ? `${card.holder.height} cm` : undefined],
    [t('cards.nationality'), card.holder?.nationality],
  ];
  return (
    <div className={css.card} data-kind={card.type} data-document style={style}>
      <div className={css.docBand}>
        <span className={css.cardKicker}>
          <Icon icon="solar:shield-star-bold" aria-hidden />
          {t('cards.state')}
        </span>
        <span className={css.cardType}>{title}</span>
      </div>
      <div className={css.identity}>
        {photo}
        <div className={css.fields}>
          <span className={css.cardTitle}>{name || t('cards.unknown')}</span>
          <div className={css.fieldGrid}>
            {fields.map(([label, value]) =>
              value ? (
                <span key={label} className={css.field}>
                  <small>{label}</small>
                  {value}
                </span>
              ) : null
            )}
          </div>
          {card.number && (
            <span className={css.field}>
              <small>{t('cards.number')}</small>
              <span className={css.code}>{card.number}</span>
            </span>
          )}
        </div>
        <span className={css.seal} aria-hidden>
          <Icon icon="solar:star-shine-bold" />
        </span>
      </div>
      <div className={css.docFoot}>
        <span className={css.signature}>{name}</span>
        {card.number && <Barcode className={css.barcode} value={card.number} />}
      </div>
    </div>
  );
}
