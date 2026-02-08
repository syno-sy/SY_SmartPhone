type Token =
  | { t: 'num'; v: number }
  | { t: 'op'; v: '+' | '-' | '*' | '/' }
  | { t: 'lp' }
  | { t: 'rp' };

type BinaryOp = '+' | '-' | '*' | '/';
type StackOp = BinaryOp | 'u-' | '(';

export function safeEvalMath(expression: string): number {
  // Defense-in-depth: remove spaces and allow only supported characters
  const s = expression.replace(/\s+/g, '');
  if (s.length === 0) throw new Error('empty');
  if (!/^[0-9+\-*/().]+$/.test(s)) throw new Error('invalid chars');

  // --- Tokenize ---
  const tokens: Token[] = [];
  let i = 0;

  const peek = () => s[i] ?? '';
  const consume = () => s[i++] ?? '';
  const isDigit = (c: string) => c >= '0' && c <= '9';

  while (i < s.length) {
    const c = peek();

    if (c === '(') {
      consume();
      tokens.push({ t: 'lp' });
      continue;
    }
    if (c === ')') {
      consume();
      tokens.push({ t: 'rp' });
      continue;
    }

    if (c === '+' || c === '-' || c === '*' || c === '/') {
      consume();
      tokens.push({ t: 'op', v: c });
      continue;
    }

    // number: digits with optional decimal
    if (isDigit(c) || c === '.') {
      let numStr = '';
      let dotCount = 0;

      while (i < s.length) {
        const cc = peek();
        if (cc === '.') {
          dotCount++;
          if (dotCount > 1) break;
          numStr += consume();
          continue;
        }
        if (isDigit(cc)) {
          numStr += consume();
          continue;
        }
        break;
      }

      if (numStr === '.' || numStr === '') throw new Error('bad number');

      const n = Number(numStr);
      if (!Number.isFinite(n)) throw new Error('bad number');

      tokens.push({ t: 'num', v: n });
      continue;
    }

    throw new Error('unexpected char');
  }

  // --- Shunting-yard to RPN (supports unary minus) ---
  type Rpn =
    | { k: 'num'; v: number }
    | { k: 'op'; v: BinaryOp }
    | { k: 'u-' };

  const output: Rpn[] = [];
  const ops: StackOp[] = [];

  const prec = (op: StackOp) => (op === 'u-' ? 3 : op === '*' || op === '/' ? 2 : 1);
  const isRightAssoc = (op: StackOp) => op === 'u-';

  let prev: Token | null = null;

  for (const tok of tokens) {
    if (tok.t === 'num') {
      output.push({ k: 'num', v: tok.v });
      prev = tok;
      continue;
    }

    if (tok.t === 'lp') {
      ops.push('(');
      prev = tok;
      continue;
    }

    if (tok.t === 'rp') {
      while (ops.length && ops[ops.length - 1] !== '(') {
        const popped = ops.pop()!;
        if (popped === 'u-') output.push({ k: 'u-' });
        else if (popped !== '(') output.push({ k: 'op', v: popped });
      }
      if (!ops.length || ops[ops.length - 1] !== '(') throw new Error('mismatch');
      ops.pop(); // remove '('
      prev = tok;
      continue;
    }

    if (tok.t === 'op') {
      const isUnaryMinus =
        tok.v === '-' && (prev === null || prev.t === 'op' || prev.t === 'lp');

      const op: StackOp = isUnaryMinus ? 'u-' : tok.v;

      while (ops.length) {
        const top = ops[ops.length - 1];
        if (top === '(') break;

        const pTop = prec(top);
        const pOp = prec(op);

        if (pTop > pOp || (pTop === pOp && !isRightAssoc(op))) {
          const popped = ops.pop()!;
          if (popped === 'u-') output.push({ k: 'u-' });
          else if (popped !== '(') output.push({ k: 'op', v: popped });
          continue;
        }
        break;
      }

      ops.push(op);
      prev = tok;
      continue;
    }
  }

  while (ops.length) {
    const popped = ops.pop()!;
    if (popped === '(') throw new Error('mismatch');
    if (popped === 'u-') output.push({ k: 'u-' });
    else output.push({ k: 'op', v: popped });
  }

  // --- Evaluate RPN ---
  const st: number[] = [];

  for (const r of output) {
    if (r.k === 'num') {
      st.push(r.v);
      continue;
    }

    if (r.k === 'u-') {
      const a = st.pop();
      if (a === undefined) throw new Error('stack');
      st.push(-a);
      continue;
    }

    const b = st.pop();
    const a = st.pop();
    if (a === undefined || b === undefined) throw new Error('stack');

    switch (r.v) {
      case '+':
        st.push(a + b);
        break;
      case '-':
        st.push(a - b);
        break;
      case '*':
        st.push(a * b);
        break;
      case '/':
        if (b === 0) throw new Error('divide by zero');
        st.push(a / b);
        break;
    }
  }

  if (st.length !== 1 || !Number.isFinite(st[0]!)) throw new Error('bad result');
  return st[0]!;
}