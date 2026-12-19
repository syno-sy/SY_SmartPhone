import {
  Autocomplete,
  createTheme,
  DEFAULT_THEME,
  NumberInput,
  PasswordInput,
  Select,
  Textarea,
  TextInput,
  type MantineColorsTuple,
} from '@mantine/core';
import inputs from './inputs.module.css';

export const PHONE_LAYOUT_HEIGHT = 680;
export const PHONE_REFERENCE_HEIGHT = 956;

// Real-pixel units. The phone root (PhoneLayout) defines, from its on-screen height H:
//   --u / --phone-unit = H / 956 px  (one reference unit; the phone is 460x956 units)
//   --lpx             = H / 680 px  (one pixel of the original 680px-tall design)
//   --mantine-scale   = H / 680     (so every Mantine size follows the phone)
// Nothing is transform-scaled any more, so text is laid out and rasterized at its final size.
export const phoneLength = (length: number) => `calc(${length} * var(--phone-unit))`;

/** A length from the original 680px-tall design, rendered in real pixels. */
export const lpx = (length: number) => `calc(${length} * var(--lpx))`;

/** Mantine `gradient` for call buttons (green) and message or directions buttons (blue), in every app. */
export const CALL_GRADIENT = { from: 'rgba(63, 252, 116, 1)', to: 'rgba(0, 230, 30, 1)', deg: 180 };
export const MESSAGE_GRADIENT = {
  from: 'rgba(116, 163, 219, 1)',
  to: 'rgba(0, 153, 255, 1)',
  deg: 180,
};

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
  '#e3f7ff',
  '#cde9ff',
  '#9cd0ff',
  '#67b6fd',
  '#3ca0fa',
  '#2292fa',
  '#0485f7',
  '#0078e1',
  '#006bca',
  '#005cb3',
];

// Every text field: 42px rounded box. Search boxes pass radius="xl" to stay pills.
const field = {
  defaultProps: { size: 'md', radius: 'field', variant: 'filled' },
  classNames: { wrapper: inputs.wrapper, input: inputs.input, label: inputs.label },
} as const;

export const theme = createTheme({
  colors: {
    deepRed: DeepRed,
    deepBlue: DeepBlue,
  },
  components: {
    TextInput: TextInput.extend(field),
    Textarea: Textarea.extend(field),
    NumberInput: NumberInput.extend(field),
    PasswordInput: PasswordInput.extend(field),
    Select: Select.extend(field),
    Autocomplete: Autocomplete.extend(field),
  },
  cursorType: 'pointer',
  focusRing: 'never',
  primaryColor: 'deepBlue',
  defaultRadius: 'lg',
  radius: {
    profile: phoneLength(26),
    card: phoneLength(22),
    inset: phoneLength(18),
    drawer: phoneLength(34),
    avatar: '50%',
    field: lpx(14),
  },
  fontFamily: 'Roboto, sans-serif',
  fontFamilyMonospace: 'Roboto Mono, monospace    ',
  headings: {
    fontFamily: `Roboto, ${DEFAULT_THEME.fontFamily}`,
  },
});
