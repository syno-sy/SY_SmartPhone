import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  factory,
  useProps,
  useStyles,
  type BoxProps,
  type ElementProps,
  type Factory,
  type StylesApiProps,
} from '@mantine/core';
import { useUncontrolled } from '@mantine/hooks';
import { phoneInputProps } from '../../utils/phoneNumber';
import { Glass } from './Glass';
import classes from './GlassDock.module.css';

export type GlassDockStylesNames =
  | 'root'
  | 'bar'
  | 'pill'
  | 'tab'
  | 'tabIcon'
  | 'tabLabel'
  | 'badge'
  | 'round'
  | 'tool'
  | 'field'
  | 'fieldIcon'
  | 'input';

export interface GlassDockItem {
  value: string;
  label: ReactNode;
  /** Iconify name or any node. */
  icon?: string | ReactNode;
  /** Small red counter on the tab (number or text). */
  badge?: ReactNode;
  disabled?: boolean;
}

/** A button in the bar beside the round action: Share, Message, Add... */
export interface GlassDockTool {
  /** Iconify name or any node. */
  icon: string | ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  /** Shown in the accent colour (e.g. a favourite that is on). */
  active?: boolean;
  /** Shown in red (Delete). */
  danger?: boolean;
}

export interface GlassDockAction {
  /** Iconify name or any node. */
  icon: string | ReactNode;
  /** Accessible name. */
  label: string;
  onClick?: () => void;
  /** Icon colour. Default: the accent colour. */
  color?: string;
  disabled?: boolean;
}

export interface GlassDockSearch {
  phoneNumbers?: boolean;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Controlled open state (ignored when `persistent`). */
  opened?: boolean;
  defaultOpened?: boolean;
  onOpenChange?: (opened: boolean) => void;
  placeholder?: string;
  /**
   * Always show the field in the bar (Messages style). The round button then shows
   * `action`. Otherwise the round button is a search toggle that turns the bar into a field.
   */
  persistent?: boolean;
}

export interface GlassDockProps
  extends
    BoxProps,
    StylesApiProps<GlassDockFactory>,
    ElementProps<'div', 'onChange' | 'defaultValue'> {
  /** Tabs in the bar. */
  items?: GlassDockItem[];
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string) => void;
  /** Round glass button next to the bar (add, compose, ...). */
  action?: GlassDockAction;
  /** Buttons in the bar; up to two sit side by side, more stack icon over label. */
  tools?: GlassDockTool[];
  /** Search behaviour; `true` for an uncontrolled search toggle. */
  search?: boolean | GlassDockSearch;
  /** Custom bar content, used instead of `items`. */
  children?: ReactNode;
}

export type GlassDockFactory = Factory<{
  props: GlassDockProps;
  ref: HTMLDivElement;
  stylesNames: GlassDockStylesNames;
}>;

const defaultProps = {} satisfies Partial<GlassDockProps>;

const renderIcon = (icon: string | ReactNode, className?: string) =>
  typeof icon === 'string' ? <Icon icon={icon} className={className} /> : icon;

const noop = () => {};

/**
 * Floating glass tab bar: a frosted pill with a sliding highlight,
 * an optional round glass button and a search mode that morphs the bar into a field.
 *
 * - Tabs + search:        `<GlassDock items value onChange search />`
 * - Tabs + action:        `<GlassDock items value onChange action={{ icon, label, onClick }} />`
 * - Search field + action: `<GlassDock search={{ persistent: true, ... }} action={...} />`
 * - Custom content:        `<GlassDock action={...}>...</GlassDock>`
 */
export const GlassDock = factory<GlassDockFactory>((_props) => {
  const props = useProps('GlassDock', defaultProps, _props);
  const {
    classNames,
    className,
    style,
    styles,
    unstyled,
    vars,
    attributes,
    items,
    value,
    defaultValue,
    onChange,
    action,
    search,
    tools,
    children,
    ...others
  } = props;

  const getStyles = useStyles<GlassDockFactory>({
    name: 'GlassDock',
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

  const searchConfig: GlassDockSearch | null = search === true ? {} : search ? search : null;
  const persistent = !!searchConfig?.persistent;

  const [active, setActive] = useUncontrolled<string | null>({
    value,
    defaultValue,
    finalValue: items?.[0]?.value ?? null,
    onChange: (next) => next !== null && onChange?.(next),
  });

  const [query, setQuery] = useUncontrolled<string>({
    value: searchConfig?.value,
    defaultValue: searchConfig?.defaultValue,
    finalValue: '',
    onChange: searchConfig?.onChange ?? noop,
  });

  const [opened, setOpened] = useUncontrolled<boolean>({
    value: searchConfig?.opened,
    defaultValue: searchConfig?.defaultOpened,
    finalValue: false,
    onChange: searchConfig?.onOpenChange ?? noop,
  });

  const searching = !!searchConfig && (persistent || opened);
  const showTabs = !searching && !children && !!items?.length;

  // Sliding highlight behind the active tab.
  const barRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  const measure = useCallback(() => {
    const target = active ? tabRefs.current[active] : null;
    if (!showTabs || !target) {
      setPill(null);
      return;
    }
    setPill((current) =>
      current && current.left === target.offsetLeft && current.width === target.offsetWidth
        ? current
        : { left: target.offsetLeft, width: target.offsetWidth }
    );
  }, [active, showTabs]);

  useLayoutEffect(() => {
    measure();
    const bar = barRef.current;
    if (!bar) return;
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [measure, items?.length]);

  const closeSearch = () => {
    setQuery('');
    setOpened(false);
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!items || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
    const enabled = items.filter((item) => !item.disabled);
    const index = enabled.findIndex((item) => item.value === active);
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = enabled[(index + step + enabled.length) % enabled.length];
    if (!next) return;
    event.preventDefault();
    setActive(next.value);
    tabRefs.current[next.value]?.focus();
  };

  // Round button: search toggle (non-persistent search) or the action.
  let round: ReactNode = null;
  if (searchConfig && !persistent) {
    round = (
      <Glass
        component="button"
        type="button"
        interactive
        aria-label={opened ? 'Close search' : 'Search'}
        onClick={() => (opened ? closeSearch() : setOpened(true))}
        {...getStyles('round')}
        mod={{ search: true }}
      >
        {renderIcon(opened ? 'mingcute:close-line' : 'mingcute:search-line')}
      </Glass>
    );
  } else if (action) {
    round = (
      <Glass
        component="button"
        type="button"
        interactive
        aria-label={action.label}
        disabled={action.disabled}
        onClick={action.onClick}
        {...getStyles('round', {
          style: action.color ? ({ '--dock-round-color': action.color } as CSSProperties) : {},
        })}
      >
        {renderIcon(action.icon)}
      </Glass>
    );
  }

  return (
    <Box {...getStyles('root')} mod={{ 'with-round': !!round, searching }} {...others}>
      <Glass ref={barRef} {...getStyles('bar')} role={showTabs ? 'tablist' : undefined}>
        {searching ? (
          <label {...getStyles('field')}>
            {renderIcon('mingcute:search-line', getStyles('fieldIcon').className)}
            <input
              {...getStyles('input')}
              {...(searchConfig?.phoneNumbers
                ? phoneInputProps(query, setQuery)
                : { value: query, onChange: (event) => setQuery(event.currentTarget.value) })}
              autoFocus={!persistent}
              placeholder={searchConfig?.placeholder ?? 'Search'}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && !persistent) closeSearch();
              }}
            />
          </label>
        ) : showTabs ? (
          <>
            {pill && (
              <span
                {...getStyles('pill', {
                  style: { transform: `translateX(${pill.left}px)`, width: pill.width },
                })}
                aria-hidden
              />
            )}
            {items!.map((item) => {
              const selected = item.value === active;
              return (
                <button
                  key={item.value}
                  ref={(node) => {
                    tabRefs.current[item.value] = node;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  disabled={item.disabled}
                  data-active={selected || undefined}
                  onClick={() => setActive(item.value)}
                  onKeyDown={onTabKeyDown}
                  {...getStyles('tab')}
                >
                  {item.icon && renderIcon(item.icon, getStyles('tabIcon').className)}
                  <span {...getStyles('tabLabel')}>{item.label}</span>
                  {item.badge !== undefined && item.badge !== null && item.badge !== 0 && (
                    <span {...getStyles('badge')}>{item.badge}</span>
                  )}
                </button>
              );
            })}
          </>
        ) : tools?.length ? (
          tools.map((tool) => (
            <button
              key={tool.label}
              type="button"
              disabled={tool.disabled}
              onClick={tool.onClick}
              data-active={tool.active || undefined}
              data-danger={tool.danger || undefined}
              data-stacked={tools.length > 2 || undefined}
              {...getStyles('tool')}
            >
              {renderIcon(tool.icon)}
              {tool.label}
            </button>
          ))
        ) : (
          children
        )}
      </Glass>
      {round}
    </Box>
  );
});

GlassDock.displayName = 'GlassDock';
GlassDock.classes = classes;
