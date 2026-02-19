import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Icon } from '@iconify/react';
import { Box, Flex, Tabs, Text, useMantineColorScheme } from '@mantine/core';
import { setStatusBarOverride } from '../../stores/statusBar';
import classes from './AppTemplate.module.css';

export type AppTabInput = {
  key?: string;
  label: string;
  icon: string;
  iconSize?: number;
  panel: ReactNode;
};

export type AppTab = AppTabInput & {
  value: string;
};

export type AppTemplateProps = {
  tabs: AppTab[];

  persistKey?: string;

  defaultTab?: string;

  paddingBottom?: number;

  header?: ReactNode;

  onTabChange?: (next: string | null) => void;

  storagePrefix?: string;
};

type IndicatorPosition = {
  left: number;
  top: number;
  width: number;
  height: number;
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
  paddingBottom = 100,
  header,
  onTabChange,
  storagePrefix = 'app-template:last-tab:',
}: AppTemplateProps) {
  const { colorScheme } = useMantineColorScheme();

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);

  const allowedValues = useMemo(() => new Set(tabs.map((t) => t.value)), [tabs]);

  const initialValue = useMemo(() => {
    if (persistKey) {
      const saved = safeReadLS(storageKey(storagePrefix, persistKey));
      if (saved && allowedValues.has(saved)) return saved;
    }

    if (defaultTab && allowedValues.has(defaultTab)) return defaultTab;

    return tabs?.[0]?.value ?? '1';
  }, [persistKey, defaultTab, tabs, allowedValues, storagePrefix]);

  const [rootRef, setRootRef] = useState<HTMLDivElement | null>(null);
  const [value, setValue] = useState<string | null>(initialValue);
  const [indicatorPosition, setIndicatorPosition] = useState<IndicatorPosition | null>(null);
  const controlsRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (value && allowedValues.has(value)) return;
    setValue(initialValue);
  }, [allowedValues, initialValue, value]);

  const updateIndicatorPosition = useCallback(() => {
    if (!rootRef || !value) {
      setIndicatorPosition(null);
      return;
    }

    const target = controlsRefs.current[value];
    if (!target) {
      setIndicatorPosition(null);
      return;
    }

    let left = 0;
    let top = 0;
    let node: HTMLElement | null = target;

    while (node && node !== rootRef) {
      left += node.offsetLeft;
      top += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }

    if (node !== rootRef) {
      setIndicatorPosition(null);
      return;
    }

    const next: IndicatorPosition = {
      left,
      top,
      width: target.offsetWidth,
      height: target.offsetHeight,
    };

    setIndicatorPosition((current) => {
      if (
        current &&
        current.left === next.left &&
        current.top === next.top &&
        current.width === next.width &&
        current.height === next.height
      ) {
        return current;
      }

      return next;
    });
  }, [rootRef, value]);

  useLayoutEffect(() => {
    updateIndicatorPosition();
  }, [updateIndicatorPosition, tabs.length]);

  useEffect(() => {
    if (!rootRef) return;

    const update = () => updateIndicatorPosition();
    const resizeObserver = new ResizeObserver(update);

    resizeObserver.observe(rootRef);

    const target = value ? controlsRefs.current[value] : null;
    if (target) {
      resizeObserver.observe(target);
    }

    window.addEventListener('resize', update);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [rootRef, updateIndicatorPosition, value]);

  const setControlRef = useCallback(
    (val: string) => (node: HTMLButtonElement | null) => {
      controlsRefs.current[val] = node;
    },
    []
  );

  const handleChange = (next: string | null) => {
    setValue(next);

    onTabChange?.(next);

    if (persistKey && next) {
      safeWriteLS(storageKey(storagePrefix, persistKey), next);
    }
  };

  return (
    <Box
      p="sm"
      h="100%"
      w="100%"
      pt="xl"
      bg={colorScheme === 'dark' ? 'black' : 'white'}
      style={{ position: 'relative' }}
    >
      {/* Header */}
      {header ? <Box mb="sm">{header}</Box> : null}

      <Tabs variant="light" value={value} onChange={handleChange} h="100%">
        {/* Panels */}
        <Box mt={8} style={{ height: '100%', paddingBottom }}>
          {tabs.map((t) => (
            <Tabs.Panel key={t.value} value={t.value} style={{ height: '100%' }}>
              {t.panel}
            </Tabs.Panel>
          ))}
        </Box>

        {/* Bottom bar */}
        <Tabs.List ref={setRootRef} className={classes.list}>
          {tabs.map((t) => (
            <Tabs.Tab
              key={t.value}
              value={t.value}
              ref={setControlRef(t.value)}
              className={classes.tab}
            >
              <Flex justify="center" align="center" direction="column" gap={2}>
                <Icon icon={t.icon} width={t.iconSize ?? 18} height={t.iconSize ?? 18} />
                <Text size="xs">{t.label}</Text>
              </Flex>
            </Tabs.Tab>
          ))}

          {indicatorPosition ? (
            <Box
              className={classes.indicator}
              style={{
                transform: `translate3d(${indicatorPosition.left}px, ${indicatorPosition.top}px, 0)`,
                width: indicatorPosition.width,
                height: indicatorPosition.height,
              }}
            />
          ) : null}
        </Tabs.List>
      </Tabs>
    </Box>
  );
}
