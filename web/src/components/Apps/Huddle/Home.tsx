import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, Text, UnstyledButton } from '@mantine/core';
import { useAppPoll } from '../../../hooks/useAppPoll';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PillButton } from '../../PillButton/PillButton';
import MessageAvatar from '../Message/MessageAvatar';
import { ACCENT, huddle, type Channel, type Me, type ServerInfo, type ServerRow } from './api';
import { CreateSheet, ServerIcon } from './ui';
import css from './Huddle.module.css';

/** The server rail on the left and the open server's channels beside it. */
export function Home({
  me,
  server,
  setServer,
  openChannel,
  openSettings,
  openProfile,
}: {
  me: Me;
  server?: number;
  setServer: (id: number) => void;
  openChannel: (channel: Channel, server: ServerInfo) => void;
  openSettings: (server: ServerInfo) => void;
  openProfile: () => void;
}) {
  const { t } = useLocales();
  const { copy } = usePhoneClipboard();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const [servers, setServers] = useState<ServerRow[]>();
  const [info, setInfo] = useState<ServerInfo>();
  const reload = useAppPoll(
    () => huddle<{ servers: ServerRow[] }>('servers'),
    'servers',
    6000,
    (r) => {
      if (!r.servers) return;
      setServers(r.servers);
      if (r.servers.length && !r.servers.some((s) => s.id === server)) setServer(r.servers[0].id);
    }
  );
  useAppPoll(
    () =>
      server ? huddle<{ server: ServerInfo }>('server', { server }) : Promise.resolve(undefined),
    String(server),
    6000,
    (r) => setInfo(r?.server)
  );
  const open = info && info.id === server ? info : undefined;

  function add() {
    openDrawer({
      title: t('huddle.create.title'),
      children: (
        <CreateSheet
          done={(id, joined) => {
            closeDrawer();
            notifyAction(
              'huddle',
              t('apps.huddle'),
              t(joined ? 'huddle.join.done' : 'huddle.create.done')
            );
            setServer(id);
            reload();
          }}
        />
      ),
    });
  }
  async function copyCode(code: string) {
    await copy(code);
    notifyAction('huddle', t('apps.huddle'), t('huddle.invite.copied', { code }));
  }

  return (
    <div className={`${css.root} ${css.screen} ${css.home}`}>
      <div className={css.top}>
        <span className={css.title}>{t('apps.huddle')}</span>
        <UnstyledButton aria-label={t('huddle.profile.title')} onClick={openProfile}>
          <MessageAvatar size={34} name={me.name} src={me.avatar ?? undefined} />
        </UnstyledButton>
      </div>
      <div className={css.split}>
        <PhoneScrollArea className={css.rail}>
          <div className={css.railList}>
            {servers?.map((s) => (
              <UnstyledButton
                key={s.id}
                className={css.railItem}
                data-on={s.id === server || undefined}
                data-unread={(s.id !== server && s.unread > 0) || undefined}
                aria-label={s.name}
                onClick={() => setServer(s.id)}
              >
                <ServerIcon server={s} size={46} />
              </UnstyledButton>
            ))}
            {!!servers?.length && <span className={css.railRule} />}
            <UnstyledButton className={css.add} aria-label={t('huddle.create.title')} onClick={add}>
              <Icon icon="solar:add-circle-linear" aria-hidden />
            </UnstyledButton>
          </div>
        </PhoneScrollArea>
        <div className={css.panel}>
          {servers && !servers.length ? (
            <div className={css.empty}>
              <span className={css.emptyIcon}>
                <Icon icon="solar:users-group-rounded-bold" aria-hidden />
              </span>
              <Text fw={800} fz={u(18)}>
                {t('huddle.empty.title')}
              </Text>
              <Text fz={u(14)} className={css.muted}>
                {t('huddle.empty.text')}
              </Text>
              <Button mt={u(8)} radius="xl" color={ACCENT} onClick={add}>
                {t('huddle.create.title')}
              </Button>
            </div>
          ) : (
            open && (
              <>
                <div className={css.banner}>
                  <Text className={css.bannerName} truncate>
                    {open.name}
                  </Text>
                  {open.rights.owner && (
                    <Icon
                      icon="solar:crown-bold"
                      className={css.crown}
                      aria-label={t('huddle.owner')}
                    />
                  )}
                  <PillButton
                    icon="solar:settings-bold"
                    aria-label={t('huddle.settings.title')}
                    onClick={() => openSettings(open)}
                  />
                </div>
                <PhoneScrollArea flex={1} mih={0}>
                  <UnstyledButton
                    className={css.invite}
                    aria-label={t('huddle.invite.copy')}
                    onClick={() => void copyCode(open.code)}
                  >
                    <Icon icon="solar:user-plus-bold" aria-hidden />
                    {t('huddle.invite.title')}
                    <b>{open.code}</b>
                  </UnstyledButton>
                  <div className={css.section}>{t('huddle.channels')}</div>
                  <div className={css.channels}>
                    {open.channels.map((c) => (
                      <UnstyledButton
                        key={c.id}
                        className={css.channel}
                        data-unread={c.unread > 0 || undefined}
                        onClick={() => openChannel(c, open)}
                      >
                        <Icon icon="solar:hashtag-linear" aria-hidden />
                        <span>{c.name}</span>
                        {c.unread > 0 && (
                          <span className={css.count}>{c.unread > 99 ? '99+' : c.unread}</span>
                        )}
                      </UnstyledButton>
                    ))}
                  </div>
                </PhoneScrollArea>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}
