import type { CSSProperties, ReactNode } from 'react';
import {
  createVarsResolver,
  Drawer,
  factory,
  getGradient,
  useMantineTheme,
  useProps,
  useResolvedStylesApi,
  useStyles,
  type DrawerProps,
  type DrawerStylesNames,
  type Factory,
  type MantineGradient,
  type StylesApiProps,
} from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { useLocales } from '../../providers/LocaleProvider';
import classes from './PhoneDrawer.module.css';

/** Own selectors (the codem-style heading) plus every Mantine Drawer selector. */
export type PhoneDrawerStylesNames =
  'heading' | 'badge' | 'headingText' | 'headingTitle' | 'description' | DrawerStylesNames;

export type PhoneDrawerCssVariables = { badge: '--phone-drawer-badge-bg' };

export interface PhoneDrawerProps
  extends
    Omit<
      DrawerProps,
      | 'classNames'
      | 'styles'
      | 'vars'
      | 'attributes'
      | 'unstyled'
      | 'variant'
      | 'position'
      | 'size'
      | 'title'
    >,
    StylesApiProps<PhoneDrawerFactory> {
  /** Sheet title. */
  title?: ReactNode;
  /** Muted line under the title. */
  description?: ReactNode;
  /** Icon shown in the 48u rounded badge left of the title. */
  icon?: ReactNode;
  /** Badge background; defaults to codem's SDrop blue gradient. */
  badgeGradient?: MantineGradient;
  /**
   * Sheet height. 'auto' (default) fits the content like codem's sheets.
   * Numbers are px of the original 680px design; strings are CSS lengths.
   */
  height?: number | string;
}

export type PhoneDrawerFactory = Factory<{
  props: PhoneDrawerProps;
  ref: HTMLDivElement;
  stylesNames: PhoneDrawerStylesNames;
  vars: PhoneDrawerCssVariables;
}>;

const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
/** Keeps the sheet inside the frame's visible hole (see .phoneContainer). */
const SCREEN_BLEED = 'var(--pd-bleed)';
const DRAWER_SELECTORS = [
  'root',
  'overlay',
  'inner',
  'content',
  'header',
  'title',
  'close',
  'body',
] as const;
const AUTO_HEIGHT: CSSProperties = { height: 'auto' };

/** The screen-sized layer of PhoneDrawerProvider; every sheet renders there, so a sheet
 *  opened from inside another sheet stacks on top instead of being clipped by it. */
export const PHONE_DRAWER_LAYER = 'data-phone-drawer-layer';

const defaultProps = {
  height: 'auto',
  zIndex: 2147483600,
  withinPortal: true,
  portalProps: { target: `[${PHONE_DRAWER_LAYER}]` },
  lockScroll: false,
} satisfies Partial<PhoneDrawerProps>;

const varsResolver = createVarsResolver<PhoneDrawerFactory>((theme, { badgeGradient }) => ({
  badge: {
    '--phone-drawer-badge-bg': badgeGradient ? getGradient(badgeGradient, theme) : undefined,
  },
}));

function toDrawerSize(height: number | string | undefined) {
  if (height === undefined || height === 'auto') return undefined;
  if (typeof height === 'number') return `calc(${height} * var(--lpx))`;
  return height.replace(/(-?\d*\.?\d+)px\b/g, 'calc($1 * var(--lpx))');
}

function joinClassNames(...items: (Record<string, string | undefined> | undefined)[]) {
  const result: Record<string, string> = {};
  for (const item of items) {
    for (const [key, value] of Object.entries(item ?? {})) {
      if (value) result[key] = result[key] ? `${result[key]} ${value}` : value;
    }
  }
  return result;
}

function mergeStyles(...items: (Record<string, CSSProperties | undefined> | undefined)[]) {
  const result: Record<string, CSSProperties> = {};
  for (const item of items) {
    for (const [key, value] of Object.entries(item ?? {})) {
      if (value) result[key] = { ...result[key], ...value };
    }
  }
  return result;
}

/**
 * Codem-style bottom sheet for the phone screen, built on Mantine's Drawer.
 * It renders in the phone's drawer layer, fits its content by default, and
 * stays within the visible screen instead of running under the frame's bezel.
 */
export const PhoneDrawer = factory<PhoneDrawerFactory>((_props) => {
  const props = useProps('PhoneDrawer', defaultProps, _props);
  const {
    classNames,
    styles,
    unstyled,
    vars,
    attributes,
    title,
    description,
    icon,
    badgeGradient: _badgeGradient,
    height,
    overlayProps,
    transitionProps,
    closeButtonProps,
    closeOnEscape = true,
    onKeyDown,
    ...others
  } = props;
  const { t } = useLocales();
  const theme = useMantineTheme();
  const reducedMotion = useReducedMotion();

  const getStyles = useStyles<PhoneDrawerFactory>({
    name: 'PhoneDrawer',
    classes,
    props,
    classNames,
    styles,
    unstyled,
    vars,
    attributes,
    varsResolver,
  });

  // Drawer selectors: our module classes, then theme (PhoneDrawer.extend) and prop overrides.
  const fromProps = useResolvedStylesApi<PhoneDrawerFactory>({ classNames, styles, props });
  const fromTheme = useResolvedStylesApi<PhoneDrawerFactory>({
    classNames: theme.components.PhoneDrawer?.classNames,
    styles: theme.components.PhoneDrawer?.styles,
    props,
  });
  const ownDrawerClasses = unstyled
    ? undefined
    : Object.fromEntries(DRAWER_SELECTORS.map((key) => [key, classes[key]]));

  const size = toDrawerSize(height);
  const exitDuration = reducedMotion ? 0 : 260;

  const heading =
    icon || description ? (
      <span {...getStyles('heading')}>
        {icon && <span {...getStyles('badge')}>{icon}</span>}
        <span {...getStyles('headingText')}>
          <span {...getStyles('headingTitle')}>{title}</span>
          {description && <span {...getStyles('description')}>{description}</span>}
        </span>
      </span>
    ) : (
      title
    );

  return (
    <Drawer
      // Marks an open sheet, so Escape closes it instead of the phone (VisibilityProvider).
      data-phone-overlay
      {...others}
      // Mantine closes every open drawer from one window listener, so the sheet under a
      // nested one would close first. The focused (top) sheet handles Escape and marks it done.
      closeOnEscape={false}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!closeOnEscape || event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        others.onClose();
      }}
      position="bottom"
      size={size}
      offset={SCREEN_BLEED}
      title={heading}
      closeButtonProps={{ 'aria-label': t('modal.closeDrawer'), ...closeButtonProps }}
      unstyled={unstyled}
      overlayProps={{
        color: 'black',
        backgroundOpacity: 0.45,
        ...overlayProps,
        transitionProps: {
          duration: reducedMotion ? 0 : 300,
          exitDuration,
          timingFunction: 'ease',
          ...overlayProps?.transitionProps,
        },
      }}
      transitionProps={{
        duration: reducedMotion ? 0 : 420,
        exitDuration,
        timingFunction: EASING,
        ...transitionProps,
      }}
      classNames={joinClassNames(
        ownDrawerClasses,
        fromTheme.resolvedClassNames,
        fromProps.resolvedClassNames
      )}
      styles={mergeStyles(
        size === undefined ? { content: AUTO_HEIGHT } : undefined,
        fromTheme.resolvedStyles,
        fromProps.resolvedStyles
      )}
    />
  );
});

PhoneDrawer.displayName = 'PhoneDrawer';
PhoneDrawer.classes = classes;
PhoneDrawer.varsResolver = varsResolver;
