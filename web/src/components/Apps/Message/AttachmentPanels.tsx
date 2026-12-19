import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { useEscapeClose } from '../../../hooks/useEscapeClose';
import { useVoiceRecorder } from '../../../hooks/useVoiceRecorder';
import { useLocales } from '../../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { fetchNui } from '../../../utils/fetchNui';
import { matchesPhone, phoneInputProps } from '../../../utils/phoneNumber';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneNumber } from '../../PhoneNumber';
import type { PhoneContact } from '../Phone/phone.types';
import {
  formatDuration,
  formatMoney,
  MONEY_MAX,
  MONEY_PRESETS,
  VOICE_MAX_SECONDS,
  type VoiceContent,
} from './attachments';
import MessageAvatar from './MessageAvatar';
import classes from './Messages.module.css';

export type AttachmentKind = 'camera' | 'gallery' | 'money' | 'location' | 'contact' | 'voice';

const MENU: { kind: AttachmentKind; icon: string; tone: string; key: string }[] = [
  { kind: 'camera', icon: 'solar:camera-bold', tone: 'grey', key: 'message.attach.camera' },
  { kind: 'gallery', icon: 'solar:gallery-bold', tone: 'sunset', key: 'message.attach.gallery' },
  { kind: 'money', icon: 'solar:dollar-bold', tone: 'green', key: 'message.attach.money' },
  { kind: 'location', icon: 'solar:map-point-bold', tone: 'blue', key: 'message.attach.location' },
  { kind: 'contact', icon: 'solar:user-bold', tone: 'sky', key: 'message.attach.contact' },
  { kind: 'voice', icon: 'solar:microphone-bold', tone: 'orange', key: 'message.attach.voice' },
];

/** The + menu: a scrim over the chat with the attachment choices stacked above the close button. */
export function AttachmentMenu({
  onPick,
  onClose,
  allowed,
}: {
  onPick: (kind: AttachmentKind) => void;
  onClose: () => void;
  allowed: (kind: AttachmentKind) => boolean;
}) {
  const { t } = useLocales();

  useEscapeClose(true, onClose);

  // Config.Maps.FriendLocationSharing turns off sending your location.
  const items = MENU.filter(
    (item) =>
      allowed(item.kind) && (item.kind !== 'location' || phoneSettings.maps.FriendLocationSharing)
  );

  return (
    <div className={classes.attachRoot}>
      <div className={classes.attachScrim} onClick={onClose} aria-hidden />
      <div className={classes.attachList} role="menu">
        {items.map((item, index) => (
          <UnstyledButton
            key={item.kind}
            role="menuitem"
            className={classes.attachItem}
            style={{ animationDelay: `${(items.length - 1 - index) * 28}ms` }}
            onClick={() => onPick(item.kind)}
          >
            <span className={classes.attachIcon} data-tone={item.tone}>
              <Icon icon={item.icon} />
            </span>
            <span className={classes.attachLabel}>{t(item.key)}</span>
          </UnstyledButton>
        ))}
      </div>
      <UnstyledButton
        className={classes.attachClose}
        aria-label={t('common.close')}
        onClick={onClose}
      >
        <Icon icon="mingcute:close-line" />
      </UnstyledButton>
    </div>
  );
}

function PanelHead({
  title,
  aside,
  onClose,
}: {
  title: string;
  aside?: string;
  onClose: () => void;
}) {
  const { t } = useLocales();
  return (
    <div className={classes.panelHead}>
      <span className={classes.panelTitle}>{title}</span>
      {aside && <span className={classes.panelAside}>{aside}</span>}
      <UnstyledButton
        className={classes.panelClose}
        aria-label={t('common.close')}
        onClick={onClose}
      >
        <Icon icon="mingcute:close-line" />
      </UnstyledButton>
    </div>
  );
}

export function MoneyPanel({
  onSubmit,
  onClose,
}: {
  onSubmit: (kind: 'send' | 'request', amount: number) => Promise<string | null>;
  onClose: () => void;
}) {
  const { t } = useLocales();
  const [amount, setAmount] = useState(0);
  const [balance, setBalance] = useState<number | null>(null);
  const [busy, setBusy] = useState<'send' | 'request' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchNui<{ ok?: boolean; balance?: number }>(
      'message:getBalance',
      {},
      { ok: true, balance: 12500 }
    )
      .then((response) => {
        if (active && response?.ok && typeof response.balance === 'number') {
          setBalance(response.balance);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const change = (next: number) => {
    setAmount(Math.max(0, Math.min(MONEY_MAX, Math.round(next))));
    setError(null);
  };

  const submit = async (kind: 'send' | 'request') => {
    if (busy) return;
    if (amount < 1) {
      setError(t('message.enterAmount'));
      return;
    }
    if (kind === 'send' && balance !== null && amount > balance) {
      setError(t('message.insufficientFunds'));
      return;
    }
    setBusy(kind);
    const failure = await onSubmit(kind, amount);
    setBusy(null);
    if (failure) setError(failure);
  };

  const digits = String(amount).length;

  return (
    <section className={classes.panel} aria-label={t('message.attach.money')}>
      <PanelHead
        title={t('message.attach.money')}
        aside={
          balance !== null ? t('message.balance', { amount: formatMoney(balance) }) : undefined
        }
        onClose={onClose}
      />
      <div className={classes.moneyRow}>
        <UnstyledButton
          className={classes.moneyStep}
          aria-label="-"
          disabled={amount <= 0}
          onClick={() => change(amount - 10)}
        >
          <Icon icon="mingcute:minimize-line" />
        </UnstyledButton>
        <label
          className={classes.moneyValue}
          data-size={digits > 6 ? 'sm' : digits > 4 ? 'md' : undefined}
        >
          <span>$</span>
          <input
            inputMode="numeric"
            value={amount === 0 ? '' : amount.toLocaleString('en-US')}
            placeholder="0"
            size={Math.max(1, amount.toLocaleString('en-US').length)}
            onChange={(event) => change(Number(event.currentTarget.value.replace(/\D/g, '')) || 0)}
          />
        </label>
        <UnstyledButton
          className={classes.moneyStep}
          aria-label="+"
          onClick={() => change(amount + 10)}
        >
          <Icon icon="mingcute:add-line" />
        </UnstyledButton>
      </div>
      <div className={classes.moneyChips}>
        {MONEY_PRESETS.map((preset) => (
          <UnstyledButton
            key={preset}
            className={classes.moneyChip}
            data-on={amount === preset || undefined}
            onClick={() => change(preset)}
          >
            {formatMoney(preset)}
          </UnstyledButton>
        ))}
      </div>
      <p className={classes.panelHint} data-on={error ? true : undefined} role="alert">
        {error ?? ' '}
      </p>
      <div className={classes.panelActions}>
        <UnstyledButton
          className={classes.pillButton}
          data-tone="grey"
          disabled={!!busy}
          onClick={() => void submit('request')}
        >
          {busy === 'request' ? <Loader size="xs" /> : t('message.request')}
        </UnstyledButton>
        <UnstyledButton
          className={classes.pillButton}
          data-tone="green"
          disabled={!!busy}
          onClick={() => void submit('send')}
        >
          {busy === 'send' ? <Loader size="xs" color="white" /> : t('message.sendShort')}
        </UnstyledButton>
      </div>
    </section>
  );
}

const WAVE_BARS = 28;

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Records from the microphone as soon as it opens; Send or Discard ends it. */
export function VoicePanel({
  onSend,
  onClose,
}: {
  onSend: (voice: VoiceContent) => Promise<string | null>;
  onClose: () => void;
}) {
  const { t } = useLocales();
  const recording = useVoiceRecorder({
    bars: WAVE_BARS,
    maxSeconds: VOICE_MAX_SECONDS,
    bitsPerSecond: 12000,
  });
  const { elapsed, levels, ready } = recording;
  const [failure, setError] = useState<string | null>(null);
  const error = recording.failed ? t('message.micUnavailable') : failure;
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (busy) return;
    setBusy(true);
    const result = await recording.stop();
    if (!result) {
      setBusy(false);
      setError(t('message.micUnavailable'));
      return;
    }
    const src = await blobToDataUrl(result.blob);
    const duration = Math.max(1, Math.round(result.duration));
    const sendError = await onSend({ src, duration: Math.min(duration, VOICE_MAX_SECONDS) });
    setBusy(false);
    if (sendError) setError(sendError);
  };

  return (
    <section className={classes.panel} aria-label={t('message.attach.voice')}>
      <PanelHead title={t('message.attach.voice')} onClose={onClose} />
      <div className={classes.voiceRec} data-on={ready || undefined}>
        {!error && (
          <>
            <i />
            {ready ? t('message.recording') : t('message.startingMic')}
          </>
        )}
      </div>
      <div className={classes.voiceTimer}>{formatDuration(elapsed)}</div>
      <div className={classes.voiceWave} aria-hidden>
        {levels.map((level, index) => (
          <span key={index} style={{ height: `${Math.round(level * 100)}%` }} />
        ))}
      </div>
      <p className={classes.panelHint} data-on={error ? true : undefined} role="alert">
        {error ?? t('message.voiceHint', { seconds: VOICE_MAX_SECONDS })}
      </p>
      <div className={classes.panelActions}>
        <UnstyledButton className={classes.pillButton} data-tone="red" onClick={onClose}>
          {t('message.discard')}
        </UnstyledButton>
        <UnstyledButton
          className={classes.pillButton}
          data-tone="green"
          disabled={!ready || busy}
          onClick={() => void send()}
        >
          {busy ? <Loader size="xs" color="white" /> : t('message.sendShort')}
        </UnstyledButton>
      </div>
    </section>
  );
}

export function ContactPanel({
  contacts,
  onPick,
  onClose,
}: {
  contacts: PhoneContact[];
  onPick: (contact: PhoneContact) => Promise<string | null>;
  onClose: () => void;
}) {
  const { t } = useLocales();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const list = useMemo(() => {
    const term = query.trim().toLowerCase();
    const sorted = [...contacts].sort((a, b) => a.name.localeCompare(b.name));
    return term
      ? sorted.filter((c) => c.name.toLowerCase().includes(term) || matchesPhone(c.number, term))
      : sorted;
  }, [contacts, query]);

  return (
    <section
      className={`${classes.panel} ${classes.panelTall}`}
      aria-label={t('message.attach.contact')}
    >
      <PanelHead title={t('message.attach.contact')} onClose={onClose} />
      <label className={classes.panelSearch}>
        <Icon icon="mingcute:search-line" />
        <input {...phoneInputProps(query, setQuery)} placeholder={t('message.searchContacts')} />
      </label>
      {error && (
        <p className={classes.panelHint} data-on role="alert">
          {error}
        </p>
      )}
      <PhoneScrollArea className={classes.panelScroll}>
        {list.length === 0 ? (
          <p className={classes.panelEmpty}>{t('contacts.noContactsFound')}</p>
        ) : (
          list.map((contact) => (
            <UnstyledButton
              key={contact.number}
              data-fade-up
              className={classes.suggest}
              disabled={!!busy}
              onClick={async () => {
                setBusy(contact.number);
                setError(null);
                const failure = await onPick(contact);
                setBusy(null);
                if (failure) setError(failure);
              }}
            >
              <MessageAvatar name={contact.name} size={38} />
              <span className={classes.suggestText}>
                <span className={classes.suggestName}>
                  <PhoneNumber value={contact.name} />
                </span>
                <span className={classes.suggestSub}>
                  <PhoneNumber value={contact.number} />
                </span>
              </span>
              {busy === contact.number && <Loader size="xs" />}
            </UnstyledButton>
          ))
        )}
      </PhoneScrollArea>
    </section>
  );
}
