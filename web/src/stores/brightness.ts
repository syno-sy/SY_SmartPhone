import { updatePhoneUiConfig, usePhoneUiConfigStore } from './phoneUiConfig';

const MIN_BRIGHTNESS = 10;
const MAX_BRIGHTNESS = 100;

const clamp = (value: number) =>
  Math.min(Math.max(Math.round(value), MIN_BRIGHTNESS), MAX_BRIGHTNESS);

export function setBrightness(value: number) {
  updatePhoneUiConfig({ brightness: clamp(value) });
}

export function useBrightnessStore() {
  const { brightness } = usePhoneUiConfigStore();

  return { brightness, setBrightness };
}
