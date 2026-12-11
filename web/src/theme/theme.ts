import { createTheme, DEFAULT_THEME, type MantineColorsTuple } from '@mantine/core';

export const PHONE_LAYOUT_HEIGHT = 680;
export const PHONE_REFERENCE_HEIGHT = 956;

// Real-pixel units, like codem. The phone root (PhoneLayout) defines, from its on-screen height H:
//   --u / --phone-unit = H / 956 px  (one reference unit; the phone is 460x956 units)
//   --lpx             = H / 680 px  (one pixel of the original 680px-tall design)
//   --mantine-scale   = H / 680     (so every Mantine size follows the phone)
// Nothing is transform-scaled any more, so text is laid out and rasterized at its final size.
export const phoneLength = (length: number) => `calc(${length} * var(--phone-unit))`;

/** A length from the original 680px-tall design, rendered in real pixels. */
export const lpx = (length: number) => `calc(${length} * var(--lpx))`;

const DeepRed: MantineColorsTuple = [
  '#ffeaec',
  '#fcd4d7',
  '#f4a7ac',
  '#ec777e',
  '#e64f57',
  '#e3353f',
  '#e22732',
  '#c91a25',
  '#b41220',
  '#9e0419',
];

const DeepBlue: MantineColorsTuple = [
  '#e7f2ff',
  '#d1e0ff',
  '#a2bef9',
  '#709af3',
  '#467bee',
  '#2563eb',
  '#1a5eec',
  '#084ed2',
  '#0045bd',
  '#003ba7',
];

export const theme = createTheme({
  colors: {
    deepRed: DeepRed,
    deepBlue: DeepBlue,
  },
  cursorType: 'pointer',
  focusRing: 'never',
  // primaryColor: 'deepBlue',
  defaultRadius: 'lg',
  radius: {
    profile: phoneLength(26),
    card: phoneLength(22),
    inset: phoneLength(18),
    drawer: phoneLength(34),
    avatar: '50%',
  },
  fontFamily: 'Roboto, sans-serif',
  fontFamilyMonospace: 'Roboto Mono, monospace    ',
  headings: {
    fontFamily: `Roboto, ${DEFAULT_THEME.fontFamily}`,
  },
});
