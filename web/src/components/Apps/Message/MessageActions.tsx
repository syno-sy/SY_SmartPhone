import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { PhoneNumber } from '../../PhoneNumber';
import { formatClock, toDate } from './messageFormat';
import { MessageSheet, useMountedSheet } from './MessageSheet';
import { REACTION_EMOJIS, type MessageRow, type ReactionEmoji } from './types';
import classes from './Messages.module.css';

export type MessageActionTarget = {
  message: MessageRow;
  own: boolean;
  who: string;
  /** Your current reaction on this message. */
  mine?: ReactionEmoji;
};

/** A message's kind as words, for previews of attachments. */
export function messageKindKey(type: MessageRow['type']) {
  return `message.kind.${KIND_KEYS[type] ?? 'file'}`;
}

/**
 * Bottom sheet for a pressed message: reaction bar, preview, then Reply,
 * Copy (text), Forward (not payments) and Delete (your own messages).
 */
export default function MessageActions({
  target,
  onClose,
  onReact,
  onReply,
  onForward,
  onDelete,
}: {
  target: MessageActionTarget;
  onClose: () => void;
  onReact: (messageId: number, emoji: ReactionEmoji) => Promise<string | null>;
  onReply: () => void;
  onForward: () => void;
  onDelete: (messageId: number) => Promise<string | null>;
}) {
  const { t } = useLocales();
  const clipboard = usePhoneClipboard(1200);
  const { openConfirmModal } = usePhoneModal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actionError = error ?? (clipboard.error ? t('errors.copyMessageFailed') : null);
  const { message, own, who, mine } = target;
  const isText = message.type === 'text';
  const date = toDate(message.created_at);

  const { close: closeSheet, sheetProps } = useMountedSheet(onClose);
  const close = (then?: () => void) =>
    closeSheet(() => {
      onClose();
      then?.();
    });

  const react = async (emoji: ReactionEmoji) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const failure = await onReact(message.id, emoji);
    setBusy(false);
    if (failure) setError(failure);
    else close();
  };

  const remove = async () => {
    if (busy) return;
    const confirmed = await openConfirmModal({
      title: t('message.deleteMessageTitle'),
      description: t('message.deleteMessageConfirm'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    const failure = await onDelete(message.id);
    setBusy(false);
    if (failure) setError(failure);
    else close();
  };

  return (
    <MessageSheet
      {...sheetProps}
      withCloseButton={false}
      aria-label={t('message.messageActions')}
      styles={{ body: { padding: 'calc(20 * var(--u)) calc(16 * var(--u)) calc(40 * var(--u))' } }}
    >
      <div className={classes.ctxReactions} role="group" aria-label={t('message.messageActions')}>
        {REACTION_EMOJIS.map((emoji) => (
          <UnstyledButton
            key={emoji}
            className={classes.ctxReaction}
            data-on={mine === emoji || undefined}
            aria-pressed={mine === emoji}
            aria-label={t('message.react', { emoji })}
            disabled={busy}
            onClick={() => void react(emoji)}
          >
            {emoji}
          </UnstyledButton>
        ))}
      </div>
      <div className={classes.ctxPreview}>
        <div className={classes.ctxMeta}>
          <span className={classes.ctxWho}>
            {own ? t('message.you') : <PhoneNumber value={who} />}
          </span>
          {date && <span className={classes.ctxTime}>{formatClock(date)}</span>}
        </div>
        <div className={classes.ctxText} data-own={own || undefined}>
          {isText ? message.content : t(messageKindKey(message.type))}
        </div>
      </div>
      {actionError && (
        <p className={classes.panelHint} data-on role="alert">
          {actionError}
        </p>
      )}
      <div className={classes.ctxActions}>
        <UnstyledButton className={classes.ctxAction} onClick={() => close(onReply)}>
          <Icon icon="solar:reply-linear" />
          {t('message.reply')}
        </UnstyledButton>
        {isText && (
          <UnstyledButton
            className={classes.ctxAction}
            onClick={() => {
              setError(null);
              void clipboard.copy(message.content ?? '');
            }}
          >
            <Icon icon={clipboard.copied ? 'mingcute:check-fill' : 'solar:copy-linear'} />
            {t(clipboard.copied ? 'common.copied' : 'common.copy')}
          </UnstyledButton>
        )}
        {message.type !== 'money' && (
          <UnstyledButton className={classes.ctxAction} onClick={() => close(onForward)}>
            <Icon icon="solar:forward-linear" />
            {t('message.forward')}
          </UnstyledButton>
        )}
        {own && (
          <UnstyledButton
            className={classes.ctxAction}
            data-danger
            disabled={busy}
            onClick={() => void remove()}
          >
            {busy ? <Loader size="xs" color="red" /> : <Icon icon="solar:trash-bin-trash-linear" />}
            {t('common.delete')}
          </UnstyledButton>
        )}
      </div>
    </MessageSheet>
  );
}

const KIND_KEYS: Partial<Record<MessageRow['type'], string>> = {
  media: 'photo',
  audio: 'voice',
  location: 'location',
  contact: 'contact',
  money: 'money',
  notes: 'note',
  file: 'file',
  audiofile: 'audio',
};
