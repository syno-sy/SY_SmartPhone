import { useCallback, useEffect, useRef, useState } from 'react';
import { Carousel } from '@mantine/carousel';
import { Box, Center, Flex, Image, Loader, Text, UnstyledButton } from '@mantine/core';
import { fetchPhotosLibrary } from '../../../stores/photosStore';
import { setStatusBarOverride } from '../../../stores/statusBar';
import { ensureSecureUrl } from '../../../utils/cdn';
import { fetchNui } from '../../../utils/fetchNui';
import classes from './Camera.module.css';

type TakePhotoResult = { url?: string | null };

const FILTERS = ['Normal', 'Vivid', 'Dramatic', 'Mono', 'Silvertone', 'Noir', 'Fade', 'Chrome'];

// Stable — no component scope captured, no hook needed
const FILTER_SLIDES = FILTERS.map((label) => (
  <Carousel.Slide key={label}>
    <Text ta="center" size="xs" c="gray.4">
      {label}
    </Text>
  </Carousel.Slide>
));

function openPhotosApp() {
  window.dispatchEvent(new CustomEvent('syphone:open-app', { detail: { appId: 'photos' } }));
}

export default function Camera() {
  const [lastPhotoUrl, setLastPhotoUrl] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const isCapturingRef = useRef(false);
  const flashRef = useRef<HTMLDivElement>(null);
  const flashTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Merged mount/unmount effect
  useEffect(() => {
    setStatusBarOverride('light');
    return () => {
      setStatusBarOverride(null);
      if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
    };
  }, []);

  const handleCapture = useCallback(async () => {
    if (isCapturingRef.current) return;
    isCapturingRef.current = true;
    setIsCapturing(true);
    try {
      const result = await fetchNui<TakePhotoResult>('takePhoto', {}, {
        url: null,
      } as TakePhotoResult);
      if (result?.url) {
        setLastPhotoUrl(ensureSecureUrl(result.url));

        // Flash immediately — don't wait on the library fetch
        flashRef.current?.classList.add(classes.flashActive);
        if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
        flashTimeoutRef.current = setTimeout(() => {
          flashRef.current?.classList.remove(classes.flashActive);
          flashTimeoutRef.current = null;
        }, 200);

        // Fire-and-forget — UI doesn't need to block on this
        fetchPhotosLibrary();
      }
    } finally {
      isCapturingRef.current = false;
      setIsCapturing(false);
    }
  }, []); // stable — never recreated

  return (
    <Box p="sm" h="100%" w="100%" bg="black" pt="xl">
      {/* Filter carousel */}
      <Carousel mt={12} slideGap="xs" controlSize={14}>
        {FILTER_SLIDES}
      </Carousel>

      {/* Viewfinder */}
      <Box
        mt={8}
        h={'78%'}
        style={{
          border: '1px solid var(--mantine-color-default-border)',
          borderRadius: '25px',
          overflow: 'hidden',
        }}
      >
        <Center h="100%" w="100%">
          {isCapturing && <Loader size="sm" c="dimmed" />}
          <Text size="sm" c="dimmed" className={classes.placeholder}>
            Tap the button below to take a photo
          </Text>
        </Center>

        {/* Always rendered — toggled via flashActive class to avoid state re-renders */}
        <div ref={flashRef} className={classes.flashOverlay} aria-hidden />
      </Box>

      {/* Bottom bar - capture button */}
      <Flex className={classes.bottomBar} align="center" justify="center">
        <UnstyledButton
          className={classes.captureButton}
          onClick={handleCapture}
          disabled={isCapturing}
          aria-label="Take photo"
        >
          <span className={classes.captureInner} />
        </UnstyledButton>
      </Flex>

      {/* Recent photo thumbnail - opens Photos app */}
      {lastPhotoUrl && (
        <UnstyledButton
          className={classes.recentThumb}
          onClick={openPhotosApp}
          aria-label="Open Photos"
        >
          <Image
            src={lastPhotoUrl}
            alt=""
            w="100%"
            h="100%"
            fit="cover"
            radius="sm"
          />
        </UnstyledButton>
      )}
    </Box>
  );
}
