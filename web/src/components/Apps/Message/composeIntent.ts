import { fetchNui } from '../../../utils/fetchNui';

/** Longest text message the server takes (TEXT_CONTENT_LIMIT in shared/messages.lua). */
export const MESSAGE_TEXT_LIMIT = 3000;

/** Sends a message straight to a number, without opening Messages; false when it failed. */
export async function sendMessageTo(
  targetPhone: string,
  content: string,
  type: 'text' | 'media' | 'location' | 'audio'
) {
  const result = await fetchNui<{ ok?: boolean }>(
    'message:send',
    { targetPhone: targetPhone.trim(), content: content.trim(), type },
    { ok: true }
  );
  return result?.ok === true;
}

const COMPOSE_INTENT_KEY = 'syphone:message:compose:intent';

export function openMessageComposer(intent: { targetPhone?: string; message?: string }) {
  try {
    sessionStorage.setItem(COMPOSE_INTENT_KEY, JSON.stringify(intent));
  } catch {
    return false;
  }

  window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: 'message' } }));
  return true;
}

export function consumeComposeIntent() {
  try {
    const raw = sessionStorage.getItem(COMPOSE_INTENT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(COMPOSE_INTENT_KEY);

    const parsed = JSON.parse(raw) as { targetPhone?: unknown; message?: unknown } | null;
    if (!parsed || typeof parsed !== 'object') return null;

    const targetPhone = typeof parsed.targetPhone === 'string' ? parsed.targetPhone.trim() : '';
    const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
    return targetPhone || message ? { targetPhone, message } : null;
  } catch {
    return null;
  }
}
