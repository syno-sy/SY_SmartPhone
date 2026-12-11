import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { getPhoneVolume } from '../../../../../stores/phoneUiConfig';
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

function Ringtones({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { playing, toggle } = useTonePreview();
  const current = RINGTONES[0];

  return (
    <SettingsPage title={t('settings.ringtones')} onBack={onBack}>
      <section className={`${classes.card} ${classes.row}`}>
        <SettingsGlyph icon="solar:music-note-2-bold" from="#fe7ecf" to="#e90394" />
        <span className={classes.rowLabel}>
          <small>{t('settings.ringtone')}</small>
          <span className={classes.name}>{t(current.nameKey)}</span>
          <small>{t('settings.builtIn')}</small>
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
        <ToneList tones={RINGTONES} />
      </SettingsSection>

      <SettingsSection label={t('settings.yourRingtones')}>
        <SettingsGroup>
          <SettingsItem
            label={t('settings.addRingtone')}
            icon={<SettingsGlyph icon="solar:add-circle-bold" from="#0a84ff" />}
            disabled
          />
        </SettingsGroup>
      </SettingsSection>
    </SettingsPage>
  );
}

export default Ringtones;
