import { useEffect, useState } from 'react';
import { useLocales } from '../../../providers/LocaleProvider';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { useAppActive, useAppStatusBar } from '../appActive';
import {
  clearLabel,
  formatDisplay,
  INITIAL,
  press,
  type CalcKey,
  type Operator,
} from './calcState';
import classes from './Calculator.module.css';

const OPERATORS: Record<Operator, string> = { '/': '÷', '*': '×', '-': '−', '+': '+' };
const KEYBOARD: Record<string, CalcKey> = {
  Enter: '=',
  '=': '=',
  Backspace: 'back',
  Delete: 'clear',
  '%': 'percent',
  ',': '.',
};

/** Calculator layout with AC, ±, %, an orange operator column, and a wide 0. */
function Calculator() {
  const { t } = useLocales();
  const [state, setState] = useState(INITIAL);
  const key = (k: CalcKey) => setState((current) => press(current, k));

  useAppStatusBar('light');
  const active = useAppActive();

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const k = KEYBOARD[event.key] ?? event.key;
      if (/^[\d.]$/.test(k) || k in OPERATORS || Object.values(KEYBOARD).includes(k as CalcKey)) {
        event.preventDefault();
        setState((current) => press(current, k as CalcKey));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  const text = state.display === 'error' ? t('calculator.error') : formatDisplay(state.display);
  const digit = (d: string) => (
    <button type="button" className={classes.btn} onClick={() => key(d as CalcKey)}>
      {d}
    </button>
  );
  const op = (o: Operator) => (
    <button
      type="button"
      className={classes.btn}
      data-kind="op"
      data-active={(state.waiting && state.op === o) || undefined}
      onClick={() => key(o)}
    >
      {OPERATORS[o]}
    </button>
  );

  return (
    <PhoneAppPage background="#000" scrollable={false}>
      <div className={classes.calculator}>
        <output
          className={classes.display}
          data-small={text.length > 9 || undefined}
          aria-live="polite"
        >
          {text}
        </output>
        <div className={classes.keys}>
          <button
            type="button"
            className={classes.btn}
            data-kind="func"
            onClick={() => key('clear')}
          >
            {clearLabel(state)}
          </button>
          <button
            type="button"
            className={classes.btn}
            data-kind="func"
            onClick={() => key('sign')}
          >
            +/-
          </button>
          <button
            type="button"
            className={classes.btn}
            data-kind="func"
            onClick={() => key('percent')}
          >
            %
          </button>
          {op('/')}
          {digit('7')}
          {digit('8')}
          {digit('9')}
          {op('*')}
          {digit('4')}
          {digit('5')}
          {digit('6')}
          {op('-')}
          {digit('1')}
          {digit('2')}
          {digit('3')}
          {op('+')}
          <button type="button" className={classes.btn} data-kind="zero" onClick={() => key('0')}>
            0
          </button>
          <button type="button" className={classes.btn} onClick={() => key('.')}>
            .
          </button>
          <button type="button" className={classes.btn} data-kind="op" onClick={() => key('=')}>
            =
          </button>
        </div>
      </div>
    </PhoneAppPage>
  );
}

export default Calculator;
