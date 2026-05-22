'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { MeetChatMessage, MeetReactionBurst } from '@/lib/telemedicine/meetTypes';

export type TelemedCallMedia = 'audio' | 'video';

const DEFAULT_STUN: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

function iceServersFromEnv(): RTCIceServer[] {
  try {
    const raw = process.env.NEXT_PUBLIC_WEBRTC_ICE_SERVERS;
    if (raw) {
      const parsed = JSON.parse(raw) as RTCIceServer[];
      if (Array.isArray(parsed) && parsed.length > 0) return [...DEFAULT_STUN, ...parsed];
    }
  } catch {
    /* ignore */
  }
  return [...DEFAULT_STUN];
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

type Sig = { id: string; type: string; payload: unknown; createdAt: string };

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

  const fetchSig = useCallback(async (afterId: string | null) => {
    const t = tokenRef.current;
    if (!t) return [] as Sig[];
    const q = new URLSearchParams({ joinToken: t });
    if (afterId) q.set('after', afterId);
    const res = await fetch(`/api/telemedicine/rtc/signals?${q}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(await readTelemedSigError(res));
    const data = await res.json();
    return data.signals as Sig[];
  }, []);

  const endCall = useCallback(
    async (notifyPeer = true) => {
      const token = tokenRef.current;
      const shouldConclude = !!(everLiveRef.current && token);
      clearDisconnectTimer();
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
      const bound = pc;
      pc.ontrack = (ev) => {
        if (bound !== pcRef.current) return;
        const incoming = ev.streams[0];
        const track = ev.track;
        setRemoteStream((prev) => {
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
        if (bound !== pcRef.current) return;
        if (pc.iceConnectionState === 'failed') {
          setError('Media connection failed. Try again or check your network.');
          setCallPhase('error');
          void endCall(true);
          return;
        }
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          clearDisconnectTimer();
          everLiveRef.current = true;
          setCallPhase('live');
          const t = tokenRef.current;
          if (t && !attendancePostedRef.current) {
            attendancePostedRef.current = true;
            void fetch(`/api/telemedicine/join/${encodeURIComponent(t)}/mark-attended`, { method: 'POST' }).catch(
              () => {}
            );
          }
        }
      };
      pc.onicecandidate = (ev) => {
        if (bound !== pcRef.current) return;
        if (ev.candidate) void postSig('candidate', ev.candidate.toJSON()).catch(() => {});
      };
      pc.onconnectionstatechange = () => {
        if (bound !== pcRef.current) return;
        if (pc.connectionState === 'failed') {
          setError('Connection failed.');
          setCallPhase('error');
          void endCall(true);
          return;
        }
        if (pc.connectionState === 'connecting') clearDisconnectTimer();
        if (pc.connectionState === 'connected') {
          clearDisconnectTimer();
          everLiveRef.current = true;
          setCallPhase('live');
          const t = tokenRef.current;
          if (t && !attendancePostedRef.current) {
            attendancePostedRef.current = true;
            void fetch(`/api/telemedicine/join/${encodeURIComponent(t)}/mark-attended`, { method: 'POST' }).catch(
              () => {}
            );
          }
        }
        if (pc.connectionState === 'disconnected') {
          clearDisconnectTimer();
          disconnectTimerRef.current = setTimeout(() => {
            if (bound === pcRef.current && bound.connectionState === 'disconnected') void endCall(true);
          }, 12000);
        }
      };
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
      if (sig.type === 'ring') return;

      if (sig.type === 'answer' && sig.payload) {
        try {
          if (pc.signalingState !== 'have-local-offer') return;
          await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
          await flushPendingIce(pc);
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : 'Could not apply clinician answer';
          setError(msg);
          setCallPhase('error');
        }
        return;
      }

      if (sig.type === 'candidate' && sig.payload) {
        const init = sig.payload as RTCIceCandidateInit;
        if (!pc.remoteDescription) {
          pendingIceRef.current.push(init);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(init));
        } catch {
          pendingIceRef.current.push(init);
        }
      }
    },
    [endCall, flushPendingIce, postSig]
  );

  const startPolling = useCallback(() => {
    stopPolling();
    const tick = async () => {
      try {
        const signals = await fetchSig(afterSignalIdRef.current);
        for (const s of signals) {
          if (processedIds.current.has(s.id)) continue;
          processedIds.current.add(s.id);
          afterSignalIdRef.current = s.id;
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
    };
    pollRef.current = setInterval(() => void tick(), 280);
  }, [endCall, fetchSig, processInbound, stopPolling]);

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

      try {
        const stream = await navigator.mediaDevices.getUserMedia(buildMediaConstraints(media));
        setLocalStream(stream);

        closeAndClearPc(pcRef);
        const pc = new RTCPeerConnection(rtcPeerConnectionConfig());
        attachPcHandlers(pc);
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        await postSig('ring', { media }, media);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        const ld = pc.localDescription;
        if (!ld?.sdp) throw new Error('Could not create local offer (no SDP).');
        await postSig('offer', { type: ld.type, sdp: ld.sdp });

        startPolling();
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Could not start visit';
        setError(msg);
        setCallPhase('error');
        await endCall(false);
      }
    },
    [attachPcHandlers, endCall, joinToken, postSig, startPolling]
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

  const fetchSig = useCallback(async (afterId: string | null) => {
    const id = bookingRef.current;
    if (!id) return [] as Sig[];
    const q = new URLSearchParams({ bookingId: id });
    if (afterId) q.set('after', afterId);
    const res = await fetch(`/api/telemedicine/rtc/signals/staff?${q}`, {
      cache: 'no-store',
      credentials: 'include',
    });
    if (!res.ok) throw new Error(await readTelemedSigError(res));
    const data = await res.json();
    return data.signals as Sig[];
  }, []);

  const endCall = useCallback(
    async (notifyPeer = true) => {
      const booking = bookingRef.current;
      const shouldConclude = !!(everLiveRef.current && booking);
      clearDisconnectTimer();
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
      const bound = pc;
      pc.ontrack = (ev) => {
        if (bound !== pcRef.current) return;
        const incoming = ev.streams[0];
        const track = ev.track;
        setRemoteStream((prev) => {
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
        if (bound !== pcRef.current) return;
        if (pc.iceConnectionState === 'failed') {
          setError('Media connection failed.');
          setCallPhase('error');
          void endCall(true);
          return;
        }
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          clearDisconnectTimer();
          everLiveRef.current = true;
          setCallPhase('live');
        }
      };
      pc.onicecandidate = (ev) => {
        if (bound !== pcRef.current) return;
        if (ev.candidate) void postSig('candidate', ev.candidate.toJSON()).catch(() => {});
      };
      pc.onconnectionstatechange = () => {
        if (bound !== pcRef.current) return;
        if (pc.connectionState === 'failed') {
          setError('Connection failed.');
          setCallPhase('error');
          void endCall(true);
          return;
        }
        if (pc.connectionState === 'connecting') clearDisconnectTimer();
        if (pc.connectionState === 'connected') {
          clearDisconnectTimer();
          everLiveRef.current = true;
          setCallPhase('live');
        }
        if (pc.connectionState === 'disconnected') {
          clearDisconnectTimer();
          disconnectTimerRef.current = setTimeout(() => {
            if (bound === pcRef.current && bound.connectionState === 'disconnected') void endCall(true);
          }, 12000);
        }
      };
    },
    [clearDisconnectTimer, endCall, postSig]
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
      if (sig.type === 'ring') return;

      if (sig.type === 'offer' && sig.payload) {
        try {
          if (pc.signalingState === 'stable' && pc.remoteDescription) return;
          await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
          await flushPendingIce(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          const ld = pc.localDescription;
          if (!ld?.sdp) throw new Error('Could not create answer (no SDP).');
          await postSig('answer', { type: ld.type, sdp: ld.sdp });
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : 'Could not answer the patient offer';
          setError(msg);
          setCallPhase('error');
        }
        return;
      }

      if (sig.type === 'candidate' && sig.payload) {
        const init = sig.payload as RTCIceCandidateInit;
        if (!pc.remoteDescription) {
          pendingIceRef.current.push(init);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(init));
        } catch {
          pendingIceRef.current.push(init);
        }
      }
    },
    [endCall, flushPendingIce, postSig]
  );

  const startPolling = useCallback(() => {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const signals = await fetchSig(afterSignalIdRef.current);
        for (const s of signals) {
          if (processedIds.current.has(s.id)) continue;
          processedIds.current.add(s.id);
          afterSignalIdRef.current = s.id;
          await processInbound(s);
        }
      } catch {
        /* ignore */
      }
    }, 480);
  }, [fetchSig, processInbound, stopPolling]);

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

      try {
        const stream = await navigator.mediaDevices.getUserMedia(buildMediaConstraints(media));
        setLocalStream(stream);

        closeAndClearPc(pcRef);
        const pc = new RTCPeerConnection(rtcPeerConnectionConfig());
        attachPcHandlers(pc);
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        startPolling();
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Could not join visit';
        setError(msg);
        setCallPhase('error');
        await endCall(false);
      }
    },
    [attachPcHandlers, bookingId, endCall, startPolling]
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
