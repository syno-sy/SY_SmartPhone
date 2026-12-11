import { Switch, type MantineSize, type SwitchProps } from '@mantine/core';
import classes from './PillSwitch.module.css';

interface PillSwitchProps extends Omit<SwitchProps, 'size' | 'classNames'> {
  size?: MantineSize;
  showIndicators?: boolean;
}

export function PillSwitch({ size = 'sm', showIndicators = true, ...props }: PillSwitchProps) {
  return (
    <Switch
      {...props}
      size={size}
      withThumbIndicator={false}
      classNames={{
        root: showIndicators ? classes.root : `${classes.root} ${classes.hideIndicators}`,
        input: classes.input,
        track: classes.track,
        thumb: classes.thumb,
      }}
    />
  );
}
