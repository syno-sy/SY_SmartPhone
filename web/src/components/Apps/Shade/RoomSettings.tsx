import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, Stack, Text, TextInput } from '@mantine/core';
import { useAppPoll } from '../../../hooks/useAppPoll';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { PillButton } from '../../PillButton/PillButton';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
} from '../Settings/SettingsList';
import { ACCENT, shade, type Member, type RoomInfo } from './api';
import { Avatar } from './Avatar';
import css from './Shade.module.css';

/** A room's name, invite code and members; the owner can rename, remove people and delete it. */
export function RoomSettings({
  room,
  back,
  gone,
}: {
  room: RoomInfo;
  back: () => void;
  /** The player is no longer in the room (left or deleted it). */
  gone: () => void;
}) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const { copy } = usePhoneClipboard();
  const [members, setMembers] = useState<Member[]>([]);
  const [name, setName] = useState(room.name);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reload = useAppPoll(
    () => shade<{ members: Member[] }>('members', { room: room.id }),
    String(room.id),
    0,
    (r) => r.members && setMembers(r.members)
  );
  const trimmed = name.trim();
  const changed = room.owner && !!trimmed && trimmed !== room.name;

  async function save() {
    setBusy(true);
    const r = await shade('rename', { room: room.id, name: trimmed });
    setBusy(false);
    if (!r.ok) return setError(t(r.error ?? 'shade.errors.failed'));
    notifyAction('shade', t('apps.shade'), t('shade.settings.renamed', { name: trimmed }));
    back();
  }
  async function kick(handle: string) {
    const ok = await openConfirmModal({
      title: t('shade.settings.kickTitle'),
      description: t('shade.settings.kickNote', { handle }),
      confirmLabel: t('shade.settings.kick'),
      danger: true,
    });
    if (!ok) return;
    const r = await shade('kick', { room: room.id, handle });
    if (!r.ok) return setError(t(r.error ?? 'shade.errors.failed'));
    notifyAction('shade', t('apps.shade'), t('shade.settings.kicked', { handle }));
    reload();
  }
  async function leave() {
    const action = room.owner ? 'delete' : 'leave';
    const ok = await openConfirmModal({
      title: t(room.owner ? 'shade.settings.deleteTitle' : 'shade.settings.leaveTitle'),
      description: t(room.owner ? 'shade.settings.deleteNote' : 'shade.settings.leaveNote', {
        name: room.name,
      }),
      confirmLabel: t(room.owner ? 'common.delete' : 'shade.settings.leave'),
      danger: true,
    });
    if (!ok) return;
    const r = await shade(action, { room: room.id });
    if (!r.ok) return setError(t(r.error ?? 'shade.errors.failed'));
    notifyAction(
      'shade',
      t('apps.shade'),
      t(room.owner ? 'shade.settings.deleted' : 'shade.settings.left', { name: room.name })
    );
    gone();
  }
  async function copyCode() {
    await copy(room.code);
    notifyAction('shade', t('apps.shade'), t('shade.room.copied', { code: room.code }));
  }

  return (
    <div className={css.root} style={{ height: '100%' }}>
      <SettingsPage title={t('shade.settings.title')} onBack={back}>
        <div className={css.hero}>
          <Avatar name={trimmed || room.name} seed={room.id} size={84} />
          <Text fw={800} fz={u(22)} mt={u(8)}>
            {trimmed || room.name}
          </Text>
          <Text fz={u(13)} className={css.muted}>
            {t('shade.settings.memberCount', { count: members.length })}
          </Text>
        </div>
        <Stack gap={u(22)}>
          <SettingsSection label={t('shade.settings.room')}>
            <SettingsGroup>
              {room.owner && (
                <SettingsItem
                  label={t('shade.settings.name')}
                  right={
                    <TextInput
                      variant="unstyled"
                      styles={{
                        input: {
                          textAlign: 'right',
                          height: 'auto',
                          minHeight: 0,
                          padding: 0,
                          lineHeight: 1.3,
                        },
                      }}
                      maxLength={30}
                      value={name}
                      aria-label={t('shade.settings.name')}
                      onChange={(e) => {
                        setName(e.currentTarget.value);
                        setError('');
                      }}
                    />
                  }
                />
              )}
              <SettingsItem
                icon={<SettingsGlyph icon="solar:key-bold" from="#8f75f0" to="#5b45b8" />}
                label={<span className={css.codeValue}>{room.code}</span>}
                hint={t('shade.settings.codeHint')}
                right={
                  <PillButton
                    icon="solar:copy-bold"
                    aria-label={t('shade.room.copyCode')}
                    onClick={() => void copyCode()}
                  />
                }
              />
            </SettingsGroup>
          </SettingsSection>
          <SettingsSection label={t('shade.settings.members')}>
            <SettingsGroup>
              {members.map((m) => (
                <SettingsItem
                  key={m.handle}
                  icon={<Avatar name={m.handle} size={34} />}
                  label={`@${m.handle}`}
                  hint={m.mine ? t('shade.settings.you') : undefined}
                  right={
                    m.admin ? (
                      <span className={css.badge}>
                        <Icon icon="solar:crown-bold" aria-hidden />
                        {t('shade.settings.admin')}
                      </span>
                    ) : room.owner ? (
                      <PillButton
                        icon="solar:user-minus-bold"
                        aria-label={t('shade.settings.kickHandle', { handle: m.handle })}
                        onClick={() => void kick(m.handle)}
                      />
                    ) : undefined
                  }
                />
              ))}
            </SettingsGroup>
          </SettingsSection>
          <SettingsGroup>
            <SettingsItem
              icon={
                <SettingsGlyph
                  icon={room.owner ? 'solar:trash-bin-trash-bold' : 'solar:logout-2-bold'}
                  from="#ff5a5f"
                  to="#c2272d"
                />
              }
              label={
                <Text c="red" inherit>
                  {t(room.owner ? 'shade.settings.delete' : 'shade.settings.leave')}
                </Text>
              }
              hint={t(room.owner ? 'shade.settings.deleteHint' : 'shade.settings.leaveHint')}
              onClick={() => void leave()}
            />
          </SettingsGroup>
          {error && (
            <Text c="red" ta="center" role="alert">
              {error}
            </Text>
          )}
          {room.owner && (
            <Button
              size="lg"
              radius="xl"
              color={ACCENT}
              disabled={!changed}
              loading={busy}
              leftSection={<Icon icon="solar:diskette-bold" aria-hidden />}
              onClick={() => void save()}
            >
              {t(changed ? 'shade.settings.save' : 'shade.settings.saved')}
            </Button>
          )}
        </Stack>
      </SettingsPage>
    </div>
  );
}
