import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Avatar,
  Button,
  Group,
  Stack,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { settings } from '../../../publicConfig';
import { phoneLength as u } from '../../../theme/theme';
import { notifyAction } from '../../../utils/notify';
import { shortDay, timeAgo } from '../../../utils/timeAgo';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { PillSwitch } from '../../Switch/PillSwitch';
import { useAppActive } from '../appActive';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import { parse } from '../Music/api';
import { request, type Article, type Draft, type Request } from './api';
import css from './News.module.css';

type View = { screen: 'home' } | { screen: 'article'; id: number } | { screen: 'editor' };

const blank = (): Draft => ({ title: '', body: '', photos: [], video: '', breaking: false });
const videoId = (link: string) => parse(link)?.video;
const cover = (a: Article) =>
  a.photos[0] ?? (a.video ? `https://i.ytimg.com/vi/${a.video}/hqdefault.jpg` : undefined);

export default function News() {
  const { t } = useLocales();
  const tr = (key: string, values?: Record<string, string | number>) => t('news.' + key, values);
  const active = useAppActive();
  const { openConfirmModal } = usePhoneModal();
  const nav = useStackNav<View>({ screen: 'home' });
  const view = nav.current;
  const [articles, setArticles] = useState<Article[]>([]);
  const [canPost, setCanPost] = useState(false);
  const [maxPhotos, setMaxPhotos] = useState(4);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft>(blank);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);

  async function call(input: Request = {}) {
    const result = await request(input);
    // An empty Lua table arrives as {}, not [].
    if (Array.isArray(result.articles))
      setArticles(
        result.articles.map((a) => ({ ...a, photos: Array.isArray(a.photos) ? a.photos : [] }))
      );
    if (result.canPost !== undefined) setCanPost(result.canPost);
    if (result.maxPhotos) setMaxPhotos(result.maxPhotos);
    if (!input.action) setFailed(!!result.error && !result.articles);
    return result;
  }
  useEffect(() => {
    if (active) void call();
  }, [active]);

  const article = view.screen === 'article' ? articles.find((a) => a.id === view.id) : undefined;
  const link = draft.video.trim();
  const badVideo = !!link && !videoId(link);
  const valid = !!draft.title.trim() && !!draft.body.trim() && !badVideo;

  function open(item: Article) {
    nav.push({ screen: 'article', id: item.id });
    void call({ action: 'view', id: item.id });
  }
  function edit(from?: Article) {
    setDraft(
      from ? { ...from, video: from.video ? 'https://youtu.be/' + from.video : '' } : blank()
    );
    setError('');
    nav.push({ screen: 'editor' });
  }
  async function publish() {
    if (!valid) return;
    setBusy(true);
    const result = await call({
      ...draft,
      action: 'save',
      title: draft.title.trim(),
      body: draft.body.trim(),
      video: videoId(link),
    });
    setBusy(false);
    if (result.error) return setError(t(result.reason || 'news.saveFailed'));
    notifyAction('news', t('apps.news'), tr(draft.id ? 'updated' : 'published'));
    nav.back();
  }
  async function remove(item: Article) {
    const confirmed = await openConfirmModal({
      title: t('common.deleteItem', { name: item.title }),
      description: tr('confirmDelete'),
      confirmLabel: t('common.delete'),
    });
    if (!confirmed || (await call({ action: 'delete', id: item.id })).error) return;
    notifyAction('news', t('apps.news'), tr('deleted'));
    nav.back();
  }

  function byline(item: Article, size: number) {
    return (
      <Group gap={u(8)} wrap="nowrap" className={css.byline}>
        <Avatar src={item.avatar || settings.defaultProfilePhoto} size={u(size)} radius="xl">
          {item.author.charAt(0)}
        </Avatar>
        <Text fz={u(13)} fw={600} truncate>
          {item.author}
        </Text>
        <Text fz={u(13)} className={css.meta} style={{ flexShrink: 0 }}>
          · {timeAgo(item.created)}
        </Text>
      </Group>
    );
  }
  const counts = (item: Article) => (
    <Group gap={u(12)} className={css.meta} fz={u(12.5)} wrap="nowrap">
      <span className={css.count} data-on={item.liked || undefined}>
        <Icon icon={item.liked ? 'solar:heart-bold' : 'solar:heart-linear'} />
        {item.likes}
      </span>
      <span className={css.count}>
        <Icon icon="solar:eye-linear" />
        {item.views}
      </span>
    </Group>
  );
  const breakingTag = <span className={css.tag}>{tr('breakingTag')}</span>;

  function row(item: Article) {
    const image = cover(item);
    return (
      <UnstyledButton key={item.id} className={css.row} onClick={() => open(item)}>
        <Stack gap={u(6)} style={{ flex: 1, minWidth: 0 }}>
          {item.breaking && breakingTag}
          <Text className={css.headline} fz={u(17)} lineClamp={3}>
            {item.title}
          </Text>
          <Group justify="space-between" wrap="nowrap" gap={u(8)}>
            <Text fz={u(12.5)} className={css.meta} truncate>
              {item.author} · {timeAgo(item.created)}
            </Text>
            {counts(item)}
          </Group>
        </Stack>
        {image && (
          <div className={css.thumb}>
            <img src={image} alt="" />
            {!item.photos.length && <Icon icon="solar:play-bold" className={css.play} />}
          </div>
        )}
      </UnstyledButton>
    );
  }

  function feed(mine: boolean) {
    const words = query.trim().toLocaleLowerCase();
    const shown = articles.filter(
      (a) =>
        (!mine || a.mine) &&
        (!words || `${a.title} ${a.body} ${a.author}`.toLocaleLowerCase().includes(words))
    );
    const [top, ...rest] = mine || words ? [undefined, ...shown] : shown;
    const alert =
      !mine && articles.find((a) => a.breaking && Date.now() / 1000 - a.created < 86400);
    return (
      <PhoneScrollArea h="100%">
        <Stack gap={u(18)} px={u(18)} pt={u(8)} pb={u(112)}>
          <Group justify="space-between" wrap="nowrap" align="flex-end">
            <div style={{ minWidth: 0 }}>
              <Text className={css.masthead}>{mine ? tr('mine') : t('apps.news')}</Text>
              <Text fz={u(13)} className={css.meta} mt={u(2)}>
                {tr('edition')} · {shortDay(Date.now() / 1000)} ·{' '}
                {shown.length === 1 ? tr('oneStory') : tr('stories', { count: shown.length })}
              </Text>
            </div>
            {canPost && (
              <PillButton
                icon="solar:pen-new-square-bold"
                accent
                aria-label={tr('write')}
                onClick={() => edit()}
              />
            )}
          </Group>
          {failed && <Text c="red">{tr('loadFailed')}</Text>}
          {alert && alert !== top && (
            <UnstyledButton className={css.alert} onClick={() => open(alert)}>
              <Icon icon="solar:danger-triangle-bold" />
              <Text fz={u(14)} fw={650} truncate>
                {tr('breaking')}: {alert.title}
              </Text>
            </UnstyledButton>
          )}
          {top && (
            <UnstyledButton className={css.top} onClick={() => open(top)}>
              <div className={css.topImage}>
                {cover(top) ? (
                  <img src={cover(top)} alt="" />
                ) : (
                  <Icon icon="solar:document-text-bold" />
                )}
                <span className={css.tag} data-float>
                  {top.breaking ? tr('breakingTag') : tr('topStory')}
                </span>
              </div>
              <Stack gap={u(8)} p={u(16)}>
                <Text className={css.headline} fz={u(23)}>
                  {top.title}
                </Text>
                <Text fz={u(14)} lh={1.5} lineClamp={2} className={css.excerpt}>
                  {top.body}
                </Text>
                <Group justify="space-between" wrap="nowrap">
                  {byline(top, 28)}
                  {counts(top)}
                </Group>
              </Stack>
            </UnstyledButton>
          )}
          {rest.length > 0 && (
            <Stack gap={0}>
              {!mine && !words && <Text className={css.section}>{tr('latest')}</Text>}
              {rest.map((a) => a && row(a))}
            </Stack>
          )}
          {!shown.length && !failed && (
            <Stack align="center" gap={u(6)} py={u(60)}>
              <Icon icon="solar:document-text-linear" className={css.meta} width={u(44)} />
              <Text fw={650} fz={u(16)}>
                {words ? tr('noResults') : mine ? tr('noMine') : tr('empty')}
              </Text>
              {!mine && !words && (
                <Text c="dimmed" fz={u(13.5)} ta="center">
                  {tr('emptySub')}
                </Text>
              )}
            </Stack>
          )}
        </Stack>
      </PhoneScrollArea>
    );
  }

  function reader(item: Article) {
    return (
      <PhoneAppPage
        className={css.page}
        inlinePadding={18}
        header={
          <Group justify="space-between" wrap="nowrap">
            <BackButton onClick={nav.back} />
            {item.mine && (
              <Group gap={u(8)} wrap="nowrap">
                <PillButton
                  icon="solar:trash-bin-trash-bold"
                  aria-label={t('common.delete')}
                  onClick={() => void remove(item)}
                />
                <PillButton icon="solar:pen-bold" onClick={() => edit(item)}>
                  {t('common.edit')}
                </PillButton>
              </Group>
            )}
          </Group>
        }
        footer={
          <Group className={css.foot} justify="space-between" wrap="nowrap">
            <PillButton
              icon={item.liked ? 'solar:heart-bold' : 'solar:heart-linear'}
              accent={item.liked}
              aria-pressed={item.liked}
              onClick={() => void call({ action: 'like', id: item.id })}
            >
              {tr('likes', { count: item.likes })}
            </PillButton>
            <Text fz={u(13)} className={css.meta}>
              {tr('views', { count: item.views })}
            </Text>
          </Group>
        }
      >
        <Stack gap={u(16)} pb={u(110)}>
          <Stack gap={u(10)}>
            {item.breaking && breakingTag}
            <Text component="h1" className={css.headline} fz={u(27)} m={0}>
              {item.title}
            </Text>
            {byline(item, 32)}
          </Stack>
          {item.photos[0] && <img className={css.photo} src={item.photos[0]} alt="" />}
          {item.video && (
            <iframe
              className={css.video}
              src={`https://www.youtube-nocookie.com/embed/${item.video}`}
              title={tr('video')}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          )}
          <Text fz={u(16)} lh={1.65} className={css.body}>
            {item.body}
          </Text>
          {item.photos.slice(1).map((src, i) => (
            <img key={`${src}-${i}`} className={css.photo} src={src} alt="" />
          ))}
        </Stack>
      </PhoneAppPage>
    );
  }

  function editor() {
    const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
    return (
      <PhoneAppPage
        className={css.page}
        inlinePadding={18}
        header={
          <Group justify="space-between" wrap="nowrap">
            <BackButton onClick={nav.back} />
            <Text fw={700} fz={u(17)}>
              {tr(draft.id ? 'editStory' : 'write')}
            </Text>
            <span style={{ width: u(44) }} />
          </Group>
        }
        footer={
          <Stack gap={u(8)} className={css.foot}>
            {error && (
              <Text role="alert" c="red" fz={u(14)}>
                {error}
              </Text>
            )}
            <Button
              fullWidth
              h={u(56)}
              radius="xl"
              color="var(--news)"
              fz={u(17)}
              loading={busy}
              disabled={!valid}
              onClick={() => void publish()}
            >
              {tr(draft.id ? 'update' : 'publish')}
            </Button>
          </Stack>
        }
      >
        <Stack gap={u(18)} pb={u(120)}>
          <section className={css.panel}>
            <Stack gap={u(10)}>
              <TextInput
                label={tr('headline')}
                placeholder={tr('headlinePh')}
                maxLength={120}
                value={draft.title}
                onChange={(e) => set({ title: e.currentTarget.value })}
              />
              <Textarea
                label={tr('bodyLabel')}
                placeholder={tr('bodyPh')}
                maxLength={8000}
                autosize
                minRows={7}
                value={draft.body}
                onChange={(e) => set({ body: e.currentTarget.value })}
              />
            </Stack>
          </section>
          <section className={css.panel}>
            <Text className={css.label}>
              {tr('photos')}
              <span>
                {draft.photos.length}/{maxPhotos}
              </span>
            </Text>
            <div className={css.thumbs}>
              {draft.photos.map((src, i) => (
                <UnstyledButton
                  key={`${src}-${i}`}
                  className={css.mini}
                  aria-label={tr('removePhoto')}
                  onClick={() => set({ photos: draft.photos.filter((_, n) => n !== i) })}
                >
                  <img src={src} alt="" />
                  <Icon icon="solar:close-circle-bold" className={css.miniRemove} />
                </UnstyledButton>
              ))}
              {draft.photos.length < maxPhotos && (
                <UnstyledButton className={css.mini} data-add onClick={() => setPicking(true)}>
                  <Icon icon="solar:gallery-add-bold" width="1.5em" />
                  {tr('add')}
                </UnstyledButton>
              )}
            </div>
          </section>
          <section className={css.panel}>
            <TextInput
              label={tr('video')}
              placeholder={tr('videoPh')}
              leftSection={<Icon icon="mdi:youtube" />}
              value={draft.video}
              error={badVideo && tr('invalidVideo')}
              onChange={(e) => set({ video: e.currentTarget.value })}
            />
          </section>
          {!draft.id && (
            <Group className={css.panel} wrap="nowrap" gap={u(12)}>
              <div style={{ flex: 1 }}>
                <Text fw={600} fz={u(15)}>
                  {tr('breakingSwitch')}
                </Text>
                <Text c="dimmed" fz={u(12.5)}>
                  {tr('breakingSub')}
                </Text>
              </div>
              <PillSwitch
                aria-label={tr('breakingSwitch')}
                checked={draft.breaking}
                onChange={(e) => set({ breaking: e.currentTarget.checked })}
              />
            </Group>
          )}
        </Stack>
      </PhoneAppPage>
    );
  }

  const subpage = view.screen === 'editor' ? editor() : article ? reader(article) : undefined;
  return (
    <div className={css.root}>
      <AppTemplate
        subpage={subpage}
        hideDock={!!subpage}
        onExitSubpage={nav.back}
        tabs={createAppTabs([
          {
            label: tr('today'),
            icon: 'solar:document-text-bold',
            fullHeight: true,
            panel: feed(false),
          },
          ...(canPost
            ? [{ label: tr('mine'), icon: 'solar:pen-bold', fullHeight: true, panel: feed(true) }]
            : []),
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
          background: 'var(--news-bg)',
          styles: subpage ? { root: { paddingTop: 0 }, content: { padding: 0 } } : undefined,
        }}
      />
      {picking && (
        <GalleryPicker
          imagesOnly
          max={maxPhotos - draft.photos.length}
          exclude={draft.photos}
          onClose={() => setPicking(false)}
          onAdd={(items) => {
            setDraft({ ...draft, photos: [...draft.photos, ...items.map((i) => i.src)] });
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}
