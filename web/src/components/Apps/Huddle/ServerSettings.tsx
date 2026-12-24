import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, Stack, Text, TextInput } from '@mantine/core';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { isEnvBrowser } from '../../../utils/misc';
import { notifyAction } from '../../../utils/notify';
import { PillButton } from '../../PillButton/PillButton';
import { PillSwitch } from '../../Switch/PillSwitch';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
} from '../Settings/SettingsList';
import { ACCENT, huddle, ROLE_COLORS, SERVER_COLORS, type Role, type ServerInfo } from './api';
import { ColorPicker, IconPicker, ServerIcon } from './ui';
import css from './Huddle.module.css';

/** Adds or edits a role: its name, colour and permissions. Only the owner grants Manage. */
function RoleSheet({
  server,
  role,
  done,
}: {
  server: ServerInfo;
  role?: Role;
  done: (info?: ServerInfo) => void;
}) {
  const { t } = useLocales();
  const [name, setName] = useState(role?.name ?? '');
  const [color, setColor] = useState(role?.color ?? ROLE_COLORS[1]);
  const [manage, setManage] = useState(role?.manage ?? false);
  const [moderate, setModerate] = useState(role?.moderate ?? false);
  const [error, setError] = useState('');
  async function run(action: 'saveRole' | 'deleteRole') {
    const r = await huddle<{ server: ServerInfo }>(action, {
      server: server.id,
      role: role?.id,
      name: name.trim(),
      color,
      manage,
      moderate,
    });
    if (!r.ok) return setError(t(r.error ?? 'huddle.errors.failed'));
    done(r.server);
  }
  return (
    <Stack gap={u(14)} pb={u(10)}>
      <TextInput
        label={t('huddle.roles.name')}
        maxLength={20}
        value={name}
        onChange={(e) => setName(e.currentTarget.value)}
      />
      <ColorPicker colors={ROLE_COLORS} value={color} onChange={setColor} />
      <SettingsGroup>
        <SettingsItem
          label={t('huddle.roles.manage')}
          hint={t('huddle.roles.manageHint')}
          right={
            <PillSwitch
              checked={manage}
              disabled={!server.rights.owner}
              aria-label={t('huddle.roles.manage')}
              onChange={(e) => setManage(e.currentTarget.checked)}
            />
          }
        />
        <SettingsItem
          label={t('huddle.roles.moderate')}
          hint={t('huddle.roles.moderateHint')}
          right={
            <PillSwitch
              checked={moderate || manage}
              disabled={manage}
              aria-label={t('huddle.roles.moderate')}
              onChange={(e) => setModerate(e.currentTarget.checked)}
            />
          }
        />
      </SettingsGroup>
      {error && (
        <Text c="red" ta="center" role="alert">
          {error}
        </Text>
      )}
      <Button
        size="lg"
        radius="xl"
        color={ACCENT}
        disabled={!name.trim()}
        onClick={() => void run('saveRole')}
      >
        {t(role ? 'huddle.roles.save' : 'huddle.roles.add')}
      </Button>
      {role && (
        <Button
          size="lg"
          radius="xl"
          color="red"
          variant="light"
          onClick={() => void run('deleteRole')}
        >
          {t('huddle.roles.delete')}
        </Button>
      )}
    </Stack>
  );
}

/** A server's look, invite code, channels and roles; members can leave, the owner deletes. */
export function ServerSettings({
  server: initial,
  back,
  gone,
  openMembers,
}: {
  server: ServerInfo;
  back: (info: ServerInfo) => void;
  /** The player is no longer in the server (left or deleted it). */
  gone: () => void;
  openMembers: () => void;
}) {
  const { t } = useLocales();
  const { copy } = usePhoneClipboard();
  const { openConfirmModal, openTextModal } = usePhoneModal();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const [server, setServer] = useState(initial);
  const [name, setName] = useState(server.name);
  const [badge, setBadge] = useState(server.badge ?? '');
  const [color, setColor] = useState(server.color);
  const [photo, setPhoto] = useState<{ id: string; src: string }>();
  const [removeIcon, setRemoveIcon] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const can = server.rights.manage;
  const icon = removeIcon ? null : (photo?.src ?? server.icon);
  const changed =
    can &&
    !!name.trim() &&
    (name.trim() !== server.name ||
      badge.trim() !== (server.badge ?? '') ||
      color !== server.color ||
      !!photo ||
      removeIcon);

  async function call(action: string, data: Record<string, unknown> = {}) {
    const r = await huddle<{ server: ServerInfo }>(action, { server: server.id, ...data });
    if (!r.ok) setError(t(r.error ?? 'huddle.errors.failed'));
    else {
      setError('');
      if (r.server) setServer(r.server);
    }
    return r;
  }
  async function save() {
    setBusy(true);
    const r = await call('saveServer', {
      name: name.trim(),
      badge: badge.trim(),
      color,
      photoId: photo?.id,
      removeIcon,
      ...(isEnvBrowser() && photo && { preview: photo.src }),
    });
    setBusy(false);
    if (!r.ok) return;
    setPhoto(undefined);
    setRemoveIcon(false);
    notifyAction('huddle', t('apps.huddle'), t('huddle.settings.saved'));
  }
  async function channelName(current?: string) {
    return openTextModal({
      title: t(current ? 'huddle.channel.rename' : 'huddle.channel.add'),
      placeholder: t('huddle.channel.placeholder'),
      initialValue: current,
      confirmLabel: t(current ? 'huddle.channel.rename' : 'huddle.channel.add'),
    });
  }
  async function addChannel() {
    const value = await channelName();
    if (value?.trim() && (await call('addChannel', { name: value.trim() })).ok)
      notifyAction('huddle', t('apps.huddle'), t('huddle.channel.added'));
  }
  async function editChannel(id: number, current: string) {
    const value = await channelName(current);
    if (value?.trim()) await call('renameChannel', { channel: id, name: value.trim() });
  }
  async function deleteChannel(id: number, channel: string) {
    const ok = await openConfirmModal({
      title: t('huddle.channel.deleteTitle', { name: channel }),
      description: t('huddle.channel.deleteNote'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (ok && (await call('deleteChannel', { channel: id })).ok)
      notifyAction('huddle', t('apps.huddle'), t('huddle.channel.deleted', { name: channel }));
  }
  function editRole(role?: Role) {
    openDrawer({
      title: t(role ? 'huddle.roles.edit' : 'huddle.roles.add'),
      children: (
        <RoleSheet
          server={server}
          role={role}
          done={(info) => {
            closeDrawer();
            if (info) setServer(info);
            notifyAction('huddle', t('apps.huddle'), t('huddle.roles.saved'));
          }}
        />
      ),
    });
  }
  async function copyCode() {
    await copy(server.code);
    notifyAction('huddle', t('apps.huddle'), t('huddle.invite.copied', { code: server.code }));
  }
  async function leave() {
    const owner = server.rights.owner;
    const ok = await openConfirmModal({
      title: t(owner ? 'huddle.settings.deleteTitle' : 'huddle.settings.leaveTitle', {
        name: server.name,
      }),
      description: t(owner ? 'huddle.settings.deleteNote' : 'huddle.settings.leaveNote'),
      confirmLabel: t(owner ? 'common.delete' : 'huddle.settings.leave'),
      danger: true,
    });
    if (!ok || !(await call(owner ? 'deleteServer' : 'leave')).ok) return;
    notifyAction(
      'huddle',
      t('apps.huddle'),
      t(owner ? 'huddle.settings.deleted' : 'huddle.settings.left', { name: server.name })
    );
    gone();
  }

  const look = { name: name || server.name, badge, color, icon };
  return (
    <div className={css.root} style={{ height: '100%' }}>
      <SettingsPage title={t('huddle.settings.title')} onBack={() => back(server)}>
        <div className={css.hero}>
          {can ? (
            <IconPicker
              look={look}
              onPick={(p) => {
                setPhoto(p);
                setRemoveIcon(false);
              }}
            />
          ) : (
            <ServerIcon server={look} size={84} />
          )}
          <Text fw={800} fz={u(22)} mt={u(8)}>
            {name.trim() || server.name}
          </Text>
          {can && icon && (
            <Button
              variant="subtle"
              color="red"
              size="compact-sm"
              onClick={() => setRemoveIcon(true)}
            >
              {t('huddle.create.iconRemove')}
            </Button>
          )}
        </div>
        <Stack gap={u(22)}>
          {can && (
            <SettingsSection label={t('huddle.settings.overview')}>
              <Stack gap={u(12)}>
                <TextInput
                  label={t('huddle.create.name')}
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.currentTarget.value)}
                />
                <TextInput
                  label={t('huddle.create.badge')}
                  description={t('huddle.create.badgeHint')}
                  maxLength={2}
                  value={badge}
                  onChange={(e) => setBadge(e.currentTarget.value)}
                />
                <ColorPicker colors={SERVER_COLORS} value={color} onChange={setColor} />
                <Button
                  radius="xl"
                  color={ACCENT}
                  disabled={!changed}
                  loading={busy}
                  onClick={() => void save()}
                >
                  {t('huddle.settings.save')}
                </Button>
              </Stack>
            </SettingsSection>
          )}
          <SettingsSection label={t('huddle.invite.title')}>
            <SettingsGroup>
              <SettingsItem
                icon={<SettingsGlyph icon="solar:key-bold" from="#5865f2" to="#3c45a5" />}
                label={<span className={css.code}>{server.code}</span>}
                hint={t('huddle.invite.hint')}
                right={
                  <>
                    {can && (
                      <PillButton
                        icon="solar:refresh-bold"
                        aria-label={t('huddle.invite.reset')}
                        onClick={() => void call('newCode')}
                      />
                    )}
                    <PillButton
                      icon="solar:copy-bold"
                      aria-label={t('huddle.invite.copy')}
                      onClick={() => void copyCode()}
                    />
                  </>
                }
              />
              <SettingsItem
                icon={<SettingsGlyph icon="solar:users-group-rounded-bold" from="#23a55a" />}
                label={t('huddle.members.title')}
                onClick={openMembers}
              />
            </SettingsGroup>
          </SettingsSection>
          {can && (
            <SettingsSection label={t('huddle.channels')}>
              <SettingsGroup>
                {server.channels.map((c) => (
                  <SettingsItem
                    key={c.id}
                    icon={<SettingsGlyph icon="solar:hashtag-linear" from="#8e8e93" />}
                    label={c.name}
                    right={
                      <>
                        <PillButton
                          icon="solar:pen-bold"
                          aria-label={t('huddle.channel.renameName', { name: c.name })}
                          onClick={() => void editChannel(c.id, c.name)}
                        />
                        <PillButton
                          icon="solar:trash-bin-trash-bold"
                          aria-label={t('huddle.channel.deleteName', { name: c.name })}
                          disabled={server.channels.length <= 1}
                          onClick={() => void deleteChannel(c.id, c.name)}
                        />
                      </>
                    }
                  />
                ))}
                <SettingsItem
                  icon={<SettingsGlyph icon="solar:add-circle-bold" from="#5865f2" />}
                  label={t('huddle.channel.add')}
                  onClick={() => void addChannel()}
                />
              </SettingsGroup>
            </SettingsSection>
          )}
          {can && (
            <SettingsSection label={t('huddle.roles.title')}>
              <SettingsGroup>
                {server.roles.map((r) => (
                  <SettingsItem
                    key={r.id}
                    icon={<span className={css.dot} style={{ background: r.color }} />}
                    label={r.name}
                    hint={
                      r.manage
                        ? t('huddle.roles.manage')
                        : r.moderate
                          ? t('huddle.roles.moderate')
                          : undefined
                    }
                    onClick={() => editRole(r)}
                  />
                ))}
                <SettingsItem
                  icon={<SettingsGlyph icon="solar:shield-plus-bold" from="#eb459e" />}
                  label={t('huddle.roles.add')}
                  onClick={() => editRole()}
                />
              </SettingsGroup>
            </SettingsSection>
          )}
          <SettingsGroup>
            <SettingsItem
              icon={
                <SettingsGlyph
                  icon={server.rights.owner ? 'solar:trash-bin-trash-bold' : 'solar:logout-2-bold'}
                  from="#ff5a5f"
                  to="#c2272d"
                />
              }
              label={
                <Text c="red" inherit>
                  {t(server.rights.owner ? 'huddle.settings.delete' : 'huddle.settings.leave')}
                </Text>
              }
              onClick={() => void leave()}
            />
          </SettingsGroup>
          {error && (
            <Text c="red" ta="center" role="alert">
              <Icon icon="solar:danger-triangle-bold" aria-hidden /> {error}
            </Text>
          )}
        </Stack>
      </SettingsPage>
    </div>
  );
}
