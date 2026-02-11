import { useEffect } from 'react';
import { Icon } from '@iconify/react';
import {
  Badge,
  Box,
  Center,
  Image,
  Paper,
  ScrollArea,
  SimpleGrid,
  Stack,
  Text,
  UnstyledButton,
  useMantineColorScheme,
} from '@mantine/core';
import { setStatusBarOverride } from '../../../../../stores/statusBar';
import { useWallpaperStore } from '../../../../../stores/wallpaper';
import SettingsModuleHeader from '../../SettingsModuleHeader';
import { WallpaperData } from './WallpaperData';

type WallpaperProps = {
  onBack: () => void;
};

function Wallpaper({ onBack }: WallpaperProps) {
  const { colorScheme } = useMantineColorScheme();
  const { wallpaperSrc, setWallpaper } = useWallpaperStore();

  const selectedId = WallpaperData.find((x) => x.src === wallpaperSrc)?.id ?? 1;

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);

  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      <SettingsModuleHeader title="Wallpaper" onBack={onBack} />

      <Paper p="sm" shadow="lg" withBorder>
        <ScrollArea h={500}>
          <SimpleGrid cols={2} spacing="sm">
            {WallpaperData.map((w) => (
              <WallpaperTile
                key={w.id}
                item={w}
                selected={w.id === selectedId}
                onSelect={() => setWallpaper(w.src)}
              />
            ))}
          </SimpleGrid>
        </ScrollArea>
      </Paper>

      <Stack mt="sm" gap={4}>
        <Text size="sm" c={colorScheme === 'dark' ? 'dimmed' : 'gray'}>
          Selected: {WallpaperData.find((x) => x.id === selectedId)?.alt}
        </Text>
      </Stack>
    </Box>
  );
}

export default Wallpaper;

type WallpaperItem = {
  id: number;
  alt: string;
  src: string;
};

function WallpaperTile({
  item,
  selected,
  onSelect,
}: {
  item: WallpaperItem;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <UnstyledButton onClick={onSelect} style={{ width: '100%' }}>
      <Paper
        withBorder
        radius="lg"
        p={1}
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderWidth: selected ? 2 : 1,
          transform: selected ? 'scale(1.01)' : 'scale(1)',
          transition: 'transform 120ms ease, border-color 120ms ease',
        }}
      >
        <Image src={item.src} alt={item.alt} height={170} radius="lg" fit="cover" />

        {selected && (
          <Box style={{ position: 'absolute', top: 10, right: 10 }}>
            <Badge
              leftSection={
                <Center>{<Icon icon="solar:check-circle-bold" width="12" height="12" />}</Center>
              }
              variant="filled"
              radius="xl"
            >
              Selected
            </Badge>
          </Box>
        )}
      </Paper>
    </UnstyledButton>
  );
}
