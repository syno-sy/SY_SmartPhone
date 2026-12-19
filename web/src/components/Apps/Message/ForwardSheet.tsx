import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { matchesPhone, phoneInputProps } from '../../../utils/phoneNumber';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneNumber } from '../../PhoneNumber';
import MessageAvatar from './MessageAvatar';
import { MessageSheet, useMountedSheet } from './MessageSheet';
import type { MessageChannel } from './types';
import classes from './Messages.module.css';

const MAX_TARGETS = 10;

/** "Forward to" sheet: pick up to 10 of your conversations, then send. */
export default function ForwardSheet({
  channels,
  resolveTitle,
  onSend,
  onClose,
}: {
  channels: MessageChannel[];
  resolveTitle: (channel: MessageChannel) => string;
  /** Resolves to an error message, or null when it was sent. */
  onSend: (channelIds: number[]) => Promise<string | null>;
  onClose: () => void;
}) {
  const { t } = useLocales();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { close, sheetProps } = useMountedSheet(onClose);

  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return channels.filter(
      (channel) =>
        !needle ||
        resolveTitle(channel).toLowerCase().includes(needle) ||
        (channel.name ?? '').toLowerCase().includes(needle) ||
        matchesPhone(channel.name ?? '', needle) ||
        matchesPhone(resolveTitle(channel), needle)
    );
  }, [channels, query, resolveTitle]);

  const toggle = (id: number) =>
    setChosen((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length < MAX_TARGETS
          ? [...current, id]
          : current
    );

  const send = async () => {
    if (busy || chosen.length === 0) return;
    setBusy(true);
    setError(null);
    const failure = await onSend(chosen);
    setBusy(false);
    if (failure) setError(failure);
    else close();
  };

  return (
    <MessageSheet {...sheetProps} top={110} title={t('message.forwardTo')}>
      <label className={classes.panelSearch}>
        <Icon icon="mingcute:search-line" />
        <input {...phoneInputProps(query, setQuery)} placeholder={t('common.search')} />
      </label>
      <PhoneScrollArea className={classes.pickerScroll}>
        {list.length === 0 ? (
          <p className={classes.none}>{t('message.noResults')}</p>
        ) : (
          list.map((channel) => {
            const on = chosen.includes(channel.id);
            const title = resolveTitle(channel);
            return (
              <UnstyledButton
                key={channel.id}
                data-fade-up
                className={classes.suggest}
                aria-pressed={on}
                onClick={() => toggle(channel.id)}
              >
                <MessageAvatar
                  name={title}
                  src={channel.avatar}
                  size={42}
                  group={channel.type === 'group'}
                />
                <span className={classes.suggestText}>
                  <span className={classes.suggestName}>
                    <PhoneNumber value={title} />
                  </span>
                  {channel.type === 'private' && channel.name && channel.name !== title && (
                    <span className={classes.suggestSub}>
                      <PhoneNumber value={channel.name} />
                    </span>
                  )}
                </span>
                <span className={classes.memberCheck} data-on={on || undefined}>
                  {on && <Icon icon="mingcute:check-fill" />}
                </span>
              </UnstyledButton>
            );
          })
        )}
      </PhoneScrollArea>
      {error && (
        <p className={classes.panelHint} data-on role="alert">
          {error}
        </p>
      )}
      <UnstyledButton
        className={classes.pickerAdd}
        disabled={chosen.length === 0 || busy}
        onClick={() => void send()}
      >
        {busy ? (
          <Loader size="xs" color="white" />
        ) : (
          t('message.forwardCount', { count: chosen.length })
        )}
      </UnstyledButton>
    </MessageSheet>
  );
}
