/** Fixed level: a vibration still buzzes when the phone volume is muted. */
const VIBRATE_VOLUME = 0.6;

/** Plays sounds/vibrate.mp3 `times` times in a row (silent on: 2, silent off: 1). */
export function playVibrate(times: number) {
  const audio = new Audio('./sounds/vibrate.mp3');
  audio.volume = VIBRATE_VOLUME;
  let left = times;
  audio.onended = () => {
    if (--left > 0) void audio.play().catch(() => {});
  };
  void audio.play().catch(() => {});
}
