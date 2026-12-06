'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { MeetChatMessage, MeetReactionBurst } from '@/lib/telemedicine/meetTypes';
import {
  sortTelemedSignalsForProcessing,
  toIceCandidateInit,
  toSessionDescriptionInit,
  type TelemedSig,
} from '@/lib/telemedicine/rtcSignaling';

export type TelemedCallMedia = 'audio' | 'video';

const DEFAULT_STUN: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/** Public TURN relay — helps when STUN-only fails (common on mobile / strict NAT). */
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
];

function iceServersFromEnv(): RTCIceServer[] {
  try {
    const raw = process.env.NEXT_PUBLIC_WEBRTC_ICE_SERVERS;
    if (raw) {
      const parsed = JSON.parse(raw) as RTCIceServer[];
      if (Array.isArray(parsed) && parsed.length > 0) return [...DEFAULT_STUN, ...DEFAULT_TURN, ...parsed];
    }
  } catch {
    /* ignore */
  }
  return [...DEFAULT_STUN, ...DEFAULT_TURN];
}

type TelemedPcHandlerCtx = {
  pcRef: { current: RTCPeerConnection | null };
  everLiveRef: { current: boolean };
  iceRestartRef: { current: number };
  failGraceRef: { current: ReturnType<typeof setTimeout> | null };
  disconnectTimerRef: { current: ReturnType<typeof setTimeout> | null };
  setRemoteStream: Dispatch<SetStateAction<MediaStream | null>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setCallPhase: Dispatch<SetStateAction<'idle' | 'connecting' | 'live' | 'error'>>;
  endCall: (notifyPeer: boolean) => Promise<void>;
  clearDisconnectTimer: () => void;
  postSig: (type: string, payload?: unknown) => Promise<void>;
  waitingForPeerMessage: string;
  onPeerConnected?: () => void;
};

function clearFailGraceTimer(ctx: TelemedPcHandlerCtx) {
  if (ctx.failGraceRef.current) {
    clearTimeout(ctx.failGraceRef.current);
    ctx.failGraceRef.current = null;
  }
}

function handlePeerConnected(ctx: TelemedPcHandlerCtx) {
  clearFailGraceTimer(ctx);
  ctx.iceRestartRef.current = 0;
  ctx.everLiveRef.current = true;
  ctx.setCallPhase('live');
  ctx.setError(null);
  ctx.onPeerConnected?.();
}

function scheduleConnectionFailure(ctx: TelemedPcHandlerCtx, pc: RTCPeerConnection, bound: RTCPeerConnection) {
  if (ctx.failGraceRef.current || ctx.everLiveRef.current) return;
  ctx.failGraceRef.current = setTimeout(() => {
    ctx.failGraceRef.current = null;
    if (bound !== ctx.pcRef.current) return;
    const ok =
      pc.connectionState === 'connected' ||
      pc.iceConnectionState === 'connected' ||
      pc.iceConnectionState === 'completed';
    if (ok || ctx.everLiveRef.current) return;
    ctx.setError(ctx.waitingForPeerMessage);
    ctx.setCallPhase('error');
    void ctx.endCall(true);
  }, 22000);
}

/** True while SDP from the other peer has not been applied yet (normal to see ICE/PC "failed" here). */
function isWaitingForRemoteSdp(pc: RTCPeerConnection): boolean {
  return !pc.remoteDescription;
}

function tryRecoverIce(ctx: TelemedPcHandlerCtx, pc: RTCPeerConnection, bound: RTCPeerConnection) {
  if (bound !== ctx.pcRef.current) return false;
  if (ctx.iceRestartRef.current < 2) {
    ctx.iceRestartRef.current += 1;
    try {
      void pc.restartIce();
    } catch {
      /* ignore */
    }
    scheduleConnectionFailure(ctx, pc, bound);
    return true;
  }
  return false;
}

function attachTelemedPcHandlers(pc: RTCPeerConnection, ctx: TelemedPcHandlerCtx) {
  const bound = pc;
  pc.ontrack = (ev) => {
    if (bound !== ctx.pcRef.current) return;
    const incoming = ev.streams[0];
    const track = ev.track;
    ctx.setRemoteStream((prev) => {
      if (incoming?.getTracks().length) {
        if (!prev || prev.id === incoming.id) return incoming;
        incoming.getTracks().forEach((t) => {
          if (!prev.getTracks().some((p) => p.id === t.id)) {
            try {
              prev.addTrack(t);
            } catch {
              /* ignore */
            }
          }
        });
        return prev;
      }
      if (track) {
        if (!prev) return new MediaStream([track]);
        if (!prev.getTracks().some((p) => p.id === track.id)) {
          try {
            prev.addTrack(track);
          } catch {
            /* ignore */
          }
        }
        return prev;
      }
      return prev;
    });
  };
  pc.oniceconnectionstatechange = () => {
    if (bound !== ctx.pcRef.current) return;
    if (pc.iceConnectionState === 'failed') {
      if (isWaitingForRemoteSdp(pc)) return;
      if (!tryRecoverIce(ctx, pc, bound)) {
        ctx.setError('Media connection failed. Both sides should join the room; try again.');
        ctx.setCallPhase('error');
        void ctx.endCall(true);
      }
      return;
    }
    if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
      ctx.clearDisconnectTimer();
      handlePeerConnected(ctx);
    }
  };
  pc.onicecandidate = (ev) => {
    if (bound !== ctx.pcRef.current) return;
    if (ev.candidate) void ctx.postSig('candidate', ev.candidate.toJSON()).catch(() => {});
  };
  pc.onconnectionstatechange = () => {
    if (bound !== ctx.pcRef.current) return;
    if (pc.connectionState === 'failed') {
      if (isWaitingForRemoteSdp(pc)) return;
      if (!ctx.everLiveRef.current && tryRecoverIce(ctx, pc, bound)) return;
      if (!ctx.everLiveRef.current) {
        scheduleConnectionFailure(ctx, pc, bound);
        return;
      }
      ctx.setError('Connection lost.');
      ctx.setCallPhase('error');
      void ctx.endCall(true);
      return;
    }
    if (pc.connectionState === 'connecting') ctx.clearDisconnectTimer();
    if (pc.connectionState === 'connected') {
      ctx.clearDisconnectTimer();
      handlePeerConnected(ctx);
    }
    if (pc.connectionState === 'disconnected') {
      if (isWaitingForRemoteSdp(pc)) return;
      ctx.clearDisconnectTimer();
      ctx.disconnectTimerRef.current = setTimeout(() => {
        if (bound === ctx.pcRef.current && bound.connectionState === 'disconnected') void ctx.endCall(true);
      }, 12000);
    }
  };
}

function rtcPeerConnectionConfig(): RTCConfiguration {
  return {
    iceServers: iceServersFromEnv(),
    iceTransportPolicy: 'all',
    iceCandidatePoolSize: 10,
    bundlePolicy: 'max-bundle',
    rtcpMuxPolicy: 'require',
  };
}

function buildMediaConstraints(media: TelemedCallMedia): MediaStreamConstraints {
  return {
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video:
      media === 'video'
        ? {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30, max: 30 },
          }
        : false,
  };
}

type Sig = TelemedSig;

async function readTelemedSigError(res: Response): Promise<string> {
  const text = await res.text();
  try {
    const j = JSON.parse(text) as { error?: string };
    if (j?.error && typeof j.error === 'string') return j.error;
  } catch {
    /* ignore */
  }
  return text.trim() || `HTTP ${res.status}`;
}

function closeAndClearPc(pcRef: { current: RTCPeerConnection | null }) {
  try {
    pcRef.current?.close();
  } catch {
    /* ignore */
  }
  pcRef.current = null;
}

function applyMeetSignal(
  sig: Sig,
  fromStaff: boolean,
  setChatMessages: Dispatch<SetStateAction<MeetChatMessage[]>>,
  setReactionBurst: Dispatch<SetStateAction<MeetReactionBurst | null>>
) {
  if (sig.type === 'chat' && sig.payload && typeof sig.payload === 'object') {
    const p = sig.payload as Record<string, unknown>;
    const text = String(p.text || '').trim();
    if (!text) return;
    setChatMessages((prev) =>
      [
        ...prev,
        {
          id: sig.id,
          text,
          senderName: String(p.senderName || 'Guest'),
          fromStaff,
          at: Number(p.at) || Date.now(),
        },
      ].slice(-80)
    );
    return;
  }
  if (sig.type === 'reaction' && sig.payload && typeof sig.payload === 'object') {
    const p = sig.payload as Record<string, unknown>;
    const emoji = String(p.emoji || '').trim();
    if (!emoji) return;
    setReactionBurst({
      id: sig.id,
      emoji,
      senderName: String(p.senderName || 'Guest'),
      fromStaff,
      at: Number(p.at) || Date.now(),
    });
  }
}

export function useTelemedicinePatientRtc(joinToken: string | undefined) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callPhase, setCallPhase] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [callMedia, setCallMedia] = useState<TelemedCallMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [chatMessages, setChatMessages] = useState<MeetChatMessage[]>([]);
  const [reactionBurst, setReactionBurst] = useState<MeetReactionBurst | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const afterSignalIdRef = useRef<string | null>(null);
  const processedIds = useRef<Set<string>>(new Set());
  const tokenRef = useRef<string | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failGraceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iceRestartRef = useRef(0);
  const attendancePostedRef = useRef(false);
  const everLiveRef = useRef(false);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const clearDisconnectTimer = useCallback(() => {
    if (disconnectTimerRef.current) {
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
  }, []);

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const batch = pendingIceRef.current;
    pendingIceRef.current = [];
    for (const init of batch) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(init));
      } catch {
        /* ignore */
      }
    }
  }, []);

  const postSig = useCallback(async (type: string, payload?: unknown, media?: TelemedCallMedia) => {
    const t = tokenRef.current;
    if (!t) throw new Error('No session token');
    const res = await fetch('/api/telemedicine/rtc/signals', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ joinToken: t, type, payload, media }),
    });
    if (!res.ok) throw new Error(await readTelemedSigError(res));
  }, []);

  const fetchSig = useCallback(async () => {
    const t = tokenRef.current;
    if (!t) return [] as Sig[];
    const q = new URLSearchParams({ joinToken: t });
    const res = await fetch(`/api/telemedicine/rtc/signals?${q}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(await readTelemedSigError(res));
    const data = await res.json();
    return (data.signals as Sig[]) || [];
  }, []);

  const endCall = useCallback(
    async (notifyPeer = true) => {
      const token = tokenRef.current;
      const shouldConclude = !!(everLiveRef.current && token);
      clearDisconnectTimer();
      clearFailGraceTimer({
        pcRef,
        everLiveRef,
        iceRestartRef,
        failGraceRef,
        disconnectTimerRef,
        setRemoteStream,
        setError,
        setCallPhase,
        endCall,
        clearDisconnectTimer,
        postSig,
        waitingForPeerMessage: '',
      });
      iceRestartRef.current = 0;
      stopPolling();
      if (notifyPeer && token) {
        try {
          await postSig('hangup', {});
        } catch {
          /* ignore */
        }
      }
      closeAndClearPc(pcRef);
      setLocalStream((prev) => {
        prev?.getTracks().forEach((tr) => tr.stop());
        return null;
      });
      setRemoteStream((prev) => {
        prev?.getTracks().forEach((tr) => tr.stop());
        return null;
      });
      afterSignalIdRef.current = null;
      processedIds.current.clear();
      tokenRef.current = null;
      pendingIceRef.current = [];
      setCallPhase('idle');
      setError(null);
      setCallMedia(null);
      setIsAudioMuted(false);
      setIsVideoMuted(false);
      setChatMessages([]);
      setReactionBurst(null);
      attendancePostedRef.current = false;
      everLiveRef.current = false;
      if (shouldConclude && token) {
        void fetch(`/api/telemedicine/join/${encodeURIComponent(token)}/conclude-visit`, { method: 'POST' }).catch(
          () => {}
        );
      }
    },
    [clearDisconnectTimer, postSig, stopPolling]
  );

  const sendChat = useCallback(
    async (senderName: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !tokenRef.current) return;
      await postSig('chat', { text: trimmed, senderName, at: Date.now() });
    },
    [postSig]
  );

  const sendReaction = useCallback(
    async (senderName: string, emoji: string) => {
      if (!emoji.trim() || !tokenRef.current) return;
      await postSig('reaction', { emoji, senderName, at: Date.now() });
    },
    [postSig]
  );

  const attachPcHandlers = useCallback(
    (pc: RTCPeerConnection) => {
      attachTelemedPcHandlers(pc, {
        pcRef,
        everLiveRef,
        iceRestartRef,
        failGraceRef,
        disconnectTimerRef,
        setRemoteStream,
        setError,
        setCallPhase,
        endCall,
        clearDisconnectTimer,
        postSig,
        waitingForPeerMessage:
          'Still connecting… Ask your clinician to open this visit from Telemedicine Queue, then try again.',
        onPeerConnected: () => {
          const t = tokenRef.current;
          if (t && !attendancePostedRef.current) {
            attendancePostedRef.current = true;
            void fetch(`/api/telemedicine/join/${encodeURIComponent(t)}/mark-attended`, { method: 'POST' }).catch(
              () => {}
            );
          }
        },
      });
    },
    [clearDisconnectTimer, endCall, postSig]
  );

  const processInbound = useCallback(
    async (sig: Sig) => {
      if (sig.type === 'chat' || sig.type === 'reaction') {
        applyMeetSignal(sig, true, setChatMessages, setReactionBurst);
        return;
      }

      const pc = pcRef.current;
      if (!pc || pc.signalingState === 'closed') return;

      if (sig.type === 'hangup') {
        await endCall(false);
        return;
      }
      if (sig.type === 'ring') {
        clearFailGraceTimer({
          pcRef,
          everLiveRef,
          iceRestartRef,
          failGraceRef,
          disconnectTimerRef,
          setRemoteStream,
          setError,
          setCallPhase,
          endCall,
          clearDisconnectTimer,
          postSig,
          waitingForPeerMessage: '',
        });
        return;
      }

      if (sig.type === 'answer' && sig.payload) {
        try {
          if (pc.remoteDescription?.type === 'answer') return;
          const desc = toSessionDescriptionInit(sig.payload);
          if (!desc) return;
          const state = pc.signalingState;
          if (state !== 'have-local-offer' && state !== 'stable') return;
          await pc.setRemoteDescription(desc);
          await flushPendingIce(pc);
          clearFailGraceTimer({
            pcRef,
            everLiveRef,
            iceRestartRef,
            failGraceRef,
            disconnectTimerRef,
            setRemoteStream,
            setError,
            setCallPhase,
            endCall,
            clearDisconnectTimer,
            postSig,
            waitingForPeerMessage: '',
          });
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : 'Could not apply clinician answer';
          setError(msg);
          setCallPhase('error');
        }
        return;
      }

      if (sig.type === 'candidate' && sig.payload) {
        const init = toIceCandidateInit(sig.payload);
        if (!init) return;
        if (!pc.remoteDescription) {
          pendingIceRef.current.push(init);
          return;
        }
        try {
          await pc.addIceCandidate(init);
        } catch {
          pendingIceRef.current.push(init);
        }
      }
    },
    [endCall, flushPendingIce, postSig]
  );

  const runPollTick = useCallback(async () => {
    try {
      const signals = sortTelemedSignalsForProcessing(await fetchSig());
      for (const s of signals) {
        const isSdp = s.type === 'offer' || s.type === 'answer';
        if (!isSdp && processedIds.current.has(s.id)) continue;
        if (isSdp && processedIds.current.has(s.id)) {
          const pc = pcRef.current;
          if (pc?.remoteDescription) continue;
        }
        processedIds.current.add(s.id);
        await processInbound(s);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Signaling failed';
      if (/403|401|forbidden|unauthorized|invalid visit|not confirmed|inactive visit/i.test(msg)) {
        setError(msg);
        setCallPhase('error');
        await endCall(false);
      }
    }
  }, [endCall, fetchSig, processInbound]);

  const startPolling = useCallback(() => {
    stopPolling();
    void runPollTick();
    let connectedTickCount = 0;
    pollRef.current = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (pcRef.current?.connectionState === 'connected') {
        connectedTickCount += 1;
        if (connectedTickCount % 5 !== 0) return;
      } else {
        connectedTickCount = 0;
      }
      void runPollTick();
    }, 3000);
  }, [runPollTick, stopPolling]);

  const startVisit = useCallback(
    async (media: TelemedCallMedia = 'video') => {
      const tok = joinToken?.trim().toLowerCase();
      if (!tok) return;
      await endCall(false);
      setError(null);
      setCallPhase('connecting');
      setCallMedia(media);
      tokenRef.current = tok;
      afterSignalIdRef.current = null;
      processedIds.current.clear();
      pendingIceRef.current = [];
      iceRestartRef.current = 0;
      clearFailGraceTimer({
        pcRef,
        everLiveRef,
        iceRestartRef,
        failGraceRef,
        disconnectTimerRef,
        setRemoteStream,
        setError,
        setCallPhase,
        endCall,
        clearDisconnectTimer,
        postSig,
        waitingForPeerMessage: '',
      });

      try {
        const stream = await navigator.mediaDevices.getUserMedia(buildMediaConstraints(media));
        setLocalStream(stream);

        closeAndClearPc(pcRef);
        const pc = new RTCPeerConnection(rtcPeerConnectionConfig());
        attachPcHandlers(pc);
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        await postSig('ring', { media }, media);
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
        await pc.setLocalDescription(offer);
        const ld = pc.localDescription;
        if (!ld?.sdp) throw new Error('Could not create local offer (no SDP).');
        await postSig('offer', { type: ld.type, sdp: ld.sdp });
        startPolling();
        for (let i = 0; i < 20; i++) {
          await runPollTick();
          if (pcRef.current?.remoteDescription) break;
          await new Promise((r) => setTimeout(r, 300));
        }
        if (!pcRef.current?.remoteDescription) {
          setError('Clinician has not joined yet. Ask them to open the video room from Telemedicine Queue.');
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Could not start visit';
        setError(msg);
        setCallPhase('error');
        await endCall(false);
      }
    },
    [attachPcHandlers, endCall, joinToken, postSig, runPollTick, startPolling]
  );

  useEffect(() => {
    return () => {
      clearDisconnectTimer();
      stopPolling();
      closeAndClearPc(pcRef);
      setLocalStream((prev) => {
        prev?.getTracks().forEach((tr) => tr.stop());
        return null;
      });
      setRemoteStream((prev) => {
        prev?.getTracks().forEach((tr) => tr.stop());
        return null;
      });
    };
  }, [clearDisconnectTimer, stopPolling]);

  const toggleMuteAudio = useCallback(() => {
    setLocalStream((prev) => {
      if (!prev) return prev;
      prev.getAudioTracks().forEach((t) => {
        t.enabled = !t.enabled;
      });
      return prev;
    });
    setIsAudioMuted((m) => !m);
  }, []);

  const toggleMuteVideo = useCallback(() => {
    setLocalStream((prev) => {
      if (!prev) return prev;
      prev.getVideoTracks().forEach((t) => {
        t.enabled = !t.enabled;
      });
      return prev;
    });
    setIsVideoMuted((m) => !m);
  }, []);

  return {
    localStream,
    remoteStream,
    callPhase,
    callMedia,
    error,
    startVisit,
    endCall,
    toggleMuteAudio,
    toggleMuteVideo,
    isAudioMuted,
    isVideoMuted,
    chatMessages,
    reactionBurst,
    sendChat,
    sendReaction,
  };
}

export function useTelemedicineStaffRtc(bookingId: string | undefined) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callPhase, setCallPhase] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [callMedia, setCallMedia] = useState<TelemedCallMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [chatMessages, setChatMessages] = useState<MeetChatMessage[]>([]);
  const [reactionBurst, setReactionBurst] = useState<MeetReactionBurst | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const afterSignalIdRef = useRef<string | null>(null);
  const processedIds = useRef<Set<string>>(new Set());
  const bookingRef = useRef<string | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failGraceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iceRestartRef = useRef(0);
  const everLiveRef = useRef(false);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const clearDisconnectTimer = useCallback(() => {
    if (disconnectTimerRef.current) {
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
  }, []);

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const batch = pendingIceRef.current;
    pendingIceRef.current = [];
    for (const init of batch) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(init));
      } catch {
        /* ignore */
      }
    }
  }, []);

  const postSig = useCallback(async (type: string, payload?: unknown, media?: TelemedCallMedia) => {
    const id = bookingRef.current;
    if (!id) throw new Error('No booking');
    const res = await fetch('/api/telemedicine/rtc/signals/staff', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ bookingId: id, type, payload, media }),
    });
    if (!res.ok) throw new Error(await readTelemedSigError(res));
  }, []);

  const fetchSig = useCallback(async () => {
    const id = bookingRef.current;
    if (!id) return [] as Sig[];
    const q = new URLSearchParams({ bookingId: id });
    const res = await fetch(`/api/telemedicine/rtc/signals/staff?${q}`, {
      cache: 'no-store',
      credentials: 'include',
    });
    if (!res.ok) throw new Error(await readTelemedSigError(res));
    const data = await res.json();
    return (data.signals as Sig[]) || [];
  }, []);

  const endCall = useCallback(
    async (notifyPeer = true) => {
      const booking = bookingRef.current;
      const shouldConclude = !!(everLiveRef.current && booking);
      clearDisconnectTimer();
      if (failGraceRef.current) {
        clearTimeout(failGraceRef.current);
        failGraceRef.current = null;
      }
      iceRestartRef.current = 0;
      stopPolling();
      if (notifyPeer && booking) {
        try {
          await postSig('hangup', {});
        } catch {
          /* ignore */
        }
      }
      closeAndClearPc(pcRef);
      setLocalStream((prev) => {
        prev?.getTracks().forEach((tr) => tr.stop());
        return null;
      });
      setRemoteStream((prev) => {
        prev?.getTracks().forEach((tr) => tr.stop());
        return null;
      });
      afterSignalIdRef.current = null;
      processedIds.current.clear();
      bookingRef.current = null;
      pendingIceRef.current = [];
      setCallPhase('idle');
      setError(null);
      setCallMedia(null);
      setIsAudioMuted(false);
      setIsVideoMuted(false);
      setChatMessages([]);
      setReactionBurst(null);
      everLiveRef.current = false;
      if (shouldConclude && booking) {
        void fetch(`/api/telemedicine/bookings/${encodeURIComponent(booking)}/conclude-visit`, {
          method: 'POST',
          credentials: 'include',
        }).catch(() => {});
      }
    },
    [clearDisconnectTimer, postSig, stopPolling]
  );

  const staffPcCtx = useCallback(
    (): TelemedPcHandlerCtx => ({
      pcRef,
      everLiveRef,
      iceRestartRef,
      failGraceRef,
      disconnectTimerRef,
      setRemoteStream,
      setError,
      setCallPhase,
      endCall,
      clearDisconnectTimer,
      postSig,
      waitingForPeerMessage:
        'Still connecting… Ask the patient to open their join link and enter the meeting, then try again.',
    }),
    [clearDisconnectTimer, endCall, postSig]
  );

  const sendChat = useCallback(
    async (senderName: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !bookingRef.current) return;
      await postSig('chat', { text: trimmed, senderName, at: Date.now() });
    },
    [postSig]
  );

  const sendReaction = useCallback(
    async (senderName: string, emoji: string) => {
      if (!emoji.trim() || !bookingRef.current) return;
      await postSig('reaction', { emoji, senderName, at: Date.now() });
    },
    [postSig]
  );

  const attachPcHandlers = useCallback(
    (pc: RTCPeerConnection) => {
      attachTelemedPcHandlers(pc, staffPcCtx());
    },
    [staffPcCtx]
  );

  const processInbound = useCallback(
    async (sig: Sig) => {
      if (sig.type === 'chat' || sig.type === 'reaction') {
        applyMeetSignal(sig, false, setChatMessages, setReactionBurst);
        return;
      }

      const pc = pcRef.current;
      if (!pc || pc.signalingState === 'closed') return;

      if (sig.type === 'hangup') {
        await endCall(false);
        return;
      }
      if (sig.type === 'ring') {
        clearFailGraceTimer(staffPcCtx());
        return;
      }

      if (sig.type === 'offer' && sig.payload) {
        try {
          if (pc.remoteDescription?.type === 'offer') return;
          const desc = toSessionDescriptionInit(sig.payload);
          if (!desc || desc.type !== 'offer') return;
          await pc.setRemoteDescription(desc);
          await flushPendingIce(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          const ld = pc.localDescription;
          if (!ld?.sdp) throw new Error('Could not create answer (no SDP).');
          await postSig('answer', { type: ld.type, sdp: ld.sdp });
          clearFailGraceTimer(staffPcCtx());
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : 'Could not answer the patient offer';
          setError(msg);
          setCallPhase('error');
        }
        return;
      }

      if (sig.type === 'candidate' && sig.payload) {
        const init = toIceCandidateInit(sig.payload);
        if (!init) return;
        if (!pc.remoteDescription) {
          pendingIceRef.current.push(init);
          return;
        }
        try {
          await pc.addIceCandidate(init);
        } catch {
          pendingIceRef.current.push(init);
        }
      }
    },
    [endCall, flushPendingIce, postSig, staffPcCtx]
  );

  const runPollTick = useCallback(async () => {
    try {
      const signals = sortTelemedSignalsForProcessing(await fetchSig());
      for (const s of signals) {
        const isSdp = s.type === 'offer' || s.type === 'answer';
        if (!isSdp && processedIds.current.has(s.id)) continue;
        if (isSdp && processedIds.current.has(s.id)) {
          const pc = pcRef.current;
          if (pc?.remoteDescription) continue;
        }
        processedIds.current.add(s.id);
        await processInbound(s);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Signaling failed';
      if (/401|403|forbidden|unauthorized|cannot access|not found/i.test(msg)) {
        setError(msg);
        setCallPhase('error');
      }
    }
  }, [fetchSig, processInbound]);

  const startPolling = useCallback(() => {
    stopPolling();
    void runPollTick();
    let connectedTickCount = 0;
    pollRef.current = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (pcRef.current?.connectionState === 'connected') {
        connectedTickCount += 1;
        if (connectedTickCount % 5 !== 0) return;
      } else {
        connectedTickCount = 0;
      }
      void runPollTick();
    }, 3000);
  }, [runPollTick, stopPolling]);

  const joinVisit = useCallback(
    async (media: TelemedCallMedia = 'video') => {
      const id = bookingId?.trim();
      if (!id) return;
      await endCall(false);
      setError(null);
      setCallPhase('connecting');
      setCallMedia(media);
      bookingRef.current = id;
      afterSignalIdRef.current = null;
      processedIds.current.clear();
      pendingIceRef.current = [];
      iceRestartRef.current = 0;
      clearFailGraceTimer(staffPcCtx());

      try {
        const stream = await navigator.mediaDevices.getUserMedia(buildMediaConstraints(media));
        setLocalStream(stream);

        closeAndClearPc(pcRef);
        const pc = new RTCPeerConnection(rtcPeerConnectionConfig());
        attachPcHandlers(pc);
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        await postSig('ring', { role: 'staff' }, media);
        startPolling();
        for (let i = 0; i < 40; i++) {
          await runPollTick();
          if (pcRef.current?.remoteDescription) break;
          await new Promise((r) => setTimeout(r, 300));
        }
        if (!pcRef.current?.remoteDescription) {
          setError('No patient video offer yet. Ask the patient to open their join link and tap Join now first.');
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Could not join visit';
        setError(msg);
        setCallPhase('error');
        await endCall(false);
      }
    },
    [attachPcHandlers, bookingId, endCall, postSig, runPollTick, staffPcCtx, startPolling]
  );

  useEffect(() => {
    return () => {
      clearDisconnectTimer();
      stopPolling();
      closeAndClearPc(pcRef);
      setLocalStream((prev) => {
        prev?.getTracks().forEach((tr) => tr.stop());
        return null;
      });
      setRemoteStream((prev) => {
        prev?.getTracks().forEach((tr) => tr.stop());
        return null;
      });
    };
  }, [clearDisconnectTimer, stopPolling]);

  const toggleMuteAudio = useCallback(() => {
    setLocalStream((prev) => {
      if (!prev) return prev;
      prev.getAudioTracks().forEach((t) => {
        t.enabled = !t.enabled;
      });
      return prev;
    });
    setIsAudioMuted((m) => !m);
  }, []);

  const toggleMuteVideo = useCallback(() => {
    setLocalStream((prev) => {
      if (!prev) return prev;
      prev.getVideoTracks().forEach((t) => {
        t.enabled = !t.enabled;
      });
      return prev;
    });
    setIsVideoMuted((m) => !m);
  }, []);

  return {
    localStream,
    remoteStream,
    callPhase,
    callMedia,
    error,
    joinVisit,
    endCall,
    toggleMuteAudio,
    toggleMuteVideo,
    isAudioMuted,
    isVideoMuted,
    chatMessages,
    reactionBurst,
    sendChat,
    sendReaction,
  };
}
