import { useEffect, useRef, useState } from 'react';

/**
 * For a sheet that is mounted to open: it slides in after mounting. `close(then)` slides it
 * out and then runs `then`, or `onClosed` when there is none.
 */
export function useMountedSheet(onClosed: () => void) {
  const [opened, setOpened] = useState(false);
  const after = useRef(onClosed);
  useEffect(() => setOpened(true), []);

  const close = (then?: () => void) => {
    after.current = then ?? onClosed;
    setOpened(false);
  };

  return {
    close,
    sheetProps: { opened, onClose: () => close(), onExitTransitionEnd: () => after.current() },
  };
}
