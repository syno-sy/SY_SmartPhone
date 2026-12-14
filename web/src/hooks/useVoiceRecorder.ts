import { useEffect, useRef, useState } from 'react';
import { micAudio } from '../utils/microphone';

function pickAudioType() {
  const types = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm'];
  return types.find(
    (type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)
  );
}

type Options = {
  /** How many level bars to keep (newest last). */
  bars: number;
  /** Lowest bar height, 0–1. */
  floor?: number;
  /** Stops by itself after this many seconds. */
  maxSeconds?: number;
  bitsPerSecond?: number;
};

/**
 * Records from the microphone picked in Settings as soon as it mounts (Messages voice notes,
 * Voice Memos). Gives the time recorded (pauses excluded) and a live level per bar. `stop`
 * resolves the recording; unmounting throws it away.
 */
export function useVoiceRecorder({ bars, floor = 0.08, maxSeconds, bitsPerSecond }: Options) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(bars).fill(floor));
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finishRef = useRef<((blob: Blob | null) => void) | null>(null);
  // Time recorded before the current run, and when the current run started (0 while paused).
  const doneRef = useRef(0);
  const runRef = useRef(0);
  const seconds = () =>
    (doneRef.current + (runRef.current ? performance.now() - runRef.current : 0)) / 1000;

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let frame = 0;
    let timer = 0;

    const start = async () => {
      const mimeType = pickAudioType();
      if (!navigator.mediaDevices?.getUserMedia || !mimeType) return setFailed(true);
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: micAudio() });
      } catch {
        if (!cancelled) setFailed(true);
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: bitsPerSecond,
      });
      chunksRef.current = [];
      recorder.ondataavailable = (event) =>
        event.data.size > 0 && chunksRef.current.push(event.data);
      recorder.onstop = () => {
        const blob =
          chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: mimeType }) : null;
        finishRef.current?.(blob);
        finishRef.current = null;
      };
      recorder.start(250);
      recorderRef.current = recorder;
      runRef.current = performance.now();
      setReady(true);

      // Live level meter.
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let last = 0;
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        if (now - last < 90 || recorder.state !== 'recording') return;
        last = now;
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const value of data) peak = Math.max(peak, Math.abs(value - 128) / 128);
        setLevels((current) => [...current.slice(1), Math.max(floor, Math.min(1, peak * 2.4))]);
      };
      frame = requestAnimationFrame(tick);

      timer = window.setInterval(() => {
        const now = seconds();
        setElapsed(now);
        if (maxSeconds && now >= maxSeconds && recorder.state === 'recording') {
          doneRef.current = maxSeconds * 1000;
          runRef.current = 0;
          recorder.stop();
        }
      }, 100);
    };

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        finishRef.current = null;
        recorder.stop();
      }
      stream?.getTracks().forEach((track) => track.stop());
      void context?.close().catch(() => {});
    };
    // Starts once; options are read on mount.
  }, []);

  function pause() {
    const recorder = recorderRef.current;
    if (recorder?.state !== 'recording') return;
    recorder.pause();
    doneRef.current += performance.now() - runRef.current;
    runRef.current = 0;
    setPaused(true);
  }

  function resume() {
    const recorder = recorderRef.current;
    if (recorder?.state !== 'paused') return;
    recorder.resume();
    runRef.current = performance.now();
    setPaused(false);
  }

  /** Ends the recording: the audio and its length in seconds (null when nothing was taken). */
  function stop() {
    const duration = seconds();
    if (runRef.current) doneRef.current += performance.now() - runRef.current;
    runRef.current = 0;
    return new Promise<{ blob: Blob; duration: number } | null>((resolve) => {
      const done = (blob: Blob | null) => resolve(blob ? { blob, duration } : null);
      const recorder = recorderRef.current;
      if (!recorder) return resolve(null);
      if (recorder.state === 'inactive') {
        const chunks = chunksRef.current;
        return done(chunks.length > 0 ? new Blob(chunks, { type: recorder.mimeType }) : null);
      }
      finishRef.current = done;
      recorder.stop();
    });
  }

  return { ready, failed, paused, elapsed, levels, pause, resume, stop };
}
