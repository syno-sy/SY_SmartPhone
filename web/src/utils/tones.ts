export type Tone = { id: string; nameKey: string; src: string };

/** Sounds an alarm can ring with (web/sounds). The first is the default. */
export const ALARM_TONES: Tone[] = [
  { id: 'default', nameKey: 'settings.toneDefault', src: './sounds/phone_ringtone.mp3' },
  { id: 'calling', nameKey: 'clock.toneCalling', src: './sounds/phone_calling.mp3' },
  { id: 'chime', nameKey: 'clock.toneChime', src: './sounds/phone_notification.mp3' },
];

export const alarmTone = (id?: string) =>
  ALARM_TONES.find((tone) => tone.id === id) ?? ALARM_TONES[0];
