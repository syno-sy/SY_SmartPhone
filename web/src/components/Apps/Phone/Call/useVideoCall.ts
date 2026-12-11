import { useCallback, useEffect, useRef, useState } from 'react';
import { useCameraFeed } from '../../../../hooks/useCameraFeed';
import { useNuiEvent } from '../../../../hooks/useNuiEvent';
import { fetchNui } from '../../../../utils/fetchNui';

type VideoConfig = { iceServers: RTCIceServer[]; relayOnly: boolean };
/** 'o': from the side sending its camera (offerer), 'a': from the side watching (answerer). */
type Role = 'o' | 'a';
type Signal = { kind: 'offer' | 'answer' | 'ice' | 'stop'; role: Role; data?: string };

const signal = (kind: Signal['kind'], role: Role, data?: unknown) =>
  void fetchNui(
    'video:signal',
    { kind, role, data: data === undefined ? undefined : JSON.stringify(data) },
    {}
  );

async function loadConfig(): Promise<VideoConfig | null> {
  const reply = await fetchNui<{
    enabled?: boolean;
    iceServers?: RTCIceServer[];
    relayOnly?: boolean;
  }>('video:config', {}, { enabled: true, iceServers: [], relayOnly: false }).catch(() => null);
  if (!reply?.enabled || !Array.isArray(reply.iceServers)) return null;
  return { iceServers: reply.iceServers, relayOnly: reply.relayOnly === true };
}

/**
 * Video for a live 1:1 call. Each direction is its own one-way WebRTC connection: turning your
 * camera on offers your selfie camera (client/apps/camera.lua) to the other caller. The server
 * only relays the handshake and gives the ICE servers (ServerConfig.VideoCall).
 */
export function useVideoCall(available: boolean) {
  const [config, setConfig] = useState<VideoConfig | null>(null);
  const [sending, setSending] = useState(false);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const selfRef = useRef<HTMLCanvasElement>(null);
  const configRef = useRef<VideoConfig | null>(null);
  const sendPc = useRef<RTCPeerConnection | null>(null);
  const recvPc = useRef<RTCPeerConnection | null>(null);
  // Signals are handled one at a time: ICE candidates must wait for their offer or answer.
  const queue = useRef(Promise.resolve());

  useCameraFeed(selfRef, { front: true, aspect: 9 / 16, active: sending });

  useEffect(() => {
    if (!available) {
      setConfig(null);
      setSending(false);
      setRemote(null);
      recvPc.current?.close();
      recvPc.current = null;
      return;
    }
    let cancelled = false;
    void loadConfig().then((loaded) => {
      if (!cancelled) setConfig((configRef.current = loaded));
    });
    return () => {
      cancelled = true;
    };
  }, [available]);

  const newConnection = (cfg: VideoConfig, role: Role) => {
    const pc = new RTCPeerConnection({
      iceServers: cfg.iceServers,
      iceTransportPolicy: cfg.relayOnly ? 'relay' : 'all',
    });
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) signal('ice', role, candidate.toJSON());
    };
    return pc;
  };

  // Sending: offer the selfie camera while it is on.
  useEffect(() => {
    const canvas = selfRef.current;
    if (!sending || !config || !canvas) return;
    const stream = canvas.captureStream(24);
    const pc = newConnection(config, 'o');
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    sendPc.current = pc;
    void pc
      .createOffer()
      .then((offer) => pc.setLocalDescription(offer))
      .then(() => signal('offer', 'o', pc.localDescription))
      .catch(() => setSending(false));

    return () => {
      signal('stop', 'o');
      stream.getTracks().forEach((track) => track.stop());
      pc.close();
      if (sendPc.current === pc) sendPc.current = null;
    };
  }, [sending, config]);

  const handle = useCallback(async (message: Signal) => {
    const data = message.data ? JSON.parse(message.data) : undefined;
    if (message.role === 'a') {
      // Their answer and candidates, for the camera we send.
      const pc = sendPc.current;
      if (!pc) return;
      if (message.kind === 'answer') await pc.setRemoteDescription(data);
      else if (message.kind === 'ice') await pc.addIceCandidate(data);
      return;
    }

    if (message.kind === 'stop') {
      recvPc.current?.close();
      recvPc.current = null;
      setRemote(null);
    } else if (message.kind === 'offer') {
      const cfg = configRef.current ?? (configRef.current = await loadConfig());
      if (!cfg) return;
      recvPc.current?.close();
      const pc = newConnection(cfg, 'a');
      recvPc.current = pc;
      pc.ontrack = ({ streams, track }) => setRemote(streams[0] ?? new MediaStream([track]));
      await pc.setRemoteDescription(data);
      await pc.setLocalDescription(await pc.createAnswer());
      signal('answer', 'a', pc.localDescription);
    } else if (message.kind === 'ice') {
      await recvPc.current?.addIceCandidate(data);
    }
  }, []);

  useNuiEvent<Signal>('video:signal', (message) => {
    if (!message || typeof message !== 'object') return;
    queue.current = queue.current.then(() => handle(message)).catch(() => {});
  });

  // The game camera closed (phone put away): stop sending.
  useNuiEvent('camera:closed', () => setSending(false));

  useEffect(
    () => () => {
      recvPc.current?.close();
      recvPc.current = null;
    },
    []
  );

  return {
    /** Video calls are on for this server and this call. */
    enabled: config !== null,
    sending,
    toggle: () => setSending((value) => !value),
    selfRef,
    remote,
  };
}
