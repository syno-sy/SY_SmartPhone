import { Context, createContext, useContext, useEffect, useState } from 'react';
import { useNuiEvent } from '../hooks/useNuiEvent';
import { debugData } from '../utils/debugData';
import { fetchNui } from '../utils/fetchNui';
import enLocale from '../../../locales/en.json';

debugData(
  [
    {
      action: 'setLocale',
      data: enLocale as Record<string, string>,
    },
  ],
  2000
);

export type Locale = Record<string, string>;

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locales: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const LocaleCtx = createContext<LocaleContextValue | null>(null);

function interpolate(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? `{{${k}}}`));
}

const LocaleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocale] = useState<Locale>({});

  const t = (key: string, vars?: Record<string, string | number>): string => {
    const value = locale[key];
    if (typeof value !== 'string') return key;
    return interpolate(value, vars);
  };

  useEffect(() => {
    fetchNui('loadLocale');
  }, []);

  useNuiEvent<Locale>('setLocale', (data) => (data && typeof data === 'object' ? setLocale(data) : undefined));

  return (
    <LocaleCtx.Provider value={{ locale, setLocale, t }}>
      {children}
    </LocaleCtx.Provider>
  );
};

export default LocaleProvider;

export const useLocales = (): LocaleContextValue => {
  const ctx = useContext(LocaleCtx as Context<LocaleContextValue | null>);
  if (!ctx) {
    return {
      locale: {},
      setLocale: () => {},
      t: (key: string) => key,
    };
  }
  return ctx;
};
