import { useState } from 'react';
import { Icon } from '@iconify/react';
import { useLocales } from '../../../providers/LocaleProvider';
import { formatPhoneNumber, phoneDigitLimit } from '../../../utils/phoneNumber';
import { PhoneNumber } from '../../PhoneNumber';
import type { PhoneActions } from './Phone';
import type { PhoneContact } from './phone.types';
import { digitsOnly, findContact } from './phoneFormat';
import classes from './Phone.module.css';

const KEYS: [string, string][] = [
  ['1', ''],
  ['2', 'ABC'],
  ['3', 'DEF'],
  ['4', 'GHI'],
  ['5', 'JKL'],
  ['6', 'MNO'],
  ['7', 'PQRS'],
  ['8', 'TUV'],
  ['9', 'WXYZ'],
  ['*', ''],
  ['0', '+'],
  ['#', ''],
];
/** GSM code: dialling #31# before a number hides your caller ID. */
const HIDE_ID = '#31#';

export default function PhoneKeyPad({
  contacts,
  actions,
}: {
  contacts: PhoneContact[];
  actions: PhoneActions;
}) {
  const { t } = useLocales();
  const [value, setValue] = useState('');

  const hidden = value.startsWith(HIDE_ID);
  const dial = hidden ? value.slice(HIDE_ID.length) : value;
  const number = digitsOnly(dial);
  const display = formatPhoneNumber(dial);
  const known = findContact(contacts, number);

  function press(key: string) {
    if (value.length >= 20 || number.length >= phoneDigitLimit()) return;
    setValue(value + key);
  }

  return (
    <div className={classes.kp}>
      <div
        className={classes.kpNumber}
        data-long={display.length + (hidden ? HIDE_ID.length : 0) > 13 || undefined}
      >
        {hidden && HIDE_ID}
        <PhoneNumber value={dial || ' '} />
      </div>
      {hidden ? (
        <p className={classes.kpHint}>{t('phone.callerIdHidden')}</p>
      ) : known ? (
        <p className={classes.kpHint}>
          <PhoneNumber value={known.name} />
        </p>
      ) : (
        number && (
          <button type="button" className={classes.kpAdd} onClick={() => actions.save(number)}>
            {t('phone.addNumber')}
          </button>
        )
      )}

      <div className={classes.kpGrid}>
        {KEYS.map(([digit, letters]) => (
          <button key={digit} type="button" className={classes.kpKey} onClick={() => press(digit)}>
            <span className={classes.kpDigit}>{digit}</span>
            {letters && <span className={classes.kpLetters}>{letters}</span>}
          </button>
        ))}
      </div>

      <button
        type="button"
        className={classes.kpCall}
        aria-label={t('phone.call')}
        disabled={!number}
        onClick={() => actions.call(number, known?.name, hidden)}
      >
        <Icon icon="solar:phone-bold" />
      </button>
      {value && (
        <button
          type="button"
          className={classes.kpBack}
          aria-label={t('common.delete')}
          onClick={() => setValue((current) => current.slice(0, -1))}
        >
          <Icon icon="solar:backspace-linear" />
        </button>
      )}
    </div>
  );
}
