import { useRef, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { ColorPicker, Slider, TextInput } from '@mantine/core';
import { usePhoneTime } from '../../../../../hooks/usePhoneTime';
import { useLocales } from '../../../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../../../providers/PhoneDrawerProvider';
import {
  LOCK_CLOCK_COLORS,
  LOCK_CLOCK_FONTS,
  LOCK_CLOCK_WEIGHTS,
  lockClockStyle,
  singleWeight,
  type LockClock,
} from '../../../../../utils/lockClock';
import { BackButton, PillButton } from '../../../../PillButton/PillButton';
import classes from '../../Settings.module.css';

export type EditorItem = { src: string; label: string };

const WEIGHT_KEYS = ['light', 'regular', 'medium', 'semibold', 'bold'] as const;
const SWIPE = 40;

const HEX = /^[0-9a-f]{6}$/i;

/** Custom colour drawer: picker, colour square, hex field and Done. The clock follows it live. */
function CustomColorSheet({
  initial,
  onChange,
  onDone,
}: {
  initial: string;
  onChange: (color: string) => void;
  onDone: (color: string) => void;
}) {
  const { t } = useLocales();
  const [color, setColor] = useState(initial);
  const [hex, setHex] = useState(initial.slice(1).toUpperCase());
  const pick = (next: string) => {
    setColor(next);
    setHex(next.slice(1).toUpperCase());
    onChange(next);
  };

  return (
    <div className={classes.wpSheet}>
      <ColorPicker
        format="hex"
        value={color}
        onChange={(next) => pick(next.toLowerCase())}
        fullWidth
      />
      <div className={classes.wpHexRow}>
        <span className={classes.wpHexSwatch} style={{ background: color }} aria-hidden="true" />
        <TextInput
          className={classes.wpHexInput}
          value={hex}
          maxLength={6}
          leftSection="#"
          aria-label={t('settings.wpCustom')}
          onChange={(event) => {
            const next = event.currentTarget.value.replace(/[^0-9a-f]/gi, '').toUpperCase();
            setHex(next);
            if (HEX.test(next)) {
              setColor('#' + next.toLowerCase());
              onChange('#' + next.toLowerCase());
            }
          }}
        />
        <PillButton
          icon="solar:check-read-linear"
          className={classes.wpAdd}
          onClick={() => onDone(color)}
        >
          {t('common.done')}
        </PillButton>
      </div>
    </div>
  );
}

/** The Font & Color sheet: clock font, weight and colour; the rainbow opens a custom colour. */
function FontColorSheet({
  initial,
  onChange,
  onCustom,
}: {
  initial: LockClock;
  onChange: (clock: LockClock) => void;
  onCustom: (clock: LockClock) => void;
}) {
  const { t } = useLocales();
  const { timeLabel } = usePhoneTime();
  const [clock, setClock] = useState(initial);
  const set = (patch: Partial<LockClock>) => {
    const next = { ...clock, ...patch };
    setClock(next);
    onChange(next);
  };
  const weightIndex = Math.max(0, LOCK_CLOCK_WEIGHTS.indexOf(clock.weight as never));
  const presetColor = (LOCK_CLOCK_COLORS as readonly string[]).includes(clock.color);

  return (
    <div className={classes.wpSheet}>
      <div className={classes.wpFonts}>
        {LOCK_CLOCK_FONTS.map((font) => (
          <button
            key={font}
            type="button"
            className={classes.wpFont}
            data-on={clock.font === font || undefined}
            aria-pressed={clock.font === font}
            onClick={() => set({ font })}
          >
            <b style={{ ...lockClockStyle({ ...clock, font }), color: undefined }}>{timeLabel}</b>
            <small>{t(`settings.wpFont.${font}`)}</small>
          </button>
        ))}
      </div>

      <div className={classes.wpSheetRow}>
        <small>{t('settings.wpWeight')}</small>
        <b>
          {t(
            `settings.wpWeight.${singleWeight(clock.font) ? 'regular' : WEIGHT_KEYS[weightIndex]}`
          )}
        </b>
      </div>
      <Slider
        min={0}
        max={LOCK_CLOCK_WEIGHTS.length - 1}
        step={1}
        value={weightIndex}
        label={null}
        marks={LOCK_CLOCK_WEIGHTS.map((_, value) => ({ value }))}
        disabled={singleWeight(clock.font)}
        onChange={(i) => set({ weight: LOCK_CLOCK_WEIGHTS[i] })}
        aria-label={t('settings.wpWeight')}
      />

      <div className={classes.wpSheetRow}>
        <small>{t('settings.wpClockColor')}</small>
        <b>{clock.color.toUpperCase()}</b>
      </div>
      <div className={classes.wpColors}>
        {LOCK_CLOCK_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            className={classes.wpSwatch}
            data-on={clock.color === color || undefined}
            style={{ background: color }}
            aria-label={t('settings.wpColorName', { color })}
            onClick={() => set({ color })}
          />
        ))}
        <button
          type="button"
          className={`${classes.wpSwatch} ${classes.wpRainbow}`}
          data-on={!presetColor || undefined}
          style={presetColor ? undefined : { ['--wp-custom' as string]: clock.color }}
          aria-label={t('settings.wpCustom')}
          onClick={() => onCustom(clock)}
        />
      </div>
    </div>
  );
}

/**
 * Full-screen lock-screen preview: swipe or tap the arrows through `items`,
 * tap the clock for Font & Color, then Add sets the wallpaper and the clock style.
 */
export function WallpaperEditor({
  items,
  start,
  clock: initialClock,
  customize,
  onCancel,
  onAdd,
}: {
  items: EditorItem[];
  start: number;
  clock: LockClock;
  /** Opens the builder for this source; it calls back with a new wallpaper. */
  customize?: (use: (item: EditorItem) => void) => void;
  onCancel: () => void;
  onAdd: (src: string, clock: LockClock) => void;
}) {
  const { t } = useLocales();
  const { hour12, timeLabel, dateLabel } = usePhoneTime();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const [list, setList] = useState(items);
  const [index, setIndex] = useState(start);
  const [clock, setClock] = useState(initialClock);
  const swipeFrom = useRef<number | null>(null);
  const item = list[index] ?? list[0];
  const style = lockClockStyle(clock);

  const go = (step: number) => setIndex((i) => Math.min(list.length - 1, Math.max(0, i + step)));
  const arrow = (step: number, icon: string, label: string): ReactNode => (
    <PillButton
      icon={icon}
      className={classes.wpArrow}
      aria-label={label}
      disabled={index + step < 0 || index + step >= list.length}
      onClick={() => go(step)}
    />
  );

  const openFont = (from: LockClock = clock) =>
    openDrawer({
      icon: <Icon icon="solar:text-bold" aria-hidden="true" />,
      title: t('settings.wpFontColor'),
      children: <FontColorSheet initial={from} onChange={setClock} onCustom={openCustom} />,
    });
  // Back puts the colour from before the picker back; Done keeps the new one.
  const openCustom = (from: LockClock) => {
    const back = () => {
      setClock(from);
      openFont(from);
    };
    openDrawer({
      icon: <BackButton onClick={back} />,
      title: t('settings.wpCustom'),
      // The back button takes the badge slot, without the badge.
      styles: { badge: { width: 'auto', height: 'auto', background: 'none' } },
      children: (
        <CustomColorSheet
          initial={from.color}
          onChange={(color) => setClock({ ...from, color })}
          onDone={(color) => openFont({ ...from, color })}
        />
      ),
    });
  };

  return (
    <div
      className={classes.wpEditor}
      style={{ backgroundImage: `url(${item.src})` }}
      onPointerDown={(event) => {
        swipeFrom.current = event.clientX;
      }}
      onPointerUp={(event) => {
        const from = swipeFrom.current;
        swipeFrom.current = null;
        if (from === null) return;
        const dx = event.clientX - from;
        if (Math.abs(dx) > SWIPE) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className={classes.wpEditorTop}>
        <PillButton onClick={onCancel}>{t('common.cancel')}</PillButton>
        <PillButton className={classes.wpAdd} onClick={() => onAdd(item.src, clock)}>
          {t('settings.wpAdd')}
        </PillButton>
      </div>

      <button
        type="button"
        className={classes.wpClock}
        aria-label={t('settings.wpFontColor')}
        onClick={() => openFont()}
      >
        <small style={{ ...style, fontWeight: undefined }}>{dateLabel}</small>
        <b style={style}>
          <span className={hour12 ? classes.shortClock : undefined}>{timeLabel}</span>
        </b>
      </button>

      <div className={classes.wpEditorBottom}>
        <b className={classes.wpName}>{item.label}</b>
        <div className={classes.wpPager}>
          {arrow(-1, 'solar:alt-arrow-left-linear', t('settings.wpPrevious'))}
          <span className={classes.wpDots}>
            {list.length <= 8
              ? list.map((_, i) => <i key={i} data-on={i === index || undefined} />)
              : t('settings.wpPosition', { index: index + 1, count: list.length })}
          </span>
          {arrow(1, 'solar:alt-arrow-right-linear', t('settings.wpNext'))}
        </div>
        {customize && (
          <PillButton
            icon="solar:pen-2-linear"
            onClick={() =>
              customize((made) => {
                setList((all) => [...all, made]);
                setIndex(list.length);
                closeDrawer();
              })
            }
          >
            {t('settings.wpCustomize')}
          </PillButton>
        )}
        <div className={classes.wpEditorTools} aria-hidden="true">
          <span>
            <Icon icon="solar:flashlight-bold" />
          </span>
          <span>
            <Icon icon="solar:camera-bold" />
          </span>
        </div>
      </div>
    </div>
  );
}
