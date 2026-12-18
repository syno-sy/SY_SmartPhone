import type { ChangeEvent } from 'react';
import { settings } from '../publicConfig';

export const digitsOnly = (value: string) => value.replace(/\D/g, '');
export const phoneDigitLimit = () =>
  settings.phoneFormat.digitGroups.reduce((sum, size) => sum + size, 0);

export function phoneDigits(value: string) {
  return /^[+()\d.\s-]+$/.test(value) ? digitsOnly(value) : '';
}

export function formatPhoneNumber(value: string) {
  const digits = phoneDigits(value);
  if (!digits || digits.length > phoneDigitLimit()) return value;
  const { pattern, digitGroups } = settings.phoneFormat;
  let offset = 0;
  let group = 0;
  const formatted = pattern.replace(/([^{}]*)\{(?:prefix|digits)\}/g, (_, before: string) => {
    const part = digits.slice(offset, offset + digitGroups[group++]);
    offset += part.length;
    return part ? before + part : '';
  });
  return (value.trimStart().startsWith('+') ? '+' : '') + formatted;
}

export function matchesPhone(value: string, query: string) {
  const digits = phoneDigits(query);
  return !!digits && phoneDigits(value).includes(digits);
}

// Keep separators out of form state and preserve the caret when editing in the middle.
export function phoneInputProps(
  value: string,
  change: (value: string) => void,
  mode: 'tel' | 'recipient' | 'search' = 'search'
) {
  const display = formatPhoneNumber(value);
  return {
    value: display,
    'data-number': phoneDigits(value) ? true : undefined,
    onChange(event: ChangeEvent<HTMLInputElement>) {
      const input = event.currentTarget;
      const text = input.value;
      const digits = phoneDigits(text);
      if (!digits && mode !== 'tel') {
        if (phoneDigits(value) && /^[() .-]*$/.test(text)) return change('');
        return change(text);
      }
      const next = mode === 'tel' ? digitsOnly(text) : digits;
      if (
        mode !== 'search' &&
        next.length > phoneDigitLimit() &&
        next.length >= digitsOnly(value).length
      )
        return;
      const raw = (text.trimStart().startsWith('+') ? '+' : '') + next;
      const caret = input.selectionStart ?? text.length;
      const count = digitsOnly(text.slice(0, caret)).length;
      const formatted = formatPhoneNumber(raw);
      let pos = 0;
      let seen = 0;
      while (pos < formatted.length && seen < count) {
        if (/\d/.test(formatted[pos])) seen++;
        pos++;
      }
      change(raw);
      if (caret < text.length)
        requestAnimationFrame(() => {
          if (input.value === formatted) input.setSelectionRange(pos, pos);
        });
    },
  };
}
