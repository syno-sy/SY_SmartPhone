import { createTheme, DEFAULT_THEME, MantineColorsTuple, Switch } from '@mantine/core';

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
  '#003ba7'
];


export const theme = createTheme({
  colors: {
    deepRed: DeepRed,
    deepBlue: DeepBlue,
  },
  focusRing: 'never',
  primaryColor: 'deepBlue',
  defaultRadius: 'xl',
  fontFamily: 'Roboto, sans-serif',
  fontFamilyMonospace: 'Roboto Mono, monospace    ',
  headings: {
    fontFamily: `Roboto, ${DEFAULT_THEME.fontFamily}`,
  },
  components: {
    Switch: Switch.extend({
      defaultProps: {
        withThumbIndicator: false,
        size: 'sm',
      },
     
      styles: () => ({
        root: {
         
        },
        track: {
          
        },
        thumb: {
         
        },
       
      }),
    }),
  },
});
