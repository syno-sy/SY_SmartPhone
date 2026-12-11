import { Box } from '@mantine/core';
import type { RegistryItem } from '../engine/homeTypes';
import classes from '../HomeLayout.module.css';

export function TilePreview({ item, scale }: { item: RegistryItem; scale: number }) {
  const isWidget = item.kind === 'widget';
  return (
    <Box className={`${classes.tilePreview} ${isWidget ? classes.widgetTile : ''}`}>
      <Box
        className={isWidget ? classes.widgetBody : classes.icon}
        style={isWidget ? undefined : { transform: `scale(${scale})` }}
      >
        {item.icon}
      </Box>
    </Box>
  );
}
