const changeKey = 'lifeos:plugin-change';

export function notifyPluginChange() {
  try {
    // Cross-window invalidation only; never store plugin details or data.
    localStorage.setItem(changeKey, crypto.randomUUID());
  } catch {
    // Storage may be disabled. The current window still has its server receipt.
  }
}

export function onPluginChange(refresh: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === changeKey && event.newValue) refresh();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
