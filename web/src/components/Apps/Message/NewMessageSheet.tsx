import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, Portal, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { matchesPhone, phoneDigits, phoneInputProps } from '../../../utils/phoneNumber';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PHONE_DRAWER_LAYER } from '../../PhoneDrawer/PhoneDrawer';
import { PhoneNumber } from '../../PhoneNumber';
import type { PhoneContact } from '../Phone/phone.types';
import { AttachmentMenu, type AttachmentKind } from './AttachmentPanels';
import {
  EmojiPanel,
  MAX_PENDING_MEDIA,
  PendingMediaRail,
  type PendingMedia,
} from './ComposerExtras';
import MessageAvatar from './MessageAvatar';
import { normalizePhoneKey } from './messageFormat';
import { MessageSheet } from './MessageSheet';
import classes from './Messages.module.css';

export type Recipient = { name: string; number: string };

export type NewConversation = { recipients: Recipient[]; groupName: string };

/** Attachment choices that need the chat to exist; they open it and continue there. */
export type ChatAction = Extract<AttachmentKind, 'money' | 'location' | 'contact'>;

type NewMessageSheetProps = {
  opened: boolean;
  onClose: () => void;
  contacts: PhoneContact[];
  initialTarget?: string;
  initialMessage?: string;
  /** Sends the media then the text; resolves to an error message or null. */
  onSubmit: (
    conversation: NewConversation,
    content: string,
    media: PendingMedia[]
  ) => Promise<string | null>;
  /** Opens (or creates) the conversation and starts the action in it. */
  onAction: (conversation: NewConversation, action: ChatAction) => Promise<string | null>;
  takePhoto: () => Promise<string | null>;
};

const MAX_RECIPIENTS = 31;

export default function NewMessageSheet(props: NewMessageSheetProps) {
  const { t } = useLocales();
  // The title follows the sheet: "New group" once it becomes a group.
  const [group, setGroup] = useState(false);
  useEffect(() => {
    if (props.opened) setGroup(false);
  }, [props.opened]);

  return (
    <MessageSheet
      opened={props.opened}
      onClose={props.onClose}
      top={150}
      title={t(group ? 'message.newGroup' : 'message.newMessage')}
    >
      <SheetBody {...props} onGroupChange={setGroup} />
    </MessageSheet>
  );
}

function SheetBody({
  onClose,
  contacts,
  initialTarget,
  initialMessage,
  onSubmit,
  onAction,
  takePhoto,
  onGroupChange,
}: NewMessageSheetProps & { onGroupChange: (group: boolean) => void }) {
  const { t } = useLocales();
  const findContact = (number: string) =>
    contacts.find((c) => normalizePhoneKey(c.number) === normalizePhoneKey(number));

  const [recipients, setRecipients] = useState<Recipient[]>(() => {
    const number = initialTarget?.trim();
    return number ? [{ name: findContact(number)?.name ?? number, number }] : [];
  });
  const [groupMode, setGroupMode] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState(initialMessage ?? '');
  const [pending, setPending] = useState<PendingMedia[]>([]);
  const [panel, setPanel] = useState<'emoji' | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toRef = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const id = window.setTimeout(
      () => (recipients.length > 0 ? draftRef.current : toRef.current)?.focus(),
      320
    );
    return () => window.clearTimeout(id);
  }, []); // Focus once when opened.

  const picked = useMemo(
    () => new Set(recipients.map((r) => normalizePhoneKey(r.number))),
    [recipients]
  );

  const suggestions = useMemo(() => {
    const term = query.trim().toLowerCase();
    const list = [...contacts]
      .filter((c) => !picked.has(normalizePhoneKey(c.number)))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!term) return list;
    return list.filter((c) => c.name.toLowerCase().includes(term) || matchesPhone(c.number, term));
  }, [contacts, picked, query]);

  const typedNumber = phoneDigits(query);
  const canUseTyped = typedNumber.length >= 3 && !picked.has(normalizePhoneKey(typedNumber));

  const isGroup = recipients.length >= 2;
  const conversation = (): NewConversation => ({ recipients, groupName: groupName.trim() });

  const add = (next: Recipient) => {
    if (recipients.length >= MAX_RECIPIENTS) return;
    setRecipients((current) => [...current, next]);
    setQuery('');
    setError(null);
    window.setTimeout(() => toRef.current?.focus(), 0);
  };

  const addTyped = () => {
    if (!canUseTyped) return;
    add({ name: findContact(typedNumber)?.name ?? typedNumber, number: typedNumber });
  };

  const remove = (number: string) =>
    setRecipients((current) => current.filter((r) => r.number !== number));

  const withRecipients = () => {
    if (recipients.length > 0) return true;
    if (canUseTyped) {
      const number = typedNumber;
      setRecipients([{ name: findContact(number)?.name ?? number, number }]);
      setQuery('');
      return 'typed';
    }
    setError(t('message.enterPhoneNumber'));
    return false;
  };

  const send = async () => {
    if (sending) return;
    const ready = withRecipients();
    if (!ready) return;
    if (!draft.trim() && pending.length === 0) {
      setError(t('message.cannotBeEmpty'));
      return;
    }
    const target =
      ready === 'typed'
        ? { recipients: [{ name: typedNumber, number: typedNumber }], groupName: '' }
        : conversation();
    setSending(true);
    const failure = await onSubmit(target, draft.trim(), pending);
    setSending(false);
    if (failure) {
      setError(failure);
      return;
    }
    onClose();
  };

  const pick = async (kind: AttachmentKind) => {
    setMenuOpen(false);
    setError(null);
    if (kind === 'gallery') {
      setPickerOpen(true);
      return;
    }
    if (kind === 'camera') {
      const url = await takePhoto();
      if (url)
        setPending((current) =>
          [...current, { src: url, type: 'image' as const }].slice(0, MAX_PENDING_MEDIA)
        );
      return;
    }
    if (kind !== 'money' && kind !== 'location' && kind !== 'contact') return;
    if (!withRecipients() || recipients.length === 0) {
      setError(t('message.enterPhoneNumber'));
      return;
    }
    setSending(true);
    const failure = await onAction(conversation(), kind);
    setSending(false);
    if (failure) setError(failure);
    else onClose();
  };

  const insertEmoji = (emoji: string) => {
    const el = draftRef.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    setDraft(draft.slice(0, start) + emoji + draft.slice(end));
    window.requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  useEffect(() => onGroupChange(isGroup || groupMode), [isGroup, groupMode, onGroupChange]);

  const sectionLabel =
    recipients.length >= 1
      ? t('message.addMoreToGroup')
      : groupMode && recipients.length === 0
        ? t('message.addPeopleToGroup')
        : t('message.suggested');

  return (
    <>
      <label className={classes.to}>
        <span className={classes.toLabel}>{t('message.to')}</span>
        <span className={classes.chips}>
          {recipients.map((recipient) => (
            <UnstyledButton
              key={recipient.number}
              className={classes.chip}
              title={t('common.delete')}
              onClick={(event) => {
                event.preventDefault();
                remove(recipient.number);
                window.setTimeout(() => toRef.current?.focus(), 0);
              }}
            >
              <MessageAvatar name={recipient.name} size={24} />
              <span className={classes.chipName}>
                <PhoneNumber value={recipient.name} />
              </span>
              <Icon icon="mingcute:close-line" className={classes.chipRemove} />
            </UnstyledButton>
          ))}
          <input
            ref={toRef}
            className={classes.toInput}
            {...phoneInputProps(
              query,
              (next) => {
                setQuery(next);
                setError(null);
              },
              'recipient'
            )}
            placeholder={recipients.length === 0 ? t('message.toNamePlaceholder') : ''}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                if (suggestions.length === 1 && query.trim()) add(suggestions[0]);
                else addTyped();
              }
              if (event.key === 'Backspace' && !query && recipients.length > 0) {
                remove(recipients[recipients.length - 1].number);
              }
            }}
          />
        </span>
        {canUseTyped ? (
          <UnstyledButton
            className={classes.toAdd}
            aria-label={t('message.addNumber')}
            onClick={addTyped}
          >
            <Icon icon="solar:add-circle-linear" />
          </UnstyledButton>
        ) : (
          <UnstyledButton
            className={classes.toAdd}
            aria-label={t('message.suggested')}
            onClick={() => toRef.current?.focus()}
          >
            <Icon icon="solar:user-plus-rounded-bold" />
          </UnstyledButton>
        )}
      </label>

      {isGroup ? (
        <label className={classes.groupRow}>
          <span className={classes.groupIcon}>
            <Icon icon="solar:users-group-rounded-bold" />
          </span>
          <span className={classes.groupText}>
            <input
              className={classes.groupInput}
              value={groupName}
              maxLength={60}
              placeholder={t('message.groupNamePlaceholder')}
              onChange={(event) => setGroupName(event.currentTarget.value)}
            />
            <small>{t('message.groupPeople', { count: recipients.length + 1 })}</small>
          </span>
        </label>
      ) : (
        recipients.length === 0 &&
        !groupMode && (
          <UnstyledButton
            data-fade-up
            className={classes.groupRow}
            onClick={() => {
              setGroupMode(true);
              toRef.current?.focus();
            }}
          >
            <span className={classes.groupIcon}>
              <Icon icon="solar:users-group-rounded-bold" />
            </span>
            <span className={classes.groupText}>
              <b>{t('message.newGroup')}</b>
              <small>{t('message.newGroupSub')}</small>
            </span>
            <Icon icon="mingcute:add-line" className={classes.groupPlus} />
          </UnstyledButton>
        )
      )}

      <PhoneScrollArea className={classes.sheetBody}>
        <div className={classes.section}>{sectionLabel}</div>
        {suggestions.length === 0 ? (
          <p className={classes.none}>
            {canUseTyped ? (
              <PhoneNumber
                value={typedNumber}
                label={(number) => t('message.sendToNumber', { number })}
              />
            ) : (
              t('contacts.noContactsFound')
            )}
          </p>
        ) : (
          suggestions.map((contact, index) => (
            <UnstyledButton
              key={contact.number}
              data-fade-up
              className={classes.suggest}
              style={{ animationDelay: `${Math.min(index, 10) * 18}ms` }}
              onClick={() => add(contact)}
            >
              <MessageAvatar name={contact.name} size={42} />
              <span className={classes.suggestText}>
                <span className={classes.suggestName}>
                  <PhoneNumber value={contact.name} />
                </span>
                <span className={classes.suggestSub}>
                  <PhoneNumber value={contact.number} />
                </span>
              </span>
            </UnstyledButton>
          ))
        )}
      </PhoneScrollArea>

      <PendingMediaRail
        items={pending}
        onRemove={(index) => setPending((current) => current.filter((_, i) => i !== index))}
      />
      {error && (
        <p className={classes.sendError} role="alert">
          {error}
        </p>
      )}
      <form
        className={classes.sheetComposer}
        data-panel={panel ? true : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <UnstyledButton
          className={classes.sheetPlus}
          aria-label={t('message.attach.title')}
          onClick={() => {
            setPanel(null);
            setMenuOpen(true);
          }}
        >
          <Icon icon="mingcute:add-line" />
        </UnstyledButton>
        <span className={classes.sheetField}>
          <textarea
            ref={draftRef}
            rows={1}
            value={draft}
            placeholder={t('message.sendYourMessage')}
            onChange={(event) => {
              setDraft(event.currentTarget.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <UnstyledButton
            className={classes.fieldButton}
            data-on={panel === 'emoji' || undefined}
            aria-label={t('message.emoji')}
            onClick={() => setPanel((current) => (current ? null : 'emoji'))}
          >
            <Icon icon="solar:smile-circle-linear" />
          </UnstyledButton>
        </span>
        <UnstyledButton
          type="submit"
          className={classes.sheetSend}
          disabled={
            sending ||
            (!draft.trim() && pending.length === 0) ||
            (recipients.length === 0 && !canUseTyped)
          }
          aria-label={t('message.send')}
        >
          {sending ? <Loader size="xs" color="white" /> : <Icon icon="solar:arrow-up-linear" />}
        </UnstyledButton>
      </form>
      {panel === 'emoji' && <EmojiPanel onPick={insertEmoji} />}

      {menuOpen && (
        // Screen layer, so the scrim covers the whole phone and not just the rounded sheet.
        <Portal target={`[${PHONE_DRAWER_LAYER}]`}>
          <div className={classes.sheetMenuLayer}>
            <AttachmentMenu
              onClose={() => setMenuOpen(false)}
              onPick={(kind) => void pick(kind)}
              allowed={(kind) => kind !== 'voice' && (kind !== 'money' || recipients.length <= 1)}
            />
          </div>
        </Portal>
      )}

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
    </>
  );
}
