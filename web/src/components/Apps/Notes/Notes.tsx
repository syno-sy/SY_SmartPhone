import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Button,
  Loader,
  Paper,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
  useMantineColorScheme,
} from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import { notifyAction } from '../../../utils/notify';
import { useContactPicker } from '../../ContactPicker/ContactPicker';
import { GlassDock } from '../../Glass';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { useAppStatusBar } from '../appActive';
import { MESSAGE_TEXT_LIMIT, sendMessageTo } from '../Message/composeIntent';
import { ShareContactDrawer } from '../Settings/ShareContactDrawer';
import {
  deleteNote,
  loadNotes,
  NOTE_BODY_LIMIT,
  NOTE_TITLE_LIMIT,
  NOTES_LIMIT,
  saveNote,
  shareNote,
  type Note,
} from './notesData';
import classes from './Notes.module.css';

type Route = { kind: 'list' } | { kind: 'editor'; note?: Note };
type Library = { status: 'loading' | 'error' } | { status: 'ready'; notes: Note[] };
type Translate = ReturnType<typeof useLocales>['t'];

const ACCENT = 'var(--ntx-accent)';
const DAY_MS = 86_400_000;

/** codem shows dates as 13.09.2026. */
function formatDate(time: number) {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

function sectionKey(time: number) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(time);
  day.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - day.getTime()) / DAY_MS);
  if (days <= 0) return 'phone.today';
  if (days === 1) return 'phone.yesterday';
  return days < 7 ? 'notes.thisWeek' : 'notes.earlier';
}

const firstLine = (text: string) =>
  text
    .split('\n')
    .find((line) => line.trim())
    ?.trim() ?? '';
const noteName = (note: Note, t: Translate) =>
  note.title || firstLine(note.body) || t('notes.untitled');

export default function Notes() {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const { current, push, back } = useStackNav<Route>({ kind: 'list' });
  const [library, setLibrary] = useState<Library>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(false);
  const [deletingId, setDeletingId] = useState<number>();
  const [deleteFailed, setDeleteFailed] = useState(false);
  const { colorScheme } = useMantineColorScheme();

  // Plain black or light page: the status bar follows the theme, as in Settings.
  useAppStatusBar(colorScheme === 'dark' ? 'light' : 'dark');

  useEffect(() => {
    let active = true;
    void loadNotes().then(
      (notes) => active && setLibrary({ status: 'ready', notes }),
      () => active && setLibrary({ status: 'error' })
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const notes = library.status === 'ready' ? library.notes : [];
  const update = (change: (notes: Note[]) => Note[]) =>
    setLibrary((state) =>
      state.status === 'ready' ? { ...state, notes: change(state.notes) } : state
    );

  useEffect(() => {
    if (!notes.length) setEditing(false);
  }, [notes.length]);

  const remove = async (note: Note) => {
    const confirmed = await openConfirmModal({
      title: t('common.deleteItem', { name: noteName(note, t) }),
      description: t('notes.deleteConfirm'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!confirmed) return false;

    setDeletingId(note.id);
    setDeleteFailed(false);
    try {
      await deleteNote(note.id);
      update((list) => list.filter((item) => item.id !== note.id));
      notifyAction('notes', t('apps.notes'), t('notify.deletedName', { name: noteName(note, t) }));
      return true;
    } catch {
      setDeleteFailed(true);
      return false;
    } finally {
      setDeletingId(undefined);
    }
  };

  if (current.kind === 'editor') {
    return (
      <div className={classes.app}>
        <NoteEditor
          note={current.note}
          onBack={back}
          onSaved={(note) =>
            update((list) => [note, ...list.filter((item) => item.id !== note.id)])
          }
          onDelete={remove}
        />
      </div>
    );
  }

  const query = search.trim().toLocaleLowerCase();
  const matches = query
    ? notes.filter((note) => `${note.title}\n${note.body}`.toLocaleLowerCase().includes(query))
    : notes;
  const groups: [string, Note[]][] = [];
  for (const note of matches) {
    const key = sectionKey(note.updatedAt);
    const last = groups[groups.length - 1];
    if (last?.[0] === key) last[1].push(note);
    else groups.push([key, [note]]);
  }

  return (
    <div className={classes.app}>
      <PhoneAppPage
        className={classes.root}
        background="var(--ntx-bg)"
        inlinePadding="calc(16 * var(--u))"
        bottomInset="calc(130 * var(--u))"
        footer={
          <GlassDock
            className={classes.dock}
            search={{
              persistent: true,
              value: search,
              onChange: setSearch,
              placeholder: t('notes.search'),
            }}
            action={{
              icon: 'solar:pen-new-square-bold',
              label: t('notes.new'),
              color: ACCENT,
              disabled:
                library.status !== 'ready' ||
                notes.length >= NOTES_LIMIT ||
                deletingId !== undefined,
              onClick: () => {
                setEditing(false);
                push({ kind: 'editor' });
              },
            }}
          />
        }
      >
        <header className={classes.head}>
          <div>
            <p className={classes.title}>{t('apps.notes')}</p>
            {library.status === 'ready' && (
              <p className={classes.sub}>
                {t(notes.length === 1 ? 'notes.oneNote' : 'notes.count', { count: notes.length })}
              </p>
            )}
          </div>
          {notes.length > 0 && (
            <PillButton
              accent={editing}
              disabled={deletingId !== undefined}
              onClick={() => setEditing(!editing)}
            >
              {t(editing ? 'common.done' : 'common.edit')}
            </PillButton>
          )}
        </header>

        {library.status === 'loading' && (
          <Loader className={classes.state} size="sm" aria-label={t('common.loading')} />
        )}
        {library.status === 'error' && (
          <div className={classes.state} role="alert">
            <p className={classes.emptySub}>{t('notes.loadFailed')}</p>
            <Button
              variant="light"
              size="xs"
              onClick={() => {
                setLibrary({ status: 'loading' });
                setAttempt((value) => value + 1);
              }}
            >
              {t('common.retry')}
            </Button>
          </div>
        )}
        {deleteFailed && (
          <p className={classes.alert} role="alert">
            {t('notes.deleteFailed')}
          </p>
        )}
        {notes.length >= NOTES_LIMIT && (
          <p className={classes.sub}>{t('notes.limit', { count: NOTES_LIMIT })}</p>
        )}

        {groups.map(([key, group]) => (
          <section key={key} className={classes.section} aria-label={t(key)}>
            <p className={classes.sectionTitle}>{t(key)}</p>
            <Paper className={classes.group}>
              {group.map((note, index) => (
                <div
                  key={note.id}
                  className={classes.row}
                  style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
                >
                  <UnstyledButton
                    className={classes.rowText}
                    disabled={deletingId !== undefined}
                    onClick={() => push({ kind: 'editor', note })}
                  >
                    <Text className={classes.rowTitle}>{noteName(note, t)}</Text>
                    <Text className={classes.rowMeta}>
                      <time
                        className={classes.rowDate}
                        dateTime={new Date(note.updatedAt).toISOString()}
                      >
                        {formatDate(note.updatedAt)}
                      </time>
                      <span className={classes.rowPreview}>
                        {(note.title ? firstLine(note.body) : '') || t('notes.noBody')}
                      </span>
                    </Text>
                  </UnstyledButton>
                  {editing && (
                    <button
                      type="button"
                      className={classes.rowDelete}
                      aria-label={t('common.deleteItem', { name: noteName(note, t) })}
                      disabled={deletingId !== undefined}
                      onClick={() => void remove(note)}
                    >
                      {deletingId === note.id ? (
                        <Loader size={14} color="currentColor" />
                      ) : (
                        <Icon icon="solar:trash-bin-trash-bold" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </Paper>
          </section>
        ))}

        {library.status === 'ready' && matches.length === 0 && (
          <div className={classes.empty}>
            <span className={classes.emptyIcon}>
              <Icon icon={query ? 'mingcute:search-line' : 'solar:notes-bold'} aria-hidden="true" />
            </span>
            <p className={classes.emptyTitle}>{t(query ? 'notes.noMatches' : 'notes.empty')}</p>
            <p className={classes.emptySub}>
              {t(query ? 'notes.noMatchesHint' : 'notes.emptyHint')}
            </p>
          </div>
        )}
      </PhoneAppPage>
    </div>
  );
}

/**
 * codem's note sheet. A new note saves with Done; an open note saves itself on the way back
 * and has Share (SDrop), Message and Delete in the dock.
 */
function NoteEditor({
  note,
  onBack,
  onSaved,
  onDelete,
}: {
  note?: Note;
  onBack: () => void;
  onSaved: (note: Note) => void;
  onDelete: (note: Note) => Promise<boolean>;
}) {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const { openDrawer } = usePhoneDrawer();
  const pickContact = useContactPicker();
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [saved, setSaved] = useState(note);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const draft = { title: title.trim(), body: body.trim() };

  // Focus a new note once the sheet has slid in (codem waits 420 ms too): focusing while it is
  // still off-screen makes the browser scroll the field into view and cuts the slide short.
  useEffect(() => {
    if (note) return;
    const timer = window.setTimeout(() => titleRef.current?.focus({ preventScroll: true }), 420);
    return () => window.clearTimeout(timer);
  }, [note]);
  const hasContent = !!(draft.title || draft.body);
  const changed = draft.title !== (saved?.title ?? '') || draft.body !== (saved?.body ?? '');

  /** Saves pending changes; false when the save failed. */
  const persist = async () => {
    if (!changed || !hasContent) return true;
    setSaving(true);
    setFailed(false);
    try {
      const next = await saveNote(draft, saved?.id);
      setSaved(next);
      onSaved(next);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const leave = async () => {
    if (saved) {
      if (await persist()) onBack();
      return;
    }
    if (
      !hasContent ||
      (await openConfirmModal({
        title: t('notes.discardTitle'),
        description: t('notes.discardDescription'),
        confirmLabel: t('notes.discard'),
        danger: true,
      }))
    )
      onBack();
  };

  const share = async () => {
    if (!saved || !(await persist())) return;
    openDrawer({
      icon: <Icon icon="reicon:airdrop-filled" aria-hidden="true" />,
      title: t('common.share'),
      description: t('settings.shareWithSDrop'),
      children: (
        <ShareContactDrawer appId="notes" onShare={(target) => shareNote(saved.id, target)} />
      ),
    });
  };

  return (
    <PhoneAppPage
      className={classes.sheet}
      background="var(--ntx-sheet)"
      inlinePadding="calc(24 * var(--u))"
      bottomInset="calc(150 * var(--u))"
      header={
        <header className={classes.bar}>
          <BackButton label={t('apps.notes')} disabled={saving} onClick={() => void leave()} />
          <span className={classes.date}>{formatDate(saved?.updatedAt ?? Date.now())}</span>
          {!saved && (
            <PillButton
              accent
              icon="mingcute:check-fill"
              disabled={!hasContent || saving}
              onClick={() =>
                void persist().then((ok) => {
                  if (!ok) return;
                  notifyAction('notes', t('apps.notes'), t('notify.saved'));
                  onBack();
                })
              }
            >
              {t('common.done')}
            </PillButton>
          )}
        </header>
      }
      footer={
        saved && (
          <GlassDock
            className={classes.dock}
            action={{
              icon: 'solar:trash-bin-trash-bold',
              label: t('common.delete'),
              color: 'var(--ntx-red)',
              disabled: saving,
              onClick: () => void onDelete(saved).then((deleted) => deleted && onBack()),
            }}
            tools={[
              {
                icon: 'solar:share-linear',
                label: t('common.share'),
                disabled: saving,
                onClick: () => void share(),
              },
              {
                icon: 'solar:chat-round-dots-linear',
                label: t('phone.message'),
                disabled: !hasContent,
                onClick: () =>
                  pickContact(async (contact) => {
                    const text = [draft.title, draft.body].filter(Boolean).join('\n\n');
                    if (
                      !(await sendMessageTo(
                        contact.number,
                        text.slice(0, MESSAGE_TEXT_LIMIT),
                        'text'
                      ))
                    )
                      return false;
                    notifyAction(
                      'notes',
                      t('apps.notes'),
                      t('notify.sentTo', { name: contact.name })
                    );
                    return true;
                  }),
              },
            ]}
          />
        )
      }
    >
      {failed && (
        <p className={classes.alert} role="alert">
          {t('notes.saveFailed')}
        </p>
      )}
      <TextInput
        radius="0"
        variant="unstyled"
        aria-label={t('notes.titleField')}
        placeholder={t('notes.titleField')}
        classNames={{ input: classes.pageTitle }}
        maxLength={NOTE_TITLE_LIMIT}
        value={title}
        onChange={(event) => setTitle(event.currentTarget.value)}
        readOnly={saving}
        ref={titleRef}
      />
      <Textarea
        radius="0"
        variant="unstyled"
        aria-label={t('notes.bodyField')}
        placeholder={t('notes.bodyField')}
        classNames={{ input: classes.pageBody }}
        maxLength={NOTE_BODY_LIMIT}
        value={body}
        onChange={(event) => setBody(event.currentTarget.value)}
        readOnly={saving}
        autosize
        minRows={10}
      />
    </PhoneAppPage>
  );
}
