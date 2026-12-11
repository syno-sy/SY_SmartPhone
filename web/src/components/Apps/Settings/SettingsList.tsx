import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { useLocales } from '../../../providers/LocaleProvider';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton } from '../../PillButton/PillButton';
import classes from './Settings.module.css';

/**
 * codem Settings building blocks: an uppercase section label, a rounded group of rows,
 * a row with a coloured glyph, and a sub-page with codem's glass back button.
 */
export function SettingsSection({
  label,
  aside,
  children,
}: {
  label: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <p className={classes.label}>
        {label}
        {aside != null && <span>{aside}</span>}
      </p>
      {children}
    </>
  );
}

export function SettingsGroup({ children }: { children: ReactNode }) {
  return <section className={classes.card}>{children}</section>;
}

/** codem .sp__glyph: a 32u rounded square with a top-to-bottom gradient behind a white icon. */
export function SettingsGlyph({
  icon,
  from,
  to = from,
}: {
  icon: string;
  from: string;
  to?: string;
}) {
  return (
    <span className={classes.glyph} style={{ background: `linear-gradient(${from}, ${to})` }}>
      <Icon icon={icon} aria-hidden="true" />
    </span>
  );
}

type SettingsItemProps = {
  label: ReactNode;
  /** A second line under the label. */
  hint?: ReactNode;
  /** A SettingsGlyph or an app icon. */
  icon?: ReactNode;
  /** Grey text before the chevron. */
  value?: ReactNode;
  /** Replaces value and chevron (a switch, a tick). */
  right?: ReactNode;
  onClick?: () => void;
  /** Greys the row out; with no onClick it reads "Not available". */
  disabled?: boolean;
};

export function SettingsItem({
  label,
  hint,
  icon,
  value,
  right,
  onClick,
  disabled,
}: SettingsItemProps) {
  const { t } = useLocales();
  const body = (
    <>
      {icon}
      <span className={classes.rowLabel}>
        <span>{label}</span>
        {(hint ?? (disabled && !onClick && t('settings.notAvailable'))) && (
          <small>{hint ?? t('settings.notAvailable')}</small>
        )}
      </span>
      {right ?? (
        <>
          {value != null && <span className={classes.rowValue}>{value}</span>}
          {onClick && <Chevron />}
        </>
      )}
    </>
  );

  return onClick || disabled ? (
    <button type="button" className={classes.row} onClick={onClick} disabled={disabled}>
      {body}
    </button>
  ) : (
    <div className={classes.row}>{body}</div>
  );
}

export function Chevron() {
  return (
    <Icon icon="solar:alt-arrow-right-linear" className={classes.chevron} aria-hidden="true" />
  );
}

/** The blue tick of a chosen row, or an empty ring. */
export function SettingsTick({ on }: { on: boolean }) {
  return on ? (
    <Icon icon="solar:check-circle-bold" className={classes.tick} aria-hidden="true" />
  ) : (
    <span className={classes.radio} aria-hidden="true" />
  );
}

export function SettingsPageHeader({ title, onBack }: { title: ReactNode; onBack?: () => void }) {
  return (
    <header className={classes.pageHead}>
      {onBack && <BackButton onClick={onBack} />}
      <span className={classes.pageTitle}>{title}</span>
    </header>
  );
}

/** A Settings sub-page: codem header, 18u sides, room under the last group. */
export function SettingsPage({
  title,
  onBack,
  children,
}: {
  title: ReactNode;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <PhoneAppPage
      background="var(--settings-bg)"
      inlinePadding="calc(18 * var(--u))"
      bottomInset="calc(56 * var(--u))"
      header={<SettingsPageHeader title={title} onBack={onBack} />}
    >
      {children}
    </PhoneAppPage>
  );
}
