import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { isVideoUrl } from '../../../utils/cdn';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { Glass } from '../../Glass';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneNumber } from '../../PhoneNumber';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import type { PhoneContact } from '../Phone/phone.types';
import { ContactCard, LocationCard, MoneyCard, VoiceCard } from './AttachmentCards';
import {
  AttachmentMenu,
  ContactPanel,
  MoneyPanel,
  VoicePanel,
  type AttachmentKind,
} from './AttachmentPanels';
import type { VoiceContent } from './attachments';
import {
  EmojiPanel,
  GifPanel,
  loadGifEnabled,
  MAX_PENDING_MEDIA,
  PendingMediaRail,
  type PendingMedia,
} from './ComposerExtras';
import ForwardSheet from './ForwardSheet';
import MessageActions, { messageKindKey, type MessageActionTarget } from './MessageActions';
import MessageAvatar from './MessageAvatar';
import { formatClock, formatDayLabel, needsSeparator, toDate } from './messageFormat';
import type { MessageChannel, MessageRow, ReactionEmoji } from './types';
import classes from './Messages.module.css';

type MessageThreadProps = {
  title: string;
  subtitle: string;
  avatar: string | null;
  group: boolean;
  messages: MessageRow[];
  isOwn: (message: MessageRow) => boolean;
  /** Whether a phone number is this player's. */
  isMe: (phone: string) => boolean;
  senderName: (phone: string) => string;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
  /** Omitted for groups / when calling is not possible. */
  onCall?: () => void;
  /** Groups: opens Group info (replaces the call button). */
  onInfo?: () => void;
  /** An attachment action to start as soon as the chat opens. */
  initialAction?: AttachmentKind | null;
  draft: string;
  onDraftChange: (value: string) => void;
  /** Sends the draft, as a reply when replyToId is given; resolves to an error or null. */
  onSend: (replyToId?: number) => Promise<string | null>;
  sending: boolean;
  sendError: string | null;
  attachments: ThreadAttachments;
  /** Deletes one of your messages; resolves to an error message or null. */
  onDeleteMessage: (messageId: number) => Promise<string | null>;
  /** Sets, replaces or (same emoji) removes your reaction. */
  onReact: (messageId: number, emoji: ReactionEmoji) => Promise<string | null>;
  /** Conversations a message can be forwarded to. */
  forwardTargets: MessageChannel[];
  resolveTitle: (channel: MessageChannel) => string;
  onForward: (messageId: number, channelIds: number[]) => Promise<string | null>;
};

/** Attachment actions. Each send resolves to an error message, or null when it worked. */
export type ThreadAttachments = {
  /** Money needs exactly one other person. */
  privateChat: boolean;
  contacts: PhoneContact[];
  savedName: (number: string) => string | null;
  takePhoto: () => Promise<string | null>;
  sendMedia: (url: string, replyToId?: number) => Promise<string | null>;
  sendLocation: () => Promise<string | null>;
  sendContact: (contact: PhoneContact) => Promise<string | null>;
  sendVoice: (voice: VoiceContent) => Promise<string | null>;
  sendMoney: (kind: 'send' | 'request', amount: number) => Promise<string | null>;
  payRequest: (messageId: number) => Promise<boolean>;
  markLocation: (x: number, y: number) => void;
  saveContact: (name: string, number: string) => Promise<boolean>;
  openChat: (number: string) => void;
};

type Panel = Exclude<AttachmentKind, 'camera' | 'location' | 'gallery'> | 'emoji' | 'gif';

// Types without a dedicated card fall back to an icon row.
const CARD_TYPES: Partial<Record<MessageRow['type'], { icon: string; tone: string; key: string }>> =
  {
    notes: { icon: 'solar:notes-bold', tone: 'yellow', key: 'message.kind.note' },
    file: { icon: 'solar:file-bold', tone: 'purple', key: 'message.kind.file' },
    audiofile: { icon: 'solar:music-note-bold', tone: 'purple', key: 'message.kind.audio' },
  };

const isUrl = (value: string | null) => !!value && /^(https?:|nui:|\.\/|\/)/.test(value.trim());

export default function MessageThread({
  title,
  subtitle,
  avatar,
  group,
  messages,
  isOwn,
  isMe,
  senderName,
  loading,
  error,
  onRetry,
  onBack,
  onCall,
  onInfo,
  initialAction,
  draft,
  onDraftChange,
  onSend,
  sending,
  sendError,
  attachments,
  onDeleteMessage,
  onReact,
  forwardTargets,
  resolveTitle,
  onForward,
}: MessageThreadProps) {
  const { t } = useLocales();
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [actionTarget, setActionTarget] = useState<MessageActionTarget | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, setPending] = useState<PendingMedia[]>([]);
  const [sendingMedia, setSendingMedia] = useState(false);
  const pressTimer = useRef<number | null>(null);
  const [replyTo, setReplyTo] = useState<MessageRow | null>(null);
  const [forwardId, setForwardId] = useState<number | null>(null);
  const [gifEnabled, setGifEnabled] = useState(false);

  useEffect(() => {
    let live = true;
    void loadGifEnabled().then((enabled) => live && setGifEnabled(enabled));
    return () => {
      live = false;
    };
  }, []);

  const byId = (id: number | null) => (id ? messages.find((m) => m.id === id) : undefined);
  const whoSent = (message: MessageRow) =>
    isOwn(message) ? t('message.you') : senderName(message.sender_phone);

  /** One line describing a message, for quotes and the reply bar. */
  const describe = (message: MessageRow) =>
    message.is_deleted
      ? t('message.deleted')
      : message.type === 'text'
        ? (message.content ?? '')
        : t(messageKindKey(message.type));

  const mediaThumb = (message: MessageRow) =>
    !message.is_deleted &&
    message.type === 'media' &&
    isUrl(message.content) &&
    !isVideoUrl(message.content!)
      ? message.content!.trim()
      : null;

  const scrollToMessage = (id: number) =>
    document
      .querySelector(`[data-message-id="${id}"]`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });

  const cancelPress = () => {
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };

  /** Long press (or right click) on a message opens its actions. */
  const pressHandlers = (target: MessageActionTarget) => {
    if (target.message.is_deleted) return {};
    return {
      onPointerDown: (event: React.PointerEvent) => {
        if (event.button !== 0) return;
        cancelPress();
        pressTimer.current = window.setTimeout(() => {
          pressTimer.current = null;
          setActionTarget(target);
        }, 450);
      },
      onPointerUp: cancelPress,
      onPointerLeave: cancelPress,
      onPointerCancel: cancelPress,
      onContextMenu: (event: React.MouseEvent) => {
        event.preventDefault();
        cancelPress();
        setActionTarget(target);
      },
    };
  };

  useEffect(() => cancelPress, []);

  const closePanel = () => setPanel(null);

  /** Runs a send and closes the panel when it worked; returns the error for the panel. */
  const settle = async (send: Promise<string | null>) => {
    const failure = await send;
    if (!failure) setPanel(null);
    return failure;
  };

  const pick = async (kind: AttachmentKind) => {
    setMenuOpen(false);
    setAttachError(null);
    if (kind === 'gallery') {
      setPanel(null);
      setPickerOpen(true);
      return;
    }
    if (kind === 'camera' || kind === 'location') {
      setPanel(null);
      setAttaching(true);
      let failure: string | null = null;
      if (kind === 'camera') {
        // The photo waits above the composer like a picked one.
        const url = await attachments.takePhoto();
        if (url)
          setPending((current) =>
            [...current, { src: url, type: 'image' as const }].slice(0, MAX_PENDING_MEDIA)
          );
      } else {
        failure = await attachments.sendLocation();
      }
      setAttaching(false);
      setAttachError(failure);
      return;
    }
    setPanel(kind);
  };

  // Run the action the chat was opened for (from the New Message sheet).
  const startedAction = useRef(false);
  useEffect(() => {
    if (!initialAction || startedAction.current) return;
    startedAction.current = true;
    void pick(initialAction);
  });

  useEffect(() => {
    if (loading) return;
    const frame = requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: 'end' }));
    return () => cancelAnimationFrame(frame);
  }, [loading, messages]);

  // Grow the field with its text (CSS caps it at about 5 lines).
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  const busy = sending || sendingMedia;
  const canSend = (draft.trim().length > 0 || pending.length > 0) && !busy;

  /** Sends the waiting media one by one, then the text. */
  const submit = async () => {
    if (!canSend) return;
    // The reply goes on the first thing sent, and comes back if that fails.
    const reply = replyTo;
    let replyId = reply?.id;
    setReplyTo(null);
    if (pending.length > 0) {
      setSendingMedia(true);
      setAttachError(null);
      const queue = [...pending];
      while (queue.length > 0) {
        const failure = await attachments.sendMedia(queue[0].src, replyId);
        if (failure) {
          if (replyId) setReplyTo(reply);
          setAttachError(failure);
          break;
        }
        replyId = undefined;
        queue.shift();
        setPending([...queue]);
      }
      setSendingMedia(false);
      if (queue.length > 0) return;
    }
    if (draft.trim() && (await onSend(replyId)) && replyId) setReplyTo(reply);
    if (panel === 'emoji') setPanel(null);
  };

  const sendGif = async (url: string) => {
    const reply = replyTo;
    setReplyTo(null);
    setPanel(null);
    setAttaching(true);
    const failure = await attachments.sendMedia(url, reply?.id);
    setAttaching(false);
    setAttachError(failure);
    if (failure && reply) setReplyTo(reply);
  };

  const insertEmoji = (emoji: string) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    onDraftChange(draft.slice(0, start) + emoji + draft.slice(end));
    window.requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  // "Delivered" goes under your newest message when it is the last one.
  const lastMessage = messages[messages.length - 1];
  const deliveredId = lastMessage && isOwn(lastMessage) ? lastMessage.id : null;

  const renderContent = (message: MessageRow, own: boolean): ReactNode => {
    if (message.is_deleted) {
      return (
        <span className={`${classes.bubble} ${classes.bubbleDeleted}`}>
          <Icon icon="solar:trash-bin-minimalistic-linear" />
          {t('message.deleted')}
        </span>
      );
    }

    if (message.type === 'location') {
      return <LocationCard content={message.content} own={own} onMark={attachments.markLocation} />;
    }

    if (message.type === 'contact') {
      return (
        <ContactCard
          content={message.content}
          own={own}
          savedName={attachments.savedName}
          onSave={attachments.saveContact}
          onMessage={attachments.openChat}
        />
      );
    }

    if (message.type === 'money') {
      return (
        <MoneyCard
          content={message.content}
          own={own}
          onPay={() => attachments.payRequest(message.id)}
        />
      );
    }

    if (message.type === 'audio') {
      return <VoiceCard content={message.content} own={own} />;
    }

    if (message.type === 'media' && isUrl(message.content)) {
      const src = message.content!.trim();
      return (
        <span className={classes.media}>
          {isVideoUrl(src) ? (
            <video src={src} controls preload="metadata" />
          ) : (
            <img src={src} alt="" draggable={false} />
          )}
        </span>
      );
    }

    const card = CARD_TYPES[message.type];
    if (card) {
      return (
        <span className={classes.card} data-own={own || undefined}>
          <span className={classes.cardRow}>
            <span className={classes.cardIcon} data-tone={card.tone}>
              <Icon icon={card.icon} />
            </span>
            <span className={classes.cardText}>
              <span className={classes.cardTitle}>{message.content?.trim() || t(card.key)}</span>
              <span className={classes.cardSub}>{t(card.key)}</span>
            </span>
          </span>
        </span>
      );
    }

    // A text reply carries its quote inside the bubble.
    const quote = renderQuote(message);
    if (!quote) return <span className={classes.bubble}>{message.content ?? ''}</span>;
    return (
      <span className={`${classes.bubble} ${classes.bubbleQuoted}`}>
        {quote}
        <span>{message.content ?? ''}</span>
      </span>
    );
  };

  const renderQuote = (message: MessageRow) => {
    const quoted = byId(message.reply_to_id);
    if (!quoted) return null;
    const thumb = mediaThumb(quoted);
    return (
      <UnstyledButton
        className={classes.quote}
        onClick={() => scrollToMessage(quoted.id)}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <span className={classes.quoteText}>
          <b>
            <PhoneNumber value={whoSent(quoted)} />
          </b>
          <span>{describe(quoted)}</span>
        </span>
        {thumb && <img className={classes.quoteMedia} src={thumb} alt="" draggable={false} />}
      </UnstyledButton>
    );
  };

  const renderReactions = (message: MessageRow) => {
    if (message.is_deleted || message.reactions.length === 0) return null;
    const counts = new Map<ReactionEmoji, { count: number; mine: boolean }>();
    for (const reaction of message.reactions) {
      const entry = counts.get(reaction.emoji) ?? { count: 0, mine: false };
      entry.count += 1;
      entry.mine ||= isMe(reaction.phone);
      counts.set(reaction.emoji, entry);
    }
    return (
      <span className={classes.reactions}>
        {[...counts].map(([emoji, { count, mine }]) => (
          <UnstyledButton
            key={emoji}
            className={classes.reaction}
            data-mine={mine || undefined}
            aria-pressed={mine}
            aria-label={t('message.react', { emoji })}
            onClick={() => void onReact(message.id, emoji)}
          >
            {emoji}
            {count > 1 && <b>{count}</b>}
          </UnstyledButton>
        ))}
      </span>
    );
  };

  return (
    <div className={classes.screen}>
      <header className={classes.threadHead}>
        <BackButton onClick={onBack} />
        <Glass className={classes.who}>
          <MessageAvatar name={title} src={avatar} size={38} group={group} />
          <span className={classes.whoText}>
            <span className={classes.whoName}>
              <PhoneNumber value={title} />
            </span>
            {subtitle && (
              <span className={classes.whoSub}>
                <PhoneNumber value={subtitle} />
              </span>
            )}
          </span>
        </Glass>
        {onInfo && (
          <PillButton
            icon="solar:info-circle-linear"
            aria-label={t('message.groupInfo')}
            onClick={onInfo}
          />
        )}
        {!onInfo && onCall && (
          <PillButton icon="solar:phone-linear" aria-label={t('phone.title')} onClick={onCall} />
        )}
      </header>

      <PhoneScrollArea className={classes.threadScroll}>
        <div className={classes.threadContent}>
          {error && (
            <div className={classes.inlineError} role="alert">
              <span>{error}</span>
              <UnstyledButton onClick={onRetry}>{t('common.retry')}</UnstyledButton>
            </div>
          )}
          {loading && messages.length === 0 ? (
            <div className={classes.center}>
              <Loader size="sm" />
            </div>
          ) : messages.length === 0 && !error ? (
            <div className={classes.threadEmpty}>
              <MessageAvatar name={title} src={avatar} size={72} group={group} />
              <b>
                <PhoneNumber value={title} />
              </b>
              <span>{t('message.noMessagesInConversation')}</span>
            </div>
          ) : (
            messages.map((message, index) => {
              const previous = messages[index - 1];
              const next = messages[index + 1];
              const own = isOwn(message);
              const separator = needsSeparator(previous, message);
              const start =
                separator ||
                !previous ||
                isOwn(previous) !== own ||
                previous.sender_phone !== message.sender_phone;
              const end =
                !next ||
                needsSeparator(message, next) ||
                isOwn(next) !== own ||
                next.sender_phone !== message.sender_phone;
              const date = toDate(message.created_at);
              const showSender = group && !own && start;

              return (
                <Fragment key={message.id}>
                  {separator && date && (
                    <div className={classes.day}>
                      <span>
                        <b>{formatDayLabel(date, t('message.today'), t('message.yesterday'))}</b>{' '}
                        {formatClock(date)}
                      </span>
                    </div>
                  )}
                  <div
                    className={classes.item}
                    data-message-id={message.id}
                    data-own={own || undefined}
                    data-start={start || undefined}
                    data-end={end || undefined}
                  >
                    {group && !own && (
                      <span className={classes.itemFace}>
                        {end && <MessageAvatar name={senderName(message.sender_phone)} size={28} />}
                      </span>
                    )}
                    <div
                      className={classes.stack}
                      {...pressHandlers({
                        message,
                        own,
                        who: senderName(message.sender_phone),
                        mine: message.reactions.find((r) => isMe(r.phone))?.emoji,
                      })}
                    >
                      {showSender && (
                        <span className={classes.sender}>
                          <PhoneNumber value={senderName(message.sender_phone)} />
                        </span>
                      )}
                      {message.forwarded === 1 && !message.is_deleted && (
                        <span className={classes.forwarded}>
                          <Icon icon="solar:forward-linear" />
                          {t('message.forwarded')}
                        </span>
                      )}
                      {!message.is_deleted && message.type !== 'text' && renderQuote(message)}
                      {renderContent(message, own)}
                      {renderReactions(message)}
                      {message.id === deliveredId && (
                        <span className={classes.delivered}>{t('message.delivered')}</span>
                      )}
                    </div>
                  </div>
                </Fragment>
              );
            })
          )}
          <div ref={endRef} />
        </div>
      </PhoneScrollArea>

      <div className={classes.composerWrap}>
        <PendingMediaRail
          items={pending}
          onRemove={(index) => setPending((current) => current.filter((_, i) => i !== index))}
        />
        {replyTo && (
          <div className={classes.replyBar}>
            <Icon icon="solar:reply-linear" className={classes.replyIcon} />
            <span className={classes.replyText}>
              <b>
                <PhoneNumber
                  value={whoSent(replyTo)}
                  label={(name) => t('message.replyingTo', { name })}
                />
              </b>
              <span>{describe(replyTo)}</span>
            </span>
            {mediaThumb(replyTo) && (
              <img
                className={classes.replyThumb}
                src={mediaThumb(replyTo)!}
                alt=""
                draggable={false}
              />
            )}
            <UnstyledButton
              className={classes.replyClose}
              aria-label={t('message.cancelReply')}
              onClick={() => setReplyTo(null)}
            >
              <Icon icon="mingcute:close-line" />
            </UnstyledButton>
          </div>
        )}
        {(sendError || attachError) && (
          <p className={classes.sendError} role="alert">
            {attachError ?? sendError}
          </p>
        )}
        <form
          className={classes.composer}
          data-panel={panel ? true : undefined}
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <UnstyledButton
            className={classes.plus}
            data-hidden={menuOpen || undefined}
            aria-label={t('message.attach.title')}
            aria-expanded={menuOpen}
            disabled={attaching}
            onClick={() => {
              setPanel(null);
              setAttachError(null);
              setMenuOpen(true);
            }}
          >
            {attaching ? <Loader size="xs" /> : <Icon icon="mingcute:add-line" />}
          </UnstyledButton>
          <Glass className={classes.field}>
            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              placeholder={t(replyTo ? 'message.reply' : 'message.messagePlaceholder')}
              onChange={(event) => onDraftChange(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void submit();
                }
              }}
            />
            <UnstyledButton
              className={classes.fieldButton}
              data-on={panel === 'emoji' || undefined}
              aria-label={t('message.emoji')}
              onClick={() => setPanel((current) => (current === 'emoji' ? null : 'emoji'))}
            >
              <Icon icon="solar:smile-circle-linear" />
            </UnstyledButton>
            {gifEnabled && (
              <UnstyledButton
                className={`${classes.fieldButton} ${classes.gifButton}`}
                data-on={panel === 'gif' || undefined}
                aria-label={t('message.gif')}
                onClick={() => setPanel((current) => (current === 'gif' ? null : 'gif'))}
              >
                GIF
              </UnstyledButton>
            )}
          </Glass>
          <UnstyledButton
            type="submit"
            className={classes.send}
            disabled={!canSend}
            aria-label={t('message.send')}
          >
            {busy ? <Loader size="xs" color="white" /> : <Icon icon="solar:arrow-up-linear" />}
          </UnstyledButton>
        </form>
        {panel === 'emoji' && <EmojiPanel onPick={insertEmoji} />}
        {panel === 'gif' && <GifPanel onPick={(url) => void sendGif(url)} />}
        {panel === 'money' && (
          <MoneyPanel
            onClose={closePanel}
            onSubmit={(kind, amount) => settle(attachments.sendMoney(kind, amount))}
          />
        )}
        {panel === 'voice' && (
          <VoicePanel
            onClose={closePanel}
            onSend={(voice) => settle(attachments.sendVoice(voice))}
          />
        )}
        {panel === 'contact' && (
          <ContactPanel
            contacts={attachments.contacts}
            onClose={closePanel}
            onPick={(contact) => settle(attachments.sendContact(contact))}
          />
        )}
      </div>

      {pickerOpen && (
        <GalleryPicker
          max={MAX_PENDING_MEDIA - pending.length}
          exclude={pending.map((item) => item.src)}
          onClose={() => setPickerOpen(false)}
          onAdd={(items) =>
            setPending((current) => [...current, ...items].slice(0, MAX_PENDING_MEDIA))
          }
        />
      )}

      {actionTarget && (
        <MessageActions
          target={actionTarget}
          onClose={() => setActionTarget(null)}
          onDelete={onDeleteMessage}
          onReact={onReact}
          onReply={() => {
            setReplyTo(actionTarget.message);
            inputRef.current?.focus();
          }}
          onForward={() => setForwardId(actionTarget.message.id)}
        />
      )}

      {forwardId !== null && (
        <ForwardSheet
          channels={forwardTargets}
          resolveTitle={resolveTitle}
          onSend={(channelIds) => onForward(forwardId, channelIds)}
          onClose={() => setForwardId(null)}
        />
      )}

      {menuOpen && (
        <AttachmentMenu
          onClose={() => setMenuOpen(false)}
          onPick={(kind) => void pick(kind)}
          allowed={(kind) => kind !== 'money' || attachments.privateChat}
        />
      )}
    </div>
  );
}
