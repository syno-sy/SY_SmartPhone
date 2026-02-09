import { Box, Text } from '@mantine/core';
import type { RegistryItem } from '../engine/homeTypes';
import classes from '../HomeLayout.module.css';

export function TilePreview({ item }: { item: RegistryItem }) {
  const isWidget = item.kind === 'widget';
  return (
    <Box className={`${classes.tilePreview} ${isWidget ? classes.widgetTile : ''}`}>
      <Box className={isWidget ? classes.widgetBody : classes.icon}>{item.icon}</Box>
      {!isWidget && (
        <Text size="xs" ta="center" className={classes.title}>
          {item.title}
        </Text>
      )}
    </Box>
  );
}
