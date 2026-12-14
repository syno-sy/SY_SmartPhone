import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Box, Tabs, useMantineColorScheme, type MantineStyleProp } from '@mantine/core';
import { lpx } from '../../theme/theme';
import {
  GlassDock,
  type GlassDockAction,
  type GlassDockItem,
  type GlassDockSearch,
} from '../Glass';
import { PhoneAppPage, type PhoneAppPageProps } from '../PhoneAppPage/PhoneAppPage';
import { useAppStatusBar } from './appActive';
import classes from './AppTemplate.module.css';

export type AppTabInput = {
  key?: string;
  label: string;
  icon: GlassDockItem['icon'];
  /** @deprecated Dock icons have a fixed size. */
  iconSize?: number;
  /** Counter shown on the tab. */
  badge?: ReactNode;
  disabled?: boolean;
  panel: ReactNode | ((selectTab: (value: string) => void) => ReactNode);
  /** Run an action without leaving the current panel. */
  onPress?: () => void;
  dockAction?: GlassDockAction;
  /**
   * The panel scrolls with a PhoneScrollArea that runs under the floating tab bar
   * (full-height content). Otherwise the panel stops above the bar.
   */
  fullHeight?: boolean;
};

export type AppTab = AppTabInput & {
  value: string;
};

export type AppTemplateProps = {
  tabs: AppTab[];

  persistKey?: string;

  defaultTab?: string;

  /** @deprecated The space for the tab bar is measured; kept for older callers. */
  paddingBottom?: number;

  header?: ReactNode;

  onTabChange?: (next: string | null) => void;

  storagePrefix?: string;

  /** Round glass button next to the tab bar (add, compose, ...). */
  dockAction?: GlassDockAction;

  /**
   * Search in the dock. With `persistent` the bar is a search field; otherwise the round
   * button toggles search. `tab` is selected when search opens.
   */
  dockSearch?: GlassDockSearch & { tab?: string };

  /** Status bar colour for an app that looks the same in light and dark mode. */
  statusBar?: 'light' | 'dark';

  /** Hides the dock, e.g. while a full-screen detail page covers the tabs. */
  hideDock?: boolean;
  subpage?: ReactNode;
  onExitSubpage?: () => void;

  /** Extra props for the page (className, padding, Styles API). */
  pageProps?: Omit<PhoneAppPageProps, 'header' | 'footer' | 'scrollable' | 'children'>;

  /** Overlays rendered over the panels (search results, detail pages, toasts). */
  children?: ReactNode;
};

export function createAppTabs(inputs: AppTabInput[]): AppTab[] {
  return inputs.map((t, i) => ({
    ...t,
    value: String(i + 1),
  }));
}

function storageKey(prefix: string, persistKey: string) {
  return `${prefix}${persistKey}`;
}

function safeReadLS(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteLS(key: string, val: string) {
  try {
    localStorage.setItem(key, val);
  } catch {}
}

export default function AppTemplate({
  tabs,
  persistKey,
  defaultTab,
  header,
  onTabChange,
  storagePrefix = 'app-template:last-tab:',
  dockAction,
  dockSearch,
  statusBar,
  hideDock,
  subpage,
  onExitSubpage,
  pageProps,
  children,
}: AppTemplateProps) {
  const { colorScheme } = useMantineColorScheme();

  useAppStatusBar(statusBar ?? (colorScheme === 'dark' ? 'light' : 'dark'));

  const allowedValues = useMemo(
    () => new Set(tabs.filter((t) => !t.onPress).map((t) => t.value)),
    [tabs]
  );

  const initialValue = useMemo(() => {
    if (persistKey) {
      const saved = safeReadLS(storageKey(storagePrefix, persistKey));
      if (saved && allowedValues.has(saved)) return saved;
    }

    if (defaultTab && allowedValues.has(defaultTab)) return defaultTab;

    return tabs?.[0]?.value ?? '1';
  }, [persistKey, defaultTab, tabs, allowedValues, storagePrefix]);

  const [dockRef, setDockRef] = useState<HTMLDivElement | null>(null);
  const [value, setValue] = useState<string | null>(initialValue);
  // Distance from the top of the dock to the bottom of the screen (+ a small gap).
  const [tabBarClearance, setTabBarClearance] = useState<number | null>(null);

  useEffect(() => {
    if (value && allowedValues.has(value)) return;
    setValue(initialValue);
  }, [allowedValues, initialValue, value]);

  useEffect(() => {
    if (!dockRef) return;

    const update = () => {
      const page = dockRef.closest<HTMLElement>('.mantine-PhoneAppPage-root');
      if (!page || !dockRef.offsetHeight) return;
      // Layout offsets, not screen rects: those are shrunk while the app zooms open.
      let top = 0;
      let el: HTMLElement | null = dockRef;
      for (; el && el !== page; el = el.offsetParent as HTMLElement | null) top += el.offsetTop;
      const next = Math.round(page.offsetHeight - top + dockRef.offsetHeight / 4);
      setTabBarClearance((current) => (current === next ? current : next));
    };
    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(dockRef);
    window.addEventListener('resize', update);
    update();

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [dockRef]);

  // Tell the app which tab is shown, including the first one.
  const onTabChangeRef = useRef(onTabChange);
  onTabChangeRef.current = onTabChange;
  useEffect(() => {
    onTabChangeRef.current?.(value);
  }, [value]);

  const handleChange = (next: string | null) => {
    const action = tabs.find((tab) => tab.value === next)?.onPress;
    if (action) return action();
    if (subpage) onExitSubpage?.();
    setValue(next);

    if (persistKey && next) {
      safeWriteLS(storageKey(storagePrefix, persistKey), next);
    }
  };

  const clearance = tabBarClearance === null ? lpx(80) : `${tabBarClearance}px`;
  const pageStyle = { '--phone-scroll-end': clearance } as MantineStyleProp;

  const dockItems = useMemo<GlassDockItem[]>(
    () =>
      tabs.map((t) => ({
        value: t.value,
        label: t.label,
        icon: t.icon,
        badge: t.badge,
        disabled: t.disabled,
      })),
    [tabs]
  );

  const search: GlassDockSearch | undefined = dockSearch
    ? {
        ...dockSearch,
        onOpenChange: (opened) => {
          if (opened && dockSearch.tab && allowedValues.has(dockSearch.tab)) {
            handleChange(dockSearch.tab);
          }
          dockSearch.onOpenChange?.(opened);
        },
      }
    : undefined;

  const dock = (
    <GlassDock
      ref={setDockRef}
      className={classes.dock}
      items={dockItems}
      value={value}
      onChange={handleChange}
      action={tabs.find((tab) => tab.value === value)?.dockAction ?? dockAction}
      search={search}
    />
  );

  return (
    <Tabs variant="light" value={value} onChange={handleChange} h="100%">
      <PhoneAppPage
        {...pageProps}
        header={header ? <Box mb="sm">{header}</Box> : undefined}
        footer={hideDock ? undefined : dock}
        scrollable={false}
        bottomInset={0}
        style={pageStyle}
      >
        {subpage ??
          tabs.map((t) => (
            <Tabs.Panel
              key={t.value}
              value={t.value}
              className={classes.panel}
              style={t.fullHeight ? undefined : { paddingBottom: clearance }}
            >
              {typeof t.panel === 'function' ? t.panel(handleChange) : t.panel}
            </Tabs.Panel>
          ))}
        {children}
      </PhoneAppPage>
    </Tabs>
  );
}
