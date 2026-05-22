'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { MeetChatMessage, MeetReactionBurst } from '@/lib/telemedicine/meetTypes';
import { toIceCandidateInit, toSessionDescriptionInit } from '@/lib/telemedicine/rtcSignaling';

export type TelemedCallMedia = 'audio' | 'video';

const DEFAULT_STUN: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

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

function rtcConfig(): RTCConfiguration {
  return { iceServers: iceServersFromEnv(), iceCandidatePoolSize: 10 };
}

function mediaConstraints(media: TelemedCallMedia): MediaStreamConstraints {
  return {
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video:
      media === 'video'
        ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
        : false,
  };
}

type SessionPayload = {
  bookingId: string;
  patientOffer: { type: string; sdp: string } | null;
  staffAnswer: { type: string; sdp: string } | null;
  patientCandidates: unknown[];
  staffCandidates: unknown[];
};

async function readJsonError(res: Response): Promise<string> {
  const text = await res.text();
  try {
    const j = JSON.parse(text) as { error?: string };
    if (j?.error) return j.error;
  } catch {
    /* ignore */
  }
  return text || `HTTP ${res.status}`;
}

function closePc(pcRef: { current: RTCPeerConnection | null }) {
  try {
    pcRef.current?.close();
  } catch {
    /* ignore */
  }
  pcRef.current = null;
}

function attachTracks(pc: RTCPeerConnection, setRemote: Dispatch<SetStateAction<MediaStream | null>>) {
  pc.ontrack = (ev) => {
    const incoming = ev.streams[0];
    if (incoming?.getTracks().length) {
      setRemote(incoming);
      return;
    }
    if (ev.track) {
      setRemote((prev: MediaStream | null) => {
        if (!prev) return new MediaStream([ev.track]);
        if (!prev.getTracks().some((t: MediaStreamTrack) => t.id === ev.track.id)) {
          try {
            prev.addTrack(ev.track);
          } catch {
            /* ignore */
          }
        }
        return prev;
      });
    }
  };
}

export function useTelemedicinePatientRtc(joinToken: string | undefined) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callPhase, setCallPhase] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [callMedia, setCallMedia] = useState<TelemedCallMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [chatMessages] = useState<MeetChatMessage[]>([]);
  const [reactionBurst] = useState<MeetReactionBurst | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tokenRef = useRef<string | null>(null);
  const appliedStaffCandidates = useRef(0);
  const answerAppliedRef = useRef(false);
  const everLiveRef = useRef(false);

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const postPatient = useCallback(async (body: Record<string, unknown>) => {
    const t = tokenRef.current;
    if (!t) throw new Error('No session');
    const res = await fetch('/api/telemedicine/rtc/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ joinToken: t, ...body }),
    });
    if (!res.ok) throw new Error(await readJsonError(res));
  }, []);

  const fetchSession = useCallback(async (): Promise<SessionPayload | null> => {
    const t = tokenRef.current;
    if (!t) return null;
    const res = await fetch(`/api/telemedicine/rtc/session?joinToken=${encodeURIComponent(t)}`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(await readJsonError(res));
    const data = await res.json();
    return data.session as SessionPayload;
  }, []);

  const applyRemoteCandidates = useCallback(async (pc: RTCPeerConnection, candidates: unknown[], fromIndex: number) => {
    for (let i = fromIndex; i < candidates.length; i++) {
      const init = toIceCandidateInit(candidates[i]);
      if (!init || !pc.remoteDescription) continue;
      try {
        await pc.addIceCandidate(init);
      } catch {
        /* ignore */
      }
    }
    return candidates.length;
  }, []);

  const syncSession = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc) return;
    const session = await fetchSession();
    if (!session) return;

    if (!answerAppliedRef.current && session.staffAnswer?.sdp) {
      const desc = toSessionDescriptionInit({ type: 'answer', sdp: session.staffAnswer.sdp });
      if (desc && pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription(desc);
        answerAppliedRef.current = true;
        appliedStaffCandidates.current = await applyRemoteCandidates(pc, session.staffCandidates, 0);
      }
    } else if (answerAppliedRef.current) {
      appliedStaffCandidates.current = await applyRemoteCandidates(
        pc,
        session.staffCandidates,
        appliedStaffCandidates.current
      );
    }

    if (
      pc.connectionState === 'connected' ||
      pc.iceConnectionState === 'connected' ||
      pc.iceConnectionState === 'completed'
    ) {
      everLiveRef.current = true;
      setCallPhase('live');
      setError(null);
      const t = tokenRef.current;
      if (t) {
        void fetch(`/api/telemedicine/join/${encodeURIComponent(t)}/mark-attended`, { method: 'POST' }).catch(
          () => {}
        );
      }
    }
  }, [applyRemoteCandidates, fetchSession]);

  const endCall = useCallback(
    async (_notify = true) => {
      stopPoll();
      closePc(pcRef);
      setLocalStream((s) => {
        s?.getTracks().forEach((t) => t.stop());
        return null;
      });
      setRemoteStream(null);
      tokenRef.current = null;
      answerAppliedRef.current = false;
      appliedStaffCandidates.current = 0;
      everLiveRef.current = false;
      setCallPhase('idle');
      setError(null);
      setCallMedia(null);
    },
    [stopPoll]
  );

  const startVisit = useCallback(
    async (media: TelemedCallMedia = 'video') => {
      const tok = joinToken?.trim().toLowerCase();
      if (!tok) return;
      await endCall(false);
      tokenRef.current = tok;
      answerAppliedRef.current = false;
      appliedStaffCandidates.current = 0;
      setError(null);
      setCallPhase('connecting');
      setCallMedia(media);

      try {
        await postPatient({ action: 'reset' });
        const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints(media));
        setLocalStream(stream);

        const pc = new RTCPeerConnection(rtcConfig());
        pcRef.current = pc;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        attachTracks(pc, setRemoteStream);

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            void postPatient({ action: 'candidate', candidate: ev.candidate.toJSON() }).catch(() => {});
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            everLiveRef.current = true;
            setCallPhase('live');
            setError(null);
          }
        };

        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
        await pc.setLocalDescription(offer);
        const sdp = pc.localDescription?.sdp;
        if (!sdp) throw new Error('Could not create offer');
        await postPatient({ action: 'offer', sdp, type: 'offer' });

        stopPoll();
        const tick = () => void syncSession().catch(() => {});
        tick();
        pollRef.current = setInterval(tick, 400);

        for (let i = 0; i < 90 && !answerAppliedRef.current; i++) {
          await new Promise((r) => setTimeout(r, 400));
          await syncSession().catch(() => {});
        }
        if (!answerAppliedRef.current) {
          setError('Clinician has not joined. Open Telemedicine Queue → same booking → Join meeting.');
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Could not start visit');
        setCallPhase('error');
        await endCall(false);
      }
    },
    [endCall, joinToken, postPatient, stopPoll, syncSession]
  );

  useEffect(() => () => {
    stopPoll();
    void endCall(false);
  }, [endCall, stopPoll]);

  return {
    localStream,
    remoteStream,
    callPhase,
    callMedia,
    error,
    startVisit,
    endCall,
    toggleMuteAudio: () => {
      setLocalStream((s) => {
        s?.getAudioTracks().forEach((t) => {
          t.enabled = !t.enabled;
        });
        return s;
      });
      setIsAudioMuted((m) => !m);
    },
    toggleMuteVideo: () => {
      setLocalStream((s) => {
        s?.getVideoTracks().forEach((t) => {
          t.enabled = !t.enabled;
        });
        return s;
      });
      setIsVideoMuted((m) => !m);
    },
    isAudioMuted,
    isVideoMuted,
    chatMessages,
    reactionBurst,
    sendChat: async () => {},
    sendReaction: async () => {},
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
  const [chatMessages] = useState<MeetChatMessage[]>([]);
  const [reactionBurst] = useState<MeetReactionBurst | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bookingRef = useRef<string | null>(null);
  const offerAppliedRef = useRef(false);
  const appliedPatientCandidates = useRef(0);
  const everLiveRef = useRef(false);

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const fetchSession = useCallback(async (): Promise<SessionPayload | null> => {
    const id = bookingRef.current;
    if (!id) return null;
    const res = await fetch(`/api/telemedicine/rtc/session?bookingId=${encodeURIComponent(id)}`, {
      cache: 'no-store',
      credentials: 'include',
    });
    if (!res.ok) throw new Error(await readJsonError(res));
    const data = await res.json();
    return data.session as SessionPayload;
  }, []);

  const postStaff = useCallback(async (body: Record<string, unknown>) => {
    const id = bookingRef.current;
    if (!id) throw new Error('No booking');
    const res = await fetch('/api/telemedicine/rtc/session', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId: id, ...body }),
    });
    if (!res.ok) throw new Error(await readJsonError(res));
  }, []);

  const applyRemoteCandidates = useCallback(async (pc: RTCPeerConnection, candidates: unknown[], fromIndex: number) => {
    for (let i = fromIndex; i < candidates.length; i++) {
      const init = toIceCandidateInit(candidates[i]);
      if (!init || !pc.remoteDescription) continue;
      try {
        await pc.addIceCandidate(init);
      } catch {
        /* ignore */
      }
    }
    return candidates.length;
  }, []);

  const syncSession = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc) return;
    const session = await fetchSession();
    if (!session) return;

    const incomingOfferSdp = session.patientOffer?.sdp;
    if (
      incomingOfferSdp &&
      offerAppliedRef.current &&
      pc.remoteDescription?.sdp &&
      pc.remoteDescription.sdp !== incomingOfferSdp
    ) {
      offerAppliedRef.current = false;
      appliedPatientCandidates.current = 0;
    }

    if (!offerAppliedRef.current && incomingOfferSdp) {
      const desc = toSessionDescriptionInit({ type: 'offer', sdp: incomingOfferSdp });
      if (desc) {
        await pc.setRemoteDescription(desc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const sdp = pc.localDescription?.sdp;
        if (!sdp) throw new Error('Could not create answer');
        await postStaff({ action: 'answer', sdp, type: 'answer' });
        offerAppliedRef.current = true;
        appliedPatientCandidates.current = await applyRemoteCandidates(pc, session.patientCandidates, 0);
      }
    } else if (offerAppliedRef.current) {
      appliedPatientCandidates.current = await applyRemoteCandidates(
        pc,
        session.patientCandidates,
        appliedPatientCandidates.current
      );
    }

    if (
      pc.connectionState === 'connected' ||
      pc.iceConnectionState === 'connected' ||
      pc.iceConnectionState === 'completed'
    ) {
      everLiveRef.current = true;
      setCallPhase('live');
      setError(null);
    }
  }, [applyRemoteCandidates, fetchSession, postStaff]);

  const endCall = useCallback(
    async (_notify = true) => {
      const shouldConclude = everLiveRef.current && bookingRef.current;
      const bid = bookingRef.current;
      stopPoll();
      closePc(pcRef);
      setLocalStream((s) => {
        s?.getTracks().forEach((t) => t.stop());
        return null;
      });
      setRemoteStream(null);
      bookingRef.current = null;
      offerAppliedRef.current = false;
      appliedPatientCandidates.current = 0;
      everLiveRef.current = false;
      setCallPhase('idle');
      setError(null);
      setCallMedia(null);
      if (shouldConclude && bid) {
        void fetch(`/api/telemedicine/bookings/${encodeURIComponent(bid)}/conclude-visit`, {
          method: 'POST',
          credentials: 'include',
        }).catch(() => {});
      }
    },
    [stopPoll]
  );

  const joinVisit = useCallback(
    async (media: TelemedCallMedia = 'video') => {
      const id = bookingId?.trim();
      if (!id) return;
      await endCall(false);
      bookingRef.current = id;
      offerAppliedRef.current = false;
      appliedPatientCandidates.current = 0;
      setError(null);
      setCallPhase('connecting');
      setCallMedia(media);

      try {
        const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints(media));
        setLocalStream(stream);

        const pc = new RTCPeerConnection(rtcConfig());
        pcRef.current = pc;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        attachTracks(pc, setRemoteStream);

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            void postStaff({ action: 'candidate', candidate: ev.candidate.toJSON() }).catch(() => {});
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            everLiveRef.current = true;
            setCallPhase('live');
            setError(null);
          }
        };

        stopPoll();
        const tick = () => {
          void syncSession().catch((e: unknown) => {
            const msg = e instanceof Error ? e.message : 'Signaling failed';
            if (/401|403|forbidden|unauthorized/i.test(msg)) {
              setError(msg);
              setCallPhase('error');
            }
          });
        };
        tick();
        pollRef.current = setInterval(tick, 400);

        for (let i = 0; i < 90 && !offerAppliedRef.current; i++) {
          await new Promise((r) => setTimeout(r, 400));
          await syncSession().catch(() => {});
        }
        if (!offerAppliedRef.current) {
          setError('Patient has not joined yet. Ask them to open their email link and tap Join now first.');
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Could not join visit');
        setCallPhase('error');
        await endCall(false);
      }
    },
    [bookingId, endCall, postStaff, stopPoll, syncSession]
  );

  useEffect(() => () => {
    stopPoll();
    void endCall(false);
  }, [endCall, stopPoll]);

  return {
    localStream,
    remoteStream,
    callPhase,
    callMedia,
    error,
    joinVisit,
    endCall,
    toggleMuteAudio: () => {
      setLocalStream((s) => {
        s?.getAudioTracks().forEach((t) => {
          t.enabled = !t.enabled;
        });
        return s;
      });
      setIsAudioMuted((m) => !m);
    },
    toggleMuteVideo: () => {
      setLocalStream((s) => {
        s?.getVideoTracks().forEach((t) => {
          t.enabled = !t.enabled;
        });
        return s;
      });
      setIsVideoMuted((m) => !m);
    },
    isAudioMuted,
    isVideoMuted,
    chatMessages,
    reactionBurst,
    sendChat: async () => {},
    sendReaction: async () => {},
  };
}
