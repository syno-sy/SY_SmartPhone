import { createContext, useContext, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Button, UnstyledButton } from '@mantine/core';
import { useAppPoll } from '../../../hooks/useAppPoll';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer, type PhoneDrawerOptions } from '../../../providers/PhoneDrawerProvider';
import { colors } from '../Framez/People';
import MessageAvatar from '../Message/MessageAvatar';
import { chirp, type Badge, type Person, type Post, type Profile, type Session } from './api';
import css from './Chirp.module.css';

export type View =
  | { kind: 'post'; id: number }
  | { kind: 'profile'; id?: number; handle?: string }
  | { kind: 'tag'; tag: string }
  | { kind: 'compose'; replyTo?: Post; quote?: Post }
  | { kind: 'chat'; peer: Person }
  | { kind: 'people'; mode: 'followers' | 'following' | 'requests' | 'blocked'; id?: number }
  | { kind: 'settings' }
  | { kind: 'edit' }
  | { kind: 'addAccount' };

export type ChirpContext = Session & {
  me: Profile;
  open: (view: View) => void;
  back: () => void;
  /** Re-reads the signed-in account (counts, badge, privacy). */
  refresh: () => Promise<void>;
  /** After sign out, switching or deleting: the new session. */
  setSession: (s: Session) => void;
};
export const Chirp = createContext<ChirpContext | null>(null);
export const useChirp = () => useContext(Chirp)!;

/** usePhoneDrawer, but the drawer (rendered outside the app) still sees the Chirp context. */
export function useChirpDrawer() {
  const context = useContext(Chirp);
  const drawer = usePhoneDrawer();
  return {
    ...drawer,
    openDrawer: (options: PhoneDrawerOptions) =>
      drawer.openDrawer({
        ...options,
        children: <Chirp.Provider value={context}>{options.children}</Chirp.Provider>,
      }),
  };
}

/** Re-reads `action` every `ms` while the app is open; the returned function reloads now. */
export function usePoll<T>(
  action: string,
  data: Record<string, unknown>,
  ms: number,
  pick: (r: Partial<T> & { ok: boolean }) => void
) {
  return useAppPoll(() => chirp<T>(action, data), action + JSON.stringify(data), ms, pick);
}

/** "now", "5m", "3h", "2d", then a date. */
export function useAgo() {
  const { t } = useLocales();
  return (unix: number) => {
    const s = Math.max(0, Date.now() / 1000 - unix);
    if (s < 60) return t('chirp.time.now');
    if (s < 3600) return t('chirp.time.minutes', { count: Math.floor(s / 60) });
    if (s < 86400) return t('chirp.time.hours', { count: Math.floor(s / 3600) });
    if (s < 7 * 86400) return t('chirp.time.days', { count: Math.floor(s / 86400) });
    return new Date(unix * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };
}

export const badgeColor = (badge: Badge) => (badge === 'gov' ? colors.government : colors[badge]);

export function BadgeIcon({ badge }: { badge?: Badge | null }) {
  const { t } = useLocales();
  if (!badge) return null;
  return (
    <Icon
      icon="solar:verified-check-bold"
      className={css.badge}
      color={badgeColor(badge)}
      aria-label={t('chirp.badge.' + badge)}
      role="img"
    />
  );
}

export function Avatar({
  person,
  size = 42,
}: {
  person: Pick<Person, 'name' | 'avatar'>;
  size?: number;
}) {
  return <MessageAvatar name={person.name} src={person.avatar ?? undefined} size={size} />;
}

/** Text with #hashtags and @mentions that open their page. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const { open } = useChirp();
  const parts = text.split(/([#@][A-Za-z0-9_]+)/g);
  return (
    <div className={className ?? css.body}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span
            key={i}
            className={css.link}
            role="link"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              open(
                part[0] === '#'
                  ? { kind: 'tag', tag: part.slice(1).toLowerCase() }
                  : { kind: 'profile', handle: part.slice(1).toLowerCase() }
              );
            }}
          >
            {part}
          </span>
        ) : (
          part
        )
      )}
    </div>
  );
}

export function PersonRow({
  person,
  onClick,
  children,
}: {
  person: Person;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const { open } = useChirp();
  return (
    <div className={css.person} data-fade-up>
      <UnstyledButton
        display="flex"
        style={{ alignItems: 'center', gap: 'inherit', flex: 1, minWidth: 0 }}
        onClick={onClick ?? (() => open({ kind: 'profile', id: person.id }))}
      >
        <Avatar person={person} size={44} />
        <div className={css.personText}>
          <div className={css.nameLine}>
            <b>{person.name}</b>
            <BadgeIcon badge={person.badge} />
            {person.private && (
              <Icon icon="solar:lock-keyhole-minimalistic-bold" aria-hidden="true" />
            )}
          </div>
          <div className={`${css.nameLine} ${css.muted}`}>
            <span className={css.handle}>@{person.handle}</span>
          </div>
          {person.bio && <p>{person.bio}</p>}
        </div>
      </UnstyledButton>
      {children}
    </div>
  );
}

/** Follow, Following (tap to unfollow) or Requested (tap to cancel). */
export function FollowButton({
  profile,
  onChange,
}: {
  profile: Pick<Profile, 'id' | 'handle' | 'followed' | 'requested' | 'private'>;
  onChange?: (patch: Partial<Profile>) => void;
}) {
  const { t } = useLocales();
  const [state, setState] = useState({ followed: profile.followed, requested: profile.requested });
  const [busy, setBusy] = useState(false);
  const on = state.followed || state.requested;
  async function toggle() {
    setBusy(true);
    const r = await chirp<{ pending: boolean }>('follow', { id: profile.id, on: !on });
    setBusy(false);
    if (!r.ok) return;
    const next = on
      ? { followed: false, requested: false }
      : { followed: !r.pending, requested: !!r.pending };
    setState(next);
    onChange?.(next);
  }
  return (
    <Button
      radius="xl"
      size="compact-md"
      loading={busy}
      className={on ? css.outline : css.inverse}
      onClick={(e) => {
        e.stopPropagation();
        void toggle();
      }}
    >
      {t(
        state.followed
          ? 'chirp.follow.following'
          : state.requested
            ? 'chirp.follow.requested'
            : 'chirp.follow.follow'
      )}
    </Button>
  );
}

export function Empty({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className={css.empty}>
      <strong>{title}</strong>
      {sub && <span className={css.muted}>{sub}</span>}
      {children}
    </div>
  );
}
