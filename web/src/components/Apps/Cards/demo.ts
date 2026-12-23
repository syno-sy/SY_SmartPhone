import { me } from '../../../utils/demoUser';
import type { Card, Request, Result } from './api';

const { firstname, lastname, dob, gender, nationality, height } = me;
const holder = { firstname, lastname, dob, gender, nationality, height };
const day = 86400000;
let cards: Card[] = [
  { key: 'id', type: 'id_card', holder, number: '4F1A09C2' },
  { key: 'license:driver', type: 'license', licenseType: 'driver', holder, number: '9B33E120' },
  { key: 'license:weapon', type: 'license', licenseType: 'weapon', holder, number: '0C7D5A11' },
  {
    key: 'business',
    type: 'business_card',
    job: me.job,
    role: 'Mechanic',
    name: me.name,
    phone: me.number,
    number: '77AC0E31',
  },
  {
    key: 'pass:2',
    type: 'ticket',
    id: 2,
    title: 'Vinewood Bowl Live',
    subtitle: 'Section B · Row 4 · Seat 12',
    place: 'Vinewood Bowl',
    at: Date.now() + 3 * day,
    code: 'VB-2041-B412',
    color: '#5b3cc4',
  },
  {
    key: 'pass:1',
    type: 'coupon',
    id: 1,
    title: '20% off',
    subtitle: 'Burger Shot',
    place: 'Any Burger Shot',
    at: Date.now() + 10 * day,
    code: 'BURGER20',
    color: '#e8632b',
  },
];

export function demo(data: Request): Result {
  if (data.action === 'discard') cards = cards.filter((card) => card.key !== data.key);
  if (data.action === 'show' || data.action === 'give') return { ok: true };
  return { cards };
}
