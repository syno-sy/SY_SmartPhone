import { useState } from 'react';
import { Icon } from '@iconify/react';
import { ActionIcon, Button, Group, Text, TextInput } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { phoneLength as u } from '../../../theme/theme';
import { Glass } from '../../Glass';
import { sparkd, type Match, type Me } from './api';
import css from './Sparkd.module.css';

/** "It's a Match": both photos, a first message, or back to swiping. */
export function MatchPage({
  me,
  match,
  onChat,
  onClose,
}: {
  me: Me;
  match: Pick<Match, 'id' | 'peer'>;
  onChat: () => void;
  onClose: () => void;
}) {
  const { t } = useLocales();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const name = match.peer.name;
  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    const r = await sparkd('send', { match: match.id, body: text.trim() });
    setBusy(false);
    if (r.ok) onChat();
    else setError(true);
  }
  return (
    <div className={css.match}>
      <Text className={css.kicker}>{t('sparkd.overlay.kicker')}</Text>
      <Text className={css.matchTitle}>{t('sparkd.overlay.title')}</Text>
      <Text className={css.muted}>{t('sparkd.overlay.sub', { name })}</Text>
      <div className={css.pair}>
        <img src={me.photos[0]} alt={me.name} />
        <img src={match.peer.photos[0]} alt={name} />
      </div>
      <Glass w="100%" pl={u(16)} pr={u(6)} py={u(4)}>
        <Group wrap="nowrap" gap={u(6)}>
          <TextInput
            variant="unstyled"
            flex={1}
            maxLength={500}
            value={text}
            aria-label={t('sparkd.overlay.placeholder', { name })}
            placeholder={t('sparkd.overlay.placeholder', { name })}
            onChange={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && void send()}
          />
          <ActionIcon
            radius="xl"
            size={u(40)}
            color="var(--sp-pink)"
            loading={busy}
            disabled={!text.trim()}
            aria-label={t('sparkd.send')}
            onClick={() => void send()}
          >
            <Icon icon="lucide:arrow-up" aria-hidden="true" />
          </ActionIcon>
        </Group>
      </Glass>
      {error && (
        <Text c="red" role="alert">
          {t('sparkd.errors.failed')}
        </Text>
      )}
      <Button variant="subtle" color="var(--sp-pink)" radius="xl" onClick={onClose}>
        {t('sparkd.overlay.keepSwiping')}
      </Button>
    </div>
  );
}
