import { Icon } from '@iconify/react';
import { initialsOf, monogramColor } from './messageFormat';
import classes from './Messages.module.css';

type MessageAvatarProps = {
  name: string;
  src?: string | null;
  /** Size in device units (u). */
  size: number;
  group?: boolean;
};

/** Photo, or coloured initials (a people glyph for groups and bare numbers). */
export default function MessageAvatar({ name, src, size, group }: MessageAvatarProps) {
  const style = {
    width: `calc(${size} * var(--u))`,
    height: `calc(${size} * var(--u))`,
    fontSize: `calc(${Math.round(size * 0.36)} * var(--u))`,
  };

  if (src) {
    return <img className={classes.avatar} src={src} alt="" style={style} draggable={false} />;
  }

  const initials = initialsOf(name);
  return (
    <span
      className={`${classes.avatar} ${classes.avatarBlank}`}
      style={{ ...style, background: monogramColor(name) }}
      aria-hidden
    >
      {group || initials === '#' ? (
        <Icon
          icon={group ? 'solar:users-group-rounded-bold' : 'solar:user-bold'}
          style={{ width: '52%', height: '52%' }}
        />
      ) : (
        initials
      )}
    </span>
  );
}
