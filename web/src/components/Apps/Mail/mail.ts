import { settings } from '../../../publicConfig';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export type FileRef = { src: string; type: 'image' | 'video' };
export type Letter = {
  id: number;
  thread: number;
  sender: string;
  recipient: string;
  subject: string;
  body: string;
  files: FileRef[];
  stamp: number;
  outgoing: boolean;
  seen: boolean;
};
export type Draft = Pick<Letter, 'subject' | 'body' | 'files'> & {
  recipients: string[];
  reply?: number;
};
type Result = {
  ok?: boolean;
  error?: string;
  items?: Letter[];
  email?: string;
  more?: boolean;
  unread?: number;
  failed?: string[];
};

export function mail(
  action: string,
  data: object = {},
  mock: Result = { ok: true }
): Promise<Result> {
  return fetchNui<Result>('mail:' + action, data, mock).catch(() => ({ error: 'failed' }));
}

const address = (name: string) => name + settings.domain;
const account = address('syno');
const now = () => Math.floor(Date.now() / 1000);
let sample: Letter[] = [];
if (isEnvBrowser()) {
  sample = [
    [
      'alex.morgan',
      'Weekend plans',
      'Meet at Legion Square around six? I can pick you up on the way.',
    ],
    [
      'riya.patel',
      'Photos from Vinewood',
      'The city looked incredible last night. Which shot should we print?',
    ],
    ['taylor.reed', 'Garage appointment', 'Your vehicle is ready for collection at the workshop.'],
    ['jordan.lee', 'Coffee tomorrow?', 'I will be at the cafe near the pier.'],
    ['alex.morgan', 'New address', 'Thanks for sending the directions. See you there!'],
  ].map(([name, subject, body], i) => ({
    id: 5 - i,
    thread: 5 - i,
    sender: i === 4 ? account : address(name),
    recipient: i === 4 ? address(name) : account,
    subject,
    body,
    files: [],
    stamp: now() - [120, 1800, 9400, 90000, 180000][i],
    outgoing: i === 4,
    seen: i > 1,
  }));
}

export async function listMail(options: {
  sent?: boolean;
  query?: string;
  before?: number;
  thread?: number;
}) {
  const term = options.query?.trim().toLowerCase();
  const items = sample.filter((row) =>
    options.thread
      ? row.thread === options.thread
      : row.outgoing === options.sent &&
        (!term ||
          [row.sender, row.recipient, row.subject, row.body].some(
            (text) =>
              text.toLowerCase().includes(term) ||
              text.replaceAll('.', ' ').toLowerCase().includes(term)
          ))
  );
  const result = await mail('list', options, {
    ok: true,
    email: account,
    items,
    unread: sample.filter((r) => !r.outgoing && !r.seen).length,
  });
  return {
    ...result,
    items: Array.isArray(result.items)
      ? result.items.map((row) => ({ ...row, files: Array.isArray(row.files) ? row.files : [] }))
      : [],
  };
}

export async function sendMail(draft: Draft) {
  const failed = draft.recipients.filter(
    (email) => email === account || !email.endsWith(settings.domain)
  );
  const result = await mail(
    'send',
    draft,
    failed.length === draft.recipients.length ? { error: 'recipient' } : { ok: true, failed }
  );
  if (result.ok && isEnvBrowser()) {
    for (const recipient of draft.recipients.filter((email) => !failed.includes(email))) {
      const id = (sample[0]?.id ?? 0) + 1;
      const thread = sample.find((row) => row.id === draft.reply)?.thread ?? id;
      sample = [
        {
          ...draft,
          id,
          thread,
          recipient,
          sender: account,
          outgoing: true,
          stamp: now(),
          seen: true,
        },
        ...sample,
      ];
    }
  }
  return result;
}

export async function changeMail(
  action: 'read' | 'delete',
  data: { thread: number } | { ids: number[] }
) {
  const result = await mail(action, data);
  if (result.ok && isEnvBrowser())
    sample =
      'ids' in data
        ? sample.filter((row) => !data.ids.includes(row.id))
        : sample.map((row) => (row.thread === data.thread ? { ...row, seen: true } : row));
  return result.ok;
}
