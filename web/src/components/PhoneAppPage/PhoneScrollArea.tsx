import { useRef } from 'react';
import { ScrollArea, type ScrollAreaProps } from '@mantine/core';
import classes from './PhoneScrollArea.module.css';

type PhoneScrollAreaProps = ScrollAreaProps & {
  /** A sideways strip: drag it with the mouse, and the wheel scrolls it sideways. */
  drag?: boolean;
};

/**
 * Mantine ScrollArea preset for phone apps: hidden scrollbars (see AGENTS.md) and a fade on the
 * top edge only, growing as the content scrolls (pure CSS, see the module).
 */
export function PhoneScrollArea({
  className,
  drag,
  viewportProps,
  ...props
}: PhoneScrollAreaProps) {
  const state = useRef<{ x: number; left: number; dragged: boolean } | null>(null);
  const dragProps: ScrollAreaProps['viewportProps'] = drag
    ? {
        onPointerDown: (e) => {
          state.current =
            e.pointerType === 'mouse' && e.button === 0
              ? { x: e.clientX, left: e.currentTarget.scrollLeft, dragged: false }
              : null;
        },
        onPointerMove: (e) => {
          const s = state.current;
          if (!s || !(e.buttons & 1)) return;
          const dx = e.clientX - s.x;
          if (!s.dragged && Math.abs(dx) < 5) return;
          if (!s.dragged) e.currentTarget.setPointerCapture(e.pointerId);
          s.dragged = true;
          e.currentTarget.scrollLeft = s.left - dx;
        },
        onPointerCancel: () => {
          state.current = null;
        },
        // A drag that ends on an item is not a tap on it.
        onClickCapture: (e) => {
          if (e.detail && state.current?.dragged) e.stopPropagation();
          state.current = null;
        },
        onWheel: (e) => {
          if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
        },
      }
    : undefined;
  return (
    <ScrollArea
      type="never"
      scrollbars={drag ? 'x' : 'y'}
      {...props}
      data-sideways={drag || props.scrollbars === 'x' || undefined}
      viewportProps={{ ...viewportProps, ...dragProps }}
      className={className ? `${classes.root} ${className}` : classes.root}
    />
  );
}
