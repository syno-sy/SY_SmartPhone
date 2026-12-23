import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { useLocales } from '../../../providers/LocaleProvider';
import { getPhoneVolume } from '../../../stores/phoneUiConfig';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneNumber } from '../../PhoneNumber';
import MessageAvatar from '../Message/MessageAvatar';
import type { PhoneActions } from './Phone';
import type { PhoneContact, Voicemail } from './phone.types';
import { clock, dayLabel, findContact, seconds } from './phoneFormat';
import classes from './Phone.module.css';

export default function PhoneVoicemail({
  voicemails,
  contacts,
  actions,
  onUpdate,
}: {
  voicemails: Voicemail[];
  contacts: PhoneContact[];
  actions: PhoneActions;
  onUpdate: (id: number, action: 'read' | 'delete') => void;
}) {
  const { t } = useLocales();
  const [open, setOpen] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);

  const stop = () => {
    audio.current?.pause();
    audio.current = null;
    setPlaying(false);
    setPosition(0);
  };

  useEffect(() => stop, []);

  const toggle = (voicemail: Voicemail) => {
    if (open !== voicemail.id) {
      stop();
      setOpen(voicemail.id);
      return;
    }
    setOpen(null);
    stop();
  };

  const play = (voicemail: Voicemail) => {
    if (audio.current) {
      if (audio.current.paused) void audio.current.play();
      else audio.current.pause();
      return;
    }
    const player = new Audio(voicemail.url);
    player.ontimeupdate = () => setPosition(player.currentTime);
    player.onplay = () => setPlaying(true);
    player.onpause = () => setPlaying(false);
    player.onended = () => {
      setPlaying(false);
      setPosition(0);
      audio.current = null;
    };
    audio.current = player;
    player.volume = getPhoneVolume();
    void player.play().catch(() => setPlaying(false));
    if (!voicemail.read) onUpdate(voicemail.id, 'read');
  };

  const unread = voicemails.filter((v) => !v.read).length;

  return (
    <>
      <div className={classes.head}>
        <div>
          <h1 className={classes.title}>{t('phone.voicemail')}</h1>
          <p className={classes.count}>{t('phone.voicemailCount', { count: unread })}</p>
        </div>
      </div>

      <PhoneScrollArea className={classes.scroll} classNames={{ viewport: classes.scrollViewport }}>
        {voicemails.length > 0 && (
          <div data-fade-up className={classes.card}>
            {voicemails.map((voicemail, index) => {
              const known = voicemail.phone ? findContact(contacts, voicemail.phone) : undefined;
              const name = voicemail.hidden
                ? t('phone.unknownCaller')
                : (known?.name ?? voicemail.phone ?? t('common.unknown'));
              const isOpen = open === voicemail.id;
              const length = voicemail.duration;
              const phone = voicemail.phone;
              return (
                <div
                  key={voicemail.id}
                  className={classes.line}
                  data-open={isOpen || undefined}
                  data-new={!voicemail.read || undefined}
                  style={{ '--i': Math.min(index, 14) } as React.CSSProperties}
                >
                  <button
                    type="button"
                    className={classes.lineMain}
                    onClick={() => toggle(voicemail)}
                  >
                    <MessageAvatar
                      name={name}
                      src={voicemail.hidden ? undefined : known?.avatar}
                      size={42}
                    />
                    <span className={classes.text}>
                      <span className={classes.name}>
                        <PhoneNumber value={name} />
                      </span>
                      <span className={classes.kind}>
                        {dayLabel(voicemail.date, t)} · {seconds(length)}
                      </span>
                    </span>
                    <span className={classes.time}>{clock(voicemail.date)}</span>
                  </button>
                  <div className={classes.actions}>
                    <div className={`${classes.actionsInner} ${classes.vmActions}`}>
                      <div className={classes.vmPlayer}>
                        <button
                          type="button"
                          className={classes.vmPlay}
                          aria-label={t(playing && isOpen ? 'phone.pause' : 'phone.play')}
                          onClick={() => play(voicemail)}
                        >
                          <Icon icon={playing && isOpen ? 'solar:pause-bold' : 'solar:play-bold'} />
                        </button>
                        <span className={classes.vmTrack}>
                          <i
                            style={{
                              width: `${isOpen && length ? Math.min(100, (position / length) * 100) : 0}%`,
                            }}
                          />
                        </span>
                        <span className={classes.vmClock}>
                          {seconds(isOpen ? position : 0)} / {seconds(length)}
                        </span>
                      </div>
                      <div className={classes.vmButtons}>
                        {phone && (
                          <>
                            <button
                              type="button"
                              className={classes.action}
                              onClick={() => actions.call(phone, known?.name)}
                            >
                              <Icon icon="solar:phone-bold" />
                              {t('phone.call')}
                            </button>
                            <button
                              type="button"
                              className={classes.action}
                              onClick={() => actions.message(phone)}
                            >
                              <Icon icon="solar:chat-round-bold" />
                              {t('phone.message')}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className={classes.action}
                          data-danger
                          onClick={() => {
                            stop();
                            onUpdate(voicemail.id, 'delete');
                          }}
                        >
                          <Icon icon="solar:trash-bin-trash-bold" />
                          {t('common.delete')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </PhoneScrollArea>

      {voicemails.length === 0 && <p className={classes.empty}>{t('phone.noVoicemail')}</p>}
    </>
  );
}
