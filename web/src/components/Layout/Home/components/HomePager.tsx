import { Box } from '@mantine/core';
import classes from '../HomeLayout.module.css';

export function HomePager({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (p: number) => void;
}) {
  return (
    <Box className={classes.pager}>
      {Array.from({ length: pages }).map((_, i) => (
        <button
          key={i}
          className={`${classes.dot} ${i === page ? classes.dotActive : ''}`}
          onClick={() => onChange(i)}
        />
      ))}
    </Box>
  );
}
