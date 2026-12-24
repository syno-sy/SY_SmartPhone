import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type Article = {
  id: number;
  author: string;
  avatar?: string;
  title: string;
  body: string;
  photos: string[];
  /** A YouTube video id. */
  video?: string | null;
  breaking: boolean;
  views: number;
  likes: number;
  liked: boolean;
  /** Yours to edit and delete (every article, for an admin). */
  mine: boolean;
  created: number;
};
export type Draft = Pick<Article, 'title' | 'body' | 'photos' | 'breaking'> & {
  id?: number;
  video: string;
};
export type Request =
  | { action?: undefined }
  | { action: 'view' | 'like' | 'delete'; id: number }
  | ({ action: 'save' } & Omit<Draft, 'video'> & { video?: string });
export type Result = {
  articles?: Article[];
  canPost?: boolean;
  maxPhotos?: number;
  error?: boolean;
  reason?: string;
};

export async function request(data: Request): Promise<Result> {
  const preview = isEnvBrowser() ? (await import('./demo')).demo(data) : undefined;
  return fetchNui<Result>('news:request', data, preview).catch((): Result => ({ error: true }));
}
