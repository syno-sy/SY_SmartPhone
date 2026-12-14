import { PhoneDrawer, type PhoneDrawerProps } from '../../PhoneDrawer/PhoneDrawer';
import classes from './Messages.module.css';

export { useMountedSheet } from '../../PhoneDrawer/useMountedSheet';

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
