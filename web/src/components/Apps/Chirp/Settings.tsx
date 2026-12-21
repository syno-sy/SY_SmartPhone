import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Group, Stack, Text, Textarea, TextInput, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { GalleryPicker, type PickerItem } from '../../GalleryPicker/GalleryPicker';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { PillSwitch } from '../../Switch/PillSwitch';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsSection,
  SettingsTick,
} from '../Settings/SettingsList';
import { chirp, type Badge, type Person, type Session } from './api';
import { Avatar, BadgeIcon, useChirp, useChirpDrawer } from './ui';
import css from './Chirp.module.css';

const BADGES: (Badge | '')[] = ['', 'public', 'company', 'gov'];

function Page({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { back } = useChirp();
  return (
    <PhoneAppPage
      background="var(--cp-bg)"
      inlinePadding={u(18)}
      header={
        <div className={css.subHead} style={{ paddingInline: 0 }}>
          <BackButton onClick={back} />
          <span className={css.subTitle}>{title}</span>
          {aside}
        </div>
      }
    >
      <Stack gap={u(6)} pb={u(40)}>
        {children}
      </Stack>
    </PhoneAppPage>
  );
}

export function SettingsView() {
  const { t } = useLocales();
  const { me, open, refresh, setSession, canVerify } = useChirp();
  const { openFormModal, openConfirmModal } = usePhoneModal();
  const { openDrawer, closeDrawer } = useChirpDrawer();
  const [accounts, setAccounts] = useState<Person[]>([]);
  const [max, setMax] = useState(3);
  const [error, setError] = useState('');
  useEffect(() => {
    void chirp<{ accounts: Person[]; max: number }>('accounts').then((r) => {
      setAccounts(r.accounts ?? []);
      setMax(r.max ?? 3);
    });
  }, [me.id]);
  const done = (message: string) => notifyAction('chirp', t('apps.chirp'), message);

  async function privacy(on: boolean) {
    if ((await chirp('privacy', { private: on })).ok) void refresh();
  }
  async function password() {
    const values = await openFormModal({
      title: t('chirp.settings.password'),
      fields: [
        {
          key: 'current',
          label: t('chirp.settings.currentPassword'),
          type: 'password',
          required: true,
        },
        { key: 'next', label: t('chirp.settings.newPassword'), type: 'password', required: true },
        {
          key: 'again',
          label: t('chirp.settings.newPasswordAgain'),
          type: 'password',
          required: true,
        },
      ],
      confirmLabel: t('common.save'),
    });
    if (!values) return;
    if (values.next !== values.again) return setError(t('chirp.errors.mismatch'));
    const r = await chirp('password', { current: values.current, next: values.next });
    if (!r.ok) return setError(t(r.error ?? 'chirp.errors.failed'));
    setError('');
    done(t('chirp.settings.passwordChanged'));
  }
  const badge = () =>
    openDrawer({
      title: t('chirp.settings.badge'),
      children: (
        <SettingsGroup>
          {BADGES.map((b) => (
            <SettingsItem
              key={b || 'none'}
              label={
                <Group gap={u(6)} component="span">
                  {t(b ? 'chirp.badge.' + b : 'chirp.badge.none')}
                  <BadgeIcon badge={b || null} />
                </Group>
              }
              right={<SettingsTick on={(me.badge ?? '') === b} />}
              onClick={async () => {
                closeDrawer();
                const r = await chirp('badge', { badge: b });
                if (!r.ok) return setError(t(r.error ?? 'chirp.errors.failed'));
                void refresh();
              }}
            />
          ))}
        </SettingsGroup>
      ),
    });
  async function switchTo(p: Person) {
    if (p.id === me.id) return;
    const r = await chirp<Session>('switch', { id: p.id });
    if (r.ok) setSession(r as Session);
  }
  async function logout() {
    const yes = await openConfirmModal({
      title: t('chirp.settings.logoutTitle', { handle: me.handle }),
      description: t('chirp.settings.logoutNote'),
      confirmLabel: t('chirp.settings.logout'),
    });
    if (!yes) return;
    const r = await chirp<Session>('logout', { id: me.id });
    if (r.ok) setSession(r as Session);
  }
  async function remove() {
    const values = await openFormModal({
      title: t('chirp.settings.delete'),
      description: t('chirp.settings.deleteNote'),
      fields: [
        { key: 'password', label: t('chirp.auth.password'), type: 'password', required: true },
      ],
      confirmLabel: t('common.delete'),
    });
    if (!values) return;
    const r = await chirp('deleteAccount', { password: values.password });
    if (!r.ok) return setError(t(r.error ?? 'chirp.errors.failed'));
    done(t('notify.deletedName', { name: '@' + me.handle }));
    setSession((await chirp<Session>('session')) as Session);
  }
  return (
    <Page title={t('chirp.settings.title')}>
      {error && (
        <Text c="red" role="alert" fz={u(14)}>
          {error}
        </Text>
      )}
      <SettingsSection label={t('chirp.settings.account')}>
        <SettingsGroup>
          <SettingsItem
            icon={<SettingsGlyph icon="solar:user-bold" from="#4fb4f5" to="#1d9bf0" />}
            label={t('chirp.profile.edit')}
            onClick={() => open({ kind: 'edit' })}
          />
          <SettingsItem
            icon={<SettingsGlyph icon="solar:key-bold" from="#9ca3af" to="#6b7280" />}
            label={t('chirp.settings.password')}
            onClick={() => void password()}
          />
        </SettingsGroup>
      </SettingsSection>
      <SettingsSection label={t('chirp.settings.privacy')}>
        <SettingsGroup>
          <SettingsItem
            icon={<SettingsGlyph icon="solar:lock-keyhole-bold" from="#34d399" to="#00ba7c" />}
            label={t('chirp.settings.private')}
            hint={t('chirp.settings.privateHint')}
            right={
              <PillSwitch
                checked={!!me.private}
                aria-label={t('chirp.settings.private')}
                onChange={(e) => void privacy(e.currentTarget.checked)}
              />
            }
          />
          <SettingsItem
            icon={<SettingsGlyph icon="solar:user-plus-bold" from="#4fb4f5" to="#1d9bf0" />}
            label={t('chirp.people.requests')}
            value={me.requests || undefined}
            onClick={() => open({ kind: 'people', mode: 'requests' })}
          />
          <SettingsItem
            icon={<SettingsGlyph icon="solar:user-block-bold" from="#ff6b6b" to="#e5383b" />}
            label={t('chirp.people.blocked')}
            onClick={() => open({ kind: 'people', mode: 'blocked' })}
          />
        </SettingsGroup>
      </SettingsSection>
      {canVerify && (
        <SettingsSection label={t('chirp.settings.verification')}>
          <SettingsGroup>
            <SettingsItem
              icon={<SettingsGlyph icon="solar:verified-check-bold" from="#4fb4f5" to="#1d9bf0" />}
              label={t('chirp.settings.badge')}
              value={t(me.badge ? 'chirp.badge.' + me.badge : 'chirp.badge.none')}
              onClick={badge}
            />
          </SettingsGroup>
        </SettingsSection>
      )}
      <SettingsSection label={t('chirp.settings.accounts')}>
        <SettingsGroup>
          {accounts.map((p) => (
            <SettingsItem
              key={p.id}
              icon={<Avatar person={p} size={30} />}
              label={p.name}
              hint={'@' + p.handle}
              right={<SettingsTick on={p.id === me.id} />}
              onClick={() => void switchTo(p)}
            />
          ))}
          {accounts.length < max && (
            <SettingsItem
              icon={<SettingsGlyph icon="solar:add-circle-bold" from="#4fb4f5" to="#1d9bf0" />}
              label={t('chirp.settings.addAccount')}
              onClick={() => open({ kind: 'addAccount' })}
            />
          )}
        </SettingsGroup>
      </SettingsSection>
      <SettingsGroup>
        <SettingsItem
          icon={<SettingsGlyph icon="solar:logout-2-bold" from="#9ca3af" to="#6b7280" />}
          label={t('chirp.settings.logout')}
          onClick={() => void logout()}
        />
        <SettingsItem
          icon={<SettingsGlyph icon="solar:trash-bin-trash-bold" from="#ff6b6b" to="#e5383b" />}
          label={<span className={css.danger}>{t('chirp.settings.delete')}</span>}
          onClick={() => void remove()}
        />
      </SettingsGroup>
    </Page>
  );
}

type Choice = { id: string; src: string } | 'remove' | undefined;

export function EditProfile() {
  const { t } = useLocales();
  const { me, back, refresh } = useChirp();
  const [name, setName] = useState(me.name);
  const [bio, setBio] = useState(me.bio ?? '');
  const [avatar, setAvatar] = useState<Choice>();
  const [banner, setBanner] = useState<Choice>();
  const [picking, setPicking] = useState<'' | 'avatar' | 'banner'>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const src = (pick: Choice, old?: string | null) =>
    pick === 'remove' ? undefined : (pick?.src ?? old ?? undefined);
  async function save() {
    setBusy(true);
    const r = await chirp('save', {
      name: name.trim(),
      bio: bio.trim(),
      avatarId: typeof avatar === 'object' ? avatar.id : undefined,
      avatarSrc: typeof avatar === 'object' ? avatar.src : undefined,
      bannerId: typeof banner === 'object' ? banner.id : undefined,
      bannerSrc: typeof banner === 'object' ? banner.src : undefined,
      removeAvatar: avatar === 'remove',
      removeBanner: banner === 'remove',
    });
    setBusy(false);
    if (!r.ok) return setError(t(r.error ?? 'chirp.errors.failed'));
    await refresh();
    notifyAction('chirp', t('apps.chirp'), t('notify.saved'));
    back();
  }
  const bannerSrc = src(banner, me.banner);
  const avatarSrc = src(avatar, me.avatar);
  return (
    <Page
      title={t('chirp.profile.edit')}
      aside={
        <PillButton accent disabled={busy || !name.trim()} onClick={() => void save()}>
          {t('common.save')}
        </PillButton>
      }
    >
      <UnstyledButton
        className={css.editBanner}
        aria-label={t('chirp.edit.banner')}
        onClick={() => setPicking('banner')}
      >
        {bannerSrc && <img src={bannerSrc} alt="" />}
        <span className={css.camera}>
          <Icon icon="solar:camera-add-bold" aria-hidden="true" />
        </span>
      </UnstyledButton>
      <Group justify="space-between" align="flex-end">
        <UnstyledButton
          className={css.editAvatar}
          aria-label={t('chirp.edit.avatar')}
          onClick={() => setPicking('avatar')}
        >
          <Avatar person={{ name: me.name, avatar: avatarSrc }} size={76} />
          <span className={css.camera}>
            <Icon icon="solar:camera-add-bold" aria-hidden="true" />
          </span>
        </UnstyledButton>
        <Group gap={u(6)}>
          {avatarSrc && (
            <PillButton onClick={() => setAvatar('remove')}>
              {t('chirp.edit.removeAvatar')}
            </PillButton>
          )}
          {bannerSrc && (
            <PillButton onClick={() => setBanner('remove')}>
              {t('chirp.edit.removeBanner')}
            </PillButton>
          )}
        </Group>
      </Group>
      <Stack gap={u(12)} mt={u(10)}>
        <TextInput
          label={t('chirp.edit.name')}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.currentTarget.value)}
        />
        <TextInput
          label={t('chirp.edit.handle')}
          value={'@' + me.handle}
          disabled
          description={t('chirp.edit.handleHint')}
        />
        <Textarea
          label={t('chirp.edit.bio')}
          value={bio}
          maxLength={160}
          autosize
          minRows={3}
          onChange={(e) => setBio(e.currentTarget.value)}
          description={`${[...bio].length}/160`}
        />
        {error && (
          <Text c="red" role="alert" fz={u(14)}>
            {error}
          </Text>
        )}
      </Stack>
      {picking && (
        <GalleryPicker
          immediate
          imagesOnly
          libraryOnly
          onClose={() => setPicking('')}
          onAdd={([item]: PickerItem[]) => {
            (picking === 'avatar' ? setAvatar : setBanner)({ id: item.id, src: item.src });
            setPicking('');
          }}
        />
      )}
    </Page>
  );
}
