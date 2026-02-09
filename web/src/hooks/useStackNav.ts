import { useState } from 'react';

export function useStackNav<T>(initial: T) {
  const [stack, setStack] = useState<T[]>([initial]);

  const push = (next: T) => setStack((s) => [...s, next]);
  const back = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));

  return {
    current: stack[stack.length - 1],
    push,
    back,
    canGoBack: stack.length > 1,
  };
}
