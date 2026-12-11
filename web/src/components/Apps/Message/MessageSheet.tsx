import { useEffect, useRef, useState } from 'react';
import { PhoneDrawer, type PhoneDrawerProps } from '../../PhoneDrawer/PhoneDrawer';
import classes from './Messages.module.css';

type MessageSheetProps = Omit<PhoneDrawerProps, 'height' | 'classNames'> & {
  /** Screen left above the sheet, in phone units. Without it the sheet fits its content. */
  top?: number;
};

/** The shared PhoneDrawer in the Messages colours, with a body the sheet lays out itself. */
export function MessageSheet({ top, ...props }: MessageSheetProps) {
  return (
    <PhoneDrawer
      {...props}
      height={top === undefined ? 'auto' : `calc(100% - ${top} * var(--u))`}
      classNames={{
        root: classes.drawer,
        content: classes.drawerContent,
        body: classes.drawerBody,
      }}
    />
  );
}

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
