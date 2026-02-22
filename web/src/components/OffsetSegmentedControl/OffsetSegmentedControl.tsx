import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Box } from '@mantine/core';
import classes from './OffsetSegmentedControl.module.css';

type IndicatorPosition = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type OffsetSegmentedControlDataItem = {
  label: string;
  value: string;
  disabled?: boolean;
};

type OffsetSegmentedControlProps = {
  data: OffsetSegmentedControlDataItem[];
  value: string;
  onChange: (value: string) => void;
  fullWidth?: boolean;
  color?: string;
  mb?: string | number;
};

export default function OffsetSegmentedControl({
  data,
  value,
  onChange,
  fullWidth = false,
  color,
  mb,
}: OffsetSegmentedControlProps) {
  const [rootRef, setRootRef] = useState<HTMLDivElement | null>(null);
  const [indicatorPosition, setIndicatorPosition] = useState<IndicatorPosition | null>(null);
  const controlsRefs = useRef<Record<string, HTMLElement | null>>({});

  const updateIndicatorPosition = useCallback(() => {
    if (!rootRef || !value) {
      setIndicatorPosition(null);
      return;
    }

    const target = controlsRefs.current[value];
    if (!target) {
      setIndicatorPosition(null);
      return;
    }

    let left = 0;
    let top = 0;
    let node: HTMLElement | null = target;

    while (node && node !== rootRef) {
      left += node.offsetLeft;
      top += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }

    if (node !== rootRef) {
      setIndicatorPosition(null);
      return;
    }

    const next: IndicatorPosition = {
      left,
      top,
      width: target.offsetWidth,
      height: target.offsetHeight,
    };

    setIndicatorPosition((current) => {
      if (
        current &&
        current.left === next.left &&
        current.top === next.top &&
        current.width === next.width &&
        current.height === next.height
      ) {
        return current;
      }
      return next;
    });
  }, [rootRef, value]);

  useLayoutEffect(() => {
    updateIndicatorPosition();
  }, [updateIndicatorPosition, data.length]);

  useEffect(() => {
    if (!rootRef) return;

    const update = () => updateIndicatorPosition();
    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(rootRef);

    const target = value ? controlsRefs.current[value] : null;
    if (target) {
      resizeObserver.observe(target);
    }

    window.addEventListener('resize', update);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [rootRef, updateIndicatorPosition, value]);

  const setControlRef = useCallback(
    (val: string) => (node: HTMLElement | null) => {
      controlsRefs.current[val] = node;
    },
    []
  );

  return (
    <Box
      ref={setRootRef}
      className={`${classes.root} ${fullWidth ? classes.fullWidth : ''}`}
      mb={mb}
      role="radiogroup"
    >
      {data.map((item) => (
        <Box
          key={item.value}
          component="label"
          ref={setControlRef(item.value)}
          className={classes.control}
        >
          <input
            type="radio"
            name="offset-segmented"
            value={item.value}
            checked={value === item.value}
            onChange={() => !item.disabled && onChange(item.value)}
            disabled={item.disabled}
            className={classes.input}
          />
          <span
            className={`${classes.label} ${value === item.value ? classes.labelActive : ''}`}
            data-active={value === item.value ? '' : undefined}
            data-disabled={item.disabled ? '' : undefined}
            style={
              color
                ? {
                    ['--sc-color' as string]: `var(--mantine-color-${color}-6)`,
                    ['--sc-label-color' as string]: 'white',
                  }
                : undefined
            }
          >
            {item.label}
          </span>
        </Box>
      ))}
      {indicatorPosition && (
        <Box
          className={classes.indicator}
          style={{
            transform: `translate3d(${indicatorPosition.left}px, ${indicatorPosition.top}px, 0)`,
            width: indicatorPosition.width,
            height: indicatorPosition.height,
          }}
          aria-hidden
        />
      )}
    </Box>
  );
}
