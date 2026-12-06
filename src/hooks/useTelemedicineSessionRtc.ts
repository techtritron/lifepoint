'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MeetChatMessage, MeetReactionBurst } from '@/lib/telemedicine/meetTypes';
import {
  applyRemoteDescription,
  IceCandidateBuffer,
  readJsonError,
  telemedMediaConstraints,
  telemedRtcConfiguration,
  waitForIceGathering,
  wirePeerConnection,
} from '@/lib/telemedicine/rtcPeerHelpers';

export type TelemedCallMedia = 'audio' | 'video';

type SessionPayload = {
  bookingId: string;
  patientOffer: { type: string; sdp: string } | null;
  staffAnswer: { type: string; sdp: string } | null;
  patientCandidates: unknown[];
  staffCandidates: unknown[];
};

function closePc(pcRef: { current: RTCPeerConnection | null }) {
  try {
    pcRef.current?.close();
  } catch {
    /* ignore */
  }
  pcRef.current = null;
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
  const iceBufferRef = useRef(new IceCandidateBuffer());
  const appliedStaffCandidates = useRef(0);
  const answerAppliedRef = useRef(false);
  const lastAnswerSdpRef = useRef<string | null>(null);
  const markedAttendedRef = useRef(false);

  const markLive = useCallback(() => {
    setCallPhase('live');
    setError(null);
    const t = tokenRef.current;
    if (t && !markedAttendedRef.current) {
      markedAttendedRef.current = true;
      void fetch(`/api/telemedicine/join/${encodeURIComponent(t)}/mark-attended`, { method: 'POST' }).catch(
        () => { }
      );
    }
  }, []);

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

  const syncSession = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc) return;
    const session = await fetchSession();
    if (!session) return;

    const answerSdp = session.staffAnswer?.sdp;
    if (answerSdp && answerSdp !== lastAnswerSdpRef.current && pc.signalingState === 'have-local-offer') {
      const ok = await applyRemoteDescription(pc, { type: 'answer', sdp: answerSdp }, iceBufferRef.current);
      if (ok) {
        answerAppliedRef.current = true;
        lastAnswerSdpRef.current = answerSdp;
        appliedStaffCandidates.current = await iceBufferRef.current.applyAll(
          pc,
          session.staffCandidates,
          0
        );
      }
    } else if (answerAppliedRef.current) {
      appliedStaffCandidates.current = await iceBufferRef.current.applyAll(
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
      markLive();
    }
  }, [fetchSession, markLive]);

  const endCall = useCallback(
    async (_notify = true) => {
      stopPoll();
      closePc(pcRef);
      iceBufferRef.current.clear();
      setLocalStream((s) => {
        s?.getTracks().forEach((t) => t.stop());
        return null;
      });
      setRemoteStream(null);
      tokenRef.current = null;
      answerAppliedRef.current = false;
      lastAnswerSdpRef.current = null;
      appliedStaffCandidates.current = 0;
      markedAttendedRef.current = false;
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
      lastAnswerSdpRef.current = null;
      appliedStaffCandidates.current = 0;
      iceBufferRef.current.clear();
      markedAttendedRef.current = false;
      setError(null);
      setCallPhase('connecting');
      setCallMedia(media);

      try {
        await postPatient({ action: 'reset' });
        const stream = await navigator.mediaDevices.getUserMedia(telemedMediaConstraints(media === 'video'));
        setLocalStream(stream);

        const pc = new RTCPeerConnection(telemedRtcConfiguration());
        pcRef.current = pc;
        wirePeerConnection({
          pc,
          localStream: stream,
          setRemoteStream,
          onLive: markLive,
          onIceCandidate: (c) => {
            void postPatient({ action: 'candidate', candidate: c.toJSON() }).catch(() => { });
          },
        });

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIceGathering(pc);
        const sdp = pc.localDescription?.sdp;
        if (!sdp) throw new Error('Could not create offer');
        await postPatient({ action: 'offer', sdp, type: 'offer' });

        stopPoll();
        const tick = () => {
          if (typeof document !== 'undefined' && document.hidden) return;
          const state = pcRef.current;
          if (
            state &&
            (state.connectionState === 'connected' || state.iceConnectionState === 'completed')
          ) {
            return;
          }
          void syncSession().catch(() => { });
        };
        tick();
        pollRef.current = setInterval(tick, 3000);

        for (let i = 0; i < 20 && !answerAppliedRef.current; i++) {
          await new Promise((r) => setTimeout(r, 1500));
          await syncSession().catch(() => { });
        }
        if (!answerAppliedRef.current) {
          setError('Clinician has not joined. Ask them to open Telemedicine Queue → same booking → Join meeting.');
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Could not start visit');
        setCallPhase('error');
        await endCall(false);
      }
    },
    [endCall, joinToken, markLive, postPatient, stopPoll, syncSession]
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
    sendChat: async () => { },
    sendReaction: async () => { },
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
  const localStreamRef = useRef<MediaStream | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bookingRef = useRef<string | null>(null);
  const iceBufferRef = useRef(new IceCandidateBuffer());
  const offerAppliedRef = useRef(false);
  const lastOfferSdpRef = useRef<string | null>(null);
  const appliedPatientCandidates = useRef(0);
  const everLiveRef = useRef(false);

  const markLive = useCallback(() => {
    everLiveRef.current = true;
    setCallPhase('live');
    setError(null);
  }, []);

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

  const answerPatientOffer = useCallback(
    async (pc: RTCPeerConnection, offerSdp: string, patientCandidates: unknown[]) => {
      const ok = await applyRemoteDescription(pc, { type: 'offer', sdp: offerSdp }, iceBufferRef.current);
      if (!ok) return false;

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc);
      const sdp = pc.localDescription?.sdp;
      if (!sdp) throw new Error('Could not create answer');
      await postStaff({ action: 'answer', sdp, type: 'answer' });
      offerAppliedRef.current = true;
      lastOfferSdpRef.current = offerSdp;
      appliedPatientCandidates.current = await iceBufferRef.current.applyAll(pc, patientCandidates, 0);
      return true;
    },
    [postStaff]
  );

  const syncSession = useCallback(async () => {
    const pc = pcRef.current;
    const stream = localStreamRef.current;
    if (!pc || !stream) return;

    const session = await fetchSession();
    if (!session) return;

    const offerSdp = session.patientOffer?.sdp;
    if (!offerSdp) return;

    if (offerSdp !== lastOfferSdpRef.current && offerAppliedRef.current) {
      offerAppliedRef.current = false;
      appliedPatientCandidates.current = 0;
      iceBufferRef.current.clear();
      closePc(pcRef);
      const freshPc = new RTCPeerConnection(telemedRtcConfiguration());
      pcRef.current = freshPc;
      wirePeerConnection({
        pc: freshPc,
        localStream: stream,
        setRemoteStream,
        onLive: markLive,
        onIceCandidate: (c) => {
          void postStaff({ action: 'candidate', candidate: c.toJSON() }).catch(() => { });
        },
      });
      await answerPatientOffer(freshPc, offerSdp, session.patientCandidates);
      return;
    }

    if (!offerAppliedRef.current) {
      await answerPatientOffer(pc, offerSdp, session.patientCandidates);
    } else {
      appliedPatientCandidates.current = await iceBufferRef.current.applyAll(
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
      markLive();
    }
  }, [answerPatientOffer, fetchSession, markLive]);

  const endCall = useCallback(
    async (_notify = true) => {
      const shouldConclude = everLiveRef.current && bookingRef.current;
      const bid = bookingRef.current;
      stopPoll();
      closePc(pcRef);
      iceBufferRef.current.clear();
      localStreamRef.current = null;
      setLocalStream((s) => {
        s?.getTracks().forEach((t) => t.stop());
        return null;
      });
      setRemoteStream(null);
      bookingRef.current = null;
      offerAppliedRef.current = false;
      lastOfferSdpRef.current = null;
      appliedPatientCandidates.current = 0;
      everLiveRef.current = false;
      setCallPhase('idle');
      setError(null);
      setCallMedia(null);
      if (shouldConclude && bid) {
        void fetch(`/api/telemedicine/bookings/${encodeURIComponent(bid)}/conclude-visit`, {
          method: 'POST',
          credentials: 'include',
        }).catch(() => { });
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
      lastOfferSdpRef.current = null;
      appliedPatientCandidates.current = 0;
      iceBufferRef.current.clear();
      everLiveRef.current = false;
      setError(null);
      setCallPhase('connecting');
      setCallMedia(media);

      try {
        const stream = await navigator.mediaDevices.getUserMedia(telemedMediaConstraints(media === 'video'));
        localStreamRef.current = stream;
        setLocalStream(stream);

        const pc = new RTCPeerConnection(telemedRtcConfiguration());
        pcRef.current = pc;
        wirePeerConnection({
          pc,
          localStream: stream,
          setRemoteStream,
          onLive: markLive,
          onIceCandidate: (c) => {
            void postStaff({ action: 'candidate', candidate: c.toJSON() }).catch(() => { });
          },
        });

        stopPoll();
        const tick = () => {
          if (typeof document !== 'undefined' && document.hidden) return;
          const state = pcRef.current;
          if (
            state &&
            (state.connectionState === 'connected' || state.iceConnectionState === 'completed')
          ) {
            return;
          }
          void syncSession().catch((e: unknown) => {
            const msg = e instanceof Error ? e.message : 'Signaling failed';
            if (/401|403|forbidden|unauthorized/i.test(msg)) {
              setError(msg);
              setCallPhase('error');
            }
          });
        };
        tick();
        pollRef.current = setInterval(tick, 3000);

        for (let i = 0; i < 20 && !offerAppliedRef.current; i++) {
          await new Promise((r) => setTimeout(r, 1500));
          await syncSession().catch(() => { });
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
    [bookingId, endCall, markLive, postStaff, stopPoll, syncSession]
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
    sendChat: async () => { },
    sendReaction: async () => { },
  };
}
