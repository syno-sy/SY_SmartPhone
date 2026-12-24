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
import { huddle, type Member, type ServerInfo } from './api';
import css from './Huddle.module.css';

/** Who is in the server, by role; managers give roles and moderators remove people. */
export function Members({ server, back }: { server: ServerInfo; back: () => void }) {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { openConfirmModal } = usePhoneModal();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState('');
  useAppPoll(
    () => huddle<{ members: Member[] }>('members', { server: server.id }),
    String(server.id),
    0,
    (r) => r.members && setMembers(r.members)
  );
  const { owner, manage, moderate } = server.rights;
  // Not the owner, and only the owner acts on someone holding Manage (the server checks too).
  const canTouch = (m: Member) => !m.owner && (owner || !m.manage);

  async function call(action: string, m: Member, data: Record<string, unknown> = {}) {
    closeDrawer();
    const r = await huddle<{ members: Member[] }>(action, {
      server: server.id,
      account: m.id,
      ...data,
    });
    if (!r.ok) return setError(t(r.error ?? 'huddle.errors.failed'));
    setError('');
    if (r.members) setMembers(r.members);
    return true;
  }
  async function kick(m: Member) {
    closeDrawer();
    const ok = await openConfirmModal({
      title: t('huddle.members.kickTitle', { name: m.name }),
      description: t('huddle.members.kickNote'),
      confirmLabel: t('huddle.members.kick'),
      danger: true,
    });
    if (ok && (await call('kick', m)))
      notifyAction('huddle', t('apps.huddle'), t('huddle.members.kicked', { name: m.name }));
  }
  function open(m: Member) {
    openDrawer({
      title: m.name,
      description: `@${m.username}`,
      children: (
        <Stack gap={u(16)} pb={u(10)}>
          {manage && (
            <SettingsSection label={t('huddle.roles.title')}>
              <SettingsGroup>
                {[
                  { id: 0, name: t('huddle.roles.none'), color: '#99aab5', manage: false },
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
                            ok &&
                            notifyAction('huddle', t('apps.huddle'), t('huddle.members.roleSet'))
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
                    {t('huddle.members.kick')}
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
      <SettingsPage title={t('huddle.members.title')} onBack={back}>
        <SettingsSection label={t('huddle.members.count', { count: members.length })}>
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
                          aria-label={t('huddle.owner')}
                        />
                      </>
                    )}
                  </span>
                }
                hint={[`@${m.username}`, m.role_name, m.mine ? t('huddle.members.you') : undefined]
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
