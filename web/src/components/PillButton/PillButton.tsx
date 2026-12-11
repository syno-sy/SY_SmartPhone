import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { useLocales } from '../../providers/LocaleProvider';
import { Glass } from '../Glass';
import classes from './PillButton.module.css';

type PillButtonProps = Omit<ComponentPropsWithoutRef<'button'>, 'children'> & {
  /** Iconify name, shown before the label. */
  icon?: string;
  /** Accent text: the "on" state of Edit/Done, Select All, a Done that saves. Colour: --pill-accent. */
  accent?: boolean;
} & ({ children: ReactNode } | { children?: undefined; 'aria-label': string });

/**
 * Small glass button for common app header actions.
 * With no label it is a 44u circle. An app sets its accent with --pill-accent.
 */
export function PillButton({ icon, accent, children, className, ...rest }: PillButtonProps) {
  return (
    <Glass
      component="button"
      type="button"
      interactive
      className={className ? `${classes.pill} ${className}` : classes.pill}
      data-round={children === undefined || undefined}
      data-accent={accent || undefined}
      {...rest}
    >
      {icon && <Icon icon={icon} aria-hidden="true" />}
      {children}
    </Glass>
  );
}

/** A labeled Back button is a pill. The icon-only variant is circular. */
export function BackButton({
  label,
  ...rest
}: Omit<ComponentPropsWithoutRef<'button'>, 'children'> & { label?: string }) {
  const { t } = useLocales();
  const icon = 'solar:alt-arrow-left-linear';
  return label ? (
    <PillButton icon={icon} accent {...rest}>
      {label}
    </PillButton>
  ) : (
    <PillButton icon={icon} aria-label={t('common.back')} {...rest} />
  );
}
