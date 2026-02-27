import { rem, Switch, useMantineColorScheme, type SwitchProps } from '@mantine/core';

/**
 * iOS-like Switch (reusable)
 * - Keeps Mantine API (checked, onChange, label, description, etc.)
 * - Visually styled like iOS Settings toggle
 */
export function IosSwitch(props: SwitchProps) {
  const { colorScheme } = useMantineColorScheme();
  return (
    <Switch
      {...props}
      styles={(theme) => ({
        root: {
          // If you place it inside a "modal" row, this keeps it aligned nicely
          alignItems: 'center',
        },

        track: {
          width: rem(52),
          height: rem(32),
          borderRadius: rem(999),
          cursor: 'pointer',

          // iOS-like track
          backgroundColor: theme.colors.gray[3],
          border: `1px solid ${
            colorScheme === 'dark' ? theme.colors.dark[4] : theme.colors.gray[4]
          }`,

          transition: 'background-color 140ms ease, border-color 140ms ease',

          // Checked (ON)
          '&[data-checked]': {
            backgroundColor: theme.colors.green[6],
            borderColor: theme.colors.green[6],
          },
        },

        thumb: {
          width: rem(28),
          height: rem(28),
          borderRadius: rem(999),

          // iOS-like thumb
          backgroundColor: theme.white,
          boxShadow:
            colorScheme === 'dark' ? '0 6px 14px rgba(0,0,0,0.55)' : '0 6px 14px rgba(0,0,0,0.18)',

          // This makes it sit centered inside the 32px track (padding effect)
          top: rem(1),
          left: rem(1),

          // Smooth slide
          transition: 'transform 140ms ease, box-shadow 140ms ease',

          // Checked thumb slide distance: trackWidth - thumbWidth - 2px
          // 52 - 28 - 2 = 22px
          '[data-checked] &': {
            transform: `translateX(${rem(22)})`,
          },
        },

        input: {
          cursor: 'pointer',
        },

        label: {
          // Optional: make label look like iOS row title
          fontWeight: 600,
          userSelect: 'none',
        },

        description: {
          userSelect: 'none',
        },
      })}
    />
  );
}
