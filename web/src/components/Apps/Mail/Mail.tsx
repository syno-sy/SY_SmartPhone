import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Badge,
  Button,
  Center,
  Group,
  Loader,
  Paper,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { notifyAction } from '../../../utils/notify';
import { GlassDock } from '../../Glass';
import { MediaPreview } from '../../MediaGrid/MediaGrid';
import OffsetSegmentedControl from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import MessageAvatar from '../Message/MessageAvatar';
import { formatListTime } from '../Message/messageFormat';
import { MediaPreviewDialog } from '../Photos/MediaPreviewDialog';
import type { Playback } from '../Photos/VideoPlayer';
import Compose from './Compose';
import { changeMail, listMail, type Draft, type FileRef, type Letter } from './mail';
import classes from './Mail.module.css';

type Page = { id: 'list' } | { id: 'detail'; row: Letter } | { id: 'compose'; draft: Draft };
const peer = (row: Letter) => (row.outgoing ? row.recipient : row.sender);
const display = (address: string) =>
  address
    .split('@')[0]
    .replace(/[._-]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export default function Mail() {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const { openConfirmModal } = usePhoneModal();
  const { current, push, back, reset } = useStackNav<Page>({ id: 'list' });
  const [rows, setRows] = useState<Letter[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<number[] | null>(null);
  const [preview, setPreview] = useState<FileRef | null>(null);
  const playback = useRef<Playback | null>(null);
  const [unread, setUnread] = useState(0);
  const [threadRows, setThreadRows] = useState<Letter[]>([]);
  const [older, setOlder] = useState(false);
  const request = useRef(0);
  const threadId = current.id === 'detail' ? current.row.thread : undefined;
  async function loadThread(id: number, before?: number) {
    const token = ++request.current;
    const result = await listMail({ thread: id, before });
    if (token !== request.current) return;
    if (!result.ok) {
      notifyAction('mail', t('apps.mail'), t('mail.failed'));
      return;
    }
    setThreadRows((prev) => (before ? [...prev, ...result.items] : result.items));
    setOlder(!!result.more);
  }
  async function load(before?: number) {
    const id = ++request.current;
    setLoading(true);
    const result = await listMail({ before, sent, query });
    if (id !== request.current) return;
    setLoading(false);
    if (!result.ok) {
      setError(result.error ?? 'failed');
      return;
    }
    setError('');
    setEmail(result.email!);
    setUnread(result.unread ?? 0);
    setMore(!!result.more);
    setRows((old) => (before ? [...old, ...result.items] : result.items));
  }
  useEffect(() => {
    if (threadId) {
      void loadThread(threadId);
      return;
    }
    if (current.id !== 'list') return;
    setRows([]);
    setMore(false);
    setLoading(true);
    const timer = window.setTimeout(() => void load(), query ? 180 : 0);
    return () => {
      window.clearTimeout(timer);
      request.current++;
    };
  }, [current.id, threadId, query, sent]);
  useNuiEvent<{ appId?: string; id?: string }>('phoneNotification', (data) => {
    if (data?.appId !== 'mail' || !data.id) return;
    if (threadId) void loadThread(threadId);
    else if (current.id === 'list') void load();
  });
  const shown = rows;
  const term = query.trim();
  const title = t(sent ? 'mail.sent' : 'mail.inbox');
  function folders() {
    openDrawer({
      title: email,
      withCloseButton: true,
      children: (
        <Stack gap="xs">
          {[false, true].map((out) => (
            <Button
              key={String(out)}
              fullWidth
              justify="space-between"
              variant={out === sent ? 'light' : 'subtle'}
              leftSection={<Icon icon={out ? 'solar:plain-bold' : 'solar:inbox-bold'} />}
              rightSection={!out && unread ? <Badge>{unread}</Badge> : null}
              onClick={() => {
                setSent(out);
                setSelected(null);
                closeDrawer();
              }}
            >
              {t(out ? 'mail.sent' : 'mail.inbox')}
            </Button>
          ))}
        </Stack>
      ),
    });
  }
  async function remove(ids: number[]) {
    if (
      !(await openConfirmModal({
        title: t('mail.delete'),
        description: t('mail.confirm', { count: ids.length }),
        confirmLabel: t('common.delete'),
        danger: true,
      }))
    )
      return;
    if (!(await changeMail('delete', { ids }))) {
      notifyAction('mail', t('apps.mail'), t('mail.failed'));
      return;
    }
    setSelected(null);
    reset();
    if (current.id === 'list') void load();
    setRows((old) => old.filter((r) => !ids.includes(r.id)));
    notifyAction('mail', t('apps.mail'), t('mail.deleted'));
  }
  async function open(row: Letter) {
    if (selected) {
      setSelected(
        selected.includes(row.id)
          ? selected.filter((id) => id !== row.id)
          : selected.length < 100
            ? [...selected, row.id]
            : selected
      );
      return;
    }
    setThreadRows([row]);
    setOlder(false);
    push({ id: 'detail', row });
    if (!row.outgoing || row.thread !== row.id) {
      if (await changeMail('read', { thread: row.thread }))
        setRows((list) => list.map((r) => (r.thread === row.thread ? { ...r, seen: true } : r)));
      else notifyAction('mail', t('apps.mail'), t('mail.failed'));
    }
  }
  function compose(row?: Letter, forward = false) {
    push({
      id: 'compose',
      draft: {
        recipients: row && !forward ? [peer(row)] : [],
        reply: forward ? undefined : row?.id,
        subject: row ? (forward ? 'Fwd: ' : 'Re: ') + row.subject.replace(/^Re: /i, '') : '',
        body: row && forward ? row.body : '',
        files: row && forward ? row.files : [],
      },
    });
  }
  if (current.id === 'compose')
    return (
      <Compose
        email={email}
        initial={current.draft}
        back={back}
        sent={() => {
          reset();
          setSent(true);
          setSearch(false);
          setQuery('');
        }}
      />
    );
  if (current.id === 'detail') {
    const { row } = current;
    const thread = threadRows.filter((r) => r.thread === row.thread).reverse();
    if (!thread.some((r) => r.id === row.id)) thread.unshift(row);
    return (
      <>
        <PhoneAppPage
          className={classes.page}
          bottomInset={94}
          header={
            <Group className={classes.header}>
              <BackButton onClick={back} label={title} />
            </Group>
          }
          footer={
            <GlassDock
              className={classes.actions}
              tools={[
                { icon: 'solar:reply-bold', label: t('mail.reply'), onClick: () => compose(row) },
                {
                  icon: 'solar:forward-bold',
                  label: t('mail.forward'),
                  onClick: () => compose(row, true),
                },
                {
                  icon: 'solar:trash-bin-trash-bold',
                  label: t('common.delete'),
                  danger: true,
                  onClick: () => remove([row.id]),
                },
              ]}
            />
          }
        >
          <Text className={classes.subject}>{row.subject || t('mail.noSubject')}</Text>
          {older && (
            <Button variant="subtle" onClick={() => loadThread(row.thread, threadRows.at(-1)?.id)}>
              {t('mail.more')}
            </Button>
          )}
          {thread.map((letter, i) => (
            <Stack key={letter.id} gap="xs" my="md">
              {i === 1 && (
                <Text size="xs" c="dimmed" fw={600}>
                  {t('mail.replies')}
                </Text>
              )}
              <Group wrap="nowrap" gap="xs">
                <MessageAvatar name={display(letter.sender)} size={44} />
                <Stack gap={0} flex={1} miw={0}>
                  <Text size="sm" fw={650} truncate>
                    {letter.sender}
                  </Text>
                  <Text size="xs" c="dimmed" truncate>
                    {t('mail.to')} {letter.recipient}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {new Date(letter.stamp * 1000).toLocaleString()}
                  </Text>
                </Stack>
              </Group>
              {letter.body && (
                <Paper radius="card" p="sm" className={classes.body}>
                  {letter.body}
                </Paper>
              )}
              <Group gap={6}>
                {letter.files.map((file, index) => (
                  <UnstyledButton
                    key={index}
                    className={classes.file}
                    aria-label={t('mail.preview')}
                    onClick={() => setPreview(file)}
                  >
                    <MediaPreview item={file} />
                  </UnstyledButton>
                ))}
              </Group>
            </Stack>
          ))}
        </PhoneAppPage>
        {preview && (
          <MediaPreviewDialog playback={playback} {...preview} close={() => setPreview(null)} />
        )}
      </>
    );
  }
  return (
    <PhoneAppPage
      className={classes.page}
      bottomInset={90}
      header={
        <>
          <Group className={classes.header} gap="xs" wrap="nowrap">
            {search ? (
              <>
                <BackButton
                  onClick={() => {
                    setSearch(false);
                    setQuery('');
                  }}
                />
                <TextInput
                  flex={1}
                  autoFocus
                  radius="xl"
                  placeholder={t('common.search')}
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                />
              </>
            ) : (
              <>
                <UnstyledButton className={classes.folder} onClick={folders}>
                  {title}
                  <Icon icon="solar:alt-arrow-down-linear" />
                </UnstyledButton>
                {selected ? (
                  <PillButton onClick={() => setSelected(null)}>{t('common.cancel')}</PillButton>
                ) : (
                  <>
                    <PillButton
                      aria-label={t('common.search')}
                      icon="solar:magnifer-linear"
                      onClick={() => setSearch(true)}
                    />
                    <PillButton
                      aria-label={t('mail.select')}
                      icon="solar:checklist-linear"
                      onClick={() => setSelected([])}
                    />
                  </>
                )}
              </>
            )}
          </Group>
          {search ? (
            <OffsetSegmentedControl
              value={sent ? 'sent' : 'inbox'}
              onChange={(value) => setSent(value === 'sent')}
              data={['inbox', 'sent'].map((value) => ({ value, label: t('mail.' + value) }))}
            />
          ) : (
            <Group gap="xs" mb="sm">
              <Text size="xs" c="dimmed" truncate>
                {email}
              </Text>
              {!sent && unread > 0 && (
                <Badge variant="light">{t('mail.unread', { count: unread })}</Badge>
              )}
            </Group>
          )}
        </>
      }
      footer={
        <Group justify={selected ? 'center' : 'flex-end'} className={classes.dock}>
          {selected ? (
            <Button
              color="red"
              radius="xl"
              disabled={!selected.length}
              onClick={() => remove(selected)}
            >
              {t('common.delete')} ({selected.length})
            </Button>
          ) : (
            <Button
              radius="xl"
              size="md"
              disabled={!email}
              leftSection={<Icon icon="solar:pen-new-square-linear" />}
              onClick={() => compose()}
            >
              {t('mail.composeButton')}
            </Button>
          )}
        </Group>
      }
    >
      {error && (
        <Stack align="center">
          <Text role="alert">{t('mail.' + error)}</Text>
          <Button onClick={() => load()}>{t('common.retry')}</Button>
        </Stack>
      )}
      {shown.map((row) => (
        <UnstyledButton
          data-fade-up
          key={row.id}
          className={classes.row}
          onClick={() => open(row)}
          data-selected={selected?.includes(row.id) || undefined}
        >
          {selected ? (
            <Icon
              icon={selected.includes(row.id) ? 'solar:check-circle-bold' : 'solar:circle-linear'}
            />
          ) : (
            <MessageAvatar name={display(peer(row))} size={48} />
          )}
          <Stack flex={1} miw={0} gap={2}>
            <Group gap={5} wrap="nowrap">
              {!row.outgoing && !row.seen && <span className={classes.dot} />}
              <Text fw={650} size="sm" truncate flex={1}>
                {display(peer(row))}
              </Text>
              <Text size="xs" c="dimmed">
                {formatListTime(new Date(row.stamp * 1000).toISOString(), t('message.yesterday'))}
              </Text>
            </Group>
            <Group gap={4} wrap="nowrap">
              {row.files.length > 0 && <Icon icon="solar:paperclip-linear" />}
              <Text size="sm" truncate>
                {row.subject || t('mail.noSubject')}
              </Text>
            </Group>
            <Text size="xs" c="dimmed" truncate>
              {row.body || t('mail.preview')}
            </Text>
          </Stack>
        </UnstyledButton>
      ))}
      {loading ? (
        <Center py="xl">
          <Loader size="sm" />
        </Center>
      ) : (
        !error &&
        !shown.length && (
          <Stack align="center" mt="xl">
            <Icon icon="solar:letter-linear" width={42} />
            <Text c="dimmed">
              {t(term ? 'mail.noResults' : sent ? 'mail.emptySent' : 'mail.empty')}
            </Text>
          </Stack>
        )
      )}
      {more && !loading && (
        <Button variant="subtle" fullWidth onClick={() => load(rows.at(-1)?.id)}>
          {t('mail.more')}
        </Button>
      )}
    </PhoneAppPage>
  );
}
