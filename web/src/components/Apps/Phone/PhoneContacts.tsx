import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Avatar,
  Button,
  Divider,
  Flex,
  Group,
  Paper,
  ScrollArea,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';

function PhoneContacts() {
  const { openDrawer, closeDrawer } = usePhoneDrawer();

  const openContactDrawer = () => {
    openDrawer({
      title: 'Contact Actions',
      height: '58%',
      children: (
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            This drawer is rendered by phone layout and can be opened from any app.
          </Text>
          <Button fullWidth variant="light" leftSection={<Icon icon="solar:phone-rounded-bold" />}>
            Call Contact
          </Button>
          <Button
            fullWidth
            variant="light"
            leftSection={<Icon icon="solar:chat-round-call-bold" />}
          >
            Send Message
          </Button>
          <Button fullWidth variant="default" onClick={closeDrawer}>
            Close
          </Button>
        </Stack>
      ),
    });
  };

  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text fw={600}>Contacts</Text>
        <Button size="compact-xs" variant="light" onClick={openContactDrawer}>
          Open Drawer
        </Button>
      </Group>

      <TextInput
        size="xs"
        placeholder="Search"
        leftSection={<Icon icon="heroicons:magnifying-glass-16-solid" width="16" height="16" />}
      />
      <ScrollArea h={450}>
        {/* My Contact */}
        <Paper mt={5} p={'sm'} withBorder shadow="sm">
          <Group>
            <Avatar size={'lg'} />
            <Flex direction="column">
              <Text>Gautham Vijay</Text>
              <Text size="xs" c={'dimmed'}>
                58525658
              </Text>
            </Flex>
          </Group>
        </Paper>
        {/* Contacts */}

        <Group mt={5} justify="space-between">
          <Group>
            <Avatar size={'lg'} />
            <Flex direction="column">
              <Text w={110} truncate>
                Gautham Vijay skhjjavs
              </Text>
              <Text size="xs" c={'dimmed'}>
                58525658
              </Text>
            </Flex>
          </Group>
          <Group gap={5}>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:phone-rounded-bold" />
            </ActionIcon>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:chat-round-call-bold" />
            </ActionIcon>
          </Group>
        </Group>
        <Divider ml={60}></Divider>
        <Group justify="space-between">
          <Group>
            <Avatar size={'lg'} />
            <Flex direction="column">
              <Text w={110} truncate>
                Gautham Vijay skhjjavs
              </Text>
              <Text size="xs" c={'dimmed'}>
                58525658
              </Text>
            </Flex>
          </Group>
          <Group gap={5}>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:phone-rounded-bold" />
            </ActionIcon>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:chat-round-call-bold" />
            </ActionIcon>
          </Group>
        </Group>
        <Divider ml={60}></Divider>
        <Group justify="space-between">
          <Group>
            <Avatar size={'lg'} />
            <Flex direction="column">
              <Text w={110} truncate>
                Gautham Vijay skhjjavs
              </Text>
              <Text size="xs" c={'dimmed'}>
                58525658
              </Text>
            </Flex>
          </Group>
          <Group gap={5}>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:phone-rounded-bold" />
            </ActionIcon>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:chat-round-call-bold" />
            </ActionIcon>
          </Group>
        </Group>
        <Divider ml={60}></Divider>
        <Group justify="space-between">
          <Group>
            <Avatar size={'lg'} />
            <Flex direction="column">
              <Text w={110} truncate>
                Gautham Vijay skhjjavs
              </Text>
              <Text size="xs" c={'dimmed'}>
                58525658
              </Text>
            </Flex>
          </Group>
          <Group gap={5}>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:phone-rounded-bold" />
            </ActionIcon>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:chat-round-call-bold" />
            </ActionIcon>
          </Group>
        </Group>
        <Divider ml={60}></Divider>
        <Group justify="space-between">
          <Group>
            <Avatar size={'lg'} />
            <Flex direction="column">
              <Text w={110} truncate>
                Gautham Vijay skhjjavs
              </Text>
              <Text size="xs" c={'dimmed'}>
                58525658
              </Text>
            </Flex>
          </Group>
          <Group gap={5}>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:phone-rounded-bold" />
            </ActionIcon>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:chat-round-call-bold" />
            </ActionIcon>
          </Group>
        </Group>
        <Divider ml={60}></Divider>
        <Group justify="space-between">
          <Group>
            <Avatar size={'lg'} />
            <Flex direction="column">
              <Text w={110} truncate>
                Gautham Vijay skhjjavs
              </Text>
              <Text size="xs" c={'dimmed'}>
                58525658
              </Text>
            </Flex>
          </Group>
          <Group gap={5}>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:phone-rounded-bold" />
            </ActionIcon>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:chat-round-call-bold" />
            </ActionIcon>
          </Group>
        </Group>
        <Divider ml={60}></Divider>
        <Group justify="space-between">
          <Group>
            <Avatar size={'lg'} />
            <Flex direction="column">
              <Text w={110} truncate>
                Gautham Vijay skhjjavs
              </Text>
              <Text size="xs" c={'dimmed'}>
                58525658
              </Text>
            </Flex>
          </Group>
          <Group gap={5}>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:phone-rounded-bold" />
            </ActionIcon>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:chat-round-call-bold" />
            </ActionIcon>
          </Group>
        </Group>
        <Divider ml={60}></Divider>
        <Group justify="space-between">
          <Group>
            <Avatar size={'lg'} />
            <Flex direction="column">
              <Text w={110} truncate>
                Gautham Vijay skhjjavs
              </Text>
              <Text size="xs" c={'dimmed'}>
                58525658
              </Text>
            </Flex>
          </Group>
          <Group gap={5}>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:phone-rounded-bold" />
            </ActionIcon>
            <ActionIcon size={'lg'}>
              <Icon icon="solar:chat-round-call-bold" />
            </ActionIcon>
          </Group>
        </Group>
      </ScrollArea>
    </Stack>
  );
}

export default PhoneContacts;
