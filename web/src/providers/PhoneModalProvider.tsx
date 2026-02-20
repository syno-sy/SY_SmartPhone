import {
  type ComponentProps,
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
  closeOnOverlayClick?: boolean;
};

export type PhoneModalField = {
  key: string;
  label?: string;
  placeholder?: string;
  initialValue?: string;
  required?: boolean;
  type?: ComponentProps<typeof TextInput>['type'];
};

export type PhoneFormModalOptions = {
  title?: string;
  description?: string;
  fields: PhoneModalField[];
  confirmLabel?: string;
  cancelLabel?: string;
  closeOnOverlayClick?: boolean;
};

type ResolvedModalField = {
  key: string;
  label?: string;
  placeholder: string;
  required: boolean;
  type?: ComponentProps<typeof TextInput>['type'];
};

type PhoneModalState = {
  mode: 'text' | 'form';
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  closeOnOverlayClick: boolean;
  fields: ResolvedModalField[];
};

type PhoneModalContextValue = {
  openTextModal: (options?: PhoneTextModalOptions) => Promise<string | null>;
  openFormModal: (options: PhoneFormModalOptions) => Promise<Record<string, string> | null>;
  closeModal: () => void;
  isModalOpen: boolean;
};

const PhoneModalContext = createContext<PhoneModalContextValue | null>(null);

const SINGLE_TEXT_FIELD_KEY = 'value';

const DEFAULT_MODAL_OPTIONS = {
  title: 'Permission Request',
  description: 'Type your request to continue.',
  placeholder: 'Enter text',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  closeOnOverlayClick: true,
};

function normalizeFields(fields: PhoneModalField[]) {
  const seenKeys = new Set<string>();
  const normalizedFields: ResolvedModalField[] = [];
  const initialValues: Record<string, string> = {};

  fields.forEach((field, index) => {
    const rawKey = field.key.trim();
    let key = rawKey.length > 0 ? rawKey : `field_${index + 1}`;
    if (seenKeys.has(key)) {
      let suffix = 2;
      while (seenKeys.has(`${key}_${suffix}`)) {
        suffix += 1;
      }
      key = `${key}_${suffix}`;
    }
    seenKeys.add(key);

    normalizedFields.push({
      key,
      label: field.label,
      placeholder: field.placeholder ?? '',
      required: field.required ?? false,
      type: field.type,
    });
    initialValues[key] = field.initialValue ?? '';
  });

  return { fields: normalizedFields, initialValues };
}

export function PhoneModalProvider({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [modalState, setModalState] = useState<PhoneModalState | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const resolverRef = useRef<((value: unknown) => void) | null>(null);

  const resolveAndClose = useCallback((value: unknown) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setModalState(null);
    setFormValues({});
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

    const allowEmpty = options.allowEmpty ?? false;
    const mergedState: PhoneModalState = {
      mode: 'text',
      title: options.title ?? DEFAULT_MODAL_OPTIONS.title,
      description: options.description ?? DEFAULT_MODAL_OPTIONS.description,
      confirmLabel: options.confirmLabel ?? DEFAULT_MODAL_OPTIONS.confirmLabel,
      cancelLabel: options.cancelLabel ?? DEFAULT_MODAL_OPTIONS.cancelLabel,
      closeOnOverlayClick: options.closeOnOverlayClick ?? DEFAULT_MODAL_OPTIONS.closeOnOverlayClick,
      fields: [
        {
          key: SINGLE_TEXT_FIELD_KEY,
          placeholder: options.placeholder ?? DEFAULT_MODAL_OPTIONS.placeholder,
          required: !allowEmpty,
          type: 'text',
        },
      ],
    };

    setModalState(mergedState);
    setFormValues({
      [SINGLE_TEXT_FIELD_KEY]: options.initialValue ?? '',
    });

    return new Promise<string | null>((resolve) => {
      resolverRef.current = resolve as (value: unknown) => void;
    });
  }, []);

  const openFormModal = useCallback((options: PhoneFormModalOptions) => {
    if (resolverRef.current) {
      resolverRef.current(null);
      resolverRef.current = null;
    }

    const normalized = normalizeFields(options.fields);
    const fallbackField: ResolvedModalField = {
      key: SINGLE_TEXT_FIELD_KEY,
      placeholder: DEFAULT_MODAL_OPTIONS.placeholder,
      required: false,
      type: 'text',
    };

    const fields = normalized.fields.length > 0 ? normalized.fields : [fallbackField];
    const initialValues =
      normalized.fields.length > 0
        ? normalized.initialValues
        : { [SINGLE_TEXT_FIELD_KEY]: '' };

    setModalState({
      mode: 'form',
      title: options.title ?? DEFAULT_MODAL_OPTIONS.title,
      description: options.description ?? DEFAULT_MODAL_OPTIONS.description,
      confirmLabel: options.confirmLabel ?? DEFAULT_MODAL_OPTIONS.confirmLabel,
      cancelLabel: options.cancelLabel ?? DEFAULT_MODAL_OPTIONS.cancelLabel,
      closeOnOverlayClick: options.closeOnOverlayClick ?? DEFAULT_MODAL_OPTIONS.closeOnOverlayClick,
      fields,
    });
    setFormValues(initialValues);

    return new Promise<Record<string, string> | null>((resolve) => {
      resolverRef.current = resolve as (value: unknown) => void;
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
    return modalState.fields.every((field) => {
      if (!field.required) return true;
      return (formValues[field.key] ?? '').trim().length > 0;
    });
  }, [modalState, formValues]);

  const handleConfirm = useCallback(() => {
    if (!modalState) return;

    const values: Record<string, string> = {};
    for (const field of modalState.fields) {
      const rawValue = formValues[field.key] ?? '';
      const nextValue = field.required ? rawValue.trim() : rawValue;
      if (field.required && nextValue.length === 0) {
        return;
      }
      values[field.key] = nextValue;
    }

    if (modalState.mode === 'text') {
      resolveAndClose(values[SINGLE_TEXT_FIELD_KEY] ?? '');
      return;
    }

    resolveAndClose(values);
  }, [formValues, modalState, resolveAndClose]);

  const contextValue = useMemo(
    () => ({
      openTextModal,
      openFormModal,
      closeModal,
      isModalOpen: modalState !== null,
    }),
    [openTextModal, openFormModal, closeModal, modalState]
  );

  const rootClassName = `${classes.scope} ${className ?? ''}`.trim();

  return (
    <PhoneModalContext.Provider value={contextValue}>
      <div className={rootClassName}>
        {children}
        {modalState ? (
          <div
            className={classes.overlay}
            onClick={() => {
              if (!modalState.closeOnOverlayClick) return;
              closeModal();
            }}
          >
            <Paper className={classes.modal} p="md" withBorder onClick={(event) => event.stopPropagation()}>
              <Stack gap="sm">
                <Text fw={600}>{modalState.title}</Text>
                <Text size="sm" c="dimmed">
                  {modalState.description}
                </Text>
                {modalState.fields.map((field, index) => (
                  <TextInput
                    key={field.key}
                    autoFocus={index === 0}
                    type={field.type}
                    label={field.label}
                    value={formValues[field.key] ?? ''}
                    placeholder={field.placeholder}
                    onChange={(event) => {
                      const nextValue = event.currentTarget.value;
                      setFormValues((current) => ({
                        ...current,
                        [field.key]: nextValue,
                      }));
                    }}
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
                ))}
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
