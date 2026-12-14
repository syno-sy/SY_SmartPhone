import { useEffect, useState } from 'react';
import { Button, Loader, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import classes from './Browser.module.css';

type Result = { title: string; url: string };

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
        <Text className={classes.heading}>{t('browser.search')}</Text>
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
