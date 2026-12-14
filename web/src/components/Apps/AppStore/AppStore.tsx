import { Suspense, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Image,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton } from '../../PillButton/PillButton';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import { appIcon, STORE_APPS, type StoreApp } from '../registry';
import { useStoreApps } from './useStoreApps';
import classes from './AppStore.module.css';

const INSTALL_DELAY_MS = 2000;

export default function AppStore() {
  const { t } = useLocales();
  const { storeApps, change } = useStoreApps();
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<StoreApp>();
  const [installing, setInstalling] = useState<string>();
  const [failed, setFailed] = useState<string>();
  const active = useRef<symbol | null>(null);
  async function install(app: StoreApp) {
    if (installing === app.id) {
      active.current = null;
      setInstalling(undefined);
      return;
    }
    if (active.current) return;
    const request = Symbol(app.id);
    active.current = request;
    setInstalling(app.id);
    setFailed(undefined);
    try {
      await Promise.all([
        app.load(),
        new Promise<void>((resolve) => window.setTimeout(resolve, INSTALL_DELAY_MS)),
      ]);
      if (active.current === request) await change(app.id, true);
    } catch {
      if (active.current === request) setFailed(app.id);
    } finally {
      if (active.current === request) {
        active.current = null;
        setInstalling(undefined);
      }
    }
  }
  const date = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date());
  const name = (app: StoreApp) => t(app.label);
  const open = (app: StoreApp) =>
    window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: app.id } }));
  function action(app: StoreApp) {
    const installed = storeApps.includes(app.id);
    const busy = installing === app.id;
    return (
      <Button
        radius={detail ? 'lg' : 'xl'}
        flex={detail ? 1 : undefined}
        h={detail ? u(50) : u(38)}
        disabled={!!installing && !busy && !installed}
        title={busy ? t('common.cancel') : undefined}
        leftSection={
          busy ? (
            <Loader
              type="oval"
              size={u(20)}
              color="currentColor"
              className={classes.installLoader}
            />
          ) : undefined
        }
        color={busy && !detail ? 'white' : 'blue'}
        variant={installed || busy ? 'light' : 'filled'}
        miw={u(76)}
        onClick={() => {
          if (installed) open(app);
          else void install(app);
        }}
      >
        {t(busy ? 'store.installing' : installed ? 'store.open' : 'store.get')}
      </Button>
    );
  }
  function feature(app: StoreApp) {
    return (
      <Box key={app.id} className={classes.feature} data-game={app.category === 'games'}>
        <UnstyledButton className={classes.cardLink} w="100%" onClick={() => setDetail(app)}>
          <Group justify="space-between" wrap="nowrap">
            <Stack gap={4}>
              <Text tt="uppercase" fw={700} fz={u(12)}>
                {t('store.featured')}
              </Text>
              <Text fw={800} fz={u(32)} lh={1.1}>
                {name(app)}
              </Text>
            </Stack>
            <Image src={appIcon(app.id)} w={u(94)} className={classes.art} alt="" />
          </Group>
          <Text fz={u(15)} mt={u(18)} mb={u(14)}>
            {t(app.description)}
          </Text>
        </UnstyledButton>
        <Group justify="space-between">
          {action(app)}
          <Text size="xs">{t('store.free')}</Text>
        </Group>
      </Box>
    );
  }
  function overview(app: StoreApp) {
    const installed = storeApps.includes(app.id);
    const facts = [
      ['category', t('store.' + app.category)],
      ['developer', app.developer],
      ['price', t('store.free')],
      [
        'status',
        t(
          installing === app.id
            ? 'store.installing'
            : installed
              ? 'store.installed'
              : 'store.available'
        ),
      ],
    ];
    const Preview = app.component;
    return (
      <PhoneAppPage
        inlinePadding={0}
        className={classes.overview}
        data-game={app.category === 'games'}
        header={
          <Box px={u(20)} py={u(8)}>
            <BackButton onClick={() => setDetail(undefined)} />
          </Box>
        }
      >
        <Box px={u(20)} pb={u(18)}>
          <Group wrap="nowrap" align="center" mt={u(92)}>
            <Image w={u(104)} src={appIcon(app.id)} alt="" />
            <Box>
              <Text fw={700} fz={u(28)}>
                {name(app)}
              </Text>
              <Text fz={u(14)} c="dimmed">
                {t('store.by', { developer: app.developer })}
              </Text>
            </Box>
          </Group>
        </Box>
        <Stack px={u(20)} gap={u(20)}>
          <Group wrap="nowrap" gap={u(10)}>
            {action(app)}
            {installed && (
              <ActionIcon
                color="red"
                variant="light"
                size={u(50)}
                radius="lg"
                aria-label={t('common.delete')}
                onClick={() => void change(app.id, false)}
              >
                <Icon icon="solar:trash-bin-trash-bold" />
              </ActionIcon>
            )}
          </Group>
          {failed === app.id && <Text c="red">{t('store.failed')}</Text>}
          <SimpleGrid cols={4} spacing={0} className={classes.facts}>
            {facts.map(([label, value]) => (
              <Box key={label} ta="center">
                <Text c="dimmed" tt="uppercase" fz={u(10)} fw={600}>
                  {t('store.' + label)}
                </Text>
                <Text mt={4} fz={u(13)} fw={600}>
                  {value}
                </Text>
              </Box>
            ))}
          </SimpleGrid>
          <Box>
            <Text fw={700} fz={u(21)}>
              {t('store.about')}
            </Text>
            <Text c="dimmed" fz={u(16)} mt="xs">
              {t(app.description)}
            </Text>
          </Box>
          <Text fw={700} fz={u(21)}>
            {t('store.preview')}
          </Text>
          <Box className={classes.preview} inert>
            <Suspense fallback={null}>
              <Preview />
            </Suspense>
          </Box>
        </Stack>
      </PhoneAppPage>
    );
  }
  function panel(games: boolean) {
    const filter = query.trim().toLocaleLowerCase();
    const featured = STORE_APPS.filter((app) => app.category === (games ? 'games' : 'apps'));
    const rows = filter
      ? STORE_APPS.filter((app) => name(app).toLocaleLowerCase().includes(filter))
      : [];
    return (
      <PhoneScrollArea h="100%">
        <Stack gap={u(16)} px={u(18)} pt={u(8)} pb={u(112)}>
          <Box>
            <Text size="xs" c="dimmed" fw={600} tt="uppercase">
              {date}
            </Text>
            <Text fw={800} fz={u(34)}>
              {t(filter ? 'common.search' : games ? 'store.games' : 'store.apps')}
            </Text>
          </Box>
          {!filter && featured.map(feature)}
          {failed && !filter && <Text c="red">{t('store.failed')}</Text>}
          {filter && !rows.length && (
            <Text ta="center" c="dimmed">
              {t('store.empty')}
            </Text>
          )}
          {rows.map((app) => (
            <Group key={app.id} wrap="nowrap" className={classes.row}>
              <UnstyledButton flex={1} onClick={() => setDetail(app)}>
                <Group wrap="nowrap">
                  <Image src={appIcon(app.id)} w={u(52)} alt="" />
                  <Text fw={600}>{name(app)}</Text>
                </Group>
              </UnstyledButton>
              {action(app)}
            </Group>
          ))}
        </Stack>
      </PhoneScrollArea>
    );
  }
  return (
    <AppTemplate
      subpage={detail ? overview(detail) : undefined}
      hideDock={!!detail}
      tabs={createAppTabs([
        {
          label: t('store.apps'),
          icon: 'solar:widget-bold',
          fullHeight: true,
          panel: panel(false),
        },
        {
          label: t('store.games'),
          icon: 'solar:gamepad-bold',
          fullHeight: true,
          panel: panel(true),
        },
      ])}
      dockSearch={{
        value: query,
        onChange: setQuery,
        placeholder: t('common.search'),
        onOpenChange: (open) => {
          if (!open) setQuery('');
        },
      }}
      pageProps={{
        inlinePadding: 0,
        styles: detail ? { root: { paddingTop: 0 }, content: { padding: 0 } } : undefined,
      }}
    />
  );
}
