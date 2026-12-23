import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type Point = { x: number; y: number };
export type Business = Point & {
  job: string;
  name: string;
  category: string;
  color: string;
  icon: string;
  rating: number;
  total: number;
  workers: { name: string; phone?: string }[];
};
export type Staff = { job: string; available: boolean; duty: boolean; calls: boolean };
export type Review = { id: number; author: string; body: string; stars: number; mine: number };
export type Ticket = {
  id: number;
  /** Set on your own requests, which span every business. */
  job?: string;
  customer: string;
  description: string;
  created: number;
  handler?: string;
  status: 'waiting' | 'progress' | 'closed';
};
export type Thread = Ticket &
  Partial<Point> & {
    mine: number;
    messages: { author: string; body: string; staff: number; created: number }[];
  };
export type Request = {
  action:
    | 'list'
    | 'mine'
    | 'preferences'
    | 'reviews'
    | 'review'
    | 'remove'
    | 'tickets'
    | 'thread'
    | 'reply'
    | 'close'
    | 'create';
  job?: string;
  id?: number;
  team?: boolean;
  key?: 'duty' | 'available' | 'calls';
  value?: boolean;
  body?: string;
  stars?: number;
  location?: boolean;
};
export type Result = {
  error?: string;
  items?: Record<string, Business>;
  staff?: Staff;
  reviews?: Review[];
  tickets?: Ticket[];
  ticket?: Thread;
  id?: number;
  ok?: boolean;
};
export async function request(data: Request): Promise<Result> {
  try {
    const result = await fetchNui<Result>(
      'services:request',
      data,
      isEnvBrowser() ? {} : undefined
    );
    return isEnvBrowser() ? (await import('./demo')).demo(data) : result;
  } catch {
    return { error: 'failed' };
  }
}
