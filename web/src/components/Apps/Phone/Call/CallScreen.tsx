import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { useNuiEvent } from '../../../../hooks/useNuiEvent';
import { useLocales } from '../../../../providers/LocaleProvider';
import { setStatusBarScreen } from '../../../../stores/statusBar';
import { fetchNui } from '../../../../utils/fetchNui';
import { micAudio } from '../../../../utils/microphone';
import { matchesPhone, phoneInputProps } from '../../../../utils/phoneNumber';
import { PhoneNumber } from '../../../PhoneNumber';
import { openMessageComposer } from '../../Message/composeIntent';
import MessageAvatar from '../../Message/MessageAvatar';
import { mockContacts } from '../phone.mock';
import type { CallMember, LiveCallState, VoicemailOffer } from '../phone.types';
import { digitsOnly, normalizeContacts, seconds } from '../phoneFormat';
import { useVideoCall } from './useVideoCall';
import classes from './Call.module.css';

type Props = {
  call: LiveCallState;
  voicemail: VoicemailOffer | null;
  onAnswer: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onMinimize: () => void;
  onVoicemailClose: () => void;
};

const KEYS: [string, string][] = [
  ['1', ''],
  ['2', 'ABC'],
  ['3', 'DEF'],
  ['4', 'GHI'],
  ['5', 'JKL'],
  ['6', 'MNO'],
  ['7', 'PQRS'],
  ['8', 'TUV'],
  ['9', 'WXYZ'],
  ['*', ''],
  ['0', '+'],
  ['#', ''],
];
const MAX_VOICEMAIL = 60;

/** Full-screen call UI: ringing, in call (one person or a group), and leaving a voicemail. */
export default function CallScreen(props: Props) {
  const { t } = useLocales();
  useEffect(() => {
    setStatusBarScreen('light');
    return () => setStatusBarScreen(null);
  }, []);

  const shrinkable = props.call.mode === 'ongoing' || props.call.mode === 'outgoing';
  return (
    <>
      <CallBody {...props} />
      <button
        type="button"
        className={classes.homeBar}
        aria-label={t('phone.minimize')}
        disabled={!shrinkable}
        onClick={props.onMinimize}
      />
    </>
  );
}

function CallBody(props: Props) {
  if (props.voicemail && props.call.mode === 'idle') {
    return <VoicemailRecorder offer={props.voicemail} onClose={props.onVoicemailClose} />;
  }
  if (props.call.mode === 'incoming') return <Ring {...props} />;
  return <InCall {...props} />;
}

function Ring({ call, onAnswer, onDecline }: Props) {
  const { t } = useLocales();
  const name = call.anonymous ? t('phone.anonymous') : call.name || call.number;

  return (
    <div className={classes.screen}>
      <div className={classes.glow} />
      <span className={classes.chip}>
        <i />
        {t('phone.incomingCall')}
      </span>
      <div className={classes.ringWho}>
        <div className={classes.ringFace}>
          <i />
          <i />
          <i />
          <MessageAvatar name={call.anonymous ? '#' : name} size={172} />
        </div>
        <span className={classes.ringName}>
          <PhoneNumber value={name} />
        </span>
        <span className={classes.ringSub}>
          {call.anonymous ? (
            t('phone.unknownNumber')
          ) : name !== call.number ? (
            <PhoneNumber value={call.number} />
          ) : (
            t('phone.mobile')
          )}
        </span>
      </div>
      <div className={classes.ringDeck}>
        {!call.anonymous && (
          <button
            type="button"
            className={classes.quick}
            onClick={() => {
              onDecline();
              openMessageComposer({ targetPhone: digitsOnly(call.number) });
            }}
          >
            <Icon icon="solar:chat-round-bold" />
            {t('phone.message')}
          </button>
        )}
        <div className={classes.ringActions}>
          <button type="button" className={classes.act} data-kind="decline" onClick={onDecline}>
            <span>
              <Icon icon="solar:end-call-bold" />
            </span>
            {t('phone.decline')}
          </button>
          <button type="button" className={classes.act} data-kind="accept" onClick={onAnswer}>
            <span>
              <Icon icon="solar:phone-bold" />
            </span>
            {t('phone.answer')}
          </button>
        </div>
      </div>
    </div>
  );
}

function useToast() {
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return [toast, setToast] as const;
}

function InCall({ call, onEnd, onMinimize }: Props) {
  const { t } = useLocales();
  const [members, setMembers] = useState<CallMember[]>([]);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [keypad, setKeypad] = useState(false);
  const [dialed, setDialed] = useState('');
  const [picking, setPicking] = useState(false);
  const [toast, setToast] = useToast();

  useNuiEvent<CallMember[]>('phone:callMembers', (list) =>
    setMembers(Array.isArray(list) ? list : [])
  );

  const live = call.mode === 'ongoing';
  const group = members.length > 1;
  const single = members.length === 1 ? members[0] : null;
  const memberName = (m: CallMember) => m.name ?? m.number ?? t('phone.anonymous');
  const title = single
    ? memberName(single)
    : call.anonymous
      ? t('phone.anonymous')
      : call.name || call.number;
  // Location needs a number we may see: the one other person, or who we called.
  const locationTarget = group
    ? undefined
    : single
      ? single.number
      : call.anonymous
        ? undefined
        : call.number;

  const toggleMute = async () => {
    const reply = await fetchNui<{ muted?: boolean }>(
      'phone:callMute',
      { muted: !muted },
      { muted: !muted }
    ).catch(() => null);
    if (reply) setMuted(reply.muted === true);
  };

  const toggleSpeaker = async () => {
    const reply = await fetchNui<{ on?: boolean }>(
      'phone:callSpeaker',
      { on: !speaker },
      { on: !speaker }
    ).catch(() => null);
    if (reply) setSpeaker(reply.on === true);
  };

  const sendLocation = async () => {
    if (!locationTarget) return;
    const reply = await fetchNui<{ ok?: boolean }>(
      'message:sendLocation',
      { targetPhone: digitsOnly(locationTarget) },
      { ok: true }
    ).catch(() => ({ ok: false }));
    setToast(t(reply.ok ? 'phone.locationSent' : 'message.failedToSend'));
  };

  const addCall = async (number: string) => {
    const reply = await fetchNui<{ ok?: boolean; error?: string }>(
      'phone:addToCall',
      { number },
      { ok: true }
    ).catch(() => ({ ok: false, error: 'phone.unableToCall' }));
    if (!reply.ok) return setToast(t(reply.error || 'phone.unableToCall'));
    setPicking(false);
  };

  const status = call.mode === 'outgoing' ? t('phone.calling') : seconds(call.time);
  const video = useVideoCall(live && single !== null);

  return (
    <div className={classes.screen} data-video={video.remote ? '' : undefined}>
      {video.remote && (
        <video
          className={classes.remoteVideo}
          autoPlay
          playsInline
          muted
          ref={(el) => {
            if (el && el.srcObject !== video.remote) el.srcObject = video.remote;
          }}
        />
      )}
      {video.sending && (
        <div className={classes.selfView}>
          <canvas ref={video.selfRef} />
        </div>
      )}
      {video.enabled && (
        <button
          type="button"
          className={classes.videoToggle}
          data-on={video.sending || undefined}
          aria-label={t(video.sending ? 'phone.videoOff' : 'phone.videoOn')}
          aria-pressed={video.sending}
          onClick={video.toggle}
        >
          <Icon
            icon={
              video.sending ? 'solar:videocamera-record-bold' : 'solar:videocamera-record-linear'
            }
          />
        </button>
      )}
      <button
        type="button"
        className={classes.minimize}
        aria-label={t('phone.minimize')}
        onClick={onMinimize}
      >
        <Icon icon="solar:alt-arrow-down-linear" />
      </button>
      {toast && <p className={classes.toast}>{toast}</p>}

      {!keypad && (
        <div className={classes.who} data-group={group || undefined}>
          {group ? (
            <>
              <div className={classes.stack}>
                {members.slice(0, 3).map((m) => (
                  <MessageAvatar
                    key={m.id}
                    name={memberName(m)}
                    size={members.length >= 3 ? 84 : 96}
                  />
                ))}
                {members.length > 3 && <span className={classes.more}>+{members.length - 3}</span>}
              </div>
              <span className={classes.name}>{t('phone.groupCall')}</span>
              <span className={classes.status} data-tone={live ? 'live' : undefined}>
                {status}
              </span>
              <div className={classes.list}>
                {members.map((m) => (
                  <div key={m.id} className={classes.row}>
                    <MessageAvatar name={memberName(m)} size={40} />
                    <span className={classes.rowText}>
                      <b>
                        <PhoneNumber value={memberName(m)} />
                      </b>
                      <em>
                        {m.live ? (
                          <PhoneNumber value={m.number ?? t('phone.anonymous')} />
                        ) : (
                          t('phone.calling')
                        )}
                      </em>
                    </span>
                    {m.muted && (
                      <Icon className={classes.mutedIcon} icon="solar:microphone-off-bold" />
                    )}
                    {m.live && <span className={classes.live} />}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className={classes.face} data-ringing={!live || undefined}>
                <i />
                <i />
                <MessageAvatar name={title} size={136} />
              </div>
              <span className={classes.name}>
                <PhoneNumber value={title} />
              </span>
              <span className={classes.status} data-tone={live ? 'live' : undefined}>
                {status}
              </span>
              {single?.muted && (
                <span className={classes.status}>
                  <Icon icon="solar:microphone-off-bold" /> {t('phone.theyMuted')}
                </span>
              )}
            </>
          )}
        </div>
      )}

      <div className={classes.deck}>
        {keypad && (
          <>
            <div
              className={classes.who}
              style={{ position: 'static', marginBottom: 'calc(28 * var(--u))' }}
            >
              <span className={classes.name}>
                <PhoneNumber value={title} />
              </span>
              <span className={classes.dialed}>{dialed || ' '}</span>
            </div>
            <div className={classes.keys}>
              {KEYS.map(([digit, letters]) => (
                <button
                  key={digit}
                  type="button"
                  className={classes.key}
                  onClick={() => setDialed((value) => (value + digit).slice(-24))}
                >
                  {digit}
                  {letters && <small>{letters}</small>}
                </button>
              ))}
            </div>
          </>
        )}
        <div className={classes.grid}>
          <button
            type="button"
            className={classes.tile}
            data-on={muted || undefined}
            disabled={!live}
            onClick={() => void toggleMute()}
          >
            <Icon icon={muted ? 'solar:microphone-off-bold' : 'solar:microphone-bold'} />
            {t('phone.mute')}
          </button>
          <button
            type="button"
            className={classes.tile}
            data-on={speaker || undefined}
            disabled={!live}
            onClick={() => void toggleSpeaker()}
          >
            <Icon icon="solar:volume-loud-bold" />
            {t('phone.speaker')}
          </button>
          <button
            type="button"
            className={classes.tile}
            data-on={keypad || undefined}
            disabled={!live}
            onClick={() => setKeypad((v) => !v)}
          >
            <Icon icon="solar:keyboard-bold" />
            {t(keypad ? 'phone.hideKeypad' : 'phone.keypad')}
          </button>
          <button
            type="button"
            className={classes.tile}
            disabled={!live}
            onClick={() => setPicking(true)}
          >
            <Icon icon="solar:user-plus-bold" />
            {t('phone.addCall')}
          </button>
          <button type="button" className={classes.tile} data-kind="end" onClick={onEnd}>
            <Icon icon="solar:end-call-bold" />
            {t('phone.end')}
          </button>
          <button
            type="button"
            className={classes.tile}
            disabled={!live || !locationTarget}
            onClick={() => void sendLocation()}
          >
            <Icon icon="solar:map-point-bold" />
            {t('phone.location')}
          </button>
        </div>
      </div>

      {picking && (
        <AddCallPicker onPick={(n) => void addCall(n)} onClose={() => setPicking(false)} />
      )}
    </div>
  );
}

function AddCallPicker({
  onPick,
  onClose,
}: {
  onPick: (number: string) => void;
  onClose: () => void;
}) {
  const { t } = useLocales();
  const [contacts, setContacts] = useState(normalizeContacts([]));
  const [query, setQuery] = useState('');

  useEffect(() => {
    void fetchNui('phone:getContacts', {}, mockContacts)
      .then((list) => setContacts(normalizeContacts(list).filter((c) => !c.blocked)))
      .catch(() => {});
  }, []);

  const needle = query.trim().toLowerCase();
  const digits = digitsOnly(query);
  const list = useMemo(
    () =>
      contacts
        .filter(
          (c) =>
            !needle ||
            c.name.toLowerCase().includes(needle) ||
            (!!digits && matchesPhone(c.number, digits))
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [contacts, needle, digits]
  );

  return (
    <div className={classes.picker}>
      <div className={classes.pickerHead}>
        <b>{t('phone.addCall')}</b>
        <button type="button" onClick={onClose}>
          {t('common.cancel')}
        </button>
      </div>
      <label className={classes.pickerInput}>
        <Icon icon="mingcute:search-line" />
        <input
          {...phoneInputProps(query, setQuery, 'recipient')}
          placeholder={t('phone.nameOrNumber')}
        />
        <button
          type="button"
          aria-label={t('phone.call')}
          disabled={!digits}
          onClick={() => onPick(digits)}
        >
          <Icon icon="solar:phone-bold" />
        </button>
      </label>
      <div className={classes.pickerList}>
        {list.map((contact) => (
          <button
            key={contact.number}
            type="button"
            className={classes.pick}
            onClick={() => onPick(digitsOnly(contact.number))}
          >
            <MessageAvatar name={contact.name} size={40} />
            <span className={classes.rowText}>
              <b>
                <PhoneNumber value={contact.name} />
              </b>
              <em>
                <PhoneNumber value={contact.number} />
              </em>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

type Phase = 'greeting' | 'recording' | 'sending' | 'failed';

function VoicemailRecorder({ offer, onClose }: { offer: VoicemailOffer; onClose: () => void }) {
  const { t } = useLocales();
  const [phase, setPhase] = useState<Phase>('greeting');
  const [elapsed, setElapsed] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const discard = useRef(false);
  const name = offer.name && offer.name !== offer.number ? offer.name : offer.number;

  useEffect(() => {
    let stream: MediaStream | null = null;
    const greeting = window.setTimeout(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: micAudio() });
        if (discard.current) return stream.getTracks().forEach((track) => track.stop());
        const media = new MediaRecorder(stream, {
          mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : undefined,
          // Keeps 60 s under the server's 400 kB limit.
          audioBitsPerSecond: 24000,
        });
        media.ondataavailable = (event) => event.data.size > 0 && chunks.current.push(event.data);
        media.start(250);
        recorder.current = media;
        startedAt.current = Date.now();
        setPhase('recording');
      } catch {
        setPhase('failed');
      }
    }, 1600);

    return () => {
      window.clearTimeout(greeting);
      discard.current = true;
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = window.setInterval(() => {
      const value = Math.floor((Date.now() - startedAt.current) / 1000);
      setElapsed(value);
      if (value >= MAX_VOICEMAIL) void send();
    }, 250);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const send = async () => {
    const media = recorder.current;
    if (!media || media.state !== 'recording') return onClose();
    const duration = Math.min(MAX_VOICEMAIL, Math.round((Date.now() - startedAt.current) / 1000));
    setPhase('sending');
    await new Promise<void>((resolve) => {
      media.onstop = () => resolve();
      media.stop();
    });
    media.stream.getTracks().forEach((track) => track.stop());
    if (discard.current || duration < 1) return onClose();

    const audio = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(new Blob(chunks.current, { type: media.mimeType || 'audio/webm' }));
    });
    await fetchNui(
      'phone:leaveVoicemail',
      { number: offer.number, audio, duration, anonymous: offer.anonymous },
      { ok: true }
    ).catch(() => null);
    onClose();
  };

  const statusText =
    phase === 'greeting'
      ? t('phone.voicemailGreeting')
      : phase === 'failed'
        ? t('phone.micUnavailable')
        : phase === 'sending'
          ? t('phone.voicemailSending')
          : t('phone.voicemailRecording', { time: seconds(elapsed), max: seconds(MAX_VOICEMAIL) });

  return (
    <div className={classes.screen}>
      <div className={classes.who}>
        <div className={classes.face}>
          <MessageAvatar name={name} size={136} />
        </div>
        <span className={classes.name}>
          <PhoneNumber value={name} />
        </span>
        <span
          className={classes.status}
          data-tone={
            phase === 'recording' ? 'recording' : phase === 'failed' ? 'failed' : undefined
          }
        >
          {statusText}
        </span>
      </div>
      <div className={classes.deck}>
        <div className={classes.grid} style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button
            type="button"
            className={classes.tile}
            disabled={phase === 'sending'}
            onClick={onClose}
          >
            <Icon icon="solar:close-circle-bold" />
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className={classes.tile}
            data-kind="end"
            disabled={phase !== 'recording'}
            onClick={() => void send()}
          >
            <Icon icon="solar:arrow-up-bold" />
            {t('phone.voicemailSend')}
          </button>
        </div>
      </div>
    </div>
  );
}
