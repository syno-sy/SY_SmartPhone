import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Button, ColorPicker } from '@mantine/core';
import { usePhoneTime } from '../../../../../hooks/usePhoneTime';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../../../providers/PhoneDrawerProvider';
import { updatePhoneUiConfig, usePhoneUiConfigStore } from '../../../../../stores/phoneUiConfig';
import { useWallpaperStore } from '../../../../../stores/wallpaper';
import { MESSAGE_GRADIENT } from '../../../../../theme/theme';
import { lockClockStyle } from '../../../../../utils/lockClock';
import { GalleryPicker } from '../../../../GalleryPicker/GalleryPicker';
import OffsetSegmentedControl from '../../../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../../../../PhoneAppPage/PhoneScrollArea';
import { EmojiPanel } from '../../../Message/ComposerExtras';
import { SettingsPage, SettingsSection } from '../../SettingsList';
import {
  colorWallpaper,
  emojiWallpaper,
  wallpaperKind,
  type EmojiLayout,
  type WallpaperFill,
} from './makeWallpaper';
import {
  ColorPresets,
  EmojiPresets,
  WallpaperCollections,
  WallpaperGradients,
  WallpaperMeshes,
  WallpaperSolids,
} from './WallpaperData';
import { WallpaperEditor, type EditorItem } from './WallpaperEditor';
import messageClasses from '../../../Message/Messages.module.css';
import classes from '../../Settings.module.css';

type Pick = (src: string) => void;

const FILLS: WallpaperFill[] = [...WallpaperSolids, ...WallpaperGradients];
const fillCss = (fill: WallpaperFill) =>
  typeof fill === 'string' ? fill : `linear-gradient(${fill[0]}, ${fill[1]})`;
const fillKey = (fill: WallpaperFill) => (typeof fill === 'string' ? fill : fill.join('-'));

/** The builders' confirm button. */
function UseButton({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  const { t } = useLocales();
  return (
    <Button
      radius="xl"
      size="md"
      fullWidth
      variant="gradient"
      gradient={MESSAGE_GRADIENT}
      disabled={disabled}
      onClick={onClick}
    >
      {t('settings.wpUse')}
    </Button>
  );
}

/** Round colour swatches; `selected` marks the chosen one. */
function Swatches({
  fills,
  selected,
  onPick,
}: {
  fills: readonly WallpaperFill[];
  selected?: WallpaperFill;
  onPick: (fill: WallpaperFill) => void;
}) {
  const { t } = useLocales();
  return (
    <div className={classes.wpSwatches}>
      {fills.map((fill) => (
        <button
          key={fillKey(fill)}
          type="button"
          className={classes.wpSwatch}
          data-on={(selected !== undefined && fillKey(selected) === fillKey(fill)) || undefined}
          style={{ background: fillCss(fill) }}
          aria-label={t('settings.wpColorName', { color: fillKey(fill) })}
          onClick={() => onPick(fill)}
        />
      ))}
    </div>
  );
}

/** Color > Customize: pick a solid, a gradient or any colour, then Use this. */
function ColorBuilder({ onPick }: { onPick: Pick }) {
  const { t } = useLocales();
  const [fill, setFill] = useState<WallpaperFill>(WallpaperGradients[0]);
  const [custom, setCustom] = useState('#5856d6');
  const src = useMemo(() => colorWallpaper(fill), [fill]);
  return (
    <div className={classes.wpBuilder}>
      <span className={classes.wpPreview} style={{ backgroundImage: `url(${src})` }} />
      <SettingsSection label={t('settings.wpSolids')}>
        <Swatches fills={WallpaperSolids} selected={fill} onPick={setFill} />
      </SettingsSection>
      <SettingsSection label={t('settings.wpGradients')}>
        <Swatches fills={WallpaperGradients} selected={fill} onPick={setFill} />
      </SettingsSection>
      <SettingsSection label={t('settings.wpCustom')}>
        <ColorPicker
          format="hex"
          value={custom}
          onChange={setCustom}
          onChangeEnd={setFill}
          fullWidth
        />
      </SettingsSection>
      <UseButton onClick={() => onPick(src)} />
    </div>
  );
}

const LAYOUTS = [
  { value: 'grid', labelKey: 'settings.wpLayoutGrid' },
  { value: 'rings', labelKey: 'settings.wpLayoutRings' },
  { value: 'scatter', labelKey: 'settings.wpLayoutScatter' },
] as const;
const MAX_EMOJI = 3;

/** Emoji > Customize: up to three emoji on a colour, in a grid, rings or scattered. */
function EmojiBuilder({ onPick }: { onPick: Pick }) {
  const { t } = useLocales();
  const [emoji, setEmoji] = useState<string[]>(['🍓', '🌸']);
  const [fill, setFill] = useState<WallpaperFill>(WallpaperGradients[0]);
  const [layout, setLayout] = useState<EmojiLayout>('grid');
  const [custom, setCustom] = useState('#5856d6');
  const src = useMemo(() => emojiWallpaper(emoji, fill, layout), [emoji, fill, layout]);

  return (
    <div className={classes.wpBuilder}>
      <SettingsSection label={t('settings.wpLayout')}>
        <OffsetSegmentedControl
          fullWidth
          value={layout}
          onChange={(value) => setLayout(value as EmojiLayout)}
          data={LAYOUTS.map((l) => ({ value: l.value, label: t(l.labelKey) }))}
        />
      </SettingsSection>
      <span className={classes.wpPreview} style={{ backgroundImage: `url(${src})` }} />
      <div className={classes.wpChips}>
        {emoji.map((e, i) => (
          <button
            key={`${e}:${i}`}
            type="button"
            className={classes.wpChip}
            aria-label={t('settings.wpRemoveEmoji', { emoji: e })}
            onClick={() => setEmoji((list) => list.filter((_, j) => j !== i))}
          >
            {e}
            <Icon icon="mingcute:close-line" aria-hidden="true" />
          </button>
        ))}
        <small className={classes.dim}>
          {t('settings.wpEmojiCount', { count: emoji.length, max: MAX_EMOJI })}
        </small>
      </div>
      <div className={messageClasses.drawer}>
        <EmojiPanel
          embedded
          onPick={(e) =>
            setEmoji((list) => (list.length < MAX_EMOJI ? [...list, e] : [...list.slice(1), e]))
          }
        />
      </div>
      <SettingsSection label={t('settings.wpBackground')}>
        <Swatches fills={FILLS} selected={fill} onPick={setFill} />
        <ColorPicker
          format="hex"
          value={custom}
          onChange={setCustom}
          onChangeEnd={setFill}
          fullWidth
          mt="md"
        />
      </SettingsSection>
      <UseButton disabled={!emoji.length} onClick={() => onPick(src)} />
    </div>
  );
}

/** A horizontal row of tall tiles with the clock on top, like the lock screen. */
function TileRow({ items, onPick }: { items: EditorItem[]; onPick: (index: number) => void }) {
  const { hour12, timeLabel } = usePhoneTime();
  const { lockClock } = usePhoneUiConfigStore();
  const style = lockClockStyle(lockClock);
  return (
    <PhoneScrollArea scrollbars="x" className={classes.wpRow}>
      <div className={classes.wpRowTrack}>
        {items.map((w, i) => (
          <button
            key={w.src}
            type="button"
            className={classes.wpTile}
            onClick={() => onPick(i)}
            aria-label={w.label}
          >
            <span className={classes.wpTileArt} style={{ backgroundImage: `url(${w.src})` }}>
              <b style={style}>
                <span className={hour12 ? classes.shortClock : undefined}>{timeLabel}</span>
              </b>
            </span>
            <small>{w.label}</small>
          </button>
        ))}
      </div>
    </PhoneScrollArea>
  );
}

type Editing = {
  items: EditorItem[];
  start: number;
  customize?: (use: (item: EditorItem) => void) => void;
};

/** Wallpaper settings: the current wallpaper, four sources, and the built-in wallpapers by category. */
function Wallpaper({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { hour12, timeLabel, dateLabel } = usePhoneTime();
  const { wallpaperSrc, setWallpaper } = useWallpaperStore();
  const { lockClock } = usePhoneUiConfigStore();
  const { openDrawer } = usePhoneDrawer();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [picking, setPicking] = useState(false);

  // Built once per language: the emoji and colour presets are drawn here.
  const lists = useMemo(() => {
    const named = (list: { name: string; src: string }[]) =>
      list.map((w) => ({ src: w.src, label: t(`settings.wpName.${w.name}`) }));
    return {
      emoji: EmojiPresets.map((p) => ({
        src: emojiWallpaper(p.emoji, p.fill, p.layout),
        label: t(`settings.wpName.${p.name}`),
      })),
      color: ColorPresets.map((p) => ({
        src: colorWallpaper(p.fill),
        label: t(`settings.wpName.${p.name}`),
      })),
      gradients: named(WallpaperMeshes),
      collections: named(WallpaperCollections),
    };
  }, [t]);

  const builder =
    (title: string, Builder: typeof EmojiBuilder, label: string) =>
    (use: (item: EditorItem) => void) =>
      openDrawer({
        icon: <Icon icon="solar:pen-2-linear" aria-hidden="true" />,
        title,
        children: <Builder onPick={(src) => use({ src, label })} />,
      });

  const SOURCES = [
    {
      id: 'photos',
      label: t('settings.wpPhotos'),
      hint: t('settings.wpPhotosHint'),
      icon: 'solar:gallery-bold',
      color: 'linear-gradient(135deg, #ff9f43, #ff3b6b)',
      open: () => setPicking(true),
    },
    {
      id: 'emoji',
      label: t('settings.wpEmoji'),
      hint: t('settings.wpCount', { count: lists.emoji.length }),
      icon: 'solar:emoji-funny-circle-bold',
      color: 'linear-gradient(135deg, #ffd60a, #ff9500)',
      open: () =>
        setEditing({
          items: lists.emoji,
          start: 0,
          customize: builder(t('settings.wpEmoji'), EmojiBuilder, t('settings.wpEmoji')),
        }),
    },
    {
      id: 'color',
      label: t('settings.wpColor'),
      hint: t('settings.wpCount', { count: lists.color.length }),
      icon: 'solar:pallete-2-bold',
      color: 'linear-gradient(135deg, #ff5cf0, #7b5cff)',
      open: () =>
        setEditing({
          items: lists.color,
          start: 0,
          customize: builder(t('settings.wpColor'), ColorBuilder, t('settings.wpColor')),
        }),
    },
    {
      id: 'gradients',
      label: t('settings.wpGradients'),
      hint: t('settings.wpCount', { count: lists.gradients.length }),
      icon: 'solar:stars-bold',
      color: 'linear-gradient(135deg, #5ac8fa, #0a84ff)',
      open: () => setEditing({ items: lists.gradients, start: 0 }),
    },
  ];

  const kind = wallpaperKind(wallpaperSrc);
  const known = [...lists.gradients, ...lists.collections, ...lists.emoji, ...lists.color].find(
    (w) => w.src === wallpaperSrc
  );
  const currentName =
    known?.label ??
    (kind === 'emoji'
      ? t('settings.wpEmoji')
      : kind === 'color'
        ? t('settings.wpColor')
        : t('settings.wpPhotos'));

  if (editing) {
    return (
      <WallpaperEditor
        items={editing.items}
        start={editing.start}
        clock={lockClock}
        customize={editing.customize}
        onCancel={() => setEditing(null)}
        onAdd={(src, clock) => {
          void setWallpaper(src);
          updatePhoneUiConfig({ lockClock: clock });
          setEditing(null);
        }}
      />
    );
  }

  const clockStyle = lockClockStyle(lockClock);
  const shot = (home: boolean) => (
    <span className={classes.wpShot} style={{ backgroundImage: `url(${wallpaperSrc})` }}>
      {home ? (
        <span className={classes.wpHome}>
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      ) : (
        <>
          <small style={{ ...clockStyle, fontWeight: undefined }}>{dateLabel}</small>
          <b style={clockStyle}>
            <span className={hour12 ? classes.shortClock : undefined}>{timeLabel}</span>
          </b>
        </>
      )}
    </span>
  );

  const categories = [
    { id: 'collections', label: t('settings.wpCollections'), items: lists.collections },
  ];

  return (
    <SettingsPage title={t('settings.wpAddNew')} onBack={onBack}>
      <section className={`${classes.card} ${classes.wpCurrent}`}>
        <div className={classes.wpShots}>
          {shot(false)}
          {shot(true)}
        </div>
        <small className={classes.dim}>{t('settings.currentWallpaper')}</small>
        <b>{currentName}</b>
      </section>

      <SettingsSection label={t('settings.sources')}>
        <div className={classes.langGrid}>
          {SOURCES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`${classes.lang} ${classes.wpSource}`}
              onClick={s.open}
            >
              <span className={classes.wpSourceIcon} style={{ background: s.color }}>
                <Icon icon={s.icon} aria-hidden="true" />
              </span>
              <span className={classes.rowLabel}>
                <span>{s.label}</span>
                <small>{s.hint}</small>
              </span>
            </button>
          ))}
        </div>
      </SettingsSection>

      {categories.map((c) => (
        <SettingsSection key={c.id} label={c.label} aside={c.items.length}>
          <TileRow items={c.items} onPick={(start) => setEditing({ items: c.items, start })} />
        </SettingsSection>
      ))}

      {picking && (
        <GalleryPicker
          imagesOnly
          immediate
          onClose={() => setPicking(false)}
          onAdd={([photo]) => {
            setPicking(false);
            if (photo)
              setEditing({ items: [{ src: photo.src, label: t('settings.wpPhotos') }], start: 0 });
          }}
        />
      )}
    </SettingsPage>
  );
}

export default Wallpaper;
