import { phoneLength as u } from '../../../theme/theme';
import { initials, shadeOf } from './api';
import css from './Shade.module.css';

/** Initials on a graphite gradient: Shade shows no photos of rooms or people. */
export function Avatar({
  name,
  seed,
  size,
}: {
  name: string;
  seed?: string | number;
  size: number;
}) {
  return (
    <span
      className={css.avatar}
      aria-hidden
      style={{
        width: u(size),
        height: u(size),
        fontSize: u(Math.round(size * 0.36)),
        background: shadeOf(seed ?? name),
      }}
    >
      {initials(name)}
    </span>
  );
}
