import { useState } from 'react';
import { Box, Button, Group, Radio, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton } from '../../PillButton/PillButton';
import { appIcon } from '../registry';
import { sparkd, type Gender, type Interest, type Me, type PhotoInput } from './api';
import { MAX_PHOTOS, MIN_PHOTOS, PhotoSlots } from './Photos';
import css from './Sparkd.module.css';

const STEPS = ['name', 'age', 'job', 'gender', 'interest', 'photos'] as const;
const JOBS = [
  'mechanic',
  'police',
  'doctor',
  'taxi',
  'barista',
  'lawyer',
  'photographer',
  'realEstate',
] as const;
type Draft = {
  name: string;
  age: string;
  job: string;
  gender: Gender;
  interest: Interest;
  photos: PhotoInput[];
};

/** One question per screen, then the photos; saves the profile at the end. */
export function Signup({ onDone }: { onDone: (me: Me) => void }) {
  const { t } = useLocales();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>({
    name: '',
    age: '',
    job: '',
    gender: 'male',
    interest: 'female',
    photos: [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = STEPS[step];
  const age = Number(draft.age);
  const valid =
    key === 'name'
      ? draft.name.trim().length > 0
      : key === 'age'
        ? Number.isInteger(age) && age >= 18 && age <= 99
        : key === 'job'
          ? draft.job.trim().length > 0
          : key === 'photos'
            ? draft.photos.length >= MIN_PHOTOS
            : true;
  const set = (patch: Partial<Draft>) => {
    setDraft({ ...draft, ...patch });
    setError('');
  };
  async function next() {
    if (!valid || busy) return;
    if (step < STEPS.length - 1) return setStep(step + 1);
    setBusy(true);
    const r = await sparkd<{ profile: Me }>('save', { ...draft, age, name: draft.name.trim() });
    setBusy(false);
    if (r.ok && r.profile) onDone(r.profile);
    else setError(t(r.error ?? 'sparkd.errors.failed'));
  }
  // A choice moves straight on, like the reference.
  const pick = (patch: Partial<Draft>) => {
    set(patch);
    window.setTimeout(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 180);
  };
  const missing = MIN_PHOTOS - draft.photos.length;
  const name = draft.name.trim();
  const enter = (e: React.KeyboardEvent) => e.key === 'Enter' && void next();
  const choices = (field: 'gender' | 'interest', options: readonly string[], value: string) => (
    <Radio.Group value={value}>
      <Box className={css.choices}>
        {options.map((v) => (
          <Radio.Card key={v} value={v} className={css.choice} onClick={() => pick({ [field]: v })}>
            <Group justify="space-between" wrap="nowrap">
              <Text fw={700} fz={u(18)}>
                {t(`sparkd.${field}.${v}`)}
              </Text>
              <Radio.Indicator className={css.check} icon={CheckIcon} />
            </Group>
          </Radio.Card>
        ))}
      </Box>
    </Radio.Group>
  );
  return (
    <PhoneAppPage
      background="var(--sp-bg)"
      inlinePadding={0}
      scrollable={false}
      header={
        <Group className={css.signupHead} wrap="nowrap" gap={u(12)}>
          {step > 0 ? <BackButton onClick={() => setStep(step - 1)} /> : <Box w={u(44)} />}
          <div className={css.segments} aria-hidden="true">
            {STEPS.map((s, i) => (
              <span key={s} data-on={i <= step || undefined} />
            ))}
          </div>
          <img src={appIcon('sparkd')} className={css.headIcon} alt="" />
        </Group>
      }
    >
      <div className={css.steps}>
        {step === 0 && (
          <Box mt={u(40)}>
            <img src={appIcon('sparkd')} className={css.bigIcon} alt="" />
            <Text className={css.wordmark}>{t('apps.sparkd').toLowerCase()}</Text>
            <Text className={css.tagline}>{t('sparkd.signup.tagline')}</Text>
          </Box>
        )}
        <Text className={css.title} mt={u(step === 0 ? 30 : 40)}>
          {t(`sparkd.signup.${key}Title`)}
        </Text>
        <Text className={css.muted} fz={u(14)} mt={u(6)} mb={u(30)}>
          {key === 'photos'
            ? missing > 0
              ? t('sparkd.signup.photosMissing', { count: missing, name })
              : t('sparkd.signup.photosReady', { name })
            : t(`sparkd.signup.${key}Sub`)}
        </Text>
        <Box flex={1}>
          {(key === 'name' || key === 'job') && (
            <TextInput
              variant="unstyled"
              className={css.line}
              data-filled={draft[key].trim() ? true : undefined}
              autoFocus
              maxLength={key === 'name' ? 24 : 40}
              aria-label={t(`sparkd.signup.${key}Title`)}
              placeholder={t(`sparkd.signup.${key}Placeholder`)}
              value={draft[key]}
              onChange={(e) => set({ [key]: e.currentTarget.value })}
              onKeyDown={enter}
            />
          )}
          {key === 'job' && (
            <div className={css.chips}>
              {JOBS.map((j) => {
                const label = t('sparkd.jobs.' + j);
                return (
                  <UnstyledButton
                    key={j}
                    className={css.chip}
                    data-on={draft.job === label || undefined}
                    aria-pressed={draft.job === label}
                    onClick={() => set({ job: label })}
                  >
                    {label}
                  </UnstyledButton>
                );
              })}
            </div>
          )}
          {key === 'age' && (
            <Group gap={u(14)} align="flex-end" wrap="nowrap">
              <TextInput
                variant="unstyled"
                className={`${css.line} ${css.age}`}
                data-filled={valid || undefined}
                autoFocus
                inputMode="numeric"
                maxLength={2}
                placeholder="18"
                aria-label={t('sparkd.signup.ageTitle')}
                value={draft.age}
                onChange={(e) => set({ age: e.currentTarget.value.replace(/\D/g, '') })}
                onKeyDown={enter}
              />
              <Text className={css.muted} fz={u(20)} pb={u(10)}>
                {t('sparkd.signup.yearsOld')}
              </Text>
            </Group>
          )}
          {key === 'age' && draft.age.length === 2 && !valid && (
            <Text c="red" fz={u(13)} mt={u(10)}>
              {t('sparkd.signup.ageError')}
            </Text>
          )}
          {key === 'gender' && choices('gender', ['male', 'female'], draft.gender)}
          {key === 'interest' && choices('interest', ['male', 'female', 'both'], draft.interest)}
          {key === 'photos' && (
            <>
              <PhotoSlots photos={draft.photos} onChange={(photos) => set({ photos })} />
              <Group justify="space-between" mt={u(16)}>
                <div className={css.dots} aria-hidden="true">
                  {Array.from({ length: MIN_PHOTOS }, (_, i) => (
                    <span key={i} data-on={i < draft.photos.length || undefined} />
                  ))}
                </div>
                <Text className={css.muted} fz={u(13)} fw={600}>
                  {draft.photos.length}/{MAX_PHOTOS}
                </Text>
              </Group>
            </>
          )}
        </Box>
        {error && (
          <Text c="red" role="alert" mb={u(10)}>
            {error}
          </Text>
        )}
        {key !== 'gender' && key !== 'interest' && (
          <Button
            className={css.primary}
            radius="xl"
            fullWidth
            disabled={!valid}
            loading={busy}
            onClick={() => void next()}
          >
            {t(key === 'photos' ? 'sparkd.signup.finish' : 'sparkd.signup.continue')}
          </Button>
        )}
      </div>
    </PhoneAppPage>
  );
}

function CheckIcon(props: React.ComponentPropsWithoutRef<'svg'>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
