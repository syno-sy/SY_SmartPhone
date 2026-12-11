import type { ReactNode, Ref } from 'react';
import {
  Box,
  createVarsResolver,
  factory,
  useProps,
  useStyles,
  type BoxProps,
  type ElementProps,
  type Factory,
  type ScrollAreaProps,
  type StylesApiProps,
} from '@mantine/core';
import { PhoneScrollArea } from './PhoneScrollArea';
import classes from './PhoneAppPage.module.css';

export type PhoneAppPageStylesNames =
  'root' | 'header' | 'body' | 'scrollArea' | 'content' | 'footer';
export type PhoneAppPageCssVariables = {
  root: '--page-bg' | '--page-inline' | '--page-bottom';
};

export interface PhoneAppPageProps
  extends BoxProps, StylesApiProps<PhoneAppPageFactory>, ElementProps<'div'> {
  /** Fixed content under the status bar that does not scroll (back header, search bar). */
  header?: ReactNode;
  /** Content floating over the bottom of the page (tab bar, composer). */
  footer?: ReactNode;
  /** Scroll the content (default). With false the content is a full-height flex column. */
  scrollable?: boolean;
  /** Page background; defaults to white, black in dark mode. */
  background?: string;
  /** Side padding of header and content; numbers are px of the 680px design. */
  inlinePadding?: number | string;
  /** Space after the last item; defaults to the home-indicator safe area. Numbers as above. */
  bottomInset?: number | string;
  /** Props for the inner PhoneScrollArea (viewportRef, onScrollPositionChange...). */
  scrollAreaProps?: Omit<ScrollAreaProps, 'children'>;
  /** Ref of the scroll viewport. */
  viewportRef?: Ref<HTMLDivElement>;
}

export type PhoneAppPageFactory = Factory<{
  props: PhoneAppPageProps;
  ref: HTMLDivElement;
  stylesNames: PhoneAppPageStylesNames;
  vars: PhoneAppPageCssVariables;
}>;

const defaultProps = { scrollable: true } satisfies Partial<PhoneAppPageProps>;

function designLength(value: number | string | undefined) {
  if (value === undefined) return undefined;
  return typeof value === 'number' ? `calc(${value} * var(--lpx))` : value;
}

const varsResolver = createVarsResolver<PhoneAppPageFactory>(
  (_theme, { background, inlinePadding, bottomInset }) => ({
    root: {
      '--page-bg': background,
      '--page-inline': designLength(inlinePadding),
      '--page-bottom': designLength(bottomInset),
    },
  })
);

/**
 * Shared page shell for phone apps, matching codem: status-bar safe area at the top,
 * full-height content with a top-only scroll fade, home-indicator space at the bottom.
 */
export const PhoneAppPage = factory<PhoneAppPageFactory>((_props) => {
  const props = useProps('PhoneAppPage', defaultProps, _props);
  const {
    classNames,
    className,
    style,
    styles,
    unstyled,
    vars,
    attributes,
    header,
    footer,
    scrollable,
    background: _background,
    inlinePadding: _inlinePadding,
    bottomInset: _bottomInset,
    scrollAreaProps,
    viewportRef,
    children,
    ...others
  } = props;

  const getStyles = useStyles<PhoneAppPageFactory>({
    name: 'PhoneAppPage',
    classes,
    props,
    className,
    style,
    classNames,
    styles,
    unstyled,
    vars,
    attributes,
    varsResolver,
  });

  return (
    <Box {...getStyles('root')} mod={{ 'with-header': !!header, scrollable }} {...others}>
      {header && <div {...getStyles('header')}>{header}</div>}
      <div {...getStyles('body')}>
        {scrollable ? (
          <PhoneScrollArea
            {...scrollAreaProps}
            {...getStyles('scrollArea')}
            viewportRef={viewportRef}
          >
            <div {...getStyles('content')}>{children}</div>
          </PhoneScrollArea>
        ) : (
          <div {...getStyles('content')}>{children}</div>
        )}
      </div>
      {footer && <div {...getStyles('footer')}>{footer}</div>}
    </Box>
  );
});

PhoneAppPage.displayName = 'PhoneAppPage';
PhoneAppPage.classes = classes;
PhoneAppPage.varsResolver = varsResolver;
