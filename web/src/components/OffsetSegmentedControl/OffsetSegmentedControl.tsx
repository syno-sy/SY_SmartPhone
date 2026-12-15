import type { ReactNode } from 'react';
import { SegmentedControl, type SegmentedControlProps } from '@mantine/core';
import glass from '../Glass/Glass.module.css';
import classes from './OffsetSegmentedControl.module.css';

/** Glass segmented control. */
export default function OffsetSegmentedControl(props: SegmentedControlProps) {
  return (
    <SegmentedControl
      withItemsBorders={false}
      classNames={{ ...classes, root: `${glass.root} ${classes.root}` }}
      role="radiogroup"
      // Thumb spring (0.35 s, slight overshoot).
      transitionDuration={350}
      transitionTimingFunction="cubic-bezier(0.32, 1.3, 0.42, 1)"
      {...props}
    />
  );
}

/** A label with a count badge. No badge at 0. */
export function SegmentLabel({ label, count }: { label: ReactNode; count?: number }) {
  return (
    <>
      {label}
      {count ? <b className={classes.badge}>{count}</b> : null}
    </>
  );
}
