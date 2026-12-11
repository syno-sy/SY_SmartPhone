// codem's calculator: an iPhone-style running calculation, one key at a time.

export type Operator = '+' | '-' | '*' | '/';
export type CalcKey = `${number}` | '.' | Operator | '=' | 'clear' | 'sign' | 'percent' | 'back';

export type CalcState = {
  /** What the display shows, as typed ("12.", "-3") or 'error'. */
  display: string;
  /** The left side of a pending operation. */
  first: number | null;
  op: Operator | null;
  /** The next digit starts a new number (after an operator or =). */
  waiting: boolean;
};

export const INITIAL: CalcState = { display: '0', first: null, op: null, waiting: false };

const MAX_DIGITS = 9;

function apply(a: number, b: number, op: Operator | null) {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return a / b; // codem returned 0 for ÷0; Infinity shows as an error instead.
    default:
      return b;
  }
}

/** A result as display text: at most 9 significant digits, 'error' when not finite. */
function toDisplay(value: number) {
  if (!Number.isFinite(value)) return 'error';
  return String(parseFloat(value.toPrecision(MAX_DIGITS)));
}

const valueOf = (state: CalcState) => (state.display === 'error' ? 0 : parseFloat(state.display));

/** AC clears everything; C (while there is an entry or a pending sum) clears the entry. */
export const clearLabel = (state: CalcState) =>
  state.display === '0' && state.first === null ? 'AC' : 'C';

export function press(state: CalcState, key: CalcKey): CalcState {
  if (/^\d$/.test(key)) {
    if (state.waiting || state.display === 'error')
      return { ...state, display: key, waiting: false };
    if (state.display.replace(/\D/g, '').length >= MAX_DIGITS) return state;
    return { ...state, display: state.display === '0' ? key : state.display + key };
  }

  switch (key) {
    case '.':
      if (state.waiting || state.display === 'error')
        return { ...state, display: '0.', waiting: false };
      return state.display.includes('.') ? state : { ...state, display: `${state.display}.` };
    case 'clear':
      return clearLabel(state) === 'C' ? { ...state, display: '0' } : INITIAL;
    case 'back':
      if (state.waiting || state.display === 'error') return state;
      return { ...state, display: state.display.slice(0, -1).replace(/^-?$/, '0') };
    case 'sign':
      if (state.display === 'error' || valueOf(state) === 0) return state;
      return {
        ...state,
        display: state.display.startsWith('-') ? state.display.slice(1) : `-${state.display}`,
      };
    case 'percent':
      return state.display === 'error'
        ? state
        : { ...state, display: toDisplay(valueOf(state) / 100) };
    case '=':
      if (state.first === null || state.op === null) return state;
      return {
        display: toDisplay(apply(state.first, valueOf(state), state.op)),
        first: null,
        op: null,
        waiting: true,
      };
    case '+':
    case '-':
    case '*':
    case '/': {
      // An operator: finish the pending one first (2 + 3 × → 5 ×), unless one was just chosen.
      if (state.display === 'error') return state;
      const total =
        state.first !== null && !state.waiting
          ? apply(state.first, valueOf(state), state.op)
          : valueOf(state);
      const display = toDisplay(total);
      if (display === 'error') return { ...INITIAL, display };
      return { display, first: total, op: key, waiting: true };
    }
    default:
      return state;
  }
}

/** The display with thousands separators, keeping what was typed after the point. */
export function formatDisplay(display: string) {
  if (display.includes('e')) return display;
  const [whole, fraction] = display.split('.');
  const grouped = Math.abs(Number(whole)).toLocaleString('en-US');
  return (
    (whole.startsWith('-') ? '-' : '') + grouped + (fraction === undefined ? '' : `.${fraction}`)
  );
}
