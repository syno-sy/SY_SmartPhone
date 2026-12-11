import { Center, Paper, Text } from '@mantine/core';

interface SettingsPaperProps {
  title: string;
  children?: React.ReactNode;
}

function SettingsModulePaper({ title, children }: SettingsPaperProps) {
  return (
    <>
      <Text size="sm" fw={400} my={'sm'} c={'dimmed'}>
        {title}
      </Text>

      <Paper withBorder p="sm" shadow="lg" radius="card">
        <Center>{children}</Center>
      </Paper>
    </>
  );
}

export default SettingsModulePaper;
