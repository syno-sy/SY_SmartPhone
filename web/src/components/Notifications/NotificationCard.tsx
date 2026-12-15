import type { HTMLAttributes } from 'react';
import { settings as phoneSettings } from '../../publicConfig';
import { getNotificationIcon } from '../Apps/registry';
import { PhoneNumber } from '../PhoneNumber';
import classes from './Notification.module.css';

export type NotificationCardProps = HTMLAttributes<HTMLDivElement> & {
  appId: string | null;
  iconUrl?: string;
  title: string;
  message: string;
  time?: string;
  /** banner: the top drop-down. frost: a card in the lock screen's Notification Center. */
  variant: 'banner' | 'frost';
};

/** Notification card with an app icon, timestamp, and up to four lines of text. */
export function NotificationCard({
  appId,
  iconUrl,
  title,
  message,
  time,
  variant,
  className,
  ...props
}: NotificationCardProps) {
  return (
    <div className={`${classes.card} ${classes[variant]} ${className ?? ''}`} {...props}>
      <img
        className={classes.icon}
        src={getNotificationIcon(appId, iconUrl) || phoneSettings.defaultProfilePhoto}
        alt=""
      />
      <div className={classes.body}>
        <div className={classes.head}>
          <span className={classes.title}>
            {typeof title === 'string' ? <PhoneNumber value={title} /> : title}
          </span>
          {time && <span className={classes.time}>{time}</span>}
        </div>
        <p className={classes.desc}>{message}</p>
      </div>
    </div>
  );
}

/** HH:MM of a timestamp, for cards that have no stored phone time. */
export const notificationTime = (createdAt: number) =>
  new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }).format(
    createdAt
  );
