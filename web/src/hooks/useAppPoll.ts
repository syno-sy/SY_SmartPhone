import { useEffect, useRef, useState } from 'react';
import { useAppActive } from '../components/Apps/appActive';

/**
 * Runs `load` now and every `ms` (0: once) while the app is in front, handing each answer to
 * `pick`. It loads again when `key` changes; the returned function loads again now.
 */
export function useAppPoll<R>(
  load: () => Promise<R>,
  key: string,
  ms: number,
  pick: (r: R) => void
) {
  const active = useAppActive();
  const [version, setVersion] = useState(0);
  const loadRef = useRef(load);
  const pickRef = useRef(pick);
  loadRef.current = load;
  pickRef.current = pick;
  useEffect(() => {
    if (!active) return;
    let live = true;
    const run = () => void loadRef.current().then((r) => live && pickRef.current(r));
    run();
    const timer = ms ? setInterval(run, ms) : undefined;
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [active, key, ms, version]);
  return () => setVersion((v) => v + 1);
}
