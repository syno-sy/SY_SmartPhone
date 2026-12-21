import { useCallback, useEffect, useState } from 'react';
import { fetchNui } from '../../../utils/fetchNui';
import { useAppActive } from '../appActive';
import { WallpaperCollections, WallpaperMeshes } from '../Settings/modules/Wallpaper/WallpaperData';

/** The colour of the Framez icon. */
export const ACCENT = '#c026d3';

export type Identity = {
  username: string;
  avatar?: string;
  displayName?: string;
  badge?: 'public' | 'company' | 'government';
};
export type Post = Identity & {
  street?: string;
  kind?: 'image' | 'video';
  id: number;
  profileId: number;

  image: string;
  caption: string;
  date: number;
  likes: number;
  comments: number;
  liked: boolean;
  mine: boolean;
};

export type PostUpdate = Partial<Pick<Post, 'likes' | 'liked' | 'comments'>>;
export type Profile = Identity & {
  requests?: number;
  locked?: number;
  requested?: boolean;
  id: number;

  bio: string;
  posts: number;
  followers: number;
  following: number;
  followed: boolean;
  mine: boolean;
};

export type Comment = Identity & {
  image?: string;
  id: number;
  profileId: number;

  text: string;
  date: number;
  canDelete: boolean;
};

export type Person = Identity & {
  id: number;
  bio?: string;
  mine?: boolean;
  followed?: boolean;
  requested?: boolean;
};

export type Reply<T = object> = { ok: boolean; error?: string } & Partial<T>;

/** One server request; `mock` is what the browser preview answers with. */
export function framez<T = object>(name: string, data: object, mock: Reply<T>): Promise<Reply<T>> {
  return fetchNui<Reply<T>>(`framez:${name}`, data, mock).catch(() => ({ ok: false }) as Reply<T>);
}

export const samplePeople: Person[] = ['syno', 'alex.morgan', 'riya', 'taylor', 'mike'].map(
  (username, i) => ({
    id: i + 1,
    username,
    displayName: ['Syno Kim', 'Alex Morgan', 'Riya Patel', 'Taylor Reed', 'Mike Ross'][i],
    avatar: WallpaperMeshes[i].src,
    badge: i === 3 ? 'company' : i < 3 ? 'public' : undefined,
    followed: i === 1 || i === 2,
    mine: i === 0,
  })
);
export let previewId = 1;
export function selectPreview(id: number) {
  previewId = id;
  samplePeople.forEach((p) => {
    p.mine = p.id === id;
  });
  mockPosts.forEach((p) => {
    p.mine = p.profileId === id;
  });
}
const now = Math.floor(Date.now() / 1000);

export const mockPosts: Post[] = [
  {
    ...samplePeople[1],
    id: 3,
    profileId: 2,
    username: 'alex.morgan',
    image: './img/backgrounds/sy_aurora.webp',
    caption: 'Night drive over Vespucci.',
    date: now - 1500,
    likes: 12,
    comments: 2,
    liked: false,
    mine: false,
  },
  {
    ...samplePeople[0],
    id: 2,
    profileId: 1,
    username: 'syno',
    image: './img/backgrounds/sy_lagoon.webp',
    caption: 'New wheels.',
    date: now - 92000,
    likes: 4,
    comments: 0,
    liked: true,
    mine: true,
  },
  ...WallpaperCollections.slice(1).map((bg, i) => {
    const person = samplePeople[(i % 4) + 1];
    return {
      ...person,
      id: 20 + i,
      profileId: person.id,
      image: bg.src,
      caption: '',
      date: now - 120000 - i * 3600,
      likes: i,
      comments: 0,
      liked: false,
      mine: false,
    };
  }),
];

export const mockProfile = (id = previewId): Profile => ({
  ...(samplePeople.find((p) => p.id === id) ?? samplePeople[0]),
  id,
  bio: samplePeople.find((p) => p.id === id)?.bio ?? 'Los Santos, mostly after dark.',
  posts: mockPosts.filter((p) => p.profileId === id).length,
  followers: 4,
  following: samplePeople.filter((p) => p.id !== id && p.followed).length,
  followed: !!samplePeople.find((p) => p.id === id)?.followed,
  mine: id === previewId,
});
type Page = { posts: Post[]; more: boolean; profile: Profile };

/** The feed, or one profile with its posts. Read again each time the app comes to the front. */
export function usePosts(name: 'getFeed' | 'getProfile', id?: number) {
  const active = useAppActive();
  const [page, setPage] = useState<Reply<Page> | null>(null);

  const load = useCallback(
    async (beforeId?: number) => {
      const profile = name === 'getProfile' ? mockProfile(id) : undefined;
      const posts = profile ? mockPosts.filter((p) => p.profileId === profile.id) : mockPosts;
      const next = await framez<Page>(
        name,
        { id, beforeId },
        { ok: true, profile, posts: beforeId ? [] : posts, more: false }
      );
      setPage((old) => {
        if (!beforeId) return next;
        // A further page that failed leaves what is already on screen.
        if (!next.ok) return old;
        return { ...next, posts: [...(old?.posts ?? []), ...(next.posts ?? [])] };
      });
    },
    [name, id]
  );

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  const posts = page?.posts ?? [];
  return {
    loaded: page !== null,
    error: page?.error,
    failed: page !== null && !page.ok,
    posts,
    profile: page?.profile,
    more: page?.more === true,
    loadMore: () => void load(posts[posts.length - 1]?.id),
    reload: () => void load(),
    updatePost: (id: number, patch: PostUpdate) =>
      setPage(
        (old) =>
          old && {
            ...old,
            posts: old.posts?.map((item) => (item.id === id ? { ...item, ...patch } : item)),
          }
      ),
    remove: (postId: number) =>
      setPage((old) => old && { ...old, posts: old.posts?.filter((p) => p.id !== postId) }),
  };
}
