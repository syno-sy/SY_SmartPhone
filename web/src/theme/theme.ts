import { ActionIcon, createTheme, DEFAULT_THEME, MantineColorsTuple } from '@mantine/core';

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
  '#9e0419'
];

export const theme = createTheme({
  colors: {
    deepRed: DeepRed,
  },
  focusRing: 'never',
  primaryColor: 'blue',
  defaultRadius: 'xl',
  fontFamily: 'Roboto, sans-serif',
  fontFamilyMonospace: 'Roboto Mono, monospace    ',
  headings: {
    fontFamily: `Roboto, ${DEFAULT_THEME.fontFamily}`,
  },
 

});
