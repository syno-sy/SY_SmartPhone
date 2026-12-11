import { useEffect, useRef, useState } from 'react';
import { useTimeout } from '@mantine/hooks';
import { isEnvBrowser } from '../utils/misc';

function copyInNui(value: string) {
  let handled = false;
  function onCopy(event: ClipboardEvent) {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/plain', value);
    event.preventDefault();
    handled = true;
  }

  // FiveM's NUI iframe blocks the async Clipboard API.
  document.addEventListener('copy', onCopy, true);
  try {
    return document.execCommand('copy') && handled;
  } finally {
    document.removeEventListener('copy', onCopy, true);
  }
}

export function usePhoneClipboard(timeout = 2000) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const copyId = useRef(0);
  const timer = useTimeout(() => setStatus('idle'), timeout);

  useEffect(
    () => () => {
      copyId.current += 1;
    },
    []
  );

  async function copy(value: string) {
    const id = ++copyId.current;
    let copied = false;

    try {
      if (isEnvBrowser()) {
        await navigator.clipboard.writeText(value);
        copied = true;
      } else {
        copied = copyInNui(value);
      }
    } catch {
      copied = false;
    }

    if (id !== copyId.current) return;
    timer.clear();
    setStatus(copied ? 'copied' : 'error');
    if (copied) timer.start();
  }

  function reset() {
    copyId.current += 1;
    timer.clear();
    setStatus('idle');
  }

  return { copy, reset, copied: status === 'copied', error: status === 'error' };
}
