import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { GlassDock } from '../../Glass';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneNumber } from '../../PhoneNumber';
import { PillButton } from '../../PillButton/PillButton';
import MessageAvatar from './MessageAvatar';
import { formatListTime } from './messageFormat';
import type { MessageChannel, MessageType } from './types';
import classes from './Messages.module.css';

export type InboxFavourite = {
  key: string;
  name: string;
  avatar?: string | null;
  unread: number;
  group?: boolean;
  onOpen: () => void;
};

type MessageInboxProps = {
  channels: MessageChannel[];
  favourites: InboxFavourite[];
  totalUnread: number;
  search: string;
  onSearchChange: (value: string) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  resolveTitle: (channel: MessageChannel) => string;
  onOpenChannel: (channel: MessageChannel) => void;
  onCompose: () => void;
  onMarkRead: (channelIds: number[]) => Promise<void>;
  /** Deletes conversations from the inbox; resolves to false when it failed. */
  onDelete: (channelIds: number[]) => Promise<boolean>;
};

const PREVIEW_KINDS: Partial<Record<MessageType, { icon: string; key: string }>> = {
  media: { icon: 'solar:gallery-bold', key: 'message.kind.photo' },
  audio: { icon: 'solar:microphone-bold', key: 'message.kind.voice' },
  location: { icon: 'solar:map-point-bold', key: 'message.kind.location' },
  contact: { icon: 'solar:user-bold', key: 'message.kind.contact' },
  money: { icon: 'solar:dollar-bold', key: 'message.kind.money' },
  notes: { icon: 'solar:notes-bold', key: 'message.kind.note' },
  file: { icon: 'solar:file-bold', key: 'message.kind.file' },
  audiofile: { icon: 'solar:music-note-bold', key: 'message.kind.audio' },
};

export default function MessageInbox({
  channels,
  favourites,
  totalUnread,
  search,
  onSearchChange,
  loading,
  error,
  onRetry,
  resolveTitle,
  onOpenChannel,
  onCompose,
  onMarkRead,
  onDelete,
}: MessageInboxProps) {
  const { t } = useLocales();

  const renderPreview = (channel: MessageChannel) => {
    if (channel.last_message_deleted) {
      return (
        <>
          <Icon icon="solar:trash-bin-minimalistic-linear" className={classes.rowKind} />
          {t('message.deleted')}
        </>
      );
    }
    const kind = channel.last_message_type ? PREVIEW_KINDS[channel.last_message_type] : undefined;
    if (kind && !channel.last_message) {
      return (
        <>
          <Icon icon={kind.icon} className={classes.rowKind} />
          {t(kind.key)}
        </>
      );
    }
    return channel.last_message?.trim() || t('message.noMessagesYet');
  };
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [marking, setMarking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { openConfirmModal } = usePhoneModal();

  // Drop selections for conversations that disappeared.
  useEffect(() => {
    setSelected((current) => {
      const ids = new Set(channels.map((c) => c.id));
      const next = new Set([...current].filter((id) => ids.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [channels]);

  const toggleEditing = () => {
    setEditing((value) => !value);
    setSelected(new Set());
  };

  const toggleSelected = (id: number) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const markRead = async () => {
    const ids =
      selected.size > 0
        ? [...selected]
        : channels.filter((c) => (c.unread ?? 0) > 0).map((c) => c.id);
    if (ids.length === 0) return;
    setMarking(true);
    await onMarkRead(ids);
    setMarking(false);
    setSelected(new Set());
    setEditing(false);
  };

  const deleteSelected = async () => {
    if (selected.size === 0 || deleting) return;
    const confirmed = await openConfirmModal({
      title: t('message.deleteConversationsTitle', { count: selected.size }),
      description: t('message.deleteConversationsConfirm'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!confirmed) return;
    setDeleting(true);
    const ok = await onDelete([...selected]);
    setDeleting(false);
    if (ok) {
      setSelected(new Set());
      setEditing(false);
    }
  };

  const searching = search.trim().length > 0;
  const showFavourites = !editing && !searching && favourites.length > 0;

  return (
    <div className={classes.screen}>
      <header className={classes.inboxHead}>
        <div className={classes.inboxHeadRow}>
          <div>
            <h1 className={classes.inboxTitle}>{t('message.title')}</h1>
            <p className={classes.inboxSub}>
              {totalUnread > 0
                ? t('message.unreadCount', { count: totalUnread })
                : t('message.allCaughtUp')}
            </p>
          </div>
          <PillButton accent={editing} onClick={toggleEditing}>
            {t(editing ? 'common.done' : 'common.edit')}
          </PillButton>
        </div>
      </header>

      <PhoneScrollArea className={classes.inboxScroll}>
        <div className={classes.inboxContent}>
          {showFavourites && (
            <div className={classes.favs}>
              {favourites.map((fav) => (
                <UnstyledButton
                  key={fav.key}
                  className={classes.fav}
                  data-unread={fav.unread > 0 || undefined}
                  onClick={fav.onOpen}
                >
                  <span className={classes.favFace}>
                    <MessageAvatar name={fav.name} src={fav.avatar} size={54} group={fav.group} />
                    {fav.unread > 0 && (
                      <span className={classes.favBadge}>
                        {fav.unread > 99 ? '99+' : fav.unread}
                      </span>
                    )}
                  </span>
                  <span className={classes.favName}>
                    <PhoneNumber value={fav.name} firstName />
                  </span>
                </UnstyledButton>
              ))}
            </div>
          )}

          {error && (
            <div className={classes.inlineError} role="alert">
              <span>{error}</span>
              <UnstyledButton onClick={onRetry}>{t('common.retry')}</UnstyledButton>
            </div>
          )}

          {loading && channels.length === 0 ? (
            <div className={classes.center}>
              <Loader size="sm" />
            </div>
          ) : channels.length === 0 && !error ? (
            <div className={classes.empty} data-small={searching || undefined}>
              <span className={classes.emptyIcon}>
                <Icon icon={searching ? 'solar:magnifer-linear' : 'solar:chat-round-dots-linear'} />
              </span>
              <b className={classes.emptyTitle}>
                {searching ? t('message.noResults') : t('message.noConversationsTitle')}
              </b>
              {!searching && (
                <>
                  <p className={classes.emptySub}>{t('message.noConversationsSub')}</p>
                  <UnstyledButton className={classes.emptyCta} onClick={onCompose}>
                    {t('message.newMessage')}
                  </UnstyledButton>
                </>
              )}
            </div>
          ) : (
            <div className={classes.list}>
              {channels.map((channel, index) => {
                const title = resolveTitle(channel);
                const unread = Math.max(0, channel.unread ?? 0);
                const isSelected = selected.has(channel.id);
                return (
                  <UnstyledButton
                    data-fade-up
                    key={channel.id}
                    className={classes.row}
                    data-edit={editing || undefined}
                    data-unread={unread > 0 || undefined}
                    data-selected={isSelected || undefined}
                    style={{ animationDelay: `${Math.min(index, 12) * 18}ms` }}
                    onClick={() => (editing ? toggleSelected(channel.id) : onOpenChannel(channel))}
                  >
                    <span className={classes.rowLead} aria-hidden>
                      {editing && (
                        <span className={classes.check}>
                          {isSelected && <Icon icon="mingcute:check-fill" />}
                        </span>
                      )}
                    </span>
                    <MessageAvatar
                      name={title}
                      src={channel.avatar}
                      size={48}
                      group={channel.type === 'group'}
                    />
                    <span className={classes.rowBody}>
                      <span className={classes.rowName}>
                        <PhoneNumber value={title} />
                      </span>
                      <span className={classes.rowPreview}>{renderPreview(channel)}</span>
                    </span>
                    <span className={classes.rowEnd}>
                      <span className={classes.rowTime}>
                        {formatListTime(
                          channel.last_message_at ?? channel.created_at,
                          t('message.yesterday')
                        )}
                      </span>
                      {unread > 0 && (
                        <span className={classes.count}>{unread > 99 ? '99+' : unread}</span>
                      )}
                    </span>
                  </UnstyledButton>
                );
              })}
            </div>
          )}
        </div>
      </PhoneScrollArea>

      {editing ? (
        <GlassDock
          className={classes.dock}
          tools={[
            {
              icon: marking ? <Loader size="xs" color="gray" /> : 'solar:check-read-linear',
              label:
                selected.size > 0
                  ? t('message.markRead', { count: selected.size })
                  : t('message.markAllRead'),
              disabled: marking || (selected.size === 0 && totalUnread === 0),
              onClick: () => void markRead(),
            },
            {
              icon: deleting ? <Loader size="xs" color="red" /> : 'solar:trash-bin-trash-linear',
              label:
                selected.size > 0
                  ? t('message.deleteCount', { count: selected.size })
                  : t('common.delete'),
              danger: true,
              disabled: deleting || selected.size === 0,
              onClick: () => void deleteSelected(),
            },
          ]}
        />
      ) : (
        <GlassDock
          className={classes.dock}
          search={{
            persistent: true,
            phoneNumbers: true,
            value: search,
            onChange: onSearchChange,
            placeholder: t('message.searchPlaceholder'),
          }}
          action={{
            icon: 'solar:pen-new-square-linear',
            label: t('message.newMessage'),
            onClick: onCompose,
          }}
        />
      )}
    </div>
  );
}
