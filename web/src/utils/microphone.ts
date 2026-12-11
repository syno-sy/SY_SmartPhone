/**
 * The microphone chosen in Settings > Microphone, kept on this PC like codem
 * (device ids are per machine, so they are not saved with the phone).
 */
const KEY = 'sy_phone_mic';

export type MicChoice = { id: string; label: string };

export function getMicChoice(): MicChoice | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return value && typeof value.id === 'string' ? value : null;
  } catch {
    return null;
  }
}

export function setMicChoice(choice: MicChoice | null) {
  if (choice) localStorage.setItem(KEY, JSON.stringify(choice));
  else localStorage.removeItem(KEY);
}

/** getUserMedia audio constraints: the chosen mic if it is still there, else the default one. */
export function micAudio(): MediaTrackConstraints | true {
  const choice = getMicChoice();
  return choice ? { deviceId: choice.id } : true;
}
