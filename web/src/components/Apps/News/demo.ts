import { demoUsers, me } from '../../../utils/demoUser';
import type { Article, Request, Result } from './api';

const now = () => Math.floor(Date.now() / 1000);
const article = (
  id: number,
  by: { name: string; avatar: string },
  fields: Partial<Article> & Pick<Article, 'title' | 'body'>
): Article => ({
  id,
  author: by.name,
  avatar: by.avatar,
  photos: [],
  video: null,
  breaking: false,
  views: 0,
  likes: 0,
  liked: false,
  mine: false,
  created: now(),
  ...fields,
});

const articles: Article[] = [
  article(5, demoUsers.maya, {
    title: 'Pacific Standard vault hit in broad daylight',
    body: 'Police have closed Vinewood Boulevard after a crew left the Pacific Standard bank with an unknown sum shortly after noon.\n\nWitnesses describe four masked people and a getaway van heading for the Del Perro freeway. LSPD asks anyone with dashcam footage to come forward.',
    photos: ['./img/backgrounds/sy_ember.webp'],
    breaking: true,
    views: 842,
    likes: 64,
    created: now() - 25 * 60,
  }),
  article(4, demoUsers.jordan, {
    title: 'Vespucci Pier reopens with a new night market',
    body: 'After three months of repairs the pier is open again, with forty food stalls every Friday and Saturday night.\n\nThe city expects the market to bring thousands of visitors to the beach front this winter.',
    photos: ['./img/backgrounds/sy_lagoon.webp', './img/backgrounds/sy_dune.webp'],
    views: 310,
    likes: 41,
    liked: true,
    created: now() - 3 * 3600,
  }),
  article(3, me, {
    title: 'Los Santos Customs wins the Vinewood car show',
    body: 'A restored 1969 Tornado took the top prize on Saturday. The team spent eight months rebuilding the engine by hand.',
    video: 'dQw4w9WgXcQ',
    views: 128,
    likes: 19,
    mine: true,
    created: now() - 9 * 3600,
  }),
  article(2, demoUsers.zoe, {
    title: 'Storm warning for Blaine County this weekend',
    body: 'Forecasters expect heavy rain and strong winds from Friday evening. Sandy Shores residents are asked to secure loose items and avoid Route 68 after dark.',
    photos: ['./img/backgrounds/sy_monsoon.webp'],
    views: 205,
    likes: 12,
    created: now() - 26 * 3600,
  }),
  article(1, demoUsers.ivy, {
    title: 'City council approves new metro line to Paleto Bay',
    body: 'The northern extension will add six stations and should open within two years, cutting the trip from Los Santos to under forty minutes.',
    views: 97,
    likes: 8,
    created: now() - 3 * 86400,
  }),
];

export function demo(input: Request): Result {
  const index = 'id' in input ? articles.findIndex((a) => a.id === input.id) : -1;
  const found = articles[index];
  if (input.action === 'delete' && found) articles.splice(index, 1);
  if (input.action === 'view' && found) found.views++;
  if (input.action === 'like' && found) {
    found.liked = !found.liked;
    found.likes += found.liked ? 1 : -1;
  }
  if (input.action === 'save') {
    const fields = {
      title: input.title,
      body: input.body,
      photos: input.photos,
      video: input.video || null,
    };
    if (found) Object.assign(found, fields);
    else
      articles.unshift(
        article(Math.max(0, ...articles.map((a) => a.id)) + 1, me, {
          ...fields,
          breaking: input.breaking,
          mine: true,
        })
      );
  }
  return { articles: articles.map((a) => ({ ...a })), canPost: true, maxPhotos: 4 };
}
