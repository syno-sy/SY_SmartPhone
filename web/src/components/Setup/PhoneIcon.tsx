import { Icon } from '@iconify/react';
import { Box, Center } from '@mantine/core';

function PhoneIcon() {
  return (
    <Center>
      <Box
        style={{
          width: 72,
          height: 72,
          borderRadius: '50%',
          background: 'linear-gradient(135deg, rgba(10, 132, 255, 0.25) 0%, rgba(10, 132, 255, 0.15) 100%)',
          border: '2px solid rgba(10, 132, 255, 0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon icon="fluent-emoji-high-contrast:banana" width={36} height={36} color="#0a84ff" />
      </Box>
    </Center>
  );
}

export default PhoneIcon;
