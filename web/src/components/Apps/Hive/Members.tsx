import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Stack, Text } from '@mantine/core';
import { useAppPoll } from '../../../hooks/useAppPoll';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import MessageAvatar from '../Message/MessageAvatar';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
  SettingsTick,
} from '../Settings/SettingsList';
import { hive, type Member, type ServerInfo } from './api';
import css from './Hive.module.css';

/** Who is in the server, by role; managers give roles and moderators remove people. */
export function Members({ server, back }: { server: ServerInfo; back: () => void }) {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { openConfirmModal } = usePhoneModal();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState('');
  useAppPoll(
    () => hive<{ members: Member[] }>('members', { server: server.id }),
    String(server.id),
    0,
    (r) => r.members && setMembers(r.members)
  );
  const { owner, manage, moderate } = server.rights;
  // Not the owner, and only the owner acts on someone holding Manage (the server checks too).
  const canTouch = (m: Member) => !m.owner && (owner || !m.manage);

  async function call(action: string, m: Member, data: Record<string, unknown> = {}) {
    closeDrawer();
    const r = await hive<{ members: Member[] }>(action, {
      server: server.id,
      account: m.id,
      ...data,
    });
    if (!r.ok) return setError(t(r.error ?? 'hive.errors.failed'));
    setError('');
    if (r.members) setMembers(r.members);
    return true;
  }
  async function kick(m: Member) {
    closeDrawer();
    const ok = await openConfirmModal({
      title: t('hive.members.kickTitle', { name: m.name }),
      description: t('hive.members.kickNote'),
      confirmLabel: t('hive.members.kick'),
      danger: true,
    });
    if (ok && (await call('kick', m)))
      notifyAction('hive', t('apps.hive'), t('hive.members.kicked', { name: m.name }));
  }
  function open(m: Member) {
    openDrawer({
      title: m.name,
      description: `@${m.username}`,
      children: (
        <Stack gap={u(16)} pb={u(10)}>
          {manage && (
            <SettingsSection label={t('hive.roles.title')}>
              <SettingsGroup>
                {[
                  { id: 0, name: t('hive.roles.none'), color: '#99aab5', manage: false },
                  ...server.roles,
                ]
                  .filter((r) => owner || !r.manage)
                  .map((r) => (
                    <SettingsItem
                      key={r.id}
                      icon={<span className={css.dot} style={{ background: r.color }} />}
                      label={r.name}
                      right={<SettingsTick on={(m.role ?? 0) === r.id} />}
                      onClick={() =>
                        void call('assign', m, { role: r.id || undefined }).then(
                          (ok) =>
                            ok && notifyAction('hive', t('apps.hive'), t('hive.members.roleSet'))
                        )
                      }
                    />
                  ))}
              </SettingsGroup>
            </SettingsSection>
          )}
          {moderate && !m.mine && (
            <SettingsGroup>
              <SettingsItem
                icon={<SettingsGlyph icon="solar:user-minus-bold" from="#ff5a5f" to="#c2272d" />}
                label={
                  <Text c="red" inherit>
                    {t('hive.members.kick')}
                  </Text>
                }
                onClick={() => void kick(m)}
              />
            </SettingsGroup>
          )}
        </Stack>
      ),
    });
  }

  return (
    <div className={css.root} style={{ height: '100%' }}>
      <SettingsPage title={t('hive.members.title')} onBack={back}>
        <SettingsSection label={t('hive.members.count', { count: members.length })}>
          <SettingsGroup>
            {members.map((m) => (
              <SettingsItem
                key={m.id}
                icon={<MessageAvatar size={34} name={m.name} src={m.avatar ?? undefined} />}
                label={
                  <span style={{ color: m.role_color ?? undefined }}>
                    {m.name}
                    {m.owner && (
                      <>
                        {' '}
                        <Icon
                          icon="solar:crown-bold"
                          className={css.crown}
                          aria-label={t('hive.owner')}
                        />
                      </>
                    )}
                  </span>
                }
                hint={[`@${m.username}`, m.role_name, m.mine ? t('hive.members.you') : undefined]
                  .filter(Boolean)
                  .join(' · ')}
                onClick={
                  (manage || (moderate && !m.mine)) && canTouch(m) ? () => open(m) : undefined
                }
              />
            ))}
          </SettingsGroup>
        </SettingsSection>
        {error && (
          <Text c="red" ta="center" role="alert" mt={u(12)}>
            {error}
          </Text>
        )}
      </SettingsPage>
    </div>
  );
}
