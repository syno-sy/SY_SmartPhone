import { useEffect } from 'react';

/**
 * While `active`, Escape calls `onClose` and nothing else: the capture-phase listener runs
 * first and marks the key handled, so sheets and the phone under it stay open.
 */
export function useEscapeClose(active: boolean, onClose: () => void) {
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, onClose]);
}
