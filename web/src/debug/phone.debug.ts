import { debugData } from '../utils/debugData'; // adjust path

export function debugIncomingCall() {
  debugData(
    [
      {
        action: 'IncomingCallAlert',
        data: {
          CallData: { name: 'Alex', number: '5550101', anonymous: false },
          AnonymousCall: false,
          Canceled: false,
        },
      },
    ],
    1
  );
}

export function debugAnswerAndOngoing() {
  debugData(
    [
      // incoming
      {
        action: 'IncomingCallAlert',
        data: {
          CallData: { name: 'Alex', number: '5550101', anonymous: false },
          Canceled: false,
        },
      },
      // answered -> ongoing
      {
        action: 'AnswerCall',
        data: {
          InCall: true,
          CallType: 'ongoing',
          AnsweredCall: true,
          TargetData: { name: 'Alex', number: '5550101', anonymous: false },
        },
      },
      // time updates
      { action: 'UpdateCallTime', data: { Time: 1, Name: 'Alex' } },
      { action: 'UpdateCallTime', data: { Time: 12, Name: 'Alex' } },
      { action: 'UpdateCallTime', data: { Time: 45, Name: 'Alex' } },
    ],
    700
  );
}

export function debugDeclineIncoming() {
  debugData(
    [
      {
        action: 'IncomingCallAlert',
        data: {
          CallData: { name: 'Unknown', number: '5556621', anonymous: true },
          AnonymousCall: true,
          Canceled: false,
        },
      },
      // simulate that lua/UI tells us incoming is canceled (declined/missed)
      { action: 'IncomingCallAlert', data: { Canceled: true } },
    ],
    900
  );
}

export function debugOutgoingCallThenCancel() {
  debugData(
    [
      {
        action: 'SetupHomeCall',
        data: {
          InCall: true,
          CallType: 'outgoing',
          AnsweredCall: false,
          TargetData: { name: 'Taylor', number: '5550133', anonymous: false },
        },
      },
      { action: 'CancelOutgoingCall', data: {} },
    ],
    900
  );
}

export function debugOngoingThenEnd() {
  debugData(
    [
      {
        action: 'SetupHomeCall',
        data: {
          InCall: true,
          CallType: 'ongoing',
          AnsweredCall: true,
          TargetData: { name: 'Alex', number: '5550101', anonymous: false },
        },
      },
      { action: 'UpdateCallTime', data: { Time: 10, Name: 'Alex' } },
      { action: 'UpdateCallTime', data: { Time: 20, Name: 'Alex' } },
      { action: 'CancelOngoingCall', data: {} },
    ],
    900
  );
}

export function debugClearCallState() {
  debugData(
    [
      {
        action: 'SetupHomeCall',
        data: {
          InCall: false,
          CallType: null,
          AnsweredCall: false,
          TargetData: {},
        },
      },
    ],
    1
  );
}

export function debugRecentCallsSample() {
  debugData(
    [
      {
        action: 'phone:recentCallsUpdate',
        data: [
          { name: 'Alex', number: '5550101', type: 'incoming', time: '12:42', anonymous: false },
          { name: 'Taylor', number: '5550133', type: 'outgoing', time: '11:20', anonymous: false },
          { name: 'Unknown', number: '5556621', type: 'missed', time: '10:10', anonymous: true },
        ],
      },
    ],
    1
  );
}

export function debugRecentCallsEmpty() {
  debugData([{ action: 'phone:recentCallsUpdate', data: [] }], 1);
}

export function debugContactsSample() {
  debugData(
    [
      {
        action: 'phone:contactsUpdate',
        data: [
          { name: 'Alex', number: '5550101' },
          { name: 'Taylor', number: '5550133' },
          { name: 'Jordan', number: '5550177' },
        ],
      },
    ],
    1
  );
}

export function debugContactsEmpty() {
  debugData([{ action: 'phone:contactsUpdate', data: [] }], 1);
}
