import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import classes from './WheelPicker.module.css';

const CELL = 38; // u, as the CSS
const HEIGHT = 214; // u
const SPREAD = 3; // cells drawn above and below the centre
const STEP_DEG = 21;

const mod = (value: number, size: number) => ((value % size) + size) % size;

type Drag = {
  id: number;
  y: number;
  start: number;
  moved: boolean;
  samples: { y: number; t: number }[];
};

type WheelPickerProps = {
  items: string[];
  /** Index of the chosen item. */
  value: number;
  onChange: (index: number) => void;
  /** Wraps from the last item to the first (hours, minutes); off for AM/PM. */
  loop?: boolean;
  /** Fixed text beside the centre row ("hours"). */
  suffix?: string;
  className?: string;
  'aria-label': string;
};

/** codem's iOS wheel (clk-wheel): drag, flick, scroll or tap a row; arrow keys step it. */
export function WheelPicker({
  items,
  value,
  onChange,
  loop = true,
  suffix,
  className,
  'aria-label': ariaLabel,
}: WheelPickerProps) {
  const size = items.length;
  const [pos, setPos] = useState(value);
  const posRef = useRef(value);
  const drag = useRef<Drag | null>(null);
  const frame = useRef(0);
  const target = useRef<number | null>(null);
  const wheelDelta = useRef(0);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  const move = (next: number) => {
    posRef.current = next;
    setPos(next);
  };
  const clamp = (next: number) => (loop ? next : Math.max(0, Math.min(size - 1, next)));

  /** Glides to a row and reports it. */
  const settle = (to: number) => {
    cancelAnimationFrame(frame.current);
    target.current = to;
    const index = mod(Math.round(to), size);
    if (index !== value) changeRef.current(index);
    const from = posRef.current;
    const start = performance.now();
    const duration = Math.min(520, 180 + Math.abs(to - from) * 40);
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      move(from + (to - from) * (1 - (1 - p) ** 3));
      if (p < 1) frame.current = requestAnimationFrame(step);
      else target.current = null;
    };
    frame.current = requestAnimationFrame(step);
  };

  // A value set from outside turns the wheel the short way round.
  useEffect(() => {
    if (
      drag.current ||
      (target.current !== null && mod(Math.round(target.current), size) === value)
    )
      return;
    target.current = null;
    const current = Math.round(posRef.current);
    if (mod(current, size) === value && Math.abs(posRef.current - current) < 0.001) return;
    cancelAnimationFrame(frame.current);
    let diff = value - mod(current, size);
    if (loop && Math.abs(diff) > size / 2) diff -= Math.sign(diff) * size;
    move(current + diff);
  }, [value, size, loop]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const cellPx = (el: HTMLElement) => (el.getBoundingClientRect().height * CELL) / HEIGHT;

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    cancelAnimationFrame(frame.current);
    const at = { y: event.clientY, t: performance.now() };
    drag.current = {
      id: event.pointerId,
      y: at.y,
      start: posRef.current,
      moved: false,
      samples: [at],
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dy = event.clientY - d.y;
    if (!d.moved && Math.abs(dy) > 4) {
      d.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (!d.moved) return;
    d.samples = [...d.samples, { y: event.clientY, t: performance.now() }].slice(-6);
    move(clamp(d.start - dy / cellPx(event.currentTarget)));
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    const cell = cellPx(event.currentTarget);
    if (!d.moved) {
      // A tap on a row above or below the centre picks it.
      const rect = event.currentTarget.getBoundingClientRect();
      const rows = Math.round((event.clientY - (rect.top + rect.height / 2)) / cell);
      if (rows !== 0) settle(clamp(Math.round(posRef.current) + rows));
      return;
    }
    const first = d.samples[0];
    const last = d.samples[d.samples.length - 1];
    const velocity = -((last.y - first.y) / Math.max(1, last.t - first.t)) / cell;
    settle(clamp(Math.round(posRef.current + velocity * 140)));
  };

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    wheelDelta.current += event.deltaY;
    if (Math.abs(wheelDelta.current) < 40) return;
    // A notch is about 100; fast notches arrive merged into one event, so count every one.
    const steps =
      Math.sign(wheelDelta.current) * Math.max(1, Math.round(Math.abs(wheelDelta.current) / 100));
    wheelDelta.current = 0;
    settle(clamp((target.current ?? Math.round(posRef.current)) + steps));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const dir = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return;
    event.preventDefault();
    settle(clamp((target.current ?? Math.round(posRef.current)) + dir));
  };

  const centre = Math.round(pos);
  const cells = [];
  for (let i = centre - SPREAD; i <= centre + SPREAD; i += 1) {
    if (!loop && (i < 0 || i >= size)) continue;
    const angle = (i - pos) * STEP_DEG;
    if (Math.abs(angle) >= 90) continue;
    const rad = (angle * Math.PI) / 180;
    cells.push(
      <span
        key={i}
        className={classes.cell}
        data-on={Math.abs(i - pos) < 0.5 || undefined}
        style={{
          transform: `translateY(calc(var(--u) * ${Math.sin(rad) * CELL * 2.6})) rotateX(${-angle}deg)`,
          opacity: Math.max(0.12, Math.cos(rad) ** 2),
        }}
      >
        {items[mod(i, size)]}
      </span>
    );
  }

  return (
    <div
      className={className ? `${classes.wheel} ${className}` : classes.wheel}
      role="spinbutton"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuenow={value}
      aria-valuetext={items[value]}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null;
        settle(clamp(Math.round(posRef.current)));
      }}
      onWheel={onWheel}
      onKeyDown={onKeyDown}
    >
      {cells}
      {suffix && <span className={classes.suffix}>{suffix}</span>}
    </div>
  );
}
