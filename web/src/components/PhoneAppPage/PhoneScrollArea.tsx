import { ScrollArea, type ScrollAreaProps } from '@mantine/core';
import classes from './PhoneScrollArea.module.css';

/**
 * Mantine ScrollArea preset for phone apps: hidden scrollbars (see AGENTS.md) and a fade on the
 * top edge only, growing as the content scrolls (pure CSS, see the module).
 */
export function PhoneScrollArea({ className, ...props }: ScrollAreaProps) {
  return (
    <ScrollArea
      type="never"
      scrollbars="y"
      {...props}
      className={className ? `${classes.root} ${className}` : classes.root}
    />
  );
}
