import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { useEscapeClose } from '../../../hooks/useEscapeClose';
import { useLocales } from '../../../providers/LocaleProvider';
import { fetchNui } from '../../../utils/fetchNui';
import { micAudio } from '../../../utils/microphone';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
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

  const items = MENU.filter((item) => allowed(item.kind));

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

function pickAudioType() {
  const types = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm'];
  return types.find(
    (type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)
  );
}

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
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(WAVE_BARS).fill(0.08));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedRef = useRef(0);
  const finishRef = useRef<((blob: Blob | null) => void) | null>(null);
  // Read through a ref so a new translator never restarts the recording.
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let frame = 0;
    let timer = 0;

    const start = async () => {
      const mimeType = pickAudioType();
      if (!navigator.mediaDevices?.getUserMedia || !mimeType) {
        setError(tRef.current('message.micUnavailable'));
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: micAudio() });
      } catch {
        if (!cancelled) setError(tRef.current('message.micUnavailable'));
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 12000 });
      chunksRef.current = [];
      recorder.ondataavailable = (event) =>
        event.data.size > 0 && chunksRef.current.push(event.data);
      recorder.onstop = () => {
        const blob =
          chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: mimeType }) : null;
        finishRef.current?.(blob);
        finishRef.current = null;
      };
      recorder.start(250);
      recorderRef.current = recorder;
      startedRef.current = performance.now();
      setReady(true);

      // Live level meter for the waveform.
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let last = 0;
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        if (now - last < 90) return;
        last = now;
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const value of data) peak = Math.max(peak, Math.abs(value - 128) / 128);
        setLevels((current) => [...current.slice(1), Math.max(0.08, Math.min(1, peak * 2.4))]);
      };
      frame = requestAnimationFrame(tick);

      timer = window.setInterval(() => {
        const seconds = (performance.now() - startedRef.current) / 1000;
        setElapsed(seconds);
        if (seconds >= VOICE_MAX_SECONDS && recorder.state === 'recording') recorder.stop();
      }, 200);
    };

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        finishRef.current = null;
        recorder.stop();
      }
      stream?.getTracks().forEach((track) => track.stop());
      void context?.close().catch(() => {});
    };
  }, []);

  const stopRecording = () =>
    new Promise<Blob | null>((resolve) => {
      const recorder = recorderRef.current;
      if (!recorder) return resolve(null);
      if (recorder.state === 'inactive') {
        const chunks = chunksRef.current;
        return resolve(chunks.length > 0 ? new Blob(chunks, { type: recorder.mimeType }) : null);
      }
      finishRef.current = resolve;
      recorder.stop();
    });

  const send = async () => {
    if (busy) return;
    setBusy(true);
    const duration = Math.max(1, Math.round((performance.now() - startedRef.current) / 1000));
    const blob = await stopRecording();
    if (!blob) {
      setBusy(false);
      setError(t('message.micUnavailable'));
      return;
    }
    const src = await blobToDataUrl(blob);
    const failure = await onSend({ src, duration: Math.min(duration, VOICE_MAX_SECONDS) });
    setBusy(false);
    if (failure) setError(failure);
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
      ? sorted.filter((c) => c.name.toLowerCase().includes(term) || c.number.includes(term))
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
        <input
          value={query}
          placeholder={t('message.searchContacts')}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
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
                <span className={classes.suggestName}>{contact.name}</span>
                <span data-number className={classes.suggestSub}>
                  {contact.number}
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
