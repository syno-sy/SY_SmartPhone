import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Text } from '@mantine/core';
import { useLocales } from '../providers/LocaleProvider';
import classes from './PhoneDrawerProvider.module.css';

type DrawerState = {
  title: ReactNode;
  content: ReactNode;
  height: string;
  closeOnOverlayClick: boolean;
  withCloseButton: boolean;
};

export type PhoneDrawerOptions = {
  title?: ReactNode;
  children: ReactNode;
  height?: number | string;
  closeOnOverlayClick?: boolean;
  withCloseButton?: boolean;
};

type PhoneDrawerContextValue = {
  openDrawer: (options: PhoneDrawerOptions) => void;
  closeDrawer: () => void;
  isDrawerOpen: boolean;
};

const PhoneDrawerContext = createContext<PhoneDrawerContextValue | null>(null);

const DEFAULT_HEIGHT = '62%';

function normalizeHeight(value: number | string | undefined) {
  if (typeof value === 'number') {
    return `${value}px`;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return value;
  }
  return DEFAULT_HEIGHT;
}

export function PhoneDrawerProvider({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { t } = useLocales();
  const [drawerState, setDrawerState] = useState<DrawerState | null>(null);
  const [isExiting, setIsExiting] = useState(false);

  const closeDrawer = useCallback(() => {
    if (!drawerState) return;
    setIsExiting(true);
  }, [drawerState]);

  const unmountDrawer = useCallback(() => {
    setDrawerState(null);
    setIsExiting(false);
  }, []);

  const openDrawer = useCallback((options: PhoneDrawerOptions) => {
    setIsExiting(false);
    setDrawerState({
      title: options.title ?? t('modal.drawer'),
      content: options.children,
      height: normalizeHeight(options.height),
      closeOnOverlayClick: options.closeOnOverlayClick ?? true,
      withCloseButton: options.withCloseButton ?? true,
    });
  }, [t]);

  useEffect(() => {
    if (!drawerState) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeDrawer();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerState, closeDrawer]);

  const contextValue = useMemo(
    () => ({
      openDrawer,
      closeDrawer,
      isDrawerOpen: drawerState !== null,
    }),
    [openDrawer, closeDrawer, drawerState]
  );

  const rootClassName = `${classes.scope} ${className ?? ''}`.trim();

  return (
    <PhoneDrawerContext.Provider value={contextValue}>
      <div className={rootClassName}>
        {children}
        {drawerState ? (
          <div
            className={classes.overlay}
            onClick={() => {
              if (!drawerState.closeOnOverlayClick) return;
              closeDrawer();
            }}
          >
            <div
              className={`${classes.panel} ${isExiting ? classes.panelExiting : ''}`}
              style={{ height: drawerState.height }}
              onClick={(event) => event.stopPropagation()}
              onAnimationEnd={() => isExiting && unmountDrawer()}
              role="dialog"
              aria-modal="true"
            >
              <div className={classes.header}>
                <Text fw={600}>{drawerState.title}</Text>
                {drawerState.withCloseButton ? (
                  <ActionIcon variant="light" onClick={closeDrawer} aria-label={t('modal.closeDrawer')}>
                    <Icon icon="lucide:x" width={16} height={16} />
                  </ActionIcon>
                ) : null}
              </div>
              <div className={classes.body}>{drawerState.content}</div>
            </div>
          </div>
        ) : null}
      </div>
    </PhoneDrawerContext.Provider>
  );
}

export function usePhoneDrawer() {
  const context = useContext(PhoneDrawerContext);
  if (!context) {
    throw new Error('usePhoneDrawer must be used within PhoneDrawerProvider');
  }
  return context;
}
