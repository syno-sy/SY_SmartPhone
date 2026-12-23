import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { useLocales } from '../../../providers/LocaleProvider';
import OffsetSegmentedControl, {
  SegmentLabel,
} from '../../OffsetSegmentedControl/OffsetSegmentedControl';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { PhoneNumber } from '../../PhoneNumber';
import { PillButton } from '../../PillButton/PillButton';
import MessageAvatar from '../Message/MessageAvatar';
import type { PhoneActions } from './Phone';
import type { PhoneContact, RecentCall } from './phone.types';
import { clock, findContact, groupCalls } from './phoneFormat';
import classes from './Phone.module.css';

export default function PhoneCalls({
  calls,
  contacts,
  actions,
  onDelete,
}: {
  calls: RecentCall[];
  contacts: PhoneContact[];
  actions: PhoneActions;
  onDelete: (ids: number[] | 'all') => void;
}) {
  const { t } = useLocales();
  const [missedOnly, setMissedOnly] = useState(false);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const days = useMemo(
    () => groupCalls(missedOnly ? calls.filter((c) => c.type === 'missed') : calls, t),
    [calls, missedOnly, t]
  );
  const favourites = contacts.filter((c) => c.favorite);
  const canEdit = calls.some((c) => c.id != null);
  let index = 0;

  return (
    <>
      <div className={classes.head}>
        <OffsetSegmentedControl
          className={classes.switch}
          value={missedOnly ? 'missed' : 'all'}
          onChange={(value) => setMissedOnly(value === 'missed')}
          data={[
            { value: 'all', label: t('phone.all') },
            {
              value: 'missed',
              label: (
                <SegmentLabel
                  label={t('phone.missed')}
                  count={calls.filter((call) => call.type === 'missed').length}
                />
              ),
            },
          ]}
        />
        {canEdit && (
          <PillButton
            accent={editing}
            onClick={() => {
              setEditing((value) => !value);
              setOpen(null);
            }}
          >
            {t(editing ? 'common.done' : 'common.edit')}
          </PillButton>
        )}
      </div>

      <PhoneScrollArea className={classes.scroll} classNames={{ viewport: classes.scrollViewport }}>
        {favourites.length > 0 && !missedOnly && (
          <div className={classes.favs}>
            {favourites.map((contact) => (
              <button
                key={contact.number}
                type="button"
                className={classes.fav}
                onClick={() => actions.call(contact.number, contact.name)}
              >
                <MessageAvatar name={contact.name} src={contact.avatar} size={60} />
                <span className={classes.favName}>
                  <PhoneNumber value={contact.name} firstName />
                </span>
              </button>
            ))}
          </div>
        )}

        {days.map((day) => (
          <section data-fade-up key={day.day} className={classes.group}>
            <p className={classes.day}>{day.day}</p>
            <div className={classes.card}>
              {day.lines.map((line) => {
                const { call } = line;
                const known = findContact(contacts, call.number);
                const name = call.anonymous ? t('phone.anonymous') : (known?.name ?? call.number);
                const isOpen = open === line.key && !editing;
                const missed = call.type === 'missed';
                return (
                  <div
                    key={line.key}
                    className={classes.line}
                    data-missed={missed || undefined}
                    data-open={isOpen || undefined}
                    style={{ '--i': Math.min(index++, 14) } as React.CSSProperties}
                  >
                    <button
                      type="button"
                      className={classes.lineMain}
                      onClick={() => !editing && setOpen(isOpen ? null : line.key)}
                    >
                      <MessageAvatar
                        name={known?.name ?? call.number}
                        src={known?.avatar}
                        size={42}
                      />
                      <span className={classes.text}>
                        <span className={classes.name}>
                          <PhoneNumber value={name} />
                          {line.count > 1 && <em>({line.count})</em>}
                        </span>
                        <span className={classes.kind}>
                          <Icon
                            icon={
                              call.type === 'outgoing'
                                ? 'solar:arrow-right-up-linear'
                                : 'solar:arrow-left-down-linear'
                            }
                          />
                          {t(`phone.kind.${call.type}`)}
                        </span>
                      </span>
                      <span className={classes.time}>{clock(call.date) || call.time}</span>
                      {editing && line.ids.length > 0 && (
                        <span
                          role="button"
                          aria-label={t('common.delete')}
                          className={classes.remove}
                          onClick={(event) => {
                            event.stopPropagation();
                            onDelete(line.ids);
                          }}
                        >
                          <Icon icon="solar:minus-circle-linear" />
                        </span>
                      )}
                    </button>
                    {!call.anonymous && (
                      <div className={classes.actions}>
                        <div className={classes.actionsInner}>
                          <button
                            type="button"
                            className={classes.action}
                            onClick={() => actions.call(call.number, known?.name)}
                          >
                            <Icon icon="solar:phone-bold" />
                            {t('phone.call')}
                          </button>
                          <button
                            type="button"
                            className={classes.action}
                            onClick={() => actions.message(call.number)}
                          >
                            <Icon icon="solar:chat-round-bold" />
                            {t('phone.message')}
                          </button>
                          {known ? (
                            <button
                              type="button"
                              className={classes.action}
                              onClick={() => actions.open(call.number, known.name)}
                            >
                              <Icon icon="solar:info-circle-bold" />
                              {t('phone.details')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={classes.action}
                              onClick={() => actions.save(call.number)}
                            >
                              <Icon icon="solar:user-plus-bold" />
                              {t('common.save')}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {editing && calls.length > 0 && (
          <button type="button" className={classes.clear} onClick={() => onDelete('all')}>
            {t('phone.clearAll')}
          </button>
        )}
      </PhoneScrollArea>

      {days.length === 0 && (
        <p className={classes.empty}>
          {t(missedOnly ? 'phone.noMissedCalls' : 'phone.noRecentCalls')}
        </p>
      )}
    </>
  );
}
