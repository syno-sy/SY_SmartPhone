const HH_MM_FORMATTER = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Format a date-ish value as a 24h `HH:mm` label, returning `'--:--'` when the
 * value cannot be parsed into a valid date.
 */
export function formatClockTime(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined) return '--:--';

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '--:--';

  return HH_MM_FORMATTER.format(date);
}
