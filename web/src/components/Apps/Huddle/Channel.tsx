import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Stack, Text, UnstyledButton } from '@mantine/core';
import { useAppPoll } from '../../../hooks/useAppPoll';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { isEnvBrowser } from '../../../utils/misc';
import { notifyAction } from '../../../utils/notify';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { Composer } from '../Framez/Conversation';
import MessageAvatar from '../Message/MessageAvatar';
import { clock, dayLabel } from '../Phone/phoneFormat';
import { SettingsGlyph, SettingsGroup, SettingsItem } from '../Settings/SettingsList';
import {
  EMOJIS,
  huddle,
  type Channel as ChannelRow,
  type Me,
  type Message,
  type ServerInfo,
} from './api';
import css from './Huddle.module.css';

/** A sender's next message within five minutes joins their last one, as in the reference. */
const GROUP_SECONDS = 300;
const today = () => new Date().toDateString();

/** Message text with each @mention marked. */
function MessageText({ body }: { body: string }) {
  return (
    <div className={css.text}>
      {body.split(/(@[a-z0-9_.]+)/i).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}
    </div>
  );
}

function Row({
  m,
  grouped,
  me,
  onOpen,
  onReact,
}: {
  m: Message;
  grouped: boolean;
  me: Me;
  onOpen: () => void;
  onReact: (emoji: string) => void;
}) {
  const { t } = useLocales();
  const when =
    new Date(m.created * 1000).toDateString() === today()
      ? clock(m.created)
      : `${dayLabel(m.created, t)} ${clock(m.created)}`;
  const mention = !m.mine && m.kind === 'text' && m.body.toLowerCase().includes(`@${me.username}`);
  return (
    <>
      {m.reply_to && (
        <div className={css.replyLine}>
          <b>{m.reply_name ?? t('huddle.message.deleted')}</b>
          <span>{m.reply_body || (m.reply_name ? t('huddle.message.photo') : '')}</span>
        </div>
      )}
      <UnstyledButton
        className={css.msg}
        data-grouped={grouped || undefined}
        data-mention={mention || undefined}
        onClick={onOpen}
        onContextMenu={(e) => {
          e.preventDefault();
          onOpen();
        }}
      >
        {grouped ? (
          <span className={css.gutter} />
        ) : (
          <MessageAvatar size={38} name={m.name} src={m.avatar ?? undefined} />
        )}
        <div className={css.body}>
          {!grouped && (
            <div className={css.meta}>
              <span className={css.author} style={{ color: m.role_color ?? undefined }}>
                {m.name}
              </span>
              <span className={css.time}>{when}</span>
              {m.pinned && (
                <Icon
                  icon="solar:pin-bold"
                  className={css.pin}
                  aria-label={t('huddle.message.pinned')}
                />
              )}
            </div>
          )}
          {m.kind === 'video' ? (
            <video className={css.media} src={m.body} controls playsInline preload="metadata" />
          ) : m.kind === 'image' ? (
            <img className={css.media} src={m.body} alt="" />
          ) : (
            <MessageText body={m.body} />
          )}
          {m.reactions.length > 0 && (
            <div className={css.reactions}>
              {m.reactions.map((r) => (
                <span
                  key={r.emoji}
                  role="button"
                  tabIndex={0}
                  className={css.reaction}
                  data-mine={r.mine || undefined}
                  aria-label={t('huddle.message.react', { emoji: r.emoji })}
                  onClick={(e) => {
                    e.stopPropagation();
                    onReact(r.emoji);
                  }}
                >
                  {r.emoji} {r.count}
                </span>
              ))}
            </div>
          )}
        </div>
      </UnstyledButton>
    </>
  );
}

/** One channel: its messages, newest at the bottom, and the composer. */
export function Channel({
  me,
  server,
  channel,
  back,
  openMembers,
}: {
  me: Me;
  server: ServerInfo;
  channel: ChannelRow;
  back: () => void;
  openMembers: () => void;
}) {
  const { t } = useLocales();
  const { copy } = usePhoneClipboard();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { openConfirmModal } = usePhoneModal();
  const [latest, setLatest] = useState<Message[]>([]);
  const [older, setOlder] = useState<Message[]>([]);
  const [more, setMore] = useState(false);
  const [reply, setReply] = useState<Message>();
  const [error, setError] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const reload = useAppPoll(
    () => huddle<{ messages: Message[]; more: boolean }>('messages', { channel: channel.id }),
    String(channel.id),
    3500,
    (r) => {
      if (!r.ok) {
        if (r.error === 'huddle.errors.gone') back();
        return setError(t(r.error ?? 'huddle.errors.failed'));
      }
      setError('');
      if (r.messages) setLatest([...r.messages].reverse());
      if (!older.length) setMore(!!r.more);
    }
  );
  const seen = new Set(latest.map((m) => m.id));
  const rows = [...older.filter((m) => !seen.has(m.id)), ...latest];
  const last = rows.at(-1)?.id;
  useEffect(() => {
    if (stick.current && viewport.current)
      viewport.current.scrollTop = viewport.current.scrollHeight;
    stick.current = true;
  }, [last]);

  async function loadOlder() {
    const r = await huddle<{ messages: Message[]; more: boolean }>('messages', {
      channel: channel.id,
      before: rows[0]?.id,
    });
    if (!r.messages) return;
    stick.current = false;
    setOlder([...r.messages].reverse().concat(older));
    setMore(!!r.more);
  }
  async function act(action: string, m: Message, extra: Record<string, unknown> = {}) {
    const r = await huddle(action, { message: m.id, channel: channel.id, ...extra });
    if (!r.ok) setError(t(r.error ?? 'huddle.errors.failed'));
    else reload();
    return r.ok;
  }
  async function remove(m: Message) {
    closeDrawer();
    const ok = await openConfirmModal({
      title: t('huddle.message.deleteTitle'),
      description: t('huddle.message.deleteNote'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (ok && (await act('deleteMessage', m))) {
      setOlder(older.filter((x) => x.id !== m.id));
      notifyAction('huddle', t('apps.huddle'), t('huddle.message.deleted'));
    }
  }
  function actions(m: Message) {
    const mod = server.rights.moderate;
    openDrawer({
      title: m.name,
      children: (
        <Stack gap={u(14)} pb={u(10)}>
          <div className={css.emojis}>
            {EMOJIS.map((emoji) => (
              <UnstyledButton
                key={emoji}
                className={css.emoji}
                data-mine={m.reactions.some((r) => r.emoji === emoji && r.mine) || undefined}
                aria-label={t('huddle.message.react', { emoji })}
                onClick={() => {
                  closeDrawer();
                  void act('react', m, { emoji });
                }}
              >
                {emoji}
              </UnstyledButton>
            ))}
          </div>
          <SettingsGroup>
            <SettingsItem
              icon={<SettingsGlyph icon="solar:reply-bold" from="#5865f2" />}
              label={t('huddle.message.reply')}
              onClick={() => {
                closeDrawer();
                setReply(m);
              }}
            />
            {m.kind === 'text' && (
              <SettingsItem
                icon={<SettingsGlyph icon="solar:copy-bold" from="#8e8e93" />}
                label={t('huddle.message.copy')}
                onClick={() => {
                  closeDrawer();
                  void copy(m.body);
                }}
              />
            )}
            {mod && (
              <SettingsItem
                icon={<SettingsGlyph icon="solar:pin-bold" from="#f0b232" />}
                label={t(m.pinned ? 'huddle.message.unpin' : 'huddle.message.pin')}
                onClick={() => {
                  closeDrawer();
                  void act('pin', m).then(
                    (ok) =>
                      ok &&
                      notifyAction(
                        'huddle',
                        t('apps.huddle'),
                        t(m.pinned ? 'huddle.message.unpinned' : 'huddle.message.pinnedDone')
                      )
                  );
                }}
              />
            )}
            {(m.mine || mod) && (
              <SettingsItem
                icon={
                  <SettingsGlyph icon="solar:trash-bin-trash-bold" from="#ff5a5f" to="#c2272d" />
                }
                label={
                  <Text c="red" inherit>
                    {t('huddle.message.delete')}
                  </Text>
                }
                onClick={() => void remove(m)}
              />
            )}
          </SettingsGroup>
        </Stack>
      ),
    });
  }
  async function pins() {
    const r = await huddle<{ messages: Message[] }>('messages', {
      channel: channel.id,
      pinned: true,
    });
    const list = r.messages ?? [];
    openDrawer({
      title: t('huddle.pins.title'),
      children: (
        <Stack gap={u(4)} pb={u(10)}>
          {!list.length && (
            <Text ta="center" c="dimmed" py={u(24)}>
              {t('huddle.pins.empty')}
            </Text>
          )}
          {list.map((m) => (
            <Row key={m.id} m={m} grouped={false} me={me} onOpen={() => {}} onReact={() => {}} />
          ))}
        </Stack>
      ),
    });
  }

  return (
    <div className={`${css.root} ${css.screen} ${css.chat}`}>
      <div className={css.head}>
        <BackButton onClick={back} />
        <div className={css.headTitle}>
          <span className={css.headName}>
            <Icon icon="solar:hashtag-linear" aria-hidden />
            <Text inherit truncate>
              {channel.name}
            </Text>
          </span>
          <Text fz={u(12)} className={css.muted} truncate>
            {server.name}
          </Text>
        </div>
        <PillButton
          icon="solar:pin-bold"
          aria-label={t('huddle.pins.title')}
          onClick={() => void pins()}
        />
        <PillButton
          icon="solar:users-group-rounded-bold"
          aria-label={t('huddle.members.title')}
          onClick={openMembers}
        />
      </div>
      <PhoneScrollArea flex={1} mih={0} viewportRef={viewport}>
        <div className={css.messages}>
          {more ? (
            <UnstyledButton className={css.older} onClick={() => void loadOlder()}>
              {t('huddle.older')}
            </UnstyledButton>
          ) : (
            <div className={css.start}>
              <span className={css.startMark}>
                <Icon icon="solar:hashtag-linear" aria-hidden />
              </span>
              <Text fw={800} fz={u(22)}>
                {t('huddle.channelWelcome', { name: channel.name })}
              </Text>
              <Text fz={u(14)} className={css.muted}>
                {t('huddle.channelStart', { name: channel.name })}
              </Text>
            </div>
          )}
          {rows.map((m, i) => {
            const prev = rows[i - 1];
            const grouped =
              !!prev &&
              prev.sender === m.sender &&
              !m.reply_to &&
              m.created - prev.created < GROUP_SECONDS;
            return (
              <Row
                key={m.id}
                m={m}
                grouped={grouped}
                me={me}
                onOpen={() => actions(m)}
                onReact={(emoji) => void act('react', m, { emoji })}
              />
            );
          })}
          {error && (
            <Text c="red" ta="center" role="alert" className={css.error}>
              {error}
            </Text>
          )}
        </div>
      </PhoneScrollArea>
      {reply && (
        <div className={css.replying}>
          <span>{t('huddle.replyingTo', { name: reply.name })}</span>
          <PillButton
            icon="solar:close-circle-bold"
            aria-label={t('huddle.cancelReply')}
            onClick={() => setReply(undefined)}
          />
        </div>
      )}
      <div className={css.composer}>
        <Composer
          submit={async (draft, preview) => {
            // The browser demo has no gallery upload, so it shows the picked photo itself.
            const r = await huddle('send', {
              channel: channel.id,
              replyTo: reply?.id,
              ...draft,
              ...(isEnvBrowser() && { preview }),
            });
            if (r.ok) {
              setReply(undefined);
              reload();
            }
            return r;
          }}
        />
      </div>
    </div>
  );
}
