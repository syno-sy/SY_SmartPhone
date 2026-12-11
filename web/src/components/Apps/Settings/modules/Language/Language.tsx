import { useLocales } from '../../../../../providers/LocaleProvider';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { SettingsPage, SettingsTick } from '../../SettingsList';
import classes from '../../Settings.module.css';

// codem's languages; one is selectable once its locales/<code>.json is on the server.
const LANGUAGES = [
  { code: 'en', hello: 'Hello', name: 'English' },
  { code: 'tr', hello: 'Merhaba', name: 'Türkçe' },
  { code: 'fr', hello: 'Bonjour', name: 'Français' },
  { code: 'de', hello: 'Hallo', name: 'Deutsch' },
  { code: 'bs', hello: 'Zdravo', name: 'Bosanski' },
  { code: 'hu', hello: 'Szia', name: 'Magyar' },
  { code: 'pt-br', hello: 'Olá', name: 'Português (Brasil)' },
  { code: 'sv', hello: 'Hej', name: 'Svenska' },
];

function Language({ onBack }: { onBack: () => void }) {
  const { t, languages } = useLocales();
  const { phoneLang } = usePhoneUiConfigStore();
  const current = LANGUAGES.find((l) => l.code === phoneLang) ?? LANGUAGES[0];

  return (
    <SettingsPage title={t('settings.language')} onBack={onBack}>
      <div className={classes.langHero}>
        <b>{current.hello}</b>
        <span>{current.name}</span>
      </div>
      <div className={classes.langGrid}>
        {LANGUAGES.map((l) => (
          <button
            key={l.code}
            type="button"
            className={classes.lang}
            data-on={l.code === phoneLang || undefined}
            disabled={!languages.includes(l.code)}
            onClick={() => updatePhoneUiConfig({ phoneLang: l.code })}
          >
            <b>{l.hello}</b>
            <small>{l.name}</small>
            {l.code === phoneLang && <SettingsTick on />}
          </button>
        ))}
      </div>
      <p className={classes.note}>{t('settings.languageNote')}</p>
    </SettingsPage>
  );
}

export default Language;
