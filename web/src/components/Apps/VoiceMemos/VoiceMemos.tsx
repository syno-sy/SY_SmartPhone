import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Group, Loader, UnstyledButton } from '@mantine/core';
import { useEscapeClose } from '../../../hooks/useEscapeClose';
import { useStackNav } from '../../../hooks/useStackNav';
import { useVoiceRecorder } from '../../../hooks/useVoiceRecorder';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { notifyAction } from '../../../utils/notify';
import { useContactPicker } from '../../ContactPicker/ContactPicker';
import { GlassDock } from '../../Glass';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { useAppStatusBar } from '../appActive';
import { formatDuration, waveformFor } from '../Message/attachments';
import { sendMessageTo } from '../Message/composeIntent';
import { deleteMemo, loadMemos, renameMemo, saveMemo, type Memo } from './memosData';
import classes from './VoiceMemos.module.css';

type Route = { kind: 'list' } | { kind: 'player'; id: number } | { kind: 'record' };
type Translate = ReturnType<typeof useLocales>['t'];

const APP = 'voicememo';
const DAY_MS = 86_400_000;
const NAME_LIMIT = 80;
const SPEEDS = [1, 1.5, 2, 0.5];
const LIVE_BARS = 56;
/** Waveform bars per second of audio in the player. */
const BARS_PER_SECOND = 4;

const pad = (value: number) => String(value).padStart(2, '0');

function dayKey(time: number) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(time);
  day.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - day.getTime()) / DAY_MS);
  if (days <= 0) return 'phone.today';
  if (days === 1) return 'phone.yesterday';
  return days < 7 ? 'notes.thisWeek' : 'notes.earlier';
}

function shortDate(time: number) {
  const date = new Date(time);
  return dayKey(time) === 'phone.today'
    ? `${pad(date.getHours())}:${pad(date.getMinutes())}`
    : `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

const metaOf = (memo: Memo) =>
  [shortDate(memo.createdAt), memo.location].filter(Boolean).join(' · ');

/** "mm:ss.d" with the leading zeros dimmed, like a stopwatch. */
function Timer({ seconds, className }: { seconds: number; className: string }) {
  const tenths = Math.max(0, Math.floor(seconds * 10));
  const text = `${pad(Math.floor(tenths / 600))}:${pad(Math.floor(tenths / 10) % 60)}.${tenths % 10}`;
  const lead = text.match(/^[0:]*/)?.[0].length ?? 0;
  const dim = Math.min(lead, text.length - 3);
  return (
    <p className={className} aria-label={formatDuration(seconds)}>
      <span className={classes.dim}>{text.slice(0, dim)}</span>
      {text.slice(dim)}
    </p>
  );
}

/** One audio element for the whole app: the list's play pills and the player share it. */
function usePlayback() {
  const audio = useMemo(() => new Audio(), []);
  const [id, setId] = useState<number>();
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState(false);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      setTime(audio.currentTime);
      if (!audio.paused) frame = requestAnimationFrame(tick);
    };
    const onPlay = () => {
      setPlaying(true);
      frame = requestAnimationFrame(tick);
    };
    const onPause = () => {
      setPlaying(false);
      cancelAnimationFrame(frame);
      setTime(audio.currentTime);
    };
    const onEnded = () => {
      audio.currentTime = 0;
      setTime(0);
    };
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    return () => {
      cancelAnimationFrame(frame);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.pause();
      audio.removeAttribute('src');
    };
  }, [audio]);

  const load = (memo: Memo) => {
    if (id === memo.id) return;
    audio.pause();
    audio.src = memo.url;
    audio.currentTime = 0;
    audio.playbackRate = rate;
    setId(memo.id);
    setTime(0);
  };

  return {
    id,
    playing,
    time,
    rate,
    loop,
    timeOf: (memo: Memo) => (memo.id === id ? time : 0),
    load,
    toggle(memo: Memo) {
      load(memo);
      if (memo.id === id && !audio.paused) audio.pause();
      else void audio.play().catch(() => setPlaying(false));
    },
    seek(memo: Memo, seconds: number) {
      load(memo);
      audio.currentTime = Math.max(0, Math.min(memo.duration, seconds));
      setTime(audio.currentTime);
    },
    stop() {
      audio.pause();
      audio.removeAttribute('src');
      setId(undefined);
      setTime(0);
    },
    nextRate() {
      const next = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length];
      audio.playbackRate = next;
      setRate(next);
    },
    toggleLoop() {
      audio.loop = !loop;
      setLoop(!loop);
    },
  };
}
type Playback = ReturnType<typeof usePlayback>;

export default function VoiceMemos() {
  const { t } = useLocales();
  const { openConfirmModal, openTextModal } = usePhoneModal();
  const pickContact = useContactPicker();
  const { current, push, back } = useStackNav<Route>({ kind: 'list' });
  const [memos, setMemos] = useState<Memo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const playback = usePlayback();
  useAppStatusBar('light');

  useEffect(() => {
    let live = true;
    loadMemos()
      .then((list) => live && setMemos(list))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const rename = async (memo: Memo) => {
    const name = (
      await openTextModal({
        title: t('voicememo.renameTitle'),
        description: t('voicememo.renameHint'),
        placeholder: t('voicememo.namePlaceholder'),
        initialValue: memo.name,
        confirmLabel: t('common.save'),
      })
    )
      ?.trim()
      .slice(0, NAME_LIMIT);
    if (!name || name === memo.name) return;
    if (!(await renameMemo(memo.id, name)))
      return notifyAction(APP, t('apps.voicememo'), t('voicememo.saveFailed'));
    setMemos(
      (list) => list?.map((item) => (item.id === memo.id ? { ...item, name } : item)) ?? list
    );
  };

  /** Deletes after asking; true when every recording went. */
  const remove = async (list: Memo[]) => {
    const confirmed = await openConfirmModal({
      title: t(list.length === 1 ? 'voicememo.deleteOne' : 'voicememo.deleteMany', {
        count: list.length,
      }),
      description: t('voicememo.deleteHint'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!confirmed) return false;
    const gone = new Set<number>();
    for (const memo of list) if (await deleteMemo(memo.id)) gone.add(memo.id);
    if (playback.id !== undefined && gone.has(playback.id)) playback.stop();
    setMemos((items) => items?.filter((item) => !gone.has(item.id)) ?? items);
    if (gone.size < list.length)
      notifyAction(APP, t('apps.voicememo'), t('voicememo.deleteFailed'));
    return gone.size === list.length;
  };

  const share = (memo: Memo) =>
    pickContact(async (contact) => {
      const ok = await sendMessageTo(
        contact.number,
        JSON.stringify({ src: memo.url, duration: memo.duration }),
        'audio'
      );
      if (ok) notifyAction(APP, t('apps.voicememo'), t('notify.sentTo', { name: contact.name }));
      return ok;
    });

  const actions = { rename, remove, share };

  if (current.kind === 'record')
    return (
      <div className={classes.app}>
        <Recorder
          name={t('voicememo.newName', { count: (memos?.length ?? 0) + 1 })}
          onDone={(memo) => {
            if (memo) {
              setMemos((list) => [memo, ...(list ?? [])]);
              notifyAction(APP, t('apps.voicememo'), t('notify.savedName', { name: memo.name }));
            }
            back();
          }}
        />
      </div>
    );

  const open = current.kind === 'player' && memos?.find((memo) => memo.id === current.id);
  if (open)
    return (
      <div className={classes.app}>
        <Player memo={open} playback={playback} actions={actions} onBack={back} t={t} />
      </div>
    );

  return (
    <div className={classes.app}>
      <List
        memos={memos}
        failed={failed}
        playback={playback}
        actions={actions}
        onOpen={(memo) => push({ kind: 'player', id: memo.id })}
        onRecord={() => {
          playback.stop();
          push({ kind: 'record' });
        }}
        t={t}
      />
    </div>
  );
}

type Actions = {
  rename: (memo: Memo) => Promise<void>;
  remove: (list: Memo[]) => Promise<boolean>;
  share: (memo: Memo) => void;
};

function List({
  memos,
  failed,
  playback,
  actions,
  onOpen,
  onRecord,
  t,
}: {
  memos: Memo[] | null;
  failed: boolean;
  playback: Playback;
  actions: Actions;
  onOpen: (memo: Memo) => void;
  onRecord: () => void;
  t: Translate;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const press = useRef<{ timer: number; fired: boolean }>({ timer: 0, fired: false });

  const query = search.trim().toLowerCase();
  const shown = (memos ?? []).filter(
    (memo) => !query || `${memo.name} ${memo.location ?? ''}`.toLowerCase().includes(query)
  );
  const groups = new Map<string, Memo[]>();
  for (const memo of shown) {
    const key = dayKey(memo.createdAt);
    groups.set(key, [...(groups.get(key) ?? []), memo]);
  }
  const picked = (memos ?? []).filter((memo) => selected?.has(memo.id));
  const one = picked.length === 1 ? picked[0] : undefined;

  const toggle = (memo: Memo) =>
    setSelected((set) => {
      const next = new Set(set);
      if (!next.delete(memo.id)) next.add(memo.id);
      return next;
    });

  const holdStart = (memo: Memo) => {
    window.clearTimeout(press.current.timer);
    press.current.fired = false;
    press.current.timer = window.setTimeout(() => {
      press.current.fired = true;
      setSelected((set) => new Set(set).add(memo.id));
    }, 450);
  };
  const holdEnd = () => window.clearTimeout(press.current.timer);

  return (
    <PhoneAppPage
      background="var(--vm-bg)"
      inlinePadding="calc(14 * var(--u))"
      bottomInset="calc(130 * var(--u))"
      header={
        <header className={classes.bar}>
          {selected ? (
            <>
              <PillButton
                onClick={() =>
                  setSelected(
                    picked.length === shown.length
                      ? new Set()
                      : new Set(shown.map((memo) => memo.id))
                  )
                }
              >
                {t(picked.length === shown.length ? 'voicememo.none' : 'voicememo.all')}
              </PillButton>
              <span className={classes.barTitle}>
                {picked.length
                  ? t('voicememo.selected', { count: picked.length })
                  : t('voicememo.selectTitle')}
              </span>
              <PillButton accent onClick={() => setSelected(null)}>
                {t('common.done')}
              </PillButton>
            </>
          ) : (
            <>
              <span className={classes.barTitle}>{t('voicememo.all_recordings')}</span>
              {!!memos?.length && (
                <PillButton onClick={() => setSelected(new Set())}>
                  {t('voicememo.select')}
                </PillButton>
              )}
            </>
          )}
        </header>
      }
      footer={
        selected ? (
          <GlassDock
            className={classes.dock}
            tools={[
              {
                icon: 'solar:share-linear',
                label: t('common.share'),
                disabled: !one,
                onClick: () => one && actions.share(one),
              },
              {
                icon: 'solar:pen-linear',
                label: t('voicememo.rename'),
                disabled: !one,
                onClick: () => one && void actions.rename(one),
              },
              {
                icon: 'solar:trash-bin-trash-linear',
                label: t('common.delete'),
                disabled: !picked.length,
                onClick: () => void actions.remove(picked).then((ok) => ok && setSelected(null)),
              },
            ]}
          />
        ) : (
          <GlassDock
            className={classes.dock}
            search={{
              persistent: true,
              value: search,
              onChange: setSearch,
              placeholder: t('voicememo.search'),
            }}
            action={{
              icon: 'solar:microphone-bold',
              label: t('voicememo.record'),
              color: 'var(--vm-accent)',
              disabled: !memos,
              onClick: onRecord,
            }}
          />
        )
      }
    >
      {memos && (
        <p className={classes.count}>
          {t(memos.length === 1 ? 'voicememo.oneRecording' : 'voicememo.count', {
            count: memos.length,
          })}
        </p>
      )}

      {!memos && !failed && (
        <Loader className={classes.state} size="sm" aria-label={t('common.loading')} />
      )}
      {failed && (
        <p className={classes.state} role="alert">
          {t('voicememo.loadFailed')}
        </p>
      )}

      {[...groups].map(([key, group]) => (
        <section key={key} className={classes.group} aria-label={t(key)}>
          <p className={classes.groupTitle}>{t(key)}</p>
          {group.map((memo) => {
            const active = playback.id === memo.id;
            const time = playback.timeOf(memo);
            const checked = selected?.has(memo.id);
            return (
              <div
                data-fade-up
                key={memo.id}
                className={classes.card}
                data-checked={checked || undefined}
              >
                <UnstyledButton
                  className={classes.cardMain}
                  onPointerDown={() => holdStart(memo)}
                  onPointerUp={holdEnd}
                  onPointerLeave={holdEnd}
                  onContextMenu={(event) => event.preventDefault()}
                  onClick={() => {
                    if (press.current.fired) return;
                    if (selected) toggle(memo);
                    else onOpen(memo);
                  }}
                  aria-pressed={selected ? !!checked : undefined}
                >
                  {selected && (
                    <Icon
                      className={classes.check}
                      icon={checked ? 'solar:check-circle-bold' : 'solar:record-linear'}
                      aria-hidden="true"
                    />
                  )}
                  <span className={classes.cardText}>
                    <span className={classes.cardMeta}>{metaOf(memo)}</span>
                    <span className={classes.cardName}>{memo.name}</span>
                  </span>
                </UnstyledButton>
                {!selected && (
                  <UnstyledButton
                    className={classes.pill}
                    data-active={active || undefined}
                    aria-label={t(
                      active && playback.playing ? 'voicememo.pause' : 'voicememo.play',
                      {
                        name: memo.name,
                      }
                    )}
                    onClick={() => playback.toggle(memo)}
                  >
                    <i style={{ width: `${(time / Math.max(1, memo.duration)) * 100}%` }} />
                    <span className={classes.pillDot}>
                      <Icon
                        icon={active && playback.playing ? 'solar:pause-bold' : 'solar:play-bold'}
                        aria-hidden="true"
                      />
                    </span>
                    <span className={classes.pillTime}>
                      {formatDuration(active ? memo.duration - time : memo.duration)}
                    </span>
                  </UnstyledButton>
                )}
              </div>
            );
          })}
        </section>
      ))}

      {memos && shown.length === 0 && (
        <div className={classes.empty}>
          <span className={classes.emptyIcon}>
            <Icon
              icon={query ? 'mingcute:search-line' : 'solar:microphone-3-bold'}
              aria-hidden="true"
            />
          </span>
          <p className={classes.emptyTitle}>
            {t(query ? 'voicememo.noResults' : 'voicememo.empty')}
          </p>
          <p className={classes.emptySub}>
            {t(query ? 'voicememo.noResultsHint' : 'voicememo.emptySub')}
          </p>
        </div>
      )}
    </PhoneAppPage>
  );
}

function Player({
  memo,
  playback,
  actions,
  onBack,
  t,
}: {
  memo: Memo;
  playback: Playback;
  actions: Actions;
  onBack: () => void;
  t: Translate;
}) {
  const [tray, setTray] = useState(false);
  const wave = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; time: number; wasPlaying: boolean } | null>(null);
  const time = playback.timeOf(memo);
  const playing = playback.id === memo.id && playback.playing;
  const bars = useMemo(
    () =>
      waveformFor(
        `${memo.id}:${memo.url}`,
        Math.min(2400, Math.max(40, memo.duration * BARS_PER_SECOND))
      ),
    [memo.id, memo.url, memo.duration]
  );
  const progress = Math.min(1, time / Math.max(1, memo.duration));

  useEffect(() => playback.load(memo), [memo.id]);

  // Dragging the waveform scrubs: the wave moves under the fixed playhead.
  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, time, wasPlaying: playing };
    if (playing) playback.toggle(memo);
  };
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const track = wave.current;
    if (!drag.current || !track) return;
    const perSecond = track.scrollWidth / Math.max(1, memo.duration);
    playback.seek(memo, drag.current.time - (event.clientX - drag.current.x) / perSecond);
  };
  const onUp = () => {
    if (drag.current?.wasPlaying) playback.toggle(memo);
    drag.current = null;
  };

  const trackWidth = `calc(${bars.length * 5} * var(--u))`;
  const svg = (className: string) => (
    <svg
      className={className}
      style={{ width: trackWidth }}
      viewBox={`0 0 ${bars.length * 4} 100`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {bars.map((level, index) => (
        <rect
          key={index}
          x={index * 4 + 1.2}
          y={50 - level * 45}
          width={1.6}
          height={level * 90}
          rx={0.8}
        />
      ))}
    </svg>
  );

  return (
    <PhoneAppPage
      className={classes.sheet}
      background="var(--vm-bg)"
      scrollable={false}
      header={
        <header className={classes.bar}>
          <BackButton label={t('apps.voicememo')} onClick={onBack} />
          <Group gap="calc(8 * var(--u))" wrap="nowrap">
            <PillButton
              icon="solar:tuning-2-linear"
              aria-label={t('voicememo.options')}
              aria-expanded={tray}
              accent={tray}
              onClick={() => setTray((open) => !open)}
            />
            <PillButton
              icon="solar:share-linear"
              aria-label={t('common.share')}
              onClick={() => actions.share(memo)}
            />
          </Group>
        </header>
      }
    >
      <div className={classes.player}>
        <p className={classes.playerName}>{memo.name}</p>
        <p className={classes.playerMeta}>{metaOf(memo)}</p>
        <Timer seconds={time} className={classes.timer} />
        <p className={classes.timerSub}>{formatDuration(memo.duration)}</p>

        <div
          className={classes.wave}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          role="slider"
          tabIndex={0}
          aria-label={t('voicememo.position')}
          aria-valuemin={0}
          aria-valuemax={memo.duration}
          aria-valuenow={Math.round(time)}
          aria-valuetext={formatDuration(time)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft') playback.seek(memo, time - 5);
            if (event.key === 'ArrowRight') playback.seek(memo, time + 5);
          }}
        >
          <div
            ref={wave}
            className={classes.waveTrack}
            style={{
              width: trackWidth,
              transform: `translateX(calc(${-progress * bars.length * 5} * var(--u)))`,
            }}
          >
            {svg(classes.waveAhead)}
            <div className={classes.wavePlayed} style={{ width: `${progress * 100}%` }}>
              {svg(classes.waveDone)}
            </div>
          </div>
          <span className={classes.head} />
        </div>

        {tray && (
          <div className={classes.tray}>
            <UnstyledButton
              className={classes.tool}
              data-on={playback.loop || undefined}
              aria-pressed={playback.loop}
              onClick={playback.toggleLoop}
            >
              <Icon icon="solar:repeat-linear" aria-hidden="true" />
              {t('voicememo.repeat')}
            </UnstyledButton>
            <UnstyledButton
              className={classes.tool}
              data-on={playback.rate !== 1 || undefined}
              onClick={playback.nextRate}
            >
              <b>{playback.rate}×</b>
              {t('voicememo.speed')}
            </UnstyledButton>
            <UnstyledButton className={classes.tool} onClick={() => void actions.rename(memo)}>
              <Icon icon="solar:pen-linear" aria-hidden="true" />
              {t('voicememo.rename')}
            </UnstyledButton>
            <UnstyledButton
              className={classes.tool}
              data-tone="red"
              onClick={() => void actions.remove([memo]).then((ok) => ok && onBack())}
            >
              <Icon icon="solar:trash-bin-trash-linear" aria-hidden="true" />
              {t('common.delete')}
            </UnstyledButton>
          </div>
        )}

        <div className={classes.controls}>
          <ActionIcon
            className={classes.ctl}
            aria-label={t('voicememo.back5')}
            onClick={() => playback.seek(memo, time - 5)}
          >
            <Icon icon="solar:rewind-5-seconds-back-linear" aria-hidden="true" />
          </ActionIcon>
          <ActionIcon
            className={classes.main}
            aria-label={t(playing ? 'voicememo.pause' : 'voicememo.play', { name: memo.name })}
            onClick={() => playback.toggle(memo)}
          >
            <Icon icon={playing ? 'solar:pause-bold' : 'solar:play-bold'} aria-hidden="true" />
          </ActionIcon>
          <ActionIcon
            className={classes.ctl}
            aria-label={t('voicememo.forward5')}
            onClick={() => playback.seek(memo, time + 5)}
          >
            <Icon icon="solar:rewind-5-seconds-forward-linear" aria-hidden="true" />
          </ActionIcon>
        </div>
      </div>
    </PhoneAppPage>
  );
}

function Recorder({ name, onDone }: { name: string; onDone: (memo?: Memo) => void }) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const recorder = useVoiceRecorder({ bars: LIVE_BARS, floor: 0.04, bitsPerSecond: 32000 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  // Kept after a failed upload, so Save can try again.
  const taken = useRef<{ blob: Blob; duration: number } | null>(null);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    const result = taken.current ?? (await recorder.stop());
    taken.current = result;
    if (!result) return onDone();
    const saved = await saveMemo(result.blob, name, result.duration);
    setSaving(false);
    if ('error' in saved) setError(t(saved.error));
    else onDone(saved);
  };

  const confirmDiscard = async () => {
    setAsking(true);
    const discard = await openConfirmModal({
      title: t('voicememo.discardTitle'),
      description: t('voicememo.discardHint'),
      confirmLabel: t('voicememo.discard'),
      danger: true,
    });
    setAsking(false);
    return discard;
  };

  const leave = async () => {
    if (saving) return;
    if (!recorder.ready || recorder.elapsed < 1) return onDone();
    if (taken.current) {
      const discard = await confirmDiscard();
      if (discard) onDone();
      return;
    }
    const wasPaused = recorder.paused;
    recorder.pause();
    const discard = await confirmDiscard();
    if (discard) onDone();
    else if (!wasPaused) recorder.resume();
  };
  useEscapeClose(!asking, () => void leave());

  return (
    <PhoneAppPage
      className={classes.sheet}
      background="var(--vm-bg)"
      scrollable={false}
      header={
        <header className={classes.bar}>
          <BackButton label={t('apps.voicememo')} disabled={saving} onClick={() => void leave()} />
        </header>
      }
    >
      <div className={classes.recorder}>
        <p className={classes.playerName}>{name}</p>
        <p className={classes.recState} data-on={(recorder.ready && !recorder.paused) || undefined}>
          {recorder.failed
            ? t('message.micUnavailable')
            : !recorder.ready
              ? t('message.startingMic')
              : t(recorder.paused ? 'voicememo.paused' : 'message.recording')}
        </p>
        <Timer seconds={recorder.elapsed} className={classes.timer} />

        <div className={classes.live} aria-hidden="true">
          {recorder.levels.map((level, index) => (
            <span key={index} style={{ height: `${Math.round(level * 100)}%` }} />
          ))}
          <span className={classes.head} />
        </div>

        {error && (
          <p className={classes.error} role="alert">
            {error}
          </p>
        )}

        <div className={classes.controls}>
          <ActionIcon
            className={classes.ctl}
            disabled={saving}
            aria-label={t('voicememo.discard')}
            onClick={() => void leave()}
          >
            <Icon icon="solar:trash-bin-trash-linear" aria-hidden="true" />
          </ActionIcon>
          <ActionIcon
            className={classes.main}
            disabled={!recorder.ready || saving || !!taken.current}
            aria-label={t(recorder.paused ? 'voicememo.resume' : 'voicememo.pauseRecording')}
            onClick={recorder.paused ? recorder.resume : recorder.pause}
          >
            <Icon
              icon={recorder.paused ? 'solar:microphone-bold' : 'solar:pause-bold'}
              aria-hidden="true"
            />
          </ActionIcon>
          <ActionIcon
            className={classes.ctl}
            disabled={!recorder.ready || saving}
            aria-label={t('voicememo.stop')}
            onClick={() => void save()}
          >
            {saving ? (
              <Loader size="xs" color="currentColor" />
            ) : (
              <Icon icon="solar:stop-bold" aria-hidden="true" />
            )}
          </ActionIcon>
        </div>
      </div>
    </PhoneAppPage>
  );
}
