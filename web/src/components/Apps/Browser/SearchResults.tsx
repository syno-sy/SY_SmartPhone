import { useEffect, useState } from 'react';
import { Button, Loader, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import classes from './Browser.module.css';

type Result = { title: string; url: string; snippet?: string };

/** Google results come through the server, which keeps the API key (server/browser.lua). */
async function searchGoogle(query: string): Promise<Result[]> {
  const response = await fetchNui<{ ok: boolean; results?: Result[] }>(
    'browser:search',
    { query },
    { ok: true, results: [{ title: query, url: 'https://www.google.com', snippet: query }] }
  );
  if (!response?.ok) throw new Error('search failed');
  return (response.results ?? []).filter((item) => item.url.startsWith('https://'));
}

export function SearchResults({ query, onOpen }: { query: string; onOpen: (url: string) => void }) {
  const { t } = useLocales();
  const [attempt, retry] = useState(0);
  const [results, setResults] = useState<Result[] | null | 'failed'>(null);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10000);
    let current = true;
    setResults(null);
    async function search() {
      try {
        if (phoneSettings.googleSearch) {
          const found = await searchGoogle(query);
          if (current) setResults(found);
          return;
        }
        const params = new URLSearchParams({
          action: 'opensearch',
          search: query,
          limit: '12',
          format: 'json',
          origin: '*',
        });
        const response = await fetch('https://en.wikipedia.org/w/api.php?' + params, {
          signal: controller.signal,
          referrerPolicy: 'no-referrer',
        });
        const [, names, , links] = await response.json();
        if (current)
          setResults(
            names
              .map((name: string, i: number) => ({ title: name, url: links[i] }))
              .filter((item: Result) => item.url.startsWith('https://en.wikipedia.org/wiki/'))
          );
      } catch {
        if (current) setResults('failed');
      } finally {
        clearTimeout(timer);
      }
    }
    void search();
    return () => {
      current = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, attempt]);
  return (
    <PhoneScrollArea flex={1} mih={0}>
      <Stack p={u(18)} gap={u(15)}>
        <Text className={classes.heading}>
          {t(phoneSettings.googleSearch ? 'browser.searchWeb' : 'browser.search')}
        </Text>
        <Text truncate>{query}</Text>
        {!results ? (
          <Loader size="sm" />
        ) : results === 'failed' ? (
          <>
            <Text>{t('browser.failed')}</Text>
            <Button onClick={() => retry(attempt + 1)}>{t('browser.retry')}</Button>
          </>
        ) : results.length ? (
          results.map((item) => (
            <UnstyledButton key={item.url} className={classes.row} onClick={() => onOpen(item.url)}>
              <Text c="blue" fz={u(17)}>
                {item.title}
              </Text>
              {item.snippet && (
                <Text fz={u(13)} lineClamp={2}>
                  {item.snippet}
                </Text>
              )}
              <Text truncate c="dimmed" fz={u(12)}>
                {item.url}
              </Text>
            </UnstyledButton>
          ))
        ) : (
          <Text>{t('browser.noResults')}</Text>
        )}
      </Stack>
    </PhoneScrollArea>
  );
}
