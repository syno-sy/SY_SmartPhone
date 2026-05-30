import {
  getPhoneUiConfigSnapshot,
  hydratePhoneUiConfigFromLua,
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
} from './phoneUiConfig';
import { clamp } from '../utils/math';

const MIN_BRIGHTNESS = 10;
const MAX_BRIGHTNESS = 100;

const clampBrightness = (value: number) =>
  clamp(Math.round(value), MIN_BRIGHTNESS, MAX_BRIGHTNESS);

export async function hydrateBrightnessFromLua() {
  await hydratePhoneUiConfigFromLua();
}

export function getBrightness() {
  return getPhoneUiConfigSnapshot().brightness;
}

export function setBrightness(value: number) {
  updatePhoneUiConfig({ brightness: clampBrightness(value) });
}

export function useBrightnessStore() {
  const { brightness } = usePhoneUiConfigStore();

  return { brightness, setBrightness };
}
