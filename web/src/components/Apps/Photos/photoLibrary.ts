import type { MediaItem, MediaType } from '../../../stores/photosStore';

export type MediaFilter = 'all' | MediaType;
export type Grouping = 'day' | 'month' | 'year';

export const mediaFilters = [
  { value: 'all', label: 'photos.all', icon: 'solar:check-circle-bold' },
  { value: 'image', label: 'photos.photos', icon: 'solar:gallery-bold' },
  { value: 'video', label: 'photos.videos', icon: 'solar:videocamera-record-bold' },
] satisfies { value: MediaFilter; label: string; icon: string }[];

export const groupings = [
  { value: 'day', label: 'photos.groupByDay' },
  { value: 'month', label: 'photos.groupByMonth' },
  { value: 'year', label: 'photos.groupByYear' },
] satisfies { value: Grouping; label: string }[];

export function filterMedia(items: MediaItem[], filter: MediaFilter) {
  return filter === 'all' ? items : items.filter((item) => item.type === filter);
}

export function toggleSelection(selected: ReadonlySet<string>, id: string) {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

const dateOptions: Record<Grouping, Intl.DateTimeFormatOptions> = {
  day: { weekday: 'long', month: 'long', day: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  year: { year: 'numeric' },
};

export function formatMediaDate(value: string, format: Intl.DateTimeFormat, unknownDate: string) {
  const timestamp = /^\d{13}$/.test(value) ? Number(value) : value;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? unknownDate : format.format(date);
}

export function groupMedia(
  media: MediaItem[],
  grouping: Grouping,
  labels: { unknownDate: string; today: string; yesterday: string }
) {
  const format = new Intl.DateTimeFormat(undefined, dateOptions[grouping]);
  const groups = new Map<string, MediaItem[]>();
  const relative = new Map<string, string>();
  if (grouping === 'day') {
    relative.set(format.format(new Date()), labels.today);
    relative.set(format.format(new Date(Date.now() - 86_400_000)), labels.yesterday);
  }

  for (const item of media) {
    const date = formatMediaDate(item.createdAt, format, labels.unknownDate);
    const label = relative.get(date) ?? date;
    const group = groups.get(label);
    if (group) group.push(item);
    else groups.set(label, [item]);
  }

  return Array.from(groups, ([label, items]) => ({ label, items }));
}

export const mediaTypes = [
  {
    key: 'favourites',
    icon: 'solar:heart-bold',
    matches: (item: MediaItem) => item.favourite === true,
  },
  {
    key: 'videos',
    icon: 'solar:videocamera-record-bold',
    matches: (item: MediaItem) => item.type === 'video',
  },
  {
    key: 'camera',
    icon: 'solar:camera-bold',
    matches: (item: MediaItem) => item.source === 'camera',
  },
  {
    key: 'imports',
    icon: 'solar:download-minimalistic-bold',
    matches: (item: MediaItem) => item.source !== 'camera',
  },
] as const;

export type MediaCategory = (typeof mediaTypes)[number];
