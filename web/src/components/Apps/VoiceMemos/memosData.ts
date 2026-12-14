import { uploadMedia } from '../../../hooks/useCameraFeed';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type Memo = {
  id: number;
  name: string;
  url: string;
  /** Seconds. */
  duration: number;
  location?: string;
  createdAt: number;
};

/** A quiet tone for the browser preview, so playback can be tried without the game. */
function previewTone(seconds: number) {
  const rate = 8000;
  const length = rate * seconds;
  const view = new DataView(new ArrayBuffer(44 + length));
  const text = (at: number, value: string) =>
    [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, length, true);
  for (let i = 0; i < length; i++) view.setUint8(44 + i, 128 + Math.round(3 * Math.sin(i / 9)));
  return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
}

const preview: Memo[] = isEnvBrowser()
  ? [
      {
        id: 2,
        name: 'Garage meeting',
        url: previewTone(74),
        duration: 74,
        location: 'Mission Row',
        createdAt: Date.now() - 3 * 3600_000,
      },
      {
        id: 1,
        name: 'Song idea',
        url: previewTone(21),
        duration: 21,
        location: 'Vinewood Hills',
        createdAt: Date.now() - 30 * 3600_000,
      },
    ]
  : [];

function isMemo(value: unknown): value is Memo {
  if (!value || typeof value !== 'object') return false;
  const memo = value as Record<string, unknown>;
  return (
    typeof memo.id === 'number' &&
    typeof memo.name === 'string' &&
    typeof memo.url === 'string' &&
    typeof memo.duration === 'number' &&
    typeof memo.createdAt === 'number'
  );
}

export async function loadMemos(): Promise<Memo[]> {
  const result = await fetchNui<{ ok?: boolean; memos?: unknown }>(
    'voicememo:list',
    {},
    { ok: true, memos: preview }
  );
  if (result?.ok !== true) throw new Error('Could not load recordings');
  return Array.isArray(result.memos) ? result.memos.filter(isMemo) : [];
}

/** Uploads a recording and saves it to the list; the saved memo, or an error locale key. */
export async function saveMemo(
  blob: Blob,
  name: string,
  duration: number
): Promise<Memo | { error: string }> {
  let url: string;
  if (isEnvBrowser()) url = URL.createObjectURL(blob);
  else {
    const uploaded = await uploadMedia(blob, 'voice-memo.webm', (size) =>
      fetchNui('voicememo:uploadTarget', { size })
    ).catch(() => ({ error: 'uploadFailed' }));
    if ('error' in uploaded) return { error: 'voicememo.uploadFailed' };
    url = uploaded.url;
  }
  const seconds = Math.max(1, Math.round(duration));
  const memo = { id: Date.now(), name, url, duration: seconds, location: 'Mission Row' };
  const mock = { ok: true, memo: { ...memo, createdAt: Date.now() } };
  const result = await fetchNui<{ ok?: boolean; memo?: unknown; error?: string }>(
    'voicememo:save',
    { name, url, duration: seconds },
    mock
  ).catch(() => null);
  if (!result?.ok || !isMemo(result.memo))
    return { error: result?.error === 'full' ? 'voicememo.full' : 'voicememo.saveFailed' };
  return result.memo;
}

export async function renameMemo(id: number, name: string) {
  const result = await fetchNui<{ ok?: boolean }>('voicememo:rename', { id, name }, { ok: true });
  return result?.ok === true;
}

export async function deleteMemo(id: number) {
  const result = await fetchNui<{ ok?: boolean }>('voicememo:delete', { id }, { ok: true });
  return result?.ok === true;
}
