import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Group } from '@mantine/core';
import { useStackNav } from '../../../hooks/useStackNav';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneUiConfigStore } from '../../../stores/phoneUiConfig';
import { phoneLength as u } from '../../../theme/theme';
import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';
import { PaymentDrawer } from '../../PaymentDrawer/PaymentDrawer';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { useAppActive } from '../appActive';
import AppTemplate, { createAppTabs } from '../AppTemplate';
import { formatMoney } from '../Message/attachments';
import Administration, { previewRights, type Mode, type Rights } from './Administration';
import { BillMark, principal } from './BillMark';
import classes from './Bills.module.css';

export type Bill = {
  vat?: number;
  overdue?: number;
  issued?: number;
  employee?: string;
  customer?: string;
  commission?: number;
  canCancel?: boolean;
  id: number;
  issuer: string;
  reason: string;
  amount: number;
  deadline: number;
  tax: number;
  paid?: number;
};
const now = () => Math.floor(Date.now() / 1000);
const demo: Bill[] = isEnvBrowser()
  ? [
      {
        id: 1,
        issuer: 'Los Santos Police',
        reason: 'Parking violation',
        amount: 250,
        deadline: now() - 86400,
        tax: 0,
      },
      {
        id: 2,
        issuer: 'Pillbox Medical',
        reason: 'Emergency treatment',
        amount: 1250,
        deadline: now() + 172800,
        tax: 0,
      },
      {
        id: 3,
        issuer: 'Benny’s Motor Works',
        reason: 'Vehicle repairs',
        amount: 720,
        deadline: now() + 432000,
        tax: 0,
      },
      {
        id: 4,
        issuer: 'City Hall',
        reason: 'Property tax',
        amount: 950,
        deadline: now() + 604800,
        tax: 1,
      },
      {
        id: 5,
        issuer: 'Los Santos Customs',
        reason: 'Vehicle inspection',
        amount: 120,
        deadline: now(),
        tax: 0,
        paid: now() - 86400,
      },
    ]
  : [];
for (const b of demo) {
  if (!b.paid && b.deadline <= now()) {
    b.amount *= 2;
    b.overdue = 1;
  }
  b.vat = Math.round(b.amount * previewRights.rate);
  b.issued ??= Math.min(b.paid ?? b.deadline, b.deadline) - 604800;
}
const gross = (b: Bill) => b.amount + (b.vat ?? 0);
const tabs = [
  ['unpaid', 'solar:bill-list-bold', 'owe', 'empty'],
  ['paid', 'solar:check-circle-bold', 'total', 'none'],
  ['taxes', 'solar:bank-bold', 'due', 'noTaxes'],
] as const;

const DAY = 86400;
const calendarDay = (timestamp: number) => {
  const d = new Date(timestamp * 1000);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / (DAY * 1000);
};
const daysLeft = (b: Bill) => calendarDay(b.deadline) - calendarDay(now());
const dateOf = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
type Stage = 'late' | 'soon' | 'later' | 'paid';
const stageOf = (b: Bill): Stage =>
  b.paid ? 'paid' : b.overdue || b.deadline <= now() ? 'late' : daysLeft(b) <= 7 ? 'soon' : 'later';

export default function Bills() {
  const { t } = useLocales();
  const nav = useStackNav<Mode | 'home' | 'bill'>('home');
  const [rights, setRights] = useState<Rights>();
  const active = useAppActive();
  const {
    phoneAccount: { name },
    darkMode,
  } = usePhoneUiConfigStore();
  const [rows, setRows] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, reload] = useState(0);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<number>();
  const [payment, setPayment] = useState<Bill[]>([]);
  useEffect(() => {
    if (!active) {
      nav.reset();
      setPayment([]);
      setRights(undefined);
      return;
    }
    let current = true;
    setLoading(true);
    setFailed(false);
    fetchNui<{ ok: boolean; rows: Bill[] } & Rights>(
      'bills:list',
      {},
      { ok: true, rows: [...demo], ...previewRights }
    )
      .then((result) => {
        if (!current) return;
        if (result.ok) {
          setRows(Array.isArray(result.rows) ? result.rows : []);
          setRights(result);
        } else setFailed(true);
      })
      .catch(() => {
        if (current) setFailed(true);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [active, revision]);

  async function confirm() {
    const ids = payment.map((b) => b.id);
    const result = await fetchNui<{ ok: boolean; error?: string }>(
      'bills:pay',
      { ids, total: payment.reduce((sum, b) => sum + gross(b), 0) },
      { ok: true }
    );
    if (!result.ok) return t(result.error === 'funds' ? 'bills.funds' : 'payment.requestFailed');
    for (const bill of demo) if (ids.includes(bill.id)) bill.paid = now();
    setRows((current) => current.map((b) => (ids.includes(b.id) ? { ...b, paid: now() } : b)));
    if (!isEnvBrowser()) reload((v) => v + 1);
  }
  function status(b: Bill) {
    const stage = stageOf(b);
    if (stage === 'paid') return t('bills.settled', { date: dateOf(b.paid!) });
    if (stage === 'late') return t('bills.late');
    const days = daysLeft(b);
    if (days <= 0) return t('bills.dueToday');
    if (days === 1) return t('bills.dueTomorrow');
    return days <= 7
      ? t('bills.dueIn', { count: days })
      : t('bills.deadline', { date: dateOf(b.deadline) });
  }
  function show(b: Bill) {
    setOpenId(b.id);
    nav.push('bill');
  }

  const tone = darkMode ? 'dark' : 'light';
  const term = query.trim().toLowerCase();
  const paymentDrawer = (
    <PaymentDrawer
      opened={payment.length > 0}
      accountName={name || t('valet.bankAccountFallback')}
      items={[
        ...payment.map((b) => ({ label: '#' + b.id + ' ' + b.reason, amount: principal(b) })),
        ...(payment.some((b) => b.overdue)
          ? [
              {
                label: t('bills.surcharge'),
                amount: payment.reduce((sum, b) => sum + b.amount - principal(b), 0),
              },
            ]
          : []),
        { label: t('bills.vat'), amount: payment.reduce((sum, b) => sum + (b.vat ?? 0), 0) },
      ]}
      onClose={() => setPayment([])}
      onConfirm={confirm}
    />
  );

  const panels = createAppTabs(
    tabs.map(([key, icon, summary, empty]) => {
      const bills = rows.filter((b) =>
        b.paid ? key === 'paid' : key === (b.tax ? 'taxes' : 'unpaid')
      );
      const shown = bills
        .filter((b) => [b.issuer, b.reason, b.amount].join(' ').toLowerCase().includes(term))
        .sort((a, b) => (key === 'paid' ? (b.paid ?? 0) - (a.paid ?? 0) : a.deadline - b.deadline));
      const total = shown.reduce((sum, b) => sum + gross(b), 0);
      const late = shown.filter((b) => stageOf(b) === 'late');
      const lateTotal = late.reduce((sum, b) => sum + gross(b), 0);
      const groups: [string, Bill[]][] = [];
      for (const b of shown) {
        const label =
          key === 'paid'
            ? new Date(b.paid! * 1000).toLocaleDateString(undefined, {
                month: 'long',
                year: 'numeric',
              })
            : t('bills.stage_' + stageOf(b));
        const group = groups.find(([name]) => name === label);
        if (group) group[1].push(b);
        else groups.push([label, [b]]);
      }
      return {
        icon,
        label: t('bills.' + key),
        badge: !loading && !failed && key !== 'paid' && bills.length ? bills.length : undefined,
        fullHeight: true,
        panel: (
          <PhoneScrollArea h="100%">
            <div className={classes.home} data-tone={tone}>
              <header className={classes.top}>
                <h1>{t('bills.' + key + 'Title')}</h1>
                <Group gap={u(6)} wrap="nowrap">
                  {rights?.admin && (
                    <PillButton
                      icon="solar:shield-user-bold"
                      aria-label={t('bills.admin')}
                      onClick={() => nav.push('admin')}
                    />
                  )}
                  {(rights?.individual || !!rights?.earnings) && (
                    <PillButton
                      icon="solar:user-bold"
                      aria-label={t('bills.individual')}
                      onClick={() => nav.push('individual')}
                    />
                  )}
                  {rights?.company && (
                    <PillButton
                      icon="solar:case-bold"
                      aria-label={t('bills.company')}
                      onClick={() => nav.push('company')}
                    />
                  )}
                </Group>
              </header>
              {loading || failed || !shown.length ? (
                <div className={classes.empty}>
                  <span className={classes.emptyIcon}>
                    <Icon
                      icon={
                        loading
                          ? 'solar:hourglass-line-bold'
                          : failed
                            ? 'solar:danger-triangle-bold'
                            : term
                              ? 'solar:magnifer-linear'
                              : 'solar:check-circle-bold'
                      }
                    />
                  </span>
                  <p>
                    {t(
                      'bills.' +
                        (loading ? 'loading' : failed ? 'failed' : term ? 'noResults' : empty)
                    )}
                  </p>
                  {failed && (
                    <button
                      type="button"
                      className={classes.ghost}
                      onClick={() => reload((v) => v + 1)}
                    >
                      {t('bills.retry')}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {!term && (
                    <section className={classes.hero} data-kind={key}>
                      <span className={classes.heroLabel}>{t('bills.' + summary)}</span>
                      <strong className={classes.heroAmount}>{formatMoney(total)}</strong>
                      <span className={classes.heroMeta}>
                        {t(shown.length === 1 ? 'bills.one' : 'bills.count', {
                          count: shown.length,
                        })}
                        {late.length > 0 && (
                          <>
                            {' · '}
                            <b>{t('bills.lateCount', { count: late.length })}</b>
                          </>
                        )}
                      </span>
                      {key !== 'paid' && total > 0 && (
                        <span className={classes.meter} aria-hidden>
                          <i style={{ width: (lateTotal / total) * 100 + '%' }} />
                        </span>
                      )}
                      {key !== 'paid' && (
                        <button
                          type="button"
                          className={classes.payAll}
                          onClick={() => setPayment(shown)}
                        >
                          <Icon icon="solar:card-send-bold" />
                          {t('bills.all')}
                        </button>
                      )}
                    </section>
                  )}
                  {groups.map(([label, list]) => (
                    <section data-fade-up key={label} className={classes.group}>
                      <h2 data-stage={key === 'paid' ? 'paid' : stageOf(list[0])}>{label}</h2>
                      <div className={classes.list}>
                        {list.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            className={classes.row}
                            onClick={() => show(b)}
                          >
                            <BillMark
                              name={b.issuer}
                              icon={b.tax ? 'solar:buildings-2-bold' : undefined}
                            />
                            <span className={classes.rowText}>
                              <span className={classes.rowTitle}>{b.issuer}</span>
                              <span className={classes.rowSub}>{b.reason}</span>
                            </span>
                            <span className={classes.rowEnd}>
                              <span className={classes.rowAmount}>{formatMoney(gross(b))}</span>
                              <span className={classes.rowStatus} data-stage={stageOf(b)}>
                                {status(b)}
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </>
              )}
            </div>
          </PhoneScrollArea>
        ),
      };
    })
  );

  const open = rows.find((b) => b.id === openId);
  if (nav.current === 'bill' && open) {
    const stage = stageOf(open);
    const base = principal(open);
    return (
      <PhoneAppPage
        className={classes.detail}
        data-tone={tone}
        background={darkMode ? '#000' : '#f2f2f7'}
        c={darkMode ? 'white' : 'black'}
        header={
          <header className={classes.bar}>
            <BackButton
              label={t('apps.bills')}
              onClick={() => {
                setPayment([]);
                nav.back();
              }}
            />
          </header>
        }
        footer={
          !open.paid && (
            <div className={classes.footer}>
              <button type="button" className={classes.payBtn} onClick={() => setPayment([open])}>
                {t('bills.payAmount', { amount: formatMoney(gross(open)) })}
              </button>
            </div>
          )
        }
      >
        <div className={classes.receipt}>
          <BillMark
            name={open.issuer}
            icon={open.tax ? 'solar:buildings-2-bold' : undefined}
            size={64}
          />
          <p className={classes.receiptIssuer}>{open.issuer}</p>
          <p className={classes.receiptReason}>{open.reason}</p>
          <strong className={classes.receiptAmount}>{formatMoney(gross(open))}</strong>
          <span className={classes.chip} data-stage={stage}>
            <Icon
              icon={
                stage === 'paid'
                  ? 'solar:check-circle-bold'
                  : stage === 'late'
                    ? 'solar:danger-circle-bold'
                    : 'solar:clock-circle-bold'
              }
            />
            {status(open)}
          </span>
        </div>

        <div className={classes.list}>
          <div className={classes.line}>
            <span>{t('bills.amount')}</span>
            <span>{formatMoney(base)}</span>
          </div>
          {!!open.overdue && (
            <div className={classes.line} data-stage="late">
              <span>{t('bills.surcharge')}</span>
              <span>+{formatMoney(open.amount - base)}</span>
            </div>
          )}
          <div className={classes.line}>
            <span>{t('bills.vat')}</span>
            <span>{formatMoney(open.vat ?? 0)}</span>
          </div>
          <div className={classes.line} data-total>
            <span>{t('bills.totalLine')}</span>
            <span>{formatMoney(gross(open))}</span>
          </div>
        </div>

        <div className={classes.list}>
          <div className={classes.line}>
            <span>{t('bills.invoiceNo')}</span>
            <span>#{open.id}</span>
          </div>
          {!!open.issued && (
            <div className={classes.line}>
              <span>{t('bills.issuedOn')}</span>
              <span>{dateOf(open.issued)}</span>
            </div>
          )}
          <div className={classes.line}>
            <span>{t('bills.dueOn')}</span>
            <span>{dateOf(open.deadline)}</span>
          </div>
          {!!open.paid && (
            <div className={classes.line}>
              <span>{t('bills.paidOn')}</span>
              <span>{dateOf(open.paid)}</span>
            </div>
          )}
          <div className={classes.line}>
            <span>{t('bills.type')}</span>
            <span>{t(open.tax ? 'bills.tax' : 'bills.invoiceType')}</span>
          </div>
        </div>
        {!!open.overdue && !open.paid && <p className={classes.note}>{t('bills.lateNote')}</p>}
        {paymentDrawer}
      </PhoneAppPage>
    );
  }
  if (nav.current !== 'home' && nav.current !== 'bill' && rights)
    return (
      <Administration
        mode={nav.current}
        rights={rights}
        exit={() => {
          nav.back();
          reload((v) => v + 1);
        }}
      />
    );
  return (
    <AppTemplate
      tabs={panels}
      statusBar={darkMode ? 'light' : 'dark'}
      pageProps={{
        inlinePadding: 0,
        background: darkMode ? '#000' : '#f2f2f7',
        c: darkMode ? 'white' : 'black',
      }}
      dockSearch={{
        value: query,
        onChange: setQuery,
        placeholder: t('bills.search'),
        onOpenChange: (open) => {
          if (!open) setQuery('');
        },
      }}
    >
      {paymentDrawer}
    </AppTemplate>
  );
}
