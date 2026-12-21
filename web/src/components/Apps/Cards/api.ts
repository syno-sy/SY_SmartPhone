import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type Holder = {
  firstname?: string;
  lastname?: string;
  dob?: string;
  gender?: 'male' | 'female';
  nationality?: string;
  height?: number;
};
/** One card, as server/apps/cards.lua builds it. */
export type Card = {
  key: string;
  type: 'id_card' | 'license' | 'business_card' | 'ticket' | 'coupon';
  holder?: Holder;
  photo?: string;
  number?: string;
  licenseType?: string;
  label?: string;
  job?: string;
  role?: string;
  name?: string;
  phone?: string;
  id?: number;
  title?: string;
  subtitle?: string;
  place?: string;
  /** A ticket's start or a coupon's expiry, in ms. */
  at?: number;
  code?: string;
  image?: string;
  color?: string;
};
export type Request =
  | { action: 'list' }
  | { action: 'discard'; key: string }
  | { action: 'show' | 'give'; key: string; target: number };
export type Result = { cards?: Card[]; ok?: boolean; error?: string };

export async function request(data: Request): Promise<Result> {
  try {
    if (isEnvBrowser()) return (await import('./demo')).demo(data);
    return await fetchNui<Result>('cards:request', data);
  } catch {
    return { error: 'failed' };
  }
}

export const holderName = (h?: Holder) => [h?.firstname, h?.lastname].filter(Boolean).join(' ');
