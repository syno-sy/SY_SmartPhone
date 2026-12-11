import type { ReactNode } from 'react';
import { SegmentedControl, type SegmentedControlProps } from '@mantine/core';
import classes from './OffsetSegmentedControl.module.css';

/** codem's rc-switch: a glass segmented pill. */
export default function OffsetSegmentedControl(props: SegmentedControlProps) {
  return (
    <SegmentedControl
      withItemsBorders={false}
      classNames={classes}
      role="radiogroup"
      // codem thumb spring (0.35 s, slight overshoot).
      transitionDuration={350}
      transitionTimingFunction="cubic-bezier(0.32, 1.3, 0.42, 1)"
      {...props}
    />
  );
}

/** A label with a count badge, as codem's "Missed 3". No badge at 0. */
export function SegmentLabel({ label, count }: { label: ReactNode; count?: number }) {
  return (
    <>
      {label}
      {count ? <b className={classes.badge}>{count}</b> : null}
    </>
  );
}
