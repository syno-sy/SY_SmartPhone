import {
  Box,
  polymorphicFactory,
  useProps,
  useStyles,
  type BoxProps,
  type PolymorphicFactory,
  type StylesApiProps,
} from '@mantine/core';
import classes from './Glass.module.css';

export type GlassStylesNames = 'root';
export type GlassVariant = 'chrome' | 'tinted' | 'clear';

export interface GlassProps extends BoxProps, StylesApiProps<GlassFactory> {
  /** Corner radius in device px (lpx) or any CSS value. Default: fully round (pill). */
  radius?: number | string;
  /** Background blur in device px. Default 16. Set 0 for a flat tint (cheaper). */
  blur?: number;
  /** Turns hover/press feedback on, for buttons. */
  interactive?: boolean;
}

export type GlassFactory = PolymorphicFactory<{
  props: GlassProps;
  defaultComponent: 'div';
  defaultRef: HTMLDivElement;
  stylesNames: GlassStylesNames;
  variant: GlassVariant;
}>;

const defaultProps = {} satisfies Partial<GlassProps>;

const toLength = (value: number | string) =>
  typeof value === 'number' ? `calc(${value} * var(--u))` : value;

/**
 * Frosted-glass surface (codem "chrome" look): translucent gradient, blurred backdrop,
 * a bright top rim and a soft drop shadow. Light/dark aware. Use it for any floating
 * control: tab bars, round buttons, toolbars, chips.
 */
export const Glass = polymorphicFactory<GlassFactory>((_props) => {
  const props = useProps('Glass', defaultProps, _props);
  const {
    classNames,
    className,
    style,
    styles,
    unstyled,
    vars,
    attributes,
    variant,
    radius,
    blur,
    interactive,
    mod,
    ...others
  } = props;

  const getStyles = useStyles<GlassFactory>({
    name: 'Glass',
    classes,
    props,
    className,
    style,
    classNames,
    styles,
    unstyled,
    vars,
    attributes,
  });

  const root = getStyles('root', {
    style: {
      ...(radius !== undefined ? { '--glass-radius': toLength(radius) } : null),
      ...(blur !== undefined ? { '--glass-blur': `calc(${blur} * var(--u))` } : null),
    },
  });

  return <Box {...root} variant={variant ?? 'chrome'} mod={[{ interactive }, mod]} {...others} />;
});

Glass.displayName = 'Glass';
Glass.classes = classes;
