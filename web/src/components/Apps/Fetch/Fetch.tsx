import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Avatar,
  Button,
  Group,
  Menu,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  ThemeIcon,
  UnstyledButton,
} from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { settings } from '../../../publicConfig';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { CALL_GRADIENT, MESSAGE_GRADIENT, phoneLength as u } from '../../../theme/theme';
import { demoUsers, me } from '../../../utils/demoUser';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';
import { notifyAction } from '../../../utils/notify';
import { digitsOnly } from '../../../utils/phoneNumber';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { PaymentDrawer } from '../../PaymentDrawer/PaymentDrawer';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneNumber } from '../../PhoneNumber';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { PillSwitch } from '../../Switch/PillSwitch';
import { useAppActive } from '../appActive';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import { openMessageComposer } from '../Message/composeIntent';
import css from './Fetch.module.css';

type Post = {
  id: number;
  phone?: string | null;
  seller: string;
  title: string;
  description: string;
  price: number;
  category: string;
  photos: string[];
  calls: boolean;
  messages: boolean;
  created: number;
  mine: number;
  avatar?: string;
};
type Draft = Pick<Post, 'title' | 'description' | 'category' | 'photos' | 'calls' | 'messages'> & {
  id?: number;
  price: string;
};
type Request = { action?: 'save' | 'delete'; id?: number } & Partial<Omit<Draft, 'price'>> & {
    price?: number;
  };
type Result = { rows?: Post[]; error?: boolean; reason?: string };
type View = { screen: 'home' } | { screen: 'detail'; id: number } | { screen: 'editor' };

const options = settings.fetch;
const fee = options.fee,
  vat = Math.floor(fee * options.vat);
const ICONS: Record<string, string> = {
  vehicles: 'solar:wheel-bold',
  items: 'solar:box-bold',
  property: 'solar:home-2-bold',
  services: 'solar:case-round-bold',
  ads: 'solar:dialog-bold',
};
const categoryIcon = (id: string) => ICONS[id] ?? 'solar:tag-bold';
const money = (value: number) => settings.currency + value.toLocaleString();
const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });
const ago = (seconds: number) => {
  const minutes = Math.round((seconds - Date.now() / 1000) / 60);
  if (minutes > -60) return relative.format(Math.min(0, minutes), 'minute');
  if (minutes > -1440) return relative.format(Math.round(minutes / 60), 'hour');
  return minutes > -10080 ? relative.format(Math.round(minutes / 1440), 'day') : day(seconds);
};

const demo: Post[] = isEnvBrowser()
  ? [
      {
        id: 1,
        phone: demoUsers.taylor.number,
        seller: demoUsers.taylor.name,
        avatar: demoUsers.taylor.avatar,
        title: 'Pegasus Zentorno, full upgrades',
        description: 'Garage kept, new tyres, bulletproof glass. Test drive at Legion Square.',
        price: 185000,
        category: 'vehicles',
        photos: ['./img/backgrounds/sy_dune.webp', './img/backgrounds/sy_citrus.webp'],
        calls: true,
        messages: true,
        created: Math.floor(Date.now() / 1000) - 3600,
        mine: 0,
      },
      {
        id: 2,
        phone: demoUsers.jordan.number,
        seller: demoUsers.jordan.name,
        avatar: demoUsers.jordan.avatar,
        title: 'Vinewood Hills apartment',
        description: 'Two bedrooms with a pool and a city view.',
        price: 420000,
        category: 'property',
        photos: ['./img/backgrounds/sy_lagoon.webp'],
        calls: true,
        messages: false,
        created: Math.floor(Date.now() / 1000) - 86400,
        mine: 0,
      },
      {
        id: 3,
        phone: null,
        seller: demoUsers.mike.name,
        avatar: demoUsers.mike.avatar,
        title: 'Car wash, every Sunday',
        description: 'Hand wash and wax at the Strawberry garage.',
        price: 0,
        category: 'services',
        photos: [],
        calls: false,
        messages: false,
        created: Math.floor(Date.now() / 1000) - 7200,
        mine: 0,
      },
    ]
  : [];
function preview(input: Request): Result {
  const index = demo.findIndex((post) => post.id === input.id);
  if (input.action === 'delete' && index >= 0) demo.splice(index, 1);
  if (input.action === 'save') {
    const fields = {
      title: input.title ?? '',
      description: input.description ?? '',
      price: input.price ?? 0,
      category: input.category ?? 'items',
      photos: input.photos ?? [],
      calls: input.calls ?? true,
      messages: input.messages ?? true,
    };
    if (index >= 0) Object.assign(demo[index], fields);
    else
      demo.unshift({
        ...fields,
        id: Date.now(),
        phone: me.number,
        seller: me.name,
        avatar: me.avatar,
        created: Math.floor(Date.now() / 1000),
        mine: 1,
      });
  }
  return { rows: demo.map((post) => ({ ...post })) };
}

const blank = (): Draft => ({
  title: '',
  description: '',
  price: '',
  category: '',
  photos: [],
  calls: true,
  messages: true,
});

function SellerAvatar({ item, size }: { item: Post; size: number }) {
  const { phoneAccount } = usePhoneUiConfigStore();
  const photo = item.mine ? phoneAccount.avatar : item.avatar;
  return (
    <Avatar
      src={photo?.trim() || settings.defaultProfilePhoto}
      radius="xl"
      size={u(size)}
      className={css.avatar}
    >
      {item.seller.charAt(0)}
    </Avatar>
  );
}

export default function Fetch() {
  const { t } = useLocales();
  const active = useAppActive();
  const { openConfirmModal } = usePhoneModal();
  const nav = useStackNav<View>({ screen: 'home' });
  const view = nav.current;
  const [posts, setPosts] = useState<Post[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState<Draft>(blank);
  const [cover, setCover] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [paying, setPaying] = useState(false);
  const [player, setPlayer] = useState('');
  const [slides, setSlides] = useState<Record<number, number>>({});

  async function call(input: Request = {}) {
    const result = await fetchNui<Result>(
      'fetch:list',
      input,
      isEnvBrowser() ? preview(input) : undefined
    ).catch((): Result => ({ error: true }));
    // An empty Lua table arrives as {}, not [].
    if (Array.isArray(result.rows))
      setPosts(result.rows.map((p) => ({ ...p, photos: Array.isArray(p.photos) ? p.photos : [] })));
    if (!input.action) setFailed(!!result.error);
    return result;
  }
  useEffect(() => {
    if (!active) return;
    void call();
    fetchNui<{ name: string }>('getPlayerName', {}, { name: '' })
      .then((r) => setPlayer(r?.name ?? ''))
      .catch(() => null);
  }, [active]);

  const post = view.screen === 'detail' ? posts.find((p) => p.id === view.id) : undefined;
  const valid = !!draft.title.trim() && !!draft.description.trim() && !!draft.category;

  function edit(from?: Post) {
    setDraft(from ? { ...from, price: from.price ? String(from.price) : '' } : blank());
    setCover(0);
    setError('');
    nav.push({ screen: 'editor' });
  }
  async function save() {
    const result = await call({
      ...draft,
      action: 'save',
      title: draft.title.trim(),
      description: draft.description.trim(),
      price: Number(draft.price) || 0,
    });
    if (result.error) return t(result.reason || 'fetch.saveFailed');
    notifyAction('fetch', t('apps.fetch'), t(draft.id ? 'fetch.updated' : 'fetch.posted'));
    nav.back();
  }
  async function submit() {
    if (!valid) return setError(t('fetch.missing'));
    if (!draft.id && fee + vat > 0) return setPaying(true);
    setBusy(true);
    setError((await save()) || '');
    setBusy(false);
  }
  async function remove(target: Post) {
    if (
      !(await openConfirmModal({
        title: t('common.deleteItem', { name: target.title }),
        description: t('fetch.confirmDelete'),
        confirmLabel: t('common.delete'),
      }))
    )
      return;
    if ((await call({ action: 'delete', id: target.id })).error) return;
    notifyAction('fetch', t('apps.fetch'), t('fetch.deleted'));
    nav.back();
  }
  async function phoneSeller(target: Post) {
    if (!target.phone) return;
    const reply = await fetchNui<{ CanCall?: boolean; IsOnline?: boolean; InCall?: boolean }>(
      'CallContact',
      { ContactData: { name: target.seller, number: digitsOnly(target.phone) }, Anonymous: false },
      { CanCall: true, IsOnline: true, InCall: false }
    ).catch(() => ({}) as { CanCall?: boolean; IsOnline?: boolean; InCall?: boolean });
    if (reply.InCall) setError(t('phone.alreadyInCall'));
    else if (!reply.IsOnline) setError(t('phone.numberOffline'));
    else if (!reply.CanCall) setError(t('phone.unableToCall'));
  }
  const textSeller = (target: Post) =>
    openMessageComposer({
      targetPhone: target.phone!,
      message: t('fetch.askAbout', { title: target.title }),
    });
  const reach = (item: Post) => ({
    canCall: !item.mine && item.calls && !!item.phone,
    canText: !item.mine && item.messages && !!item.phone,
  });

  function open(item: Post) {
    setCover(0);
    setError('');
    nav.push({ screen: 'detail', id: item.id });
  }
  const price = (item: Post) => (item.price ? money(item.price) : t('fetch.free'));
  function card(item: Post) {
    const count = item.photos.length;
    const at = Math.min(slides[item.id] ?? 0, Math.max(0, count - 1));
    const slide = (step: number) =>
      setSlides({ ...slides, [item.id]: (at + step + count) % count });
    const { canCall, canText } = reach(item);
    return (
      <article key={item.id} className={css.post}>
        <div className={css.media} onClick={() => open(item)}>
          {count ? (
            <img src={item.photos[at]} alt="" />
          ) : (
            <Icon icon={categoryIcon(item.category)} width="3.2em" />
          )}
          <span className={css.tag} data-side="left">
            <Icon icon={categoryIcon(item.category)} />
            {t(`fetch.category.${item.category}`)}
          </span>
          {count > 1 && (
            <>
              <span className={css.tag} data-side="right">
                <Icon icon="solar:gallery-bold" />
                {at + 1}/{count}
              </span>
              {(
                [
                  [-1, 'left', 'solar:alt-arrow-left-linear', 'fetch.previousPhoto'],
                  [1, 'right', 'solar:alt-arrow-right-linear', 'fetch.nextPhoto'],
                ] as const
              ).map(([step, side, icon, label]) => (
                <UnstyledButton
                  key={side}
                  className={css.arrow}
                  data-side={side}
                  aria-label={t(label)}
                  onClick={(e) => {
                    e.stopPropagation();
                    slide(step);
                  }}
                >
                  <Icon icon={icon} />
                </UnstyledButton>
              ))}
              <span className={css.dots}>
                {item.photos.map((src, i) => (
                  <i key={`${src}-${i}`} data-on={i === at || undefined} />
                ))}
              </span>
            </>
          )}
        </div>
        <UnstyledButton className={css.postBody} onClick={() => open(item)}>
          <Text className={css.postPrice}>{price(item)}</Text>
          <Text fw={700} fz={u(16)} lh={1.3}>
            {item.title}
          </Text>
          <Text c="dimmed" fz={u(14)} lh={1.45} lineClamp={2}>
            {item.description}
          </Text>
        </UnstyledButton>
        <Group className={css.postFoot} wrap="nowrap" gap={u(10)}>
          <SellerAvatar item={item} size={40} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <Text fw={700} fz={u(14.5)} truncate>
              {item.seller}
            </Text>
            <Text c="dimmed" fz={u(12.5)}>
              {ago(item.created)}
            </Text>
          </div>
          {!!item.mine && (
            <ActionIcon
              size={u(40)}
              radius="xl"
              variant="light"
              color="red"
              aria-label={t('common.delete')}
              onClick={() => void remove(item)}
            >
              <Icon icon="solar:trash-bin-trash-bold" />
            </ActionIcon>
          )}
          {canText && (
            <ActionIcon
              size={u(40)}
              radius="xl"
              variant="gradient"
              gradient={MESSAGE_GRADIENT}
              aria-label={t('fetch.message')}
              onClick={() => textSeller(item)}
            >
              <Icon icon="solar:chat-round-dots-bold" />
            </ActionIcon>
          )}
          {canCall && (
            <ActionIcon
              size={u(40)}
              radius="xl"
              variant="gradient"
              gradient={CALL_GRADIENT}
              aria-label={t('fetch.call')}
              onClick={() => void phoneSeller(item)}
            >
              <Icon icon="solar:phone-bold" />
            </ActionIcon>
          )}
        </Group>
      </article>
    );
  }
  // Rendered in place so the menu stays inside the phone screen.
  function categoryMenu(value: string, pick: (id: string) => void) {
    const name = (id: string) => t(id ? `fetch.category.${id}` : 'fetch.all');
    const icon = (id: string) => (id ? categoryIcon(id) : 'solar:widget-bold');
    return (
      <Menu position="bottom-end" withinPortal={false} width={u(190)}>
        <Menu.Target>
          <PillButton icon={icon(value)}>
            {name(value)}
            <Icon icon="solar:alt-arrow-down-linear" aria-hidden />
          </PillButton>
        </Menu.Target>
        <Menu.Dropdown>
          {['', ...options.categories].map((id) => (
            <Menu.Item
              key={id || 'all'}
              leftSection={<Icon icon={icon(id)} />}
              rightSection={value === id ? <Icon icon="mdi:check" aria-hidden /> : undefined}
              onClick={() => pick(id)}
            >
              {name(id)}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
    );
  }
  function list(mine: boolean) {
    const words = query.trim().toLocaleLowerCase();
    const shown = posts.filter(
      (p) =>
        (!mine || !!p.mine) &&
        (mine || !filter || p.category === filter) &&
        (!words || `${p.title} ${p.description}`.toLocaleLowerCase().includes(words))
    );
    return (
      <PhoneScrollArea h="100%">
        <Stack gap={u(16)} px={u(18)} pt={u(8)} pb={u(112)}>
          <Group justify="space-between" wrap="nowrap" gap={u(8)}>
            <Text fw={800} fz={u(32)} lh={1.1} truncate>
              {t(mine ? 'fetch.myPosts' : 'apps.fetch')}
            </Text>
            <Group gap={u(8)} wrap="nowrap">
              {!mine && categoryMenu(filter, setFilter)}
              <PillButton
                icon="solar:add-circle-bold"
                accent
                aria-label={t('fetch.createPost')}
                onClick={() => edit()}
              />
            </Group>
          </Group>
          {failed && <Text c="red">{t('fetch.loadFailed')}</Text>}
          {error && view.screen === 'home' && (
            <Text role="alert" c="red" fz={u(14)}>
              {error}
            </Text>
          )}
          {!shown.length ? (
            <Stack align="center" gap={u(12)} py={u(60)}>
              <Text fz={u(15)} c="dimmed" ta="center">
                {t(mine ? 'fetch.noMine' : 'fetch.empty')}
              </Text>
              {mine && (
                <Button radius="xl" color="var(--fetch)" onClick={() => edit()}>
                  {t('fetch.createPost')}
                </Button>
              )}
            </Stack>
          ) : (
            shown.map(card)
          )}
        </Stack>
      </PhoneScrollArea>
    );
  }

  function photos(list: string[], editable: boolean) {
    const at = Math.min(cover, Math.max(0, list.length - 1));
    const set = (photos: string[]) => setDraft({ ...draft, photos });
    return (
      <Stack gap={u(10)}>
        <div className={css.cover}>
          <img src={list[at]} alt="" />
          {!editable && list.length > 1 && (
            <span className={css.dots}>
              {list.map((src, i) => (
                <i key={`${src}-${i}`} data-on={i === at || undefined} />
              ))}
            </span>
          )}
          {editable && (
            <>
              <UnstyledButton
                className={css.coverTag}
                disabled={at === 0}
                onClick={() => {
                  set([list[at], ...list.filter((_, i) => i !== at)]);
                  setCover(0);
                }}
              >
                <Icon icon="solar:star-bold" />
                {t(at === 0 ? 'fetch.cover' : 'fetch.setCover')}
              </UnstyledButton>
              <UnstyledButton
                className={css.coverRemove}
                aria-label={t('common.delete')}
                onClick={() => set(list.filter((_, i) => i !== at))}
              >
                <Icon icon="solar:close-circle-bold" width="1.6em" />
              </UnstyledButton>
            </>
          )}
        </div>
        {(list.length > 1 || editable) && (
          <div className={css.thumbs}>
            {list.map((src, i) => (
              <UnstyledButton
                key={`${src}-${i}`}
                className={css.mini}
                data-on={i === at || undefined}
                onClick={() => setCover(i)}
              >
                <img src={src} alt="" />
              </UnstyledButton>
            ))}
            {editable && list.length < options.maxPhotos && (
              <UnstyledButton className={css.mini} data-add onClick={() => setPicking(true)}>
                <Icon icon="solar:gallery-add-bold" width="1.5em" />
                {t('fetch.add')}
              </UnstyledButton>
            )}
          </div>
        )}
      </Stack>
    );
  }

  function detail(item: Post) {
    const { canCall, canText } = reach(item);
    return (
      <PhoneAppPage
        className={css.page}
        inlinePadding={18}
        header={<BackButton onClick={nav.back} />}
        footer={
          <Stack gap={u(8)} className={css.foot}>
            {error && (
              <Text role="alert" c="red" fz={u(14)}>
                {error}
              </Text>
            )}
            {item.mine ? (
              <Group gap={u(10)} grow>
                <Button
                  h={u(52)}
                  radius="xl"
                  variant="light"
                  color="red"
                  onClick={() => void remove(item)}
                >
                  {t('common.delete')}
                </Button>
                <Button h={u(52)} radius="xl" color="var(--fetch)" onClick={() => edit(item)}>
                  {t('fetch.editPost')}
                </Button>
              </Group>
            ) : canCall || canText ? (
              <Group gap={u(10)} grow>
                {canCall && (
                  <Button
                    h={u(52)}
                    radius="xl"
                    variant="gradient"
                    gradient={CALL_GRADIENT}
                    leftSection={<Icon icon="solar:phone-bold" />}
                    onClick={() => void phoneSeller(item)}
                  >
                    {t('fetch.call')}
                  </Button>
                )}
                {canText && (
                  <Button
                    h={u(52)}
                    radius="xl"
                    variant="gradient"
                    gradient={MESSAGE_GRADIENT}
                    leftSection={<Icon icon="solar:chat-round-dots-bold" />}
                    onClick={() => textSeller(item)}
                  >
                    {t('fetch.message')}
                  </Button>
                )}
              </Group>
            ) : (
              <Text ta="center" c="dimmed" fz={u(14)}>
                {t('fetch.noContact')}
              </Text>
            )}
          </Stack>
        }
      >
        <Stack gap={u(16)} pb={u(110)}>
          {item.photos.length ? (
            photos(item.photos, false)
          ) : (
            <div className={css.cover} data-empty>
              <Icon icon={categoryIcon(item.category)} width="4em" />
            </div>
          )}
          <div>
            <Group justify="space-between" wrap="nowrap" align="center">
              <Text className={css.bigPrice}>{price(item)}</Text>
              <span className={css.chip}>
                <Icon icon={categoryIcon(item.category)} />
                {t(`fetch.category.${item.category}`)}
              </span>
            </Group>
            <Text fw={750} fz={u(22)} lh={1.25} mt={u(4)}>
              {item.title}
            </Text>
            <Text className={css.meta} fz={u(13)} mt={u(6)}>
              {ago(item.created)}
            </Text>
          </div>
          <div className={css.group}>
            <Group gap={u(12)} wrap="nowrap">
              <SellerAvatar item={item} size={48} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Text c="dimmed" fz={u(12)} fw={600}>
                  {t('fetch.seller')}
                </Text>
                <Text fw={700} fz={u(16)} truncate>
                  {item.seller}
                </Text>
                {item.phone && (
                  <Text c="dimmed" fz={u(13)}>
                    <PhoneNumber value={item.phone} />
                  </Text>
                )}
              </div>
            </Group>
          </div>
          <div className={css.group}>
            <Text className={css.label}>{t('fetch.description')}</Text>
            <Text fz={u(15)} lh={1.55} c="var(--fetch-body)" style={{ whiteSpace: 'pre-wrap' }}>
              {item.description}
            </Text>
          </div>
        </Stack>
      </PhoneAppPage>
    );
  }

  function editor() {
    const toggle = (key: 'calls' | 'messages', icon: string) => (
      <Group className={css.row} wrap="nowrap" gap={u(12)}>
        {key === 'calls' ? (
          <ThemeIcon size={'lg'} radius="xl" variant="gradient" gradient={CALL_GRADIENT}>
            <Icon icon={icon} width={26} />
          </ThemeIcon>
        ) : (
          <ThemeIcon size={'lg'} radius="xl" variant="gradient" gradient={MESSAGE_GRADIENT}>
            <Icon icon={icon} width={26} />
          </ThemeIcon>
        )}

        <div style={{ flex: 1 }}>
          <Text fw={600} fz={u(15)}>
            {t(`fetch.${key}`)}
          </Text>
          <Text c="dimmed" fz={u(12.5)}>
            {t(`fetch.${key}Sub`)}
          </Text>
        </div>
        <PillSwitch
          aria-label={t(`fetch.${key}`)}
          checked={draft[key]}
          onChange={(e) => setDraft({ ...draft, [key]: e.currentTarget.checked })}
        />
      </Group>
    );
    return (
      <PhoneAppPage
        className={css.page}
        inlinePadding={18}
        header={
          <Group justify="space-between" wrap="nowrap">
            <BackButton onClick={nav.back} />
            <Text fw={700} fz={u(17)}>
              {t(draft.id ? 'fetch.editPost' : 'fetch.createPost')}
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
              color="var(--fetch)"
              fz={u(17)}
              loading={busy}
              disabled={!valid}
              onClick={() => void submit()}
            >
              {draft.id
                ? t('common.save')
                : fee + vat > 0
                  ? t('fetch.postFor', { amount: money(fee + vat) })
                  : t('fetch.post')}
            </Button>
          </Stack>
        }
      >
        <Stack gap={u(22)} pb={u(120)}>
          <section className={css.panel}>
            <Text className={css.label}>
              {t('fetch.photos')}
              {draft.photos.length > 0 && (
                <span>
                  {draft.photos.length}/{options.maxPhotos}
                </span>
              )}
            </Text>
            {draft.photos.length ? (
              photos(draft.photos, true)
            ) : (
              <UnstyledButton className={css.drop} onClick={() => setPicking(true)}>
                <ThemeIcon
                  size={u(56)}
                  radius={u(16)}
                  variant="gradient"
                  gradient={MESSAGE_GRADIENT}
                  mb={u(8)}
                >
                  <Icon icon="solar:gallery-add-bold" style={{ fontSize: u(30) }} />
                </ThemeIcon>
                <Text fw={650} fz={u(16)} c="inherit">
                  {t('fetch.addPhotos')}
                </Text>
                <Text c="dimmed" fz={u(13)}>
                  {t('fetch.addPhotosSub', { count: options.maxPhotos })}
                </Text>
              </UnstyledButton>
            )}
          </section>
          <section className={css.panel}>
            <Text className={css.label}>{t('fetch.details')}</Text>
            <Stack gap={u(10)}>
              <TextInput
                aria-label={t('fetch.title')}
                placeholder={t('fetch.titlePlaceholder')}
                maxLength={80}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.currentTarget.value })}
              />
              <Textarea
                aria-label={t('fetch.description')}
                placeholder={t('fetch.descriptionPlaceholder')}
                maxLength={2000}
                autosize
                minRows={4}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.currentTarget.value })}
              />
            </Stack>
          </section>
          <section className={css.panel}>
            <Text className={css.label}>{t('fetch.price')}</Text>
            <TextInput
              aria-label={t('fetch.price')}
              inputMode="numeric"
              placeholder="0"
              leftSection={settings.currency}
              value={draft.price ? Number(draft.price).toLocaleString() : ''}
              onChange={(e) =>
                setDraft({ ...draft, price: digitsOnly(e.currentTarget.value).slice(0, 9) })
              }
            />
            <Text c="dimmed" fz={u(12.5)} mt={u(6)}>
              {t('fetch.priceHint')}
            </Text>
          </section>
          <section className={css.panel}>
            <Text className={css.label}>{t('fetch.categoryLabel')}</Text>
            <Select
              aria-label={t('fetch.categoryLabel')}
              placeholder={t('fetch.chooseCategory')}
              data={options.categories.map((id) => ({
                value: id,
                label: t(`fetch.category.${id}`),
              }))}
              value={draft.category || null}
              onChange={(category) => setDraft({ ...draft, category: category ?? '' })}
              allowDeselect={false}
              leftSection={
                <Icon icon={draft.category ? categoryIcon(draft.category) : 'solar:tag-bold'} />
              }
              renderOption={({ option }) => (
                <Group gap={u(8)} wrap="nowrap">
                  <Icon icon={categoryIcon(option.value)} />
                  {option.label}
                </Group>
              )}
              comboboxProps={{ withinPortal: false }}
            />
          </section>
          <section className={css.panel}>
            <Text className={css.label}>{t('fetch.contact')}</Text>
            <div>
              {toggle('calls', 'solar:phone-bold')}
              {toggle('messages', 'solar:chat-round-dots-bold')}
            </div>
          </section>
        </Stack>
      </PhoneAppPage>
    );
  }

  const subpage = view.screen === 'editor' ? editor() : post ? detail(post) : undefined;
  return (
    <div className={css.root}>
      <AppTemplate
        subpage={subpage}
        hideDock={!!subpage}
        onExitSubpage={nav.back}
        tabs={createAppTabs([
          {
            label: t('fetch.browse'),
            icon: 'solar:bag-4-bold',
            fullHeight: true,
            panel: list(false),
          },
          {
            label: t('fetch.myPosts'),
            icon: 'solar:user-bold',
            fullHeight: true,
            panel: list(true),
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
          background: 'var(--fetch-bg)',
          styles: subpage ? { root: { paddingTop: 0 }, content: { padding: 0 } } : undefined,
        }}
      />
      {picking && (
        <GalleryPicker
          imagesOnly
          max={options.maxPhotos - draft.photos.length}
          exclude={draft.photos}
          onClose={() => setPicking(false)}
          onAdd={(items) => {
            setDraft({ ...draft, photos: [...draft.photos, ...items.map((i) => i.src)] });
            setPicking(false);
          }}
        />
      )}
      <PaymentDrawer
        opened={paying}
        onClose={() => setPaying(false)}
        accountName={player || t('apps.fetch')}
        items={[
          { label: t('fetch.postFee'), amount: fee },
          { label: t('fetch.vat'), amount: vat },
        ]}
        onConfirm={save}
      />
    </div>
  );
}
