import { Icon } from '@iconify/react';
import { useLocales } from '../../../providers/LocaleProvider';
import { PhoneNumber } from '../../PhoneNumber';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { PillSwitch } from '../../Switch/PillSwitch';
import MessageAvatar from '../Message/MessageAvatar';
import type { PhoneActions } from './Phone';
import type { PhoneContact, RecentCall } from './phone.types';
import { clock, dayLabel, digitsOnly } from './phoneFormat';
import classes from './Phone.module.css';

/** Contact card: a saved contact, or a bare number with "Add to contacts". */
export default function ContactCard({
  number,
  name,
  contact,
  calls,
  actions,
  onBack,
  onEdit,
  onFlag,
  onDelete,
  onLocation,
}: {
  number: string;
  name?: string;
  contact?: PhoneContact;
  calls: RecentCall[];
  actions: PhoneActions;
  onBack: () => void;
  onEdit: (contact: PhoneContact) => void;
  onFlag: (contact: PhoneContact, key: 'favorite' | 'blocked', value: boolean) => void;
  onDelete: (contact: PhoneContact) => void;
  onLocation: (number: string) => void;
}) {
  const { t } = useLocales();
  const digits = digitsOnly(number);
  const history = calls.filter((c) => !c.anonymous && digitsOnly(c.number) === digits).slice(0, 4);
  const title = contact?.name ?? name ?? number;

  return (
    <div className={classes.contact}>
      <div className={classes.contactNav}>
        <BackButton onClick={onBack} />
        {contact && <PillButton onClick={() => onEdit(contact)}>{t('common.edit')}</PillButton>}
      </div>

      <div className={classes.hero}>
        <MessageAvatar name={title} src={contact?.avatar} size={104} />
        <span className={classes.heroName}>
          <PhoneNumber value={title} />
        </span>
        {title !== number && (
          <span className={classes.heroNumber}>
            <PhoneNumber value={number} />
          </span>
        )}
      </div>

      <div className={classes.cardActions}>
        <button
          type="button"
          className={classes.cardAction}
          onClick={() => actions.call(number, title)}
        >
          <Icon icon="solar:phone-bold" />
          {t('phone.call')}
        </button>
        <button
          type="button"
          className={classes.cardAction}
          onClick={() => actions.message(number)}
        >
          <Icon icon="solar:chat-round-bold" />
          {t('phone.message')}
        </button>
        <button type="button" className={classes.cardAction} onClick={() => onLocation(number)}>
          <Icon icon="solar:map-point-bold" />
          {t('phone.location')}
        </button>
      </div>

      {history.length > 0 && (
        <>
          <p className={classes.label}>{t('phone.recentCalls')}</p>
          <div data-fade-up className={classes.groupCard}>
            {history.map((call, index) => (
              <div
                key={call.id ?? index}
                className={classes.call}
                data-missed={call.type === 'missed' || undefined}
              >
                <span className={classes.callIcon}>
                  <Icon
                    icon={
                      call.type === 'outgoing'
                        ? 'solar:arrow-right-up-linear'
                        : 'solar:arrow-left-down-linear'
                    }
                  />
                </span>
                <span className={classes.callText}>{t(`phone.kind.${call.type}`)}</span>
                <em>
                  {dayLabel(call.date, t)} {clock(call.date) || call.time}
                </em>
              </div>
            ))}
          </div>
        </>
      )}

      <p className={classes.label}>{t('phone.settings')}</p>
      <div className={classes.groupCard}>
        {contact ? (
          <>
            <div className={classes.setting}>
              <span className={classes.settingIcon} data-kind="star">
                <Icon icon="solar:star-bold" />
              </span>
              <b>{t('contacts.favourite')}</b>
              <PillSwitch
                aria-label={t('contacts.favourite')}
                checked={!!contact.favorite}
                onChange={() => onFlag(contact, 'favorite', !contact.favorite)}
              />
            </div>
            <div className={classes.setting}>
              <span className={classes.settingIcon} data-kind="block">
                <Icon icon="solar:forbidden-circle-bold" />
              </span>
              <b>{t('contacts.block')}</b>
              <PillSwitch
                aria-label={t('contacts.block')}
                color="red"
                checked={!!contact.blocked}
                onChange={() => onFlag(contact, 'blocked', !contact.blocked)}
              />
            </div>
            <button
              type="button"
              className={classes.setting}
              data-tone="danger"
              onClick={() => onDelete(contact)}
            >
              <span className={classes.settingIcon} data-kind="danger">
                <Icon icon="solar:trash-bin-trash-bold" />
              </span>
              <b>{t('contacts.deleteContact')}</b>
            </button>
          </>
        ) : (
          <button
            type="button"
            className={classes.setting}
            data-tone="accent"
            onClick={() => actions.save(number)}
          >
            <span className={classes.settingIcon}>
              <Icon icon="solar:user-plus-bold" />
            </span>
            <b>{t('phone.addToContacts')}</b>
          </button>
        )}
      </div>
      <div className={classes.pad} />
    </div>
  );
}
