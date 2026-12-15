import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@iconify/react';
import { Button, Stack, TextInput } from '@mantine/core';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../../../providers/PhoneDrawerProvider';
import { settings as phoneSettings } from '../../../../../publicConfig';
import {
  getPhoneVolume,
  MAX_CUSTOM_RINGTONES,
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type CustomTone,
} from '../../../../../stores/phoneUiConfig';
import { phoneLength as u } from '../../../../../theme/theme';
import type { Tone } from '../../../../../utils/tones';
import {
  SettingsGlyph,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsSection,
  SettingsTick,
} from '../../SettingsList';
import classes from '../../Settings.module.css';

// shortcut: one built-in tone each (web/sounds); add files here and a choice to the config for more.
const RINGTONES: Tone[] = [
  { id: 'default', nameKey: 'settings.toneDefault', src: './sounds/phone_ringtone.mp3' },
];

/** Plays one tone at a time at the phone volume; the same id again stops it. */
function useTonePreview() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const stop = () => {
    audio.current?.pause();
    audio.current = null;
    setPlaying(null);
  };

  useEffect(() => stop, []);

  const toggle = (tone: Tone) => {
    const again = playing === tone.id;
    stop();
    if (again) return;
    const el = new Audio(tone.src);
    el.volume = getPhoneVolume();
    el.onended = stop;
    void el.play().catch(stop);
    audio.current = el;
    setPlaying(tone.id);
  };

  return { playing, toggle };
}

/**
 * Each tone row has a play button, the name, and the tick of the tone in use.
 * With onSelect the whole row picks the tone and plays it (a row is a button, so no inner one).
 */
export function ToneList({
  tones,
  selected = 'default',
  onSelect,
}: {
  tones: Tone[];
  selected?: string;
  onSelect?: (id: string) => void;
}) {
  const { t } = useLocales();
  const { playing, toggle } = useTonePreview();
  return (
    <SettingsGroup>
      {tones.map((tone) => (
        <SettingsItem
          key={tone.id}
          label={t(tone.nameKey)}
          onClick={
            onSelect &&
            (() => {
              onSelect(tone.id);
              toggle(tone);
            })
          }
          icon={
            onSelect ? (
              <span className={classes.play} aria-hidden="true">
                <Icon icon={playing === tone.id ? 'solar:pause-bold' : 'solar:play-bold'} />
              </span>
            ) : (
              <button
                type="button"
                className={classes.play}
                onClick={() => toggle(tone)}
                aria-label={t(playing === tone.id ? 'settings.stop' : 'settings.play')}
              >
                <Icon
                  icon={playing === tone.id ? 'solar:pause-bold' : 'solar:play-bold'}
                  aria-hidden="true"
                />
              </button>
            )
          }
          right={<SettingsTick on={tone.id === selected} />}
        />
      ))}
    </SettingsGroup>
  );
}

/** Config.CustomMp3: a name and an https link to an MP3. */
function AddRingtoneForm({ onAdd }: { onAdd: (tone: Omit<CustomTone, 'id'>) => void }) {
  const { t } = useLocales();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const link = url.trim();
    if (!name.trim() || !link) return setError(t('settings.ringtoneRequired'));
    if (!/^https:\/\/\S+$/.test(link)) return setError(t('settings.ringtoneHttps'));
    onAdd({ name: name.trim().slice(0, 40), url: link.slice(0, 500) });
  };
  return (
    <form onSubmit={submit}>
      <Stack gap={u(12)}>
        <TextInput
          label={t('settings.ringtoneName')}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.currentTarget.value)}
        />
        <TextInput
          label={t('settings.ringtoneLink')}
          placeholder="https://…/ringtone.mp3"
          value={url}
          maxLength={500}
          error={error || undefined}
          onChange={(e) => {
            setUrl(e.currentTarget.value);
            setError('');
          }}
        />
        <Button type="submit" radius="xl" size="md">
          {t('settings.addRingtone')}
        </Button>
      </Stack>
    </form>
  );
}

function Ringtones({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { playing, toggle } = useTonePreview();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { ringtone, customRingtones } = usePhoneUiConfigStore();
  const custom: Tone[] = customRingtones.map((tone) => ({
    id: tone.id,
    nameKey: tone.name,
    src: tone.url,
  }));
  const current = custom.find((tone) => tone.id === ringtone) ?? RINGTONES[0];
  const isCustom = current.id !== RINGTONES[0].id;
  const canAdd = phoneSettings.customMp3 && customRingtones.length < MAX_CUSTOM_RINGTONES;

  const pick = (id: string) => updatePhoneUiConfig({ ringtone: id });
  const remove = (id: string) =>
    updatePhoneUiConfig({
      customRingtones: customRingtones.filter((tone) => tone.id !== id),
      ringtone: 'default',
    });
  const openAdd = () =>
    openDrawer({
      icon: <Icon icon="solar:music-note-2-bold" aria-hidden="true" />,
      title: t('settings.addRingtone'),
      description: t('settings.addRingtoneHint'),
      children: (
        <AddRingtoneForm
          onAdd={(tone) => {
            const id = 'mp3_' + Date.now().toString(36);
            updatePhoneUiConfig({
              customRingtones: [...customRingtones, { id, ...tone }],
              ringtone: id,
            });
            closeDrawer();
          }}
        />
      ),
    });

  return (
    <SettingsPage title={t('settings.ringtones')} onBack={onBack}>
      <section className={`${classes.card} ${classes.row}`}>
        <SettingsGlyph icon="solar:music-note-2-bold" from="#fe7ecf" to="#e90394" />
        <span className={classes.rowLabel}>
          <small>{t('settings.ringtone')}</small>
          <span className={classes.name}>{t(current.nameKey)}</span>
          <small>{t(isCustom ? 'settings.yourRingtones' : 'settings.builtIn')}</small>
        </span>
        <button
          type="button"
          className={`${classes.play} ${classes.playBig}`}
          onClick={() => toggle(current)}
          aria-label={t(playing === current.id ? 'settings.stop' : 'settings.play')}
        >
          <Icon
            icon={playing === current.id ? 'solar:pause-bold' : 'solar:play-bold'}
            aria-hidden="true"
          />
        </button>
      </section>

      <SettingsSection label={t('settings.builtIn')}>
        <ToneList tones={RINGTONES} selected={current.id} onSelect={pick} />
      </SettingsSection>

      {phoneSettings.customMp3 && (
        <SettingsSection label={t('settings.yourRingtones')}>
          {custom.length > 0 && <ToneList tones={custom} selected={current.id} onSelect={pick} />}
          <SettingsGroup>
            <SettingsItem
              label={t('settings.addRingtone')}
              icon={<SettingsGlyph icon="solar:add-circle-bold" from="#0a84ff" />}
              onClick={canAdd ? openAdd : undefined}
              disabled={!canAdd}
            />
            {isCustom && (
              <SettingsItem
                label={t('settings.removeRingtone', { name: current.nameKey })}
                icon={<SettingsGlyph icon="solar:trash-bin-trash-bold" from="#ff453a" />}
                onClick={() => remove(current.id)}
              />
            )}
          </SettingsGroup>
        </SettingsSection>
      )}
    </SettingsPage>
  );
}

export default Ringtones;
