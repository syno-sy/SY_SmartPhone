import { useEffect, useMemo, useState } from 'react';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { setStatusBarOverride } from '../../../stores/statusBar';
import { fetchNui } from '../../../utils/fetchNui';
import classes from './PhoneOld.module.css';

type PhoneContact = {
  name: string;
  number: string;
  anonymous?: boolean;
};

type RecentCall = {
  name: string;
  number: string;
  type: 'incoming' | 'outgoing' | 'missed';
  time: string;
  anonymous: boolean;
};

type CallTargetData = {
  name?: string;
  number?: string;
  anonymous?: boolean;
};

type CallDataPayload = {
  InCall?: boolean;
  CallType?: 'incoming' | 'outgoing' | 'ongoing' | null;
  AnsweredCall?: boolean;
  TargetData?: CallTargetData;
};

type IncomingAlertPayload = {
  CallData?: CallTargetData;
  Canceled?: boolean;
  AnonymousCall?: boolean;
};

type CallStateResponse = {
  CanCall?: boolean;
  IsOnline?: boolean;
  InCall?: boolean;
};

type LiveCallState = {
  mode: 'idle' | 'incoming' | 'outgoing' | 'ongoing';
  name: string;
  number: string;
  time: number;
  anonymous: boolean;
};

const IDLE_CALL_STATE: LiveCallState = {
  mode: 'idle',
  name: '',
  number: '',
  time: 0,
  anonymous: false,
};

const RECENT_CALL_MOCK: RecentCall[] = [
  { name: 'Alex', number: '5550101', type: 'incoming', time: '12:42', anonymous: false },
  { name: 'Unknown', number: '5556621', type: 'missed', time: '11:20', anonymous: true },
];

const CONTACTS_MOCK: PhoneContact[] = [
  { name: 'Alex', number: '5550101' },
  { name: 'Taylor', number: '5550133' },
];

function digitsOnly(value: string) {
  return value.replace(/\D/g, '');
}

function normalizeRecentCalls(value: unknown): RecentCall[] {
  if (!Array.isArray(value)) return [];

  const normalized: RecentCall[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const number = typeof entry.number === 'string' ? entry.number.trim() : '';
    if (!number) continue;

    const typeValue = typeof entry.type === 'string' ? entry.type.toLowerCase() : 'outgoing';
    const type: RecentCall['type'] =
      typeValue === 'incoming' || typeValue === 'missed' ? typeValue : 'outgoing';

    normalized.push({
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : number,
      number,
      type,
      time: typeof entry.time === 'string' && entry.time.trim() ? entry.time.trim() : '--:--',
      anonymous: entry.anonymous === true,
    });
  }

  return normalized;
}

function normalizeContacts(value: unknown): PhoneContact[] {
  if (!Array.isArray(value)) return [];

  const normalized: PhoneContact[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const number = typeof entry.number === 'string' ? entry.number.trim() : '';
    if (!number) continue;

    normalized.push({
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : number,
      number,
      anonymous: entry.anonymous === true,
    });
  }

  return normalized;
}

function getDisplayName(name: string | undefined, number: string, anonymous: boolean) {
  if (anonymous) return 'Anonymous';
  if (typeof name === 'string' && name.trim().length > 0) return name.trim();
  return number;
}

function toLiveStateFromCallData(payload: CallDataPayload): LiveCallState {
  const target = payload.TargetData ?? {};
  const number = typeof target.number === 'string' ? target.number : '';
  const anonymous = target.anonymous === true;
  const name = getDisplayName(
    typeof target.name === 'string' ? target.name : undefined,
    number,
    anonymous
  );

  if (payload.InCall !== true) {
    return IDLE_CALL_STATE;
  }

  if (payload.AnsweredCall === true || payload.CallType === 'ongoing') {
    return { mode: 'ongoing', name, number, time: 0, anonymous };
  }

  if (payload.CallType === 'incoming') {
    return { mode: 'incoming', name, number, time: 0, anonymous };
  }

  return { mode: 'outgoing', name, number, time: 0, anonymous };
}

function formatCallDuration(seconds: number) {
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(safeSeconds / 60)
    .toString()
    .padStart(2, '0');
  const remainder = (safeSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

function Phone() {
  const [tab, setTab] = useState<'recents' | 'keypad'>('recents');
  const [recentCalls, setRecentCalls] = useState<RecentCall[]>([]);
  const [contacts, setContacts] = useState<PhoneContact[]>([]);
  const [dialNumber, setDialNumber] = useState('');
  const [liveCall, setLiveCall] = useState<LiveCallState>(IDLE_CALL_STATE);
  const [anonymousCall, setAnonymousCall] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setStatusBarOverride('light');
    return () => setStatusBarOverride(null);
  }, []);

  useEffect(() => {
    const load = async () => {
      const [recent, people] = await Promise.all([
        fetchNui<RecentCall[]>('phone:getRecentCalls', { limit: 30 }, RECENT_CALL_MOCK).catch(
          () => []
        ),
        fetchNui<PhoneContact[]>('phone:getContacts', {}, CONTACTS_MOCK).catch(() => []),
      ]);

      setRecentCalls(normalizeRecentCalls(recent));
      setContacts(normalizeContacts(people));
    };

    void load();
  }, []);

  useNuiEvent<unknown>('phone:recentCallsUpdate', (payload) => {
    setRecentCalls(normalizeRecentCalls(payload));
  });

  useNuiEvent<CallDataPayload>('SetupHomeCall', (payload) => {
    if (!payload || typeof payload !== 'object') {
      setLiveCall(IDLE_CALL_STATE);
      return;
    }

    const next = toLiveStateFromCallData(payload);
    setLiveCall((current) => {
      if (next.mode === 'ongoing' && current.mode === 'ongoing') {
        return { ...next, time: current.time };
      }
      return next;
    });
  });

  useNuiEvent<CallDataPayload>('AnswerCall', (payload) => {
    if (!payload || typeof payload !== 'object') {
      return;
    }

    setLiveCall((current) => {
      const next = toLiveStateFromCallData(payload);
      return { ...next, mode: 'ongoing', time: current.time };
    });
  });

  useNuiEvent<{ Time?: number; Name?: string }>('UpdateCallTime', (payload) => {
    if (!payload || typeof payload !== 'object') return;
    const time = Number(payload.Time);

    setLiveCall((current) => {
      if (current.mode === 'idle') return current;

      return {
        ...current,
        mode: 'ongoing',
        time: Number.isFinite(time) && time >= 0 ? time : current.time,
        name:
          typeof payload.Name === 'string' && payload.Name.trim().length > 0
            ? payload.Name
            : current.name,
      };
    });
  });

  useNuiEvent<IncomingAlertPayload>('IncomingCallAlert', (payload) => {
    if (!payload || typeof payload !== 'object') return;

    if (payload.Canceled === true) {
      setLiveCall((current) => {
        if (current.mode === 'incoming' || current.mode === 'outgoing') {
          return IDLE_CALL_STATE;
        }

        return current;
      });
      return;
    }

    const callData = payload.CallData ?? {};
    const number = typeof callData.number === 'string' ? callData.number : '';
    const anonymous = payload.AnonymousCall === true || callData.anonymous === true;
    const name = getDisplayName(
      typeof callData.name === 'string' ? callData.name : undefined,
      number,
      anonymous
    );

    setLiveCall({
      mode: 'incoming',
      name,
      number,
      time: 0,
      anonymous,
    });
  });

  useNuiEvent('CancelOutgoingCall', () => {
    setLiveCall(IDLE_CALL_STATE);
  });

  useNuiEvent('CancelOngoingCall', () => {
    setLiveCall(IDLE_CALL_STATE);
  });

  const quickDialContacts = useMemo(() => {
    if (contacts.length > 0) {
      return contacts.slice(0, 8);
    }

    const deduped = new Map<string, PhoneContact>();
    for (const call of recentCalls) {
      if (!deduped.has(call.number)) {
        deduped.set(call.number, {
          name: call.name,
          number: call.number,
          anonymous: call.anonymous,
        });
      }
      if (deduped.size >= 8) break;
    }

    return Array.from(deduped.values());
  }, [contacts, recentCalls]);

  const startCall = async (contact: PhoneContact, asAnonymous: boolean) => {
    const number = digitsOnly(contact.number);
    if (!number) return;

    setErrorMessage('');

    const status = await fetchNui<CallStateResponse>(
      'CallContact',
      {
        ContactData: {
          name: contact.name,
          number,
        },
        Anonymous: asAnonymous,
      },
      { CanCall: true, IsOnline: true, InCall: false }
    ).catch(() => ({ CanCall: false, IsOnline: false, InCall: false }));

    if (status.InCall) {
      setErrorMessage('You are already in a call.');
      return;
    }

    if (!status.IsOnline) {
      setErrorMessage('That number is offline.');
      return;
    }

    if (!status.CanCall) {
      setErrorMessage('Unable to start this call.');
      return;
    }

    setLiveCall({
      mode: 'outgoing',
      name: getDisplayName(contact.name, number, asAnonymous),
      number,
      time: 0,
      anonymous: asAnonymous,
    });
  };

  const handleDialDigit = (digit: string) => {
    setDialNumber((current) => {
      if (current.length >= 15) return current;
      return `${current}${digit}`;
    });
  };

  const backspaceDial = () => {
    setDialNumber((current) => current.slice(0, -1));
  };

  const clearDial = () => {
    setDialNumber('');
  };

  const callFromDial = async () => {
    const number = digitsOnly(dialNumber);
    if (!number) return;

    await startCall({ name: number, number }, anonymousCall);
  };

  const answerIncoming = async () => {
    setErrorMessage('');
    await fetchNui('AnswerCall', {}, 'ok').catch(() => null);
    setLiveCall((current) => ({ ...current, mode: 'ongoing' }));
  };

  const denyIncoming = async () => {
    setErrorMessage('');
    await fetchNui('DenyIncomingCall', {}, 'ok').catch(() => null);
    setLiveCall(IDLE_CALL_STATE);
  };

  const cancelOutgoing = async () => {
    await fetchNui('CancelOutgoingCall', {}, 'ok').catch(() => null);
    setLiveCall(IDLE_CALL_STATE);
  };

  const cancelOngoing = async () => {
    await fetchNui('CancelOngoingCall', {}, 'ok').catch(() => null);
    setLiveCall(IDLE_CALL_STATE);
  };

  return (
    <div className={classes.phoneApp}>
      <div className={classes.tabBar}>
        <button
          className={`${classes.tabButton} ${tab === 'recents' ? classes.tabButtonActive : ''}`}
          onClick={() => setTab('recents')}
          type="button"
        >
          Recents
        </button>
        <button
          className={`${classes.tabButton} ${tab === 'keypad' ? classes.tabButtonActive : ''}`}
          onClick={() => setTab('keypad')}
          type="button"
        >
          Keypad
        </button>
      </div>

      {errorMessage ? <div className={classes.errorBanner}>{errorMessage}</div> : null}

      <div className={classes.content}>
        {tab === 'recents' ? (
          <div className={classes.list}>
            {recentCalls.length === 0 ? (
              <div className={classes.empty}>No recent calls.</div>
            ) : (
              recentCalls.map((call, index) => (
                <button
                  key={`${call.number}-${call.time}-${index}`}
                  type="button"
                  className={classes.recentRow}
                  onClick={() =>
                    startCall(
                      { name: call.name, number: call.number, anonymous: call.anonymous },
                      false
                    )
                  }
                >
                  <div className={classes.recentMain}>
                    <span className={classes.recentName}>
                      {call.anonymous ? 'Anonymous' : call.name}
                    </span>
                    <span className={classes.recentNumber}>{call.number}</span>
                  </div>
                  <div className={classes.recentMeta}>
                    <span className={`${classes.callType} ${classes[`callType${call.type}`]}`}>
                      {call.type}
                    </span>
                    <span className={classes.recentTime}>{call.time}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        ) : (
          <div className={classes.keypadPane}>
            <div className={classes.dialDisplay}>{dialNumber || 'Enter number'}</div>
            <div className={classes.keyGrid}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  className={classes.keyButton}
                  onClick={() => handleDialDigit(digit)}
                >
                  {digit}
                </button>
              ))}
            </div>

            <div className={classes.keypadActions}>
              <button type="button" className={classes.secondaryButton} onClick={backspaceDial}>
                Back
              </button>
              <button
                type="button"
                className={classes.callButton}
                onClick={() => void callFromDial()}
              >
                Call
              </button>
              <button type="button" className={classes.secondaryButton} onClick={clearDial}>
                Clear
              </button>
            </div>

            <label className={classes.anonymousToggle}>
              <input
                type="checkbox"
                checked={anonymousCall}
                onChange={(event) => setAnonymousCall(event.currentTarget.checked)}
              />
              Anonymous call
            </label>

            {quickDialContacts.length > 0 ? (
              <div className={classes.quickContacts}>
                <div className={classes.quickTitle}>Quick call</div>
                <div className={classes.quickList}>
                  {quickDialContacts.map((contact) => (
                    <button
                      key={contact.number}
                      type="button"
                      className={classes.quickContact}
                      onClick={() => startCall(contact, anonymousCall)}
                    >
                      <span>{contact.name}</span>
                      <small>{contact.number}</small>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {liveCall.mode !== 'idle' ? (
        <div className={classes.callOverlay}>
          <div className={classes.callLabel}>
            {liveCall.mode === 'incoming'
              ? 'Incoming call'
              : liveCall.mode === 'outgoing'
                ? 'Calling...'
                : 'In call'}
          </div>
          <div className={classes.callName}>{liveCall.anonymous ? 'Anonymous' : liveCall.name}</div>
          <div className={classes.callNumber}>{liveCall.number}</div>
          {liveCall.mode === 'ongoing' ? (
            <div className={classes.callTime}>{formatCallDuration(liveCall.time)}</div>
          ) : null}

          <div className={classes.callActions}>
            {liveCall.mode === 'incoming' ? (
              <>
                <button
                  type="button"
                  className={classes.declineButton}
                  onClick={() => void denyIncoming()}
                >
                  Decline
                </button>
                <button
                  type="button"
                  className={classes.answerButton}
                  onClick={() => void answerIncoming()}
                >
                  Answer
                </button>
              </>
            ) : null}

            {liveCall.mode === 'outgoing' ? (
              <button
                type="button"
                className={classes.declineButton}
                onClick={() => void cancelOutgoing()}
              >
                Cancel
              </button>
            ) : null}

            {liveCall.mode === 'ongoing' ? (
              <button
                type="button"
                className={classes.declineButton}
                onClick={() => void cancelOngoing()}
              >
                End Call
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default Phone;
