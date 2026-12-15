import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { getPhoneVolume } from '../../../stores/phoneUiConfig';
import { PhoneNumber } from '../../PhoneNumber';
import {
  formatDuration,
  formatMoney,
  parseContact,
  parseLocation,
  parseMoney,
  parseVoice,
  waveformFor,
} from './attachments';
import MessageAvatar from './MessageAvatar';
import classes from './Messages.module.css';

type CardProps = { content: string | null; own: boolean };

export function LocationCard({
  content,
  own,
  onMark,
}: CardProps & { onMark: (x: number, y: number) => void }) {
  const { t } = useLocales();
  const location = parseLocation(content);
  const canMark = location.x !== undefined && location.y !== undefined;

  return (
    <span className={classes.card} data-own={own || undefined}>
      <span className={classes.locationMap} aria-hidden>
        <span className={classes.locationPin}>
          <Icon icon="solar:map-point-bold" />
        </span>
      </span>
      <span className={classes.cardRow}>
        <span className={classes.cardIcon} data-tone="orange">
          <Icon icon="solar:map-point-bold" />
        </span>
        <span className={classes.cardText}>
          <span className={classes.cardTitle}>{location.street ?? t('message.kind.location')}</span>
          <span className={classes.cardSub}>{location.area ?? t('message.kind.location')}</span>
        </span>
      </span>
      {canMark && (
        <UnstyledButton
          className={classes.cardAction}
          onClick={() => onMark(location.x!, location.y!)}
        >
          {t('message.markLocation')}
        </UnstyledButton>
      )}
    </span>
  );
}

export function ContactCard({
  content,
  own,
  savedName,
  onSave,
  onMessage,
}: CardProps & {
  savedName: (number: string) => string | null;
  onSave: (name: string, number: string) => Promise<boolean>;
  onMessage: (number: string) => void;
}) {
  const { t } = useLocales();
  const [busy, setBusy] = useState(false);
  const contact = parseContact(content);
  if (!contact) return <span className={classes.bubble}>{content ?? ''}</span>;

  const saved = savedName(contact.number);
  const name = saved ?? contact.name ?? contact.number;

  return (
    <span className={classes.card} data-own={own || undefined}>
      <span className={classes.cardRow}>
        <MessageAvatar name={name} size={42} />
        <span className={classes.cardText}>
          <span className={classes.cardTitle}>
            <PhoneNumber value={name} />
          </span>
          <span className={classes.cardSub}>
            <PhoneNumber value={contact.number} />
          </span>
        </span>
      </span>
      {saved ? (
        <UnstyledButton className={classes.cardAction} onClick={() => onMessage(contact.number)}>
          <Icon icon="solar:chat-round-line-linear" />
          {t('message.sendMessage')}
        </UnstyledButton>
      ) : (
        <UnstyledButton
          className={classes.cardAction}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onSave(contact.name ?? contact.number, contact.number);
            setBusy(false);
          }}
        >
          {busy ? <Loader size="xs" /> : <Icon icon="solar:user-plus-linear" />}
          {t('message.addToContacts')}
        </UnstyledButton>
      )}
    </span>
  );
}

export function MoneyCard({ content, own, onPay }: CardProps & { onPay: () => Promise<boolean> }) {
  const { t } = useLocales();
  const [busy, setBusy] = useState(false);
  const money = parseMoney(content);
  if (!money) return <span className={classes.bubble}>{t('message.kind.money')}</span>;

  const request = money.kind === 'request';
  const label = request
    ? t('message.paymentRequest')
    : own
      ? t('message.moneySent')
      : t('message.moneyReceived');
  const status = request
    ? money.status === 'paid'
      ? t('message.paid')
      : own
        ? t('message.waitingForPayment')
        : null
    : null;
  const canPay = request && !own && money.status === 'pending';

  return (
    <span className={`${classes.card} ${classes.money}`} data-own={own || undefined}>
      <span className={classes.moneyIcon}>
        <Icon icon={request ? 'solar:wallet-money-bold' : 'solar:dollar-bold'} />
      </span>
      <span className={classes.moneyText}>
        <span className={classes.moneyLabel}>{label}</span>
        <span className={classes.moneyAmount}>{formatMoney(money.amount)}</span>
        {status && <span className={classes.moneyStatus}>{status}</span>}
      </span>
      {canPay && (
        <UnstyledButton
          className={classes.moneyPay}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onPay();
            setBusy(false);
          }}
        >
          {busy ? <Loader size="xs" color="white" /> : t('message.pay')}
        </UnstyledButton>
      )}
    </span>
  );
}

const VOICE_BARS = 26;

export function VoiceCard({ content, own }: CardProps) {
  const voice = parseVoice(content);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(voice?.duration ?? 0);

  useEffect(() => () => audioRef.current?.pause(), []);

  if (!voice) return <span className={classes.bubble}>{content ?? ''}</span>;
  const bars = waveformFor(voice.src, VOICE_BARS);

  const toggle = () => {
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio(voice.src);
      audio.ontimeupdate = () => {
        const total = Number.isFinite(audio!.duration) ? audio!.duration : voice.duration;
        if (total > 0) setDuration(total);
        setProgress(total > 0 ? audio!.currentTime / total : 0);
      };
      audio.onended = () => {
        setPlaying(false);
        setProgress(0);
      };
      audioRef.current = audio;
    }
    if (audio.paused) {
      audio.volume = getPhoneVolume();
      void audio.play().then(
        () => setPlaying(true),
        () => setPlaying(false)
      );
    } else {
      audio.pause();
      setPlaying(false);
    }
  };

  const played = Math.round(progress * VOICE_BARS);
  const shown = playing || progress > 0 ? duration * progress : duration;

  return (
    <UnstyledButton
      className={`${classes.bubble} ${classes.voice}`}
      data-own={own || undefined}
      onClick={toggle}
    >
      <span className={classes.voicePlay}>
        <Icon icon={playing ? 'solar:pause-bold' : 'solar:play-bold'} />
      </span>
      <span className={classes.voiceBars} aria-hidden>
        {bars.map((height, index) => (
          <span
            key={index}
            data-played={index < played || undefined}
            style={{ height: `${Math.round(height * 100)}%` }}
          />
        ))}
      </span>
      <span className={classes.voiceTime}>{formatDuration(shown)}</span>
    </UnstyledButton>
  );
}
