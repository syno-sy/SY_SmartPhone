import { createTheme, DEFAULT_THEME } from '@mantine/core';

export const theme = createTheme({
  defaultRadius: 'xl',
  fontFamily: 'Quicksand, sans-serif',
  fontFamilyMonospace: 'Monaco, Courier, monospace',
  headings: {
    fontFamily: `Quicksand, ${DEFAULT_THEME.fontFamily}`,
  },
});
