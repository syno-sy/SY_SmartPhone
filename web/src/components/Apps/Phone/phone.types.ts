export type PhoneContact = {
  name: string;
  number: string;
  anonymous?: boolean;
  favorite?: boolean;
  blocked?: boolean;
};

export type RecentCall = {
  name: string;
  number: string;
  type: 'incoming' | 'outgoing' | 'missed';
  time: string;
  anonymous: boolean;
};

export type LiveCallState = {
  mode: 'idle' | 'incoming' | 'outgoing' | 'ongoing';
  name: string;
  number: string;
  time: number;
  anonymous: boolean;
};
