export type TelemedSig = { id: string; type: string; payload?: unknown; createdAt?: string };

const TYPE_ORDER: Record<string, number> = {
  offer: 0,
  answer: 1,
  ring: 2,
  candidate: 3,
  hangup: 4,
  chat: 5,
  reaction: 6,
};

/** Apply offer/answer before ICE candidates so SDP is set first. */
export function sortTelemedSignalsForProcessing(signals: TelemedSig[]): TelemedSig[] {
  return [...signals].sort((a, b) => {
    const pa = TYPE_ORDER[a.type] ?? 50;
    const pb = TYPE_ORDER[b.type] ?? 50;
    if (pa !== pb) return pa - pb;
    return a.id.localeCompare(b.id);
  });
}

export function toSessionDescriptionInit(payload: unknown): RTCSessionDescriptionInit | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as Record<string, unknown>;
  const sdp = typeof p.sdp === 'string' ? p.sdp : '';
  if (!sdp.trim()) return null;
  const rawType = String(p.type || '').toLowerCase();
  const type: RTCSdpType =
    rawType === 'answer' ? 'answer' : rawType === 'pranswer' ? 'pranswer' : 'offer';
  return { type, sdp };
}

export function toIceCandidateInit(payload: unknown): RTCIceCandidateInit | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as RTCIceCandidateInit & { candidate?: string | RTCIceCandidate };
  let candidate = '';
  if (typeof p.candidate === 'string') {
    candidate = p.candidate;
  } else if (p.candidate && typeof p.candidate === 'object' && 'candidate' in p.candidate) {
    candidate = String((p.candidate as RTCIceCandidate).candidate || '');
  }
  if (!candidate.trim()) return null;
  const sdpMid = p.sdpMid ?? null;
  const sdpMLineIndex = p.sdpMLineIndex ?? null;
  return {
    candidate,
    sdpMid: sdpMid === null ? undefined : sdpMid,
    sdpMLineIndex: sdpMLineIndex === null ? undefined : sdpMLineIndex,
  };
}
