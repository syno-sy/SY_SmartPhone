import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Button, Group, Paper, Stack, Text, TextInput } from '@mantine/core';
import classes from './PhoneModalProvider.module.css';

export type PhoneTextModalOptions = {
  title?: string;
  description?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  initialValue?: string;
  allowEmpty?: boolean;
};

type PhoneTextModalState = {
  title: string;
  description: string;
  placeholder: string;
  confirmLabel: string;
  cancelLabel: string;
  initialValue: string;
  allowEmpty: boolean;
};

type PhoneModalContextValue = {
  openTextModal: (options?: PhoneTextModalOptions) => Promise<string | null>;
  closeModal: () => void;
};

const PhoneModalContext = createContext<PhoneModalContextValue | null>(null);

const DEFAULT_MODAL_OPTIONS: PhoneTextModalState = {
  title: 'Permission Request',
  description: 'Type your request to continue.',
  placeholder: 'Enter text',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  initialValue: '',
  allowEmpty: false,
};

export function PhoneModalProvider({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [modalState, setModalState] = useState<PhoneTextModalState | null>(null);
  const [inputValue, setInputValue] = useState('');
  const resolverRef = useRef<((value: string | null) => void) | null>(null);

  const resolveAndClose = useCallback((value: string | null) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setModalState(null);
    resolver?.(value);
  }, []);

  const closeModal = useCallback(() => {
    resolveAndClose(null);
  }, [resolveAndClose]);

  const openTextModal = useCallback((options: PhoneTextModalOptions = {}) => {
    if (resolverRef.current) {
      resolverRef.current(null);
      resolverRef.current = null;
    }

    const mergedState: PhoneTextModalState = {
      title: options.title ?? DEFAULT_MODAL_OPTIONS.title,
      description: options.description ?? DEFAULT_MODAL_OPTIONS.description,
      placeholder: options.placeholder ?? DEFAULT_MODAL_OPTIONS.placeholder,
      confirmLabel: options.confirmLabel ?? DEFAULT_MODAL_OPTIONS.confirmLabel,
      cancelLabel: options.cancelLabel ?? DEFAULT_MODAL_OPTIONS.cancelLabel,
      initialValue: options.initialValue ?? DEFAULT_MODAL_OPTIONS.initialValue,
      allowEmpty: options.allowEmpty ?? DEFAULT_MODAL_OPTIONS.allowEmpty,
    };

    setModalState(mergedState);
    setInputValue(mergedState.initialValue);

    return new Promise<string | null>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (resolverRef.current) {
        resolverRef.current(null);
        resolverRef.current = null;
      }
    };
  }, []);

  const canConfirm = useMemo(() => {
    if (!modalState) return false;
    if (modalState.allowEmpty) return true;
    return inputValue.trim().length > 0;
  }, [modalState, inputValue]);

  const handleConfirm = useCallback(() => {
    if (!modalState) return;
    const nextValue = modalState.allowEmpty ? inputValue : inputValue.trim();
    if (!modalState.allowEmpty && nextValue.length === 0) return;
    resolveAndClose(nextValue);
  }, [inputValue, modalState, resolveAndClose]);

  const contextValue = useMemo(
    () => ({
      openTextModal,
      closeModal,
    }),
    [openTextModal, closeModal]
  );

  const rootClassName = `${classes.scope} ${className ?? ''}`.trim();

  return (
    <PhoneModalContext.Provider value={contextValue}>
      <div className={rootClassName}>
        {children}
        {modalState ? (
          <div className={classes.overlay} onClick={closeModal}>
            <Paper className={classes.modal} p="md" withBorder onClick={(event) => event.stopPropagation()}>
              <Stack gap="sm">
                <Text fw={600}>{modalState.title}</Text>
                <Text size="sm" c="dimmed">
                  {modalState.description}
                </Text>
                <TextInput
                  autoFocus
                  value={inputValue}
                  placeholder={modalState.placeholder}
                  onChange={(event) => setInputValue(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      closeModal();
                      return;
                    }

                    if (event.key === 'Enter') {
                      event.preventDefault();
                      handleConfirm();
                    }
                  }}
                />
                <Group justify="flex-end">
                  <Button variant="default" onClick={closeModal}>
                    {modalState.cancelLabel}
                  </Button>
                  <Button onClick={handleConfirm} disabled={!canConfirm}>
                    {modalState.confirmLabel}
                  </Button>
                </Group>
              </Stack>
            </Paper>
          </div>
        ) : null}
      </div>
    </PhoneModalContext.Provider>
  );
}

export function usePhoneModal() {
  const context = useContext(PhoneModalContext);
  if (!context) {
    throw new Error('usePhoneModal must be used within PhoneModalProvider');
  }
  return context;
}
