import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import enLocale from '../../../locales/en.json';
import { appDefaults } from '../appConfig';
import { usePhoneUiConfigStore } from '../stores/phoneUiConfig';
import { fetchNui } from '../utils/fetchNui';
import { isEnvBrowser } from '../utils/misc';

type Locale = Record<string, string>;
type LocaleResponse = { translations: Locale; languages: string[] };
type LocaleContextValue = {
  t: (key: string, vars?: Record<string, string | number>) => string;
  languages: string[];
  setPreviewLanguage: (language: string | null) => void;
};

// A language becomes selectable when its locales/<code>.json file is on the server.
export const LANGUAGES = [
  { code: 'en', hello: 'Hello', name: 'English' },
  { code: 'es', hello: 'Hola', name: 'Español' },
  { code: 'fr', hello: 'Bonjour', name: 'Français' },
  { code: 'de', hello: 'Hallo', name: 'Deutsch' },
  { code: 'bs', hello: 'Zdravo', name: 'Bosanski' },
  { code: 'hu', hello: 'Szia', name: 'Magyar' },
  { code: 'pt-br', hello: 'Olá', name: 'Português (Brasil)' },
  { code: 'sv', hello: 'Hej', name: 'Svenska' },
];

const english: LocaleResponse = { translations: enLocale, languages: ['en'] };

// The browser preview has no game to read locales/ for it, so it loads the files itself.
const browserLocales = import.meta.glob<Locale>('../../../locales/*.json', { import: 'default' });
async function loadBrowserLocale(language: string): Promise<LocaleResponse> {
  const path = (code: string) => `../../../locales/${code}.json`;
  const load = browserLocales[path(language)];
  const languages = LANGUAGES.map((l) => l.code).filter(
    (code) => code === 'en' || path(code) in browserLocales
  );
  return { translations: load ? { ...enLocale, ...(await load()) } : enLocale, languages };
}
const LocaleContext = createContext<LocaleContextValue | null>(null);

export default function LocaleProvider({ children }: { children: ReactNode }) {
  const { phoneLang } = usePhoneUiConfigStore();
  const [previewLanguage, setPreviewLanguage] = useState<string | null>(null);
  const [locale, setLocale] = useState(english);
  const language = previewLanguage ?? phoneLang;

  useEffect(() => {
    let active = true;
    const request = isEnvBrowser()
      ? loadBrowserLocale(language)
      : fetchNui<LocaleResponse>(
          'loadLocale',
          { language, codes: LANGUAGES.map((l) => l.code) },
          english
        );
    void request
      .then((response) => {
        if (active && response?.translations && Array.isArray(response.languages)) {
          setLocale(response);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [language]);

  const t = useCallback<LocaleContextValue['t']>(
    (key, vars) => {
      const label = key.startsWith('apps.') ? appDefaults(key.slice(5))?.label : undefined;
      if (
        label &&
        (locale.translations[label] || english.translations[label] || !label.startsWith('apps.'))
      )
        key = label;
      // "<key>_one" holds the singular form, used when count is 1.
      const one = vars?.count === 1 ? key + '_one' : undefined;
      const text =
        (one && (locale.translations[one] ?? english.translations[one])) ??
        locale.translations[key] ??
        english.translations[key] ??
        key;
      return vars
        ? text.replace(/\{\{(\w+)\}\}/g, (match, name) => String(vars[name] ?? match))
        : text;
    },
    [locale]
  );

  return (
    <LocaleContext.Provider value={{ t, languages: locale.languages, setPreviewLanguage }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocales() {
  const context = useContext(LocaleContext);
  if (!context) throw new Error('useLocales must be used within LocaleProvider');
  return context;
}
