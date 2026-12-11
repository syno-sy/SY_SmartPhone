import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import {
  Box,
  factory,
  Loader,
  useProps,
  useStyles,
  type BoxProps,
  type ElementProps,
  type Factory,
  type StylesApiProps,
} from '@mantine/core';
import { Glass } from './Glass';
import classes from './GlassDialog.module.css';

export type GlassDialogStylesNames =
  'root' | 'card' | 'body' | 'title' | 'description' | 'actions' | 'action';

export type GlassDialogAction = {
  label: ReactNode;
  /** default = neutral glass pill, primary = blue, danger = red. */
  variant?: 'default' | 'primary' | 'danger';
  /** Submit the dialog's form (Enter does the same). */
  submit?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
};

export interface GlassDialogProps
  extends BoxProps, StylesApiProps<GlassDialogFactory>, ElementProps<'div', 'title' | 'onSubmit'> {
  opened: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  /** Usually <GlassDialog.Fields> with inputs. */
  children?: ReactNode;
  /** Buttons, left to right. */
  actions?: GlassDialogAction[];
  /** Called on Enter or a submit action. */
  onSubmit?: () => void;
  /** Close when the dimmed backdrop is clicked. Default true. */
  closeOnOverlayClick?: boolean;
}

export type GlassDialogFactory = Factory<{
  props: GlassDialogProps;
  ref: HTMLDivElement;
  stylesNames: GlassDialogStylesNames;
  staticComponents: {
    Fields: typeof GlassDialogFields;
    Input: typeof GlassDialogInput;
  };
}>;

const LEAVE_MS = 180;

const defaultProps = { closeOnOverlayClick: true } satisfies Partial<GlassDialogProps>;

/** Grouped box for dialog inputs, with hairlines between them. */
function GlassDialogFields({ className, ...others }: ComponentPropsWithoutRef<'div'>) {
  return <div className={[classes.fields, className].filter(Boolean).join(' ')} {...others} />;
}

/** Borderless input for a GlassDialog.Fields group. `label` becomes the accessible name. */
function GlassDialogInput({
  label,
  className,
  placeholder,
  ...others
}: ComponentPropsWithoutRef<'input'> & { label?: string }) {
  return (
    <div className={classes.field}>
      <input
        className={[classes.input, className].filter(Boolean).join(' ')}
        aria-label={label ?? placeholder}
        placeholder={placeholder || label}
        {...others}
      />
    </div>
  );
}

/**
 * Centered frosted-glass dialog (codem "dlg"): title, description, optional
 * fields and a row of pill buttons. Renders inside the nearest positioned
 * ancestor, so it stays on the phone screen. Escape closes it.
 */
export const GlassDialog = factory<GlassDialogFactory>((_props) => {
  const props = useProps('GlassDialog', defaultProps, _props);
  const {
    classNames,
    className,
    style,
    styles,
    unstyled,
    vars,
    attributes,
    opened,
    onClose,
    title,
    description,
    children,
    actions,
    onSubmit,
    closeOnOverlayClick,
    ...others
  } = props;

  const getStyles = useStyles<GlassDialogFactory>({
    name: 'GlassDialog',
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

  // Stay mounted while the leave animation plays.
  const [mounted, setMounted] = useState(opened);
  const [state, setState] = useState<'enter' | 'open' | 'leave'>('enter');
  const cardRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (opened) {
      setMounted(true);
      setState('enter');
      const frame = requestAnimationFrame(() => setState('open'));
      return () => cancelAnimationFrame(frame);
    }
    setState('leave');
    const id = window.setTimeout(() => setMounted(false), LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [opened]);

  // Focus the first input, else the last (main) button.
  useEffect(() => {
    if (!opened || !mounted) return;
    const id = window.setTimeout(() => {
      const card = cardRef.current;
      const target =
        card?.querySelector<HTMLElement>('input, textarea') ??
        card?.querySelector<HTMLElement>('button:last-of-type');
      target?.focus({ preventScroll: true });
    }, 30);
    return () => window.clearTimeout(id);
  }, [opened, mounted]);

  if (!mounted) return null;

  return (
    <Box
      {...getStyles('root')}
      data-state={state}
      role="presentation"
      onMouseDown={(event) => {
        if (closeOnOverlayClick && event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
      {...others}
    >
      <Glass
        component="form"
        ref={cardRef}
        radius={48}
        {...getStyles('card')}
        role="alertdialog"
        aria-modal
        noValidate
        onSubmit={(event: React.FormEvent) => {
          event.preventDefault();
          onSubmit?.();
        }}
      >
        <div {...getStyles('body')}>
          {title && <h2 {...getStyles('title')}>{title}</h2>}
          {description && <p {...getStyles('description')}>{description}</p>}
          {children}
          {actions && actions.length > 0 && (
            <div {...getStyles('actions')}>
              {actions.map((action, index) => (
                <button
                  key={index}
                  type={action.submit ? 'submit' : 'button'}
                  {...getStyles('action')}
                  data-variant={action.variant ?? 'default'}
                  disabled={action.disabled || action.loading}
                  onClick={action.submit ? undefined : action.onClick}
                >
                  {action.loading ? <Loader size="xs" color="currentColor" /> : action.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </Glass>
    </Box>
  );
});

GlassDialog.displayName = 'GlassDialog';
GlassDialog.classes = classes;
GlassDialog.Fields = GlassDialogFields;
GlassDialog.Input = GlassDialogInput;
