import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import type { TextInput } from '@mantine/core';
import { GlassDialog } from '../components/Glass';
import { useLocales } from '../providers/LocaleProvider';
import { phoneInputProps } from '../utils/phoneNumber';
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

export type PhoneConfirmModalOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button, for deleting and other destructive actions. */
  danger?: boolean;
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
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  closeOnOverlayClick: boolean;
  fields: ResolvedModalField[];
  danger: boolean;
};

type PhoneModalContextValue = {
  openTextModal: (options?: PhoneTextModalOptions) => Promise<string | null>;
  openFormModal: (options: PhoneFormModalOptions) => Promise<Record<string, string> | null>;
  /** Yes/no question. Resolves true when confirmed. */
  openConfirmModal: (options: PhoneConfirmModalOptions) => Promise<boolean>;
  isModalOpen: boolean;
};

const PhoneModalContext = createContext<PhoneModalContextValue | null>(null);

const SINGLE_TEXT_FIELD_KEY = 'value';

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
  const { t } = useLocales();
  const [modalState, setModalState] = useState<PhoneModalState | null>(null);
  const updateField = (key: string, value: string) =>
    setFormValues((current) => ({ ...current, [key]: value }));
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const resolverRef = useRef<((value: Record<string, string> | null) => void) | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const resolveAndClose = useCallback((value: Record<string, string> | null) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setModalState(null);
    setFormValues({});
    resolver?.(value);
  }, []);

  const closeModal = useCallback(() => {
    resolveAndClose(null);
  }, [resolveAndClose]);

  const showModal = useCallback((state: PhoneModalState, initialValues: Record<string, string>) => {
    if (resolverRef.current) {
      resolverRef.current(null);
    } else if (document.activeElement instanceof HTMLElement) {
      openerRef.current = document.activeElement;
    }
    setModalState(state);
    setFormValues(initialValues);
    return new Promise<Record<string, string> | null>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const openConfirmModal = useCallback(
    async (options: PhoneConfirmModalOptions) => {
      const values = await showModal(
        {
          title: options.title,
          description: options.description ?? '',
          confirmLabel: options.confirmLabel ?? t('common.confirm'),
          cancelLabel: options.cancelLabel ?? t('common.cancel'),
          closeOnOverlayClick: options.closeOnOverlayClick ?? true,
          fields: [],
          danger: options.danger ?? false,
        },
        {}
      );
      return values !== null;
    },
    [showModal, t]
  );

  const openFormModal = useCallback(
    (options: PhoneFormModalOptions) => {
      const { fields, initialValues } = normalizeFields(
        options.fields.length > 0
          ? options.fields
          : [{ key: SINGLE_TEXT_FIELD_KEY, placeholder: t('modal.enterText'), type: 'text' }]
      );

      return showModal(
        {
          title: options.title ?? t('modal.permissionRequest'),
          description: options.description ?? t('modal.typeRequestToContinue'),
          confirmLabel: options.confirmLabel ?? t('common.confirm'),
          cancelLabel: options.cancelLabel ?? t('common.cancel'),
          closeOnOverlayClick: options.closeOnOverlayClick ?? true,
          fields,
          danger: false,
        },
        initialValues
      );
    },
    [showModal, t]
  );

  const openTextModal = useCallback(
    async (options: PhoneTextModalOptions = {}) => {
      const values = await openFormModal({
        ...options,
        fields: [
          {
            key: SINGLE_TEXT_FIELD_KEY,
            placeholder: options.placeholder ?? t('modal.enterText'),
            initialValue: options.initialValue,
            required: !options.allowEmpty,
            type: 'text',
          },
        ],
      });
      return values?.[SINGLE_TEXT_FIELD_KEY] ?? null;
    },
    [openFormModal, t]
  );

  useEffect(() => {
    if (!modalState) {
      openerRef.current?.focus({ preventScroll: true });
      openerRef.current = null;
    }
  }, [modalState]);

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

    resolveAndClose(values);
  }, [formValues, modalState, resolveAndClose]);

  const contextValue = useMemo(
    () => ({
      openTextModal,
      openFormModal,
      openConfirmModal,
      isModalOpen: modalState !== null,
    }),
    [openTextModal, openFormModal, openConfirmModal, modalState]
  );

  // Keep the last content while the dialog animates out.
  const lastState = useRef<PhoneModalState | null>(null);
  if (modalState) lastState.current = modalState;
  const shown = modalState ?? lastState.current;

  const rootClassName = `${classes.scope} ${className ?? ''}`.trim();

  return (
    <PhoneModalContext.Provider value={contextValue}>
      <div
        className={rootClassName}
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' &&
            !event.defaultPrevented &&
            !event.nativeEvent.isComposing &&
            modalState
          ) {
            event.preventDefault();
            closeModal();
          }
        }}
      >
        {children}
        <GlassDialog
          data-phone-overlay
          opened={modalState !== null}
          onClose={closeModal}
          closeOnOverlayClick={shown?.closeOnOverlayClick}
          title={shown?.title}
          description={shown?.description || undefined}
          onSubmit={handleConfirm}
          actions={
            shown
              ? [
                  { label: shown.cancelLabel, onClick: closeModal },
                  {
                    label: shown.confirmLabel,
                    variant: shown.danger ? 'danger' : 'primary',
                    submit: true,
                    disabled: !canConfirm,
                  },
                ]
              : []
          }
        >
          {shown && shown.fields.length > 0 && (
            <GlassDialog.Fields>
              {shown.fields.map((field) => (
                <GlassDialog.Input
                  key={field.key}
                  type={field.type}
                  label={field.label}
                  placeholder={field.placeholder}
                  {...(field.type === 'tel'
                    ? phoneInputProps(
                        formValues[field.key] ?? '',
                        (next) => updateField(field.key, next),
                        'tel'
                      )
                    : {
                        value: formValues[field.key] ?? '',
                        onChange: (event) => updateField(field.key, event.currentTarget.value),
                      })}
                />
              ))}
            </GlassDialog.Fields>
          )}
        </GlassDialog>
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
