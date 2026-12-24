const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });

/** A short date such as "Dec 24", from Unix seconds. */
export const shortDay = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** "5 min. ago", "3 hr. ago", "yesterday", then a short date after a week; from Unix seconds. */
export function timeAgo(seconds: number) {
  const minutes = Math.round((seconds - Date.now() / 1000) / 60);
  if (minutes > -60) return relative.format(Math.min(0, minutes), 'minute');
  if (minutes > -1440) return relative.format(Math.round(minutes / 60), 'hour');
  return minutes > -10080 ? relative.format(Math.round(minutes / 1440), 'day') : shortDay(seconds);
}
