import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Stack, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PillButton } from '../../PillButton/PillButton';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsSection,
} from '../Settings/SettingsList';
import { sparkd, type Me, type PhotoInput } from './api';
import { MIN_PHOTOS, PhotoSlots } from './Photos';
import css from './Sparkd.module.css';

type Edit = Partial<Omit<Me, 'photos'>> & { photos?: PhotoInput[] };

/** Your card as others see it, your photos and details, and deleting the account. */
export function Profile({ me, onChange }: { me: Me; onChange: (me: Me | false) => void }) {
  const { t } = useLocales();
  const { openTextModal, openConfirmModal } = usePhoneModal();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const [photos, setPhotos] = useState<PhotoInput[]>(me.photos.map((src) => ({ src })));
  const [error, setError] = useState('');

  async function save(edit: Edit) {
    const r = await sparkd<{ profile: Me }>('save', {
      ...me,
      photos: me.photos.map((src) => ({ src })),
      ...edit,
    });
    if (!r.ok || !r.profile) {
      setError(t(r.error ?? 'sparkd.errors.failed'));
      return false;
    }
    setError('');
    onChange(r.profile);
    notifyAction('sparkd', t('apps.sparkd'), t('notify.saved'));
    return true;
  }
  async function text(field: 'name' | 'job' | 'age', max: number) {
    const value = await openTextModal({
      title: t('sparkd.profile.' + field),
      initialValue: String(me[field]),
      placeholder: t('sparkd.profile.' + field),
    });
    if (value === null) return;
    if (field === 'age') {
      const age = Number(value);
      if (!Number.isInteger(age) || age < 18 || age > 99)
        return setError(t('sparkd.signup.ageError'));
      return void save({ age });
    }
    const clean = value.trim().slice(0, max);
    if (clean) void save({ [field]: clean });
  }
  function choose(field: 'gender' | 'interest') {
    const options =
      field === 'gender' ? (['male', 'female'] as const) : (['male', 'female', 'both'] as const);
    openDrawer({
      title: t('sparkd.profile.' + (field === 'gender' ? 'iAm' : 'showMe')),
      children: (
        <OffsetSegmentedControl
          fullWidth
          defaultValue={me[field]}
          onChange={(v) => {
            closeDrawer();
            void save({ [field]: v });
          }}
          data={options.map((v) => ({ value: v, label: t(`sparkd.${field}.${v}`) }))}
        />
      ),
    });
  }
  async function remove() {
    if (
      !(await openConfirmModal({
        title: t('sparkd.profile.deleteAccount'),
        description: t('sparkd.profile.deleteNote'),
        confirmLabel: t('sparkd.profile.deleteAccount'),
        danger: true,
      }))
    )
      return;
    const r = await sparkd('delete');
    if (r.ok) onChange(false);
    else setError(t('sparkd.errors.failed'));
  }
  const dirty = photos.map((p) => p.src).join() !== me.photos.join();
  return (
    <PhoneScrollArea h="100%">
      <Stack className={css.page} gap={u(6)}>
        <Text className={css.brand} mb={u(10)}>
          {t('sparkd.tabs.profile')}
        </Text>
        <div className={css.preview}>
          <img src={me.photos[0]} alt="" />
          <span className={css.tag}>{t('sparkd.profile.cardTag')}</span>
          <div className={css.info}>
            <Text className={css.name}>
              {me.name}{' '}
              <Text span fw={300} inherit>
                {me.age}
              </Text>
            </Text>
            <Text fz={u(15)} c="#ffffffd9">
              <Icon icon="solar:case-bold" aria-hidden="true" /> {me.job}
            </Text>
          </div>
        </div>
        {error && (
          <Text c="red" role="alert" mt={u(10)}>
            {error}
          </Text>
        )}
        <SettingsSection
          label={t('sparkd.profile.photos')}
          aside={
            dirty && photos.length >= MIN_PHOTOS ? (
              <PillButton accent onClick={() => void save({ photos })}>
                {t('common.save')}
              </PillButton>
            ) : undefined
          }
        >
          <PhotoSlots photos={photos} onChange={setPhotos} />
        </SettingsSection>
        <SettingsSection label={t('sparkd.profile.about')}>
          <SettingsGroup>
            <SettingsItem
              icon={<SettingsGlyph icon="solar:user-bold" from="#f274b3" to="#e8459a" />}
              label={t('sparkd.profile.name')}
              value={me.name}
              onClick={() => void text('name', 24)}
            />
            <SettingsItem
              icon={<SettingsGlyph icon="solar:calendar-bold" from="#ff8a5c" to="#ff5c2d" />}
              label={t('sparkd.profile.age')}
              value={t('sparkd.profile.ageValue', { age: me.age })}
              onClick={() => void text('age', 2)}
            />
            <SettingsItem
              icon={<SettingsGlyph icon="solar:case-bold" from="#b46cff" to="#8a2dff" />}
              label={t('sparkd.profile.job')}
              value={me.job}
              onClick={() => void text('job', 40)}
            />
            <SettingsItem
              icon={<SettingsGlyph icon="solar:user-id-bold" from="#5c9dff" to="#2d6bff" />}
              label={t('sparkd.profile.iAm')}
              value={t('sparkd.gender.' + me.gender)}
              onClick={() => choose('gender')}
            />
            <SettingsItem
              icon={<SettingsGlyph icon="solar:heart-bold" from="#e8459a" to="#c13c7e" />}
              label={t('sparkd.profile.showMe')}
              value={t('sparkd.interest.' + me.interest)}
              onClick={() => choose('interest')}
            />
          </SettingsGroup>
        </SettingsSection>
        <SettingsSection label={t('sparkd.profile.account')}>
          <SettingsGroup>
            <SettingsItem
              icon={<SettingsGlyph icon="solar:trash-bin-trash-bold" from="#ff6b6b" to="#e5383b" />}
              label={<span className={css.danger}>{t('sparkd.profile.deleteAccount')}</span>}
              hint={t('sparkd.profile.deleteNote')}
              onClick={() => void remove()}
            />
          </SettingsGroup>
        </SettingsSection>
      </Stack>
    </PhoneScrollArea>
  );
}
