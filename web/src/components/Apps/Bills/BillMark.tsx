import type { CSSProperties } from 'react';
import { Icon } from '@iconify/react';
import classes from './Bills.module.css';

const hues = [
  '#5e5ce6',
  '#0a84ff',
  '#30b0c7',
  '#34c759',
  '#ff9f0a',
  '#ff375f',
  '#bf5af2',
  '#64d2ff',
];

/** A stable colour for a name, so the same issuer or customer always looks the same. */
export const hueOf = (name: string) =>
  hues[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % hues.length];

/** A rounded square with the name's first letter, or an icon, on the name's colour. */
export function BillMark({
  name,
  icon,
  size = 40,
}: {
  name: string;
  icon?: string;
  size?: number;
}) {
  return (
    <span
      className={classes.mark}
      style={{ background: hueOf(name), '--size': size } as CSSProperties}
      aria-hidden="true"
    >
      {icon ? <Icon icon={icon} /> : name.trim()[0]?.toUpperCase()}
    </span>
  );
}

/** The amount before the one-time late doubling; the server sends the amount already doubled. */
export const principal = (b: { amount: number; overdue?: number }) =>
  b.overdue ? b.amount / 2 : b.amount;
