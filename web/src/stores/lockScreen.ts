type LockListener = () => void;

const listeners = new Set<LockListener>();

export function requestLockScreen() {
  listeners.forEach((listener) => listener());
}

export function subscribeLockScreen(listener: LockListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
