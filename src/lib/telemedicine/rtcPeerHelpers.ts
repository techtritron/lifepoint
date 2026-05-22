import type { Dispatch, SetStateAction } from 'react';
import { toIceCandidateInit, toSessionDescriptionInit } from '@/lib/telemedicine/rtcSignaling';

const DEFAULT_STUN: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

/** Public TURN relays — required when patient and clinician are on different networks. */
const DEFAULT_TURN: RTCIceServer[] = [
  {
    urls: [
      'turn:openrelay.metered.ca:80',
      'turn:openrelay.metered.ca:443',
      'turn:openrelay.metered.ca:443?transport=tcp',
    ],
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:turn.anyfirewall.com:443?transport=tcp',
    username: 'webrtc',
    credential: 'webrtc',
  },
];

export function telemedRtcConfiguration(): RTCConfiguration {
  let extra: RTCIceServer[] = [];
  try {
    const raw = process.env.NEXT_PUBLIC_WEBRTC_ICE_SERVERS;
    if (raw) {
      const parsed = JSON.parse(raw) as RTCIceServer[];
      if (Array.isArray(parsed) && parsed.length > 0) extra = parsed;
    }
  } catch {
    /* ignore */
  }
  return { iceServers: [...DEFAULT_STUN, ...DEFAULT_TURN, ...extra], iceCandidatePoolSize: 10 };
}

export function telemedMediaConstraints(video: boolean): MediaStreamConstraints {
  return {
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: video ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : false,
  };
}

/** Buffer trickle ICE until remote SDP is applied, then flush. */
export class IceCandidateBuffer {
  private queue: RTCIceCandidateInit[] = [];

  clear() {
    this.queue = [];
  }

  async push(pc: RTCPeerConnection, raw: unknown) {
    const init = toIceCandidateInit(raw);
    if (!init?.candidate) return;
    if (!pc.remoteDescription) {
      this.queue.push(init);
      return;
    }
    try {
      await pc.addIceCandidate(init);
    } catch {
      /* ignore duplicate / late */
    }
  }

  async flush(pc: RTCPeerConnection) {
    if (!pc.remoteDescription) return;
    const pending = [...this.queue];
    this.queue = [];
    for (const init of pending) {
      try {
        await pc.addIceCandidate(init);
      } catch {
        /* ignore */
      }
    }
  }

  async applyAll(pc: RTCPeerConnection, candidates: unknown[], fromIndex: number): Promise<number> {
    for (let i = fromIndex; i < candidates.length; i++) {
      await this.push(pc, candidates[i]);
    }
    return candidates.length;
  }
}

export async function waitForIceGathering(pc: RTCPeerConnection, maxMs = 5000): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise<void>((resolve) => {
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', onChange);
      clearTimeout(timer);
      resolve();
    };
    const onChange = () => {
      if (pc.iceGatheringState === 'complete') done();
    };
    pc.addEventListener('icegatheringstatechange', onChange);
    const timer = setTimeout(done, maxMs);
  });
}

export function wirePeerConnection(opts: {
  pc: RTCPeerConnection;
  localStream: MediaStream;
  setRemoteStream: Dispatch<SetStateAction<MediaStream | null>>;
  onLive: () => void;
  onIceCandidate: (candidate: RTCIceCandidate) => void;
}) {
  const { pc, localStream, setRemoteStream, onLive, onIceCandidate } = opts;

  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

  pc.ontrack = (ev) => {
    const incoming = ev.streams[0];
    if (incoming?.getTracks().length) {
      setRemoteStream(incoming);
      onLive();
      return;
    }
    if (ev.track) {
      setRemoteStream((prev) => {
        if (!prev) return new MediaStream([ev.track]);
        if (!prev.getTracks().some((t) => t.id === ev.track.id)) {
          try {
            prev.addTrack(ev.track);
          } catch {
            /* ignore */
          }
        }
        return prev;
      });
      onLive();
    }
  };

  pc.onicecandidate = (ev) => {
    if (ev.candidate) onIceCandidate(ev.candidate);
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') onLive();
    if (pc.connectionState === 'failed') {
      try {
        pc.restartIce();
      } catch {
        /* ignore */
      }
    }
  };

  pc.oniceconnectionstatechange = () => {
    const s = pc.iceConnectionState;
    if (s === 'connected' || s === 'completed') onLive();
    if (s === 'failed') {
      try {
        pc.restartIce();
      } catch {
        /* ignore */
      }
    }
  };
}

export async function applyRemoteDescription(
  pc: RTCPeerConnection,
  payload: { type: string; sdp: string },
  iceBuffer: IceCandidateBuffer
): Promise<boolean> {
  const desc = toSessionDescriptionInit(payload);
  if (!desc) return false;
  await pc.setRemoteDescription(desc);
  await iceBuffer.flush(pc);
  return true;
}

export async function readJsonError(res: Response): Promise<string> {
  const text = await res.text();
  try {
    const j = JSON.parse(text) as { error?: string };
    if (j?.error) return j.error;
  } catch {
    /* ignore */
  }
  return text || `HTTP ${res.status}`;
}
