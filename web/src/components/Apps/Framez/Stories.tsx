import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Box, Group, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { phoneLength as u } from '../../../theme/theme';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { useAppActive } from '../appActive';
import MessageAvatar from '../Message/MessageAvatar';
import { darkSheet } from './Account';
import { framez, samplePeople, type Person } from './api';
import NewPost from './NewPost';
import { Row } from './People';
import classes from './Framez.module.css';

export type Story = Person & {
  caption: string;
  date: number;
  storyId: number;
  src: string;
  kind: 'image' | 'video';
};
const viewed = new Map<number, Set<number>>();
export function seenBy(id: number) {
  if (!viewed.has(id)) {
    let ids: number[] = [];
    try {
      const saved = JSON.parse(localStorage.getItem('framez:seen:' + id) ?? '[]');
      if (Array.isArray(saved)) ids = saved.filter(Number.isSafeInteger);
    } catch {}
    viewed.set(id, new Set(ids));
  }
  return viewed.get(id)!;
}
export function markSeen(id: number, story: number) {
  const seen = seenBy(id);
  if (seen.has(story)) return;
  seen.add(story);
  try {
    localStorage.setItem('framez:seen:' + id, JSON.stringify([...seen].slice(-500)));
  } catch {}
}
export function viewedAll(stories: Story[], viewer: number, author: number) {
  const slides = stories.filter((s) => s.id === author);
  const seen = seenBy(viewer);
  return slides.length > 0 && slides.every((s) => seen.has(s.storyId));
}
/** The avatar ring: none without a story, grey once every slide is seen, else the gradient. */
export type StoryRing = 'none' | 'seen' | 'new';
export function storyRing(stories: Story[], viewer: number, author: number): StoryRing {
  if (!stories.some((s) => s.id === author)) return 'none';
  return viewedAll(stories, viewer, author) ? 'seen' : 'new';
}
export function Stories({
  me,
  live,
  show,
  offset,
  stories,
  setStories,
}: {
  stories: Story[];
  setStories: (stories: Story[]) => void;
  offset: { current: number };
  show: (items: Story[], start: number) => void;
  me: Person;
  live: (id?: number) => void;
}) {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();

  const [hosts, setHosts] = useState<Person[]>([]);
  const [revision, reload] = useState(0);
  const seen = seenBy(me.id);
  const drag = useRef<{ x: number; left: number; dragged: boolean } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (stories.length && viewport.current) viewport.current.scrollLeft = offset.current;
  }, [!!stories.length, offset]);
  const active = useAppActive();
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    async function load() {
      const r = await framez<{ stories: Story[]; live: Person[] }>(
        'stories',
        {},
        {
          ok: true,
          live: [samplePeople[2]],
          stories: samplePeople.flatMap((p) =>
            Array.from({ length: p.id === 2 ? 4 : 1 }, (_, i) => ({
              ...p,
              storyId: p.id * 10 + i,
              date: Math.floor(Date.now() / 1000) - 3600 * (i + 1),
              caption: ['Morning coffee', 'Workshop day', 'Back at it', 'Sunset drive'][i],
              src: i ? './img/backgrounds/b' + (i + 16) + '.png' : p.avatar!,
              kind: 'image',
            }))
          ),
        }
      );
      if (mounted && r.ok) {
        setStories(r.stories ?? []);
        setHosts(r.live ?? []);
      }
    }
    void load();
    const timer = setInterval(load, 25000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [active, revision, setStories]);
  const authors = new Map<number, Person>();
  authors.set(me.id, me);
  for (const p of [...hosts, ...stories]) if (!authors.has(p.id)) authors.set(p.id, p);
  function view(person: Person) {
    const items = Array.from(authors.keys())
      .filter((id) => (person.id === me.id ? id === me.id : id !== me.id))
      .flatMap((id) => stories.filter((s) => s.id === id).reverse());
    let start = items.findIndex((s) => s.id === person.id && !seen.has(s.storyId));
    if (start < 0) start = items.findIndex((s) => s.id === person.id);
    if (start < 0) return;
    if (person.id === me.id) closeDrawer();
    show(items, start);
  }
  function menu() {
    openDrawer({
      title: '',
      styles: darkSheet,
      withCloseButton: false,
      children: (
        <Stack gap={u(12)} pb={u(12)}>
          <Row
            person={{ ...me, username: me.displayName || me.username }}
            detail={'@' + me.username}
            onClick={() => openStory()}
          />
          <SimpleGrid cols={2} spacing={u(10)}>
            {['viewStory', 'addStory'].map((key, i) => (
              <UnstyledButton
                className={classes.card}
                key={key}
                p={u(14)}
                disabled={!i && !stories.some((s) => s.id === me.id)}
                onClick={() => (i ? openStory() : view(me))}
              >
                <ActionIcon
                  component="span"
                  bg="white"
                  c="black"
                  radius="md"
                  size={u(44)}
                  mb={u(22)}
                >
                  <Icon icon={i ? 'solar:gallery-add-bold' : 'solar:play-bold'} />
                </ActionIcon>
                <Text fw={650}>{t('framez.' + key)}</Text>
                <Text c="dimmed" fz={u(13)}>
                  {t('framez.' + key + 'Hint')}
                </Text>
              </UnstyledButton>
            ))}
          </SimpleGrid>
          <UnstyledButton
            className={classes.card}
            p={u(14)}
            onClick={() => {
              closeDrawer();
              live();
            }}
          >
            <Group>
              <ActionIcon component="span" size={u(44)} bg="#ed285c" radius="md">
                <Icon icon="lucide:radio" />
              </ActionIcon>
              <Stack gap={0}>
                <Text fw={650}>{t('framez.goLive')}</Text>
                <Text fz={u(13)} c="dimmed">
                  {t('framez.broadcast')}
                </Text>
              </Stack>
            </Group>
          </UnstyledButton>
        </Stack>
      ),
    });
  }
  function openStory() {
    openDrawer({
      title: t('framez.addStory'),
      styles: darkSheet,
      height: '80%',
      children: (
        <NewPost
          me={me}
          story
          onShared={() => {
            closeDrawer();
            reload((n) => n + 1);
          }}
        />
      ),
    });
  }
  return (
    <PhoneScrollArea
      scrollbars="x"
      className={classes.rail}
      viewportRef={viewport}
      viewportProps={{
        onScroll: (e) => {
          offset.current = e.currentTarget.scrollLeft;
        },
        onPointerDown: (e) => {
          drag.current =
            e.pointerType === 'mouse' && e.button === 0
              ? { x: e.clientX, left: e.currentTarget.scrollLeft, dragged: false }
              : null;
        },
        onPointerMove: (e) => {
          const state = drag.current;
          if (!state || !(e.buttons & 1)) return;
          const dx = e.clientX - state.x;
          if (!state.dragged && Math.abs(dx) < 5) return;
          if (!state.dragged) e.currentTarget.setPointerCapture(e.pointerId);
          state.dragged = true;
          e.currentTarget.scrollLeft = state.left - dx;
        },
        onPointerCancel: () => {
          drag.current = null;
        },
        onClickCapture: (e) => {
          if (e.detail && drag.current?.dragged) e.stopPropagation();
          drag.current = null;
        },
        onWheel: (e) => {
          if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
        },
      }}
    >
      <Group gap={u(14)} w="max-content" wrap="nowrap" px={u(16)} pt={u(4)} pb={u(18)}>
        {Array.from(authors.values()).map((p) => {
          const isLive = hosts.some((h) => h.id === p.id);
          return (
            <UnstyledButton
              pos="relative"
              key={p.id}
              className={classes.story}
              onClick={() => (p.id === me.id ? menu() : isLive ? live(p.id) : view(p))}
            >
              <Box
                className={classes.ring}
                data-story={isLive ? 'new' : storyRing(stories, me.id, p.id)}
              >
                <MessageAvatar src={p.avatar} size={66} name={p.username} />
              </Box>
              {isLive && (
                <Text component="span" className={classes.live}>
                  {t('framez.live')}
                </Text>
              )}
              <Text truncate fz={u(12)}>
                {p.id === me.id ? t('framez.yourStory') : p.username}
              </Text>
            </UnstyledButton>
          );
        })}
      </Group>
    </PhoneScrollArea>
  );
}
