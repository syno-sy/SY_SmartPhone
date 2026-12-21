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
import { ACCENT, hive, ROLE_COLORS, SERVER_COLORS, type Role, type ServerInfo } from './api';
import { ColorPicker, IconPicker, ServerIcon } from './ui';
import css from './Hive.module.css';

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
    const r = await hive<{ server: ServerInfo }>(action, {
      server: server.id,
      role: role?.id,
      name: name.trim(),
      color,
      manage,
      moderate,
    });
    if (!r.ok) return setError(t(r.error ?? 'hive.errors.failed'));
    done(r.server);
  }
  return (
    <Stack gap={u(14)} pb={u(10)}>
      <TextInput
        label={t('hive.roles.name')}
        maxLength={20}
        value={name}
        onChange={(e) => setName(e.currentTarget.value)}
      />
      <ColorPicker colors={ROLE_COLORS} value={color} onChange={setColor} />
      <SettingsGroup>
        <SettingsItem
          label={t('hive.roles.manage')}
          hint={t('hive.roles.manageHint')}
          right={
            <PillSwitch
              checked={manage}
              disabled={!server.rights.owner}
              aria-label={t('hive.roles.manage')}
              onChange={(e) => setManage(e.currentTarget.checked)}
            />
          }
        />
        <SettingsItem
          label={t('hive.roles.moderate')}
          hint={t('hive.roles.moderateHint')}
          right={
            <PillSwitch
              checked={moderate || manage}
              disabled={manage}
              aria-label={t('hive.roles.moderate')}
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
        {t(role ? 'hive.roles.save' : 'hive.roles.add')}
      </Button>
      {role && (
        <Button
          size="lg"
          radius="xl"
          color="red"
          variant="light"
          onClick={() => void run('deleteRole')}
        >
          {t('hive.roles.delete')}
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
    const r = await hive<{ server: ServerInfo }>(action, { server: server.id, ...data });
    if (!r.ok) setError(t(r.error ?? 'hive.errors.failed'));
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
    notifyAction('hive', t('apps.hive'), t('hive.settings.saved'));
  }
  async function channelName(current?: string) {
    return openTextModal({
      title: t(current ? 'hive.channel.rename' : 'hive.channel.add'),
      placeholder: t('hive.channel.placeholder'),
      initialValue: current,
      confirmLabel: t(current ? 'hive.channel.rename' : 'hive.channel.add'),
    });
  }
  async function addChannel() {
    const value = await channelName();
    if (value?.trim() && (await call('addChannel', { name: value.trim() })).ok)
      notifyAction('hive', t('apps.hive'), t('hive.channel.added'));
  }
  async function editChannel(id: number, current: string) {
    const value = await channelName(current);
    if (value?.trim()) await call('renameChannel', { channel: id, name: value.trim() });
  }
  async function deleteChannel(id: number, channel: string) {
    const ok = await openConfirmModal({
      title: t('hive.channel.deleteTitle', { name: channel }),
      description: t('hive.channel.deleteNote'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (ok && (await call('deleteChannel', { channel: id })).ok)
      notifyAction('hive', t('apps.hive'), t('hive.channel.deleted', { name: channel }));
  }
  function editRole(role?: Role) {
    openDrawer({
      title: t(role ? 'hive.roles.edit' : 'hive.roles.add'),
      children: (
        <RoleSheet
          server={server}
          role={role}
          done={(info) => {
            closeDrawer();
            if (info) setServer(info);
            notifyAction('hive', t('apps.hive'), t('hive.roles.saved'));
          }}
        />
      ),
    });
  }
  async function copyCode() {
    await copy(server.code);
    notifyAction('hive', t('apps.hive'), t('hive.invite.copied', { code: server.code }));
  }
  async function leave() {
    const owner = server.rights.owner;
    const ok = await openConfirmModal({
      title: t(owner ? 'hive.settings.deleteTitle' : 'hive.settings.leaveTitle', {
        name: server.name,
      }),
      description: t(owner ? 'hive.settings.deleteNote' : 'hive.settings.leaveNote'),
      confirmLabel: t(owner ? 'common.delete' : 'hive.settings.leave'),
      danger: true,
    });
    if (!ok || !(await call(owner ? 'deleteServer' : 'leave')).ok) return;
    notifyAction(
      'hive',
      t('apps.hive'),
      t(owner ? 'hive.settings.deleted' : 'hive.settings.left', { name: server.name })
    );
    gone();
  }

  const look = { name: name || server.name, badge, color, icon };
  return (
    <div className={css.root} style={{ height: '100%' }}>
      <SettingsPage title={t('hive.settings.title')} onBack={() => back(server)}>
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
              {t('hive.create.iconRemove')}
            </Button>
          )}
        </div>
        <Stack gap={u(22)}>
          {can && (
            <SettingsSection label={t('hive.settings.overview')}>
              <Stack gap={u(12)}>
                <TextInput
                  label={t('hive.create.name')}
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.currentTarget.value)}
                />
                <TextInput
                  label={t('hive.create.badge')}
                  description={t('hive.create.badgeHint')}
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
                  {t('hive.settings.save')}
                </Button>
              </Stack>
            </SettingsSection>
          )}
          <SettingsSection label={t('hive.invite.title')}>
            <SettingsGroup>
              <SettingsItem
                icon={<SettingsGlyph icon="solar:key-bold" from="#5865f2" to="#3c45a5" />}
                label={<span className={css.code}>{server.code}</span>}
                hint={t('hive.invite.hint')}
                right={
                  <>
                    {can && (
                      <PillButton
                        icon="solar:refresh-bold"
                        aria-label={t('hive.invite.reset')}
                        onClick={() => void call('newCode')}
                      />
                    )}
                    <PillButton
                      icon="solar:copy-bold"
                      aria-label={t('hive.invite.copy')}
                      onClick={() => void copyCode()}
                    />
                  </>
                }
              />
              <SettingsItem
                icon={<SettingsGlyph icon="solar:users-group-rounded-bold" from="#23a55a" />}
                label={t('hive.members.title')}
                onClick={openMembers}
              />
            </SettingsGroup>
          </SettingsSection>
          {can && (
            <SettingsSection label={t('hive.channels')}>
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
                          aria-label={t('hive.channel.renameName', { name: c.name })}
                          onClick={() => void editChannel(c.id, c.name)}
                        />
                        <PillButton
                          icon="solar:trash-bin-trash-bold"
                          aria-label={t('hive.channel.deleteName', { name: c.name })}
                          disabled={server.channels.length <= 1}
                          onClick={() => void deleteChannel(c.id, c.name)}
                        />
                      </>
                    }
                  />
                ))}
                <SettingsItem
                  icon={<SettingsGlyph icon="solar:add-circle-bold" from="#5865f2" />}
                  label={t('hive.channel.add')}
                  onClick={() => void addChannel()}
                />
              </SettingsGroup>
            </SettingsSection>
          )}
          {can && (
            <SettingsSection label={t('hive.roles.title')}>
              <SettingsGroup>
                {server.roles.map((r) => (
                  <SettingsItem
                    key={r.id}
                    icon={<span className={css.dot} style={{ background: r.color }} />}
                    label={r.name}
                    hint={
                      r.manage
                        ? t('hive.roles.manage')
                        : r.moderate
                          ? t('hive.roles.moderate')
                          : undefined
                    }
                    onClick={() => editRole(r)}
                  />
                ))}
                <SettingsItem
                  icon={<SettingsGlyph icon="solar:shield-plus-bold" from="#eb459e" />}
                  label={t('hive.roles.add')}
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
                  {t(server.rights.owner ? 'hive.settings.delete' : 'hive.settings.leave')}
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
