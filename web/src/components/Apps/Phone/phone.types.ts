export type PhoneContact = {
  name: string;
  number: string;
  anonymous?: boolean;
  favorite?: boolean;
  blocked?: boolean;
  /** Photo from the contact's own phone profile. */
  avatar?: string;
};

export type RecentCall = {
  /** Row id; only the built-in recent calls table has one (needed to delete). */
  id?: number;
  name: string;
  number: string;
  type: 'incoming' | 'outgoing' | 'missed';
  /** "HH:MM" label. */
  time: string;
  /** Unix seconds, when known. */
  date?: number;
  anonymous: boolean;
};

export type Voicemail = {
  id: number;
  /** Missing when the caller hid their number. */
  phone?: string;
  hidden: boolean;
  /** data:audio/... URL. */
  url: string;
  /** Seconds. */
  duration: number;
  read: boolean;
  date?: number;
};

export type LiveCallState = {
  mode: 'idle' | 'incoming' | 'outgoing' | 'ongoing';
  name: string;
  number: string;
  time: number;
  anonymous: boolean;
};

/** Another person in the call, from the server. `number` is missing when they hid it. */
export type CallMember = {
  id: number;
  number?: string;
  name?: string;
  live: boolean;
  muted: boolean;
};

/** An outgoing call nobody answered: offer to leave a voicemail. */
export type VoicemailOffer = {
  number: string;
  name?: string;
  anonymous: boolean;
};
