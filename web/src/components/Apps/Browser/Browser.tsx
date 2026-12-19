import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
  Button,
  Center,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useLocalStorage } from '@mantine/hooks';
import { useEscapeClose } from '../../../hooks/useEscapeClose';
import { usePhoneClipboard } from '../../../hooks/usePhoneClipboard';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { settings as phoneSettings } from '../../../publicConfig';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { useSignalLevel } from '../../../stores/signal';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { notifyAction } from '../../../utils/notify';
import { useContactPicker } from '../../ContactPicker/ContactPicker';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneDrawer } from '../../PhoneDrawer/PhoneDrawer';
import { PillButton } from '../../PillButton/PillButton';
import { useAppActive } from '../appActive';
import { sendMessageTo } from '../Message/composeIntent';
import {
  address,
  destination,
  favorites,
  newTab,
  searchUrl,
  title,
  type Tab,
  type Visit,
} from './navigation';
import { SearchResults } from './SearchResults';
import classes from './Browser.module.css';

export default function Browser() {
  const { phoneAccount, quickControls } = usePhoneUiConfigStore();
  const level = useSignalLevel();
  return (
    <Session
      key={phoneAccount.number}
      owner={phoneAccount.number}
      offline={quickControls.airplaneMode || level === 0}
    />
  );
}

function Session({ owner, offline }: { owner: string; offline: boolean }) {
  const { t } = useLocales();
  const active = useAppActive();
  const clipboard = usePhoneClipboard();
  const pickContact = useContactPicker();
  const { openConfirmModal } = usePhoneModal();
  const [bookmarks, setBookmarks] = useLocalStorage<string[]>({
    key: 'sy-browser-bookmarks:' + owner,
    defaultValue: [],
  });
  const [history, setHistory] = useLocalStorage<Visit[]>({
    key: 'sy-browser-history:' + owner,
    defaultValue: [],
  });
  const [tabs, setTabs] = useState([newTab(0)]);
  const fieldRef = useRef<HTMLInputElement>(null);
  const next = useRef(1);
  const [selected, select] = useState(0);
  const [sheet, setSheet] = useState<'menu' | 'library' | null>(null);
  const [library, setLibrary] = useState('bookmarks');
  const [overview, showTabs] = useState(false);
  const [input, setInput] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const tab = tabs.find((item) => item.id === selected) ?? tabs[0];
  const url = address(tab);
  const editing = input !== null;
  const saved = bookmarks.includes(url);
  // Config.Browser.ProbeSites: sites that refuse to be framed get a notice, not a blank page.
  const [refused, setRefused] = useState<Record<string, boolean>>({});
  const blocked = !!url && refused[url] === true;
  useEffect(() => {
    if (!phoneSettings.browser.ProbeSites || offline || !url || url.startsWith(searchUrl)) return;
    if (url in refused) return;
    let current = true;
    void fetchNui<{ embeddable: boolean }>('browser:probe', { url }, { embeddable: true }).then(
      (answer) => {
        if (current) setRefused((map) => ({ ...map, [url]: answer?.embeddable === false }));
      }
    );
    return () => {
      current = false;
    };
  }, [url, offline, refused]);
  const notify = (key: string) => notifyAction('browser', t('apps.browser'), t(key));
  const close = () => setSheet(null);
  function cancel() {
    fieldRef.current?.blur();
    setInput(null);
    setInvalid(false);
  }
  useEscapeClose(active && (editing || overview) && !sheet, () => {
    cancel();
    showTabs(false);
  });
  useEffect(() => {
    if (clipboard.copied || clipboard.error)
      notifyAction(
        'browser',
        t('apps.browser'),
        t(clipboard.copied ? 'common.copied' : 'browser.copyFailed')
      );
  }, [clipboard.copied, clipboard.error, t]);
  function update(change: Partial<Tab>) {
    setTabs((items) => items.map((item) => (item.id === tab.id ? { ...item, ...change } : item)));
  }
  function open(value: string) {
    const target = destination(value);
    if (value && !target) {
      setInvalid(true);
      return;
    }
    if (target === url) update({ revision: tab.revision + 1 });
    else {
      const pages = [...tab.pages.slice(0, tab.index + 1), target].slice(-60);
      update({ pages, index: pages.length - 1 });
    }
    if (target && !offline)
      setHistory(
        [
          { url: target, visited: Date.now() },
          ...history.filter((item) => item.url !== target),
        ].slice(0, phoneSettings.browser.HistoryLimit)
      );
    close();
    cancel();
  }
  function choose(id: number) {
    select(id);
    showTabs(false);
  }
  function add(reset = false) {
    if (!reset && tabs.length >= phoneSettings.browser.MaxTabs) return;
    const item = newTab(next.current++);
    setTabs(reset ? [item] : [...tabs, item]);
    choose(item.id);
  }
  function remove(id: number) {
    if (tabs.length === 1) return add(true);
    const rest = tabs.filter((item) => item.id !== id);
    setTabs(rest);
    if (selected === id) select(rest[0].id);
  }
  const suggestion = [
    ...new Set([...bookmarks, ...history.map((h) => h.url), ...favorites.map((f) => f.url)]),
  ].filter((link) => link.toLowerCase().includes(input?.trim().toLowerCase() ?? ''));
  function tile(link: string) {
    const preset = favorites.find((f) => f.url === link);
    return (
      <Center className={classes.tile} bg={preset?.color}>
        {preset ? <Icon icon={preset.icon} /> : title(link)[0]?.toUpperCase()}
      </Center>
    );
  }
  function row(link: string, removable = false) {
    return (
      <Group data-fade-up key={link} wrap="nowrap" gap={u(8)} className={classes.row}>
        <UnstyledButton flex={1} miw={0} onClick={() => open(link)}>
          <Group wrap="nowrap" gap={u(12)}>
            {tile(link)}
            <Stack gap={0} miw={0}>
              <Text fz={u(16)} fw={500} truncate>
                {title(link)}
              </Text>
              <Text fz={u(13)} opacity={0.55} truncate>
                {link}
              </Text>
            </Stack>
          </Group>
        </UnstyledButton>
        {removable && (
          <ActionIcon
            color="red"
            variant="subtle"
            aria-label={t('common.delete') + ' ' + title(link)}
            onClick={() => {
              setBookmarks(bookmarks.filter((v) => v !== link));
              notify('browser.removed');
            }}
          >
            <Icon icon="solar:trash-bin-trash-linear" />
          </ActionIcon>
        )}
      </Group>
    );
  }
  const tools = [
    {
      label: 'common.back',
      icon: 'solar:alt-arrow-left-linear',
      disabled: tab.index === 0,
      run: () => update({ index: tab.index - 1 }),
    },
    {
      label: 'browser.forward',
      icon: 'solar:alt-arrow-right-linear',
      disabled: tab.index === tab.pages.length - 1,
      run: () => update({ index: tab.index + 1 }),
    },
    {
      label: 'browser.menu',
      icon: saved ? 'solar:bookmark-bold' : 'solar:bookmark-linear',
      run: () => setSheet('menu'),
    },
    { label: 'browser.library', icon: 'solar:book-linear', run: () => setSheet('library') },
    { label: 'browser.tabs', icon: 'solar:copy-linear', run: () => showTabs(true) },
  ];
  const bar = (
    <Stack className={classes.bar} gap={u(8)}>
      <Group wrap="nowrap" gap={u(8)}>
        <Box
          component="form"
          flex={1}
          miw={0}
          onSubmit={(e) => {
            e.preventDefault();
            if (input?.trim()) open(input);
          }}
        >
          <TextInput
            ref={fieldRef}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label={t(phoneSettings.googleSearch ? 'browser.addressWeb' : 'browser.address')}
            placeholder={t(phoneSettings.googleSearch ? 'browser.addressWeb' : 'browser.address')}
            value={input ?? (url ? new URL(url).hostname : '')}
            onFocus={(e) => {
              setInput(url);
              const field = e.currentTarget;
              requestAnimationFrame(() => field.select());
            }}
            onChange={(e) => {
              setInvalid(false);
              setInput(e.currentTarget.value);
            }}
            classNames={{ input: classes.input }}
            leftSection={
              <Icon icon={url && !editing ? 'solar:global-linear' : 'solar:magnifer-linear'} />
            }
            rightSection={
              url || input ? (
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label={t(editing ? 'common.clear' : 'browser.reload')}
                  onClick={() => {
                    if (editing) {
                      setInvalid(false);
                      setInput('');
                      fieldRef.current?.focus();
                    } else update({ revision: tab.revision + 1 });
                  }}
                >
                  <Icon icon={editing ? 'solar:close-circle-bold' : 'solar:refresh-linear'} />
                </ActionIcon>
              ) : null
            }
          />
        </Box>
        {editing && (
          <UnstyledButton c="blue" fz={u(16)} onClick={cancel}>
            {t('common.cancel')}
          </UnstyledButton>
        )}
      </Group>
      {!editing && (
        <Group justify="space-between" gap={0}>
          {tools.map((tool) => (
            <ActionIcon
              key={tool.label}
              aria-label={t(tool.label)}
              className={classes.tool}
              size={u(40)}
              disabled={tool.disabled}
              variant="transparent"
              onClick={tool.run}
            >
              <Icon icon={tool.icon} />
              {tool.label === 'browser.tabs' && (
                <Text className={classes.count}>{tabs.length}</Text>
              )}
            </ActionIcon>
          ))}
        </Group>
      )}
    </Stack>
  );
  const midnight = new Date().setHours(0, 0, 0, 0);
  return (
    <PhoneAppPage className={classes.page} inlinePadding={0} bottomInset={0} scrollable={false}>
      {!offline &&
        tabs.map(
          (item) =>
            address(item) &&
            !address(item).startsWith(searchUrl) &&
            refused[address(item)] !== true && (
              <iframe
                key={item.id + '-' + item.revision}
                hidden={item !== tab || editing || overview}
                className={classes.frame}
                sandbox=""
                referrerPolicy="no-referrer"
                title={title(address(item))}
                src={address(item)}
              />
            )
        )}
      {url.startsWith(searchUrl) && !editing && !overview && !offline && (
        <SearchResults key={url + tab.revision} query={title(url)} onOpen={open} />
      )}
      {blocked && !editing && !overview && !offline && (
        <Center flex={1} p={u(28)}>
          <Stack align="center" gap={u(12)} ta="center">
            <Icon icon="solar:shield-warning-bold" fontSize={u(44)} aria-hidden />
            <Text fw={600} fz={u(17)}>
              {t('browser.refusedTitle')}
            </Text>
            <Text c="dimmed" fz={u(14)}>
              {t('browser.refused', { site: title(url) })}
            </Text>
            <Button
              radius="xl"
              onClick={() => {
                clipboard.reset();
                void clipboard.copy(url);
              }}
            >
              {t('browser.copyLink')}
            </Button>
          </Stack>
        </Center>
      )}
      {overview ? (
        <PhoneScrollArea flex={1} mih={0}>
          <SimpleGrid cols={2} spacing={u(14)} p={u(16)}>
            {tabs.map((item) => (
              <Paper
                key={item.id}
                className={classes.card}
                data-selected={item === tab || undefined}
                radius="card"
              >
                <Group wrap="nowrap" gap={u(4)}>
                  <Text truncate flex={1} fz={u(14)}>
                    {title(address(item)) || t('browser.new')}
                  </Text>
                  <PillButton
                    icon="solar:close-circle-linear"
                    aria-label={t('common.close')}
                    onClick={() => remove(item.id)}
                  />
                </Group>
                <UnstyledButton
                  className={classes.preview}
                  aria-label={title(address(item)) || t('browser.home')}
                  onClick={() => choose(item.id)}
                >
                  {address(item) ? tile(address(item)) : <Icon icon="solar:global-linear" />}
                </UnstyledButton>
              </Paper>
            ))}
          </SimpleGrid>
        </PhoneScrollArea>
      ) : editing || !url || offline ? (
        <PhoneScrollArea flex={1} mih={0}>
          <Stack p={u(18)} gap={u(12)}>
            {editing ? (
              <>
                {invalid && (
                  <Text c="red" role="alert">
                    {t('browser.invalid')}
                  </Text>
                )}
                {input.trim() && (
                  <Button variant="light" onClick={() => open(input)}>
                    {t('common.search')} · {input}
                  </Button>
                )}
                {suggestion.map((link) => row(link))}
              </>
            ) : offline && url ? (
              <Text ta="center">{t('signal.noConnection')}</Text>
            ) : (
              <>
                <Text className={classes.heading}>{t('browser.favorites')}</Text>
                <SimpleGrid cols={4} spacing={u(12)} mb={u(14)}>
                  {[...new Set([...favorites.map((f) => f.url), ...bookmarks])].map((link) => (
                    <UnstyledButton key={link} onClick={() => open(link)}>
                      <Stack align="center" gap={u(6)}>
                        {tile(link)}
                        <Text fz={u(12)} maw="100%" truncate opacity={0.74}>
                          {title(link)}
                        </Text>
                      </Stack>
                    </UnstyledButton>
                  ))}
                </SimpleGrid>
                <Text className={classes.heading}>{t('browser.recent')}</Text>
                {!history.length && (
                  <Text c="dimmed" fz={u(15)}>
                    {t('browser.empty')}
                  </Text>
                )}
                {history.slice(0, 8).map((h) => row(h.url))}
              </>
            )}
          </Stack>
        </PhoneScrollArea>
      ) : null}
      {overview ? (
        <Stack className={classes.bar}>
          <Group justify="space-between">
            <UnstyledButton c="blue" fz={u(15)} onClick={() => add(true)}>
              {t('browser.closeAll')}
            </UnstyledButton>
            <Text fz={u(16)}>
              {t('browser.tabs')} · {tabs.length}
            </Text>
            <PillButton
              icon="solar:add-circle-linear"
              aria-label={t('browser.new')}
              onClick={() => add()}
            />
          </Group>
          <Button radius="xl" onClick={() => showTabs(false)}>
            {t('common.done')}
          </Button>
        </Stack>
      ) : (
        bar
      )}
      <PhoneDrawer
        opened={!!sheet}
        onClose={close}
        title={t(sheet === 'library' ? 'browser.library' : 'browser.menu')}
        height={sheet === 'library' ? u(720) : 'auto'}
      >
        {sheet === 'library' ? (
          <Stack gap={u(14)}>
            <OffsetSegmentedControl
              data={['bookmarks', 'history'].map((value) => ({
                value,
                label: t('browser.' + value),
              }))}
              value={library}
              onChange={setLibrary}
            />
            {library === 'bookmarks' ? (
              bookmarks.length ? (
                bookmarks.map((link) => row(link, true))
              ) : (
                <Text ta="center">{t('browser.noBookmarks')}</Text>
              )
            ) : history.length ? (
              <>
                {[true, false].map((today) => {
                  const items = history.filter((h) => h.visited >= midnight === today);
                  return items.length ? (
                    <Stack key={String(today)} gap={u(6)}>
                      <Text fw={600}>{t(today ? 'browser.today' : 'browser.earlier')}</Text>
                      {items.map((h) => row(h.url))}
                    </Stack>
                  ) : null;
                })}
                <Button
                  color="red"
                  variant="light"
                  onClick={async () => {
                    if (
                      await openConfirmModal({
                        title: t('browser.clear'),
                        description: t('browser.confirm'),
                        danger: true,
                        confirmLabel: t('common.clear'),
                      })
                    ) {
                      setHistory([]);
                      notify('browser.cleared');
                    }
                  }}
                >
                  {t('browser.clear')}
                </Button>
              </>
            ) : (
              <Text ta="center">{t('browser.empty')}</Text>
            )}
          </Stack>
        ) : (
          <Stack gap={u(10)}>
            <Button
              disabled={!url}
              variant="light"
              onClick={() => {
                setBookmarks(saved ? bookmarks.filter((v) => v !== url) : [url, ...bookmarks]);
                close();
                notify(saved ? 'browser.removed' : 'browser.saved');
              }}
            >
              {t(saved ? 'browser.remove' : 'browser.bookmark')}
            </Button>
            <Button
              disabled={!url}
              variant="light"
              onClick={() => {
                clipboard.reset();
                void clipboard.copy(url);
                close();
              }}
            >
              {t('common.copy')}
            </Button>
            <Button
              disabled={!url}
              variant="light"
              onClick={() => {
                close();
                pickContact(async (contact) => {
                  const sent = await sendMessageTo(contact.number, url, 'text');
                  if (sent) notify('browser.sent');
                  return sent;
                });
              }}
            >
              {t('common.share')}
            </Button>
            {url && (
              <Text ta="center" c="dimmed" fz={u(13)}>
                {t('browser.blocked')}
              </Text>
            )}
          </Stack>
        )}
      </PhoneDrawer>
    </PhoneAppPage>
  );
}
