import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  PHONE_DRAWER_LAYER,
  PhoneDrawer,
  type PhoneDrawerProps,
} from '../components/PhoneDrawer/PhoneDrawer';
import { useLocales } from './LocaleProvider';
import { usePhoneModal } from './PhoneModalProvider';
import classes from './PhoneDrawerProvider.module.css';

type DrawerState = Omit<PhoneDrawerOptions, 'children'> & { content: ReactNode };

/** Options for the imperative API; the sheet itself is the reusable <PhoneDrawer>. */
export type PhoneDrawerOptions = Pick<
  PhoneDrawerProps,
  | 'title'
  | 'description'
  | 'icon'
  | 'badgeGradient'
  | 'height'
  | 'withCloseButton'
  | 'classNames'
  | 'styles'
> & {
  children: ReactNode;
  closeOnOverlayClick?: boolean;
};

type PhoneDrawerContextValue = {
  openDrawer: (options: PhoneDrawerOptions) => void;
  closeDrawer: () => void;
};

const PhoneDrawerContext = createContext<PhoneDrawerContextValue | null>(null);

export function PhoneDrawerProvider({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { t } = useLocales();
  const { isModalOpen } = usePhoneModal();
  const [drawerState, setDrawerState] = useState<DrawerState | null>(null);
  const [isExiting, setIsExiting] = useState(false);

  const closeDrawer = useCallback(() => setIsExiting(true), []);

  const unmountDrawer = useCallback(() => {
    setDrawerState(null);
    setIsExiting(false);
  }, []);

  const openDrawer = useCallback(
    (options: PhoneDrawerOptions) => {
      setIsExiting(false);
      const { children: content, ...rest } = options;
      setDrawerState({ ...rest, title: rest.title ?? t('modal.drawer'), content });
    },
    [t]
  );

  const contextValue = useMemo(
    () => ({
      openDrawer,
      closeDrawer,
    }),
    [openDrawer, closeDrawer]
  );

  const rootClassName = `${classes.scope} ${className ?? ''}`.trim();

  return (
    <PhoneDrawerContext.Provider value={contextValue}>
      <div
        className={rootClassName}
        {...{ [PHONE_DRAWER_LAYER]: '' }}
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' &&
            !event.defaultPrevented &&
            !event.nativeEvent.isComposing &&
            drawerState &&
            !isExiting &&
            !isModalOpen
          ) {
            event.preventDefault();
            closeDrawer();
          }
        }}
      >
        {children}
        <PhoneDrawer
          opened={drawerState !== null && !isExiting}
          onClose={closeDrawer}
          onExitTransitionEnd={unmountDrawer}
          title={drawerState?.title}
          description={drawerState?.description}
          icon={drawerState?.icon}
          badgeGradient={drawerState?.badgeGradient}
          height={drawerState?.height}
          classNames={drawerState?.classNames}
          styles={drawerState?.styles}
          closeOnEscape={false}
          trapFocus={!isModalOpen}
          closeOnClickOutside={drawerState?.closeOnOverlayClick ?? true}
          withCloseButton={drawerState?.withCloseButton ?? true}
        >
          {drawerState?.content}
        </PhoneDrawer>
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
