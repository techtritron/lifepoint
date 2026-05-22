'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTelemedicinePatientRtc } from '@/hooks/useTelemedicineSessionRtc';
import { useTelemedicineLobbyPreview } from '@/hooks/useTelemedicineLobbyPreview';
import TelemedicineMeetRoom from '@/components/telemedicine/TelemedicineMeetRoom';
import { all_routes } from '@/router/all_routes';

type JoinPayload = {
  ok: boolean;
  consultLabel: string;
  displayDate: string;
  displayTime: string;
  assignedDoctorName?: string | null;
  bookingRef: string;
  fullName?: string;
  roomId: string;
  rtc: boolean;
};

export default function TelemedicineJoinClient({ token }: { token: string }) {
  const [data, setData] = useState<JoinPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [inMeeting, setInMeeting] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const rtc = useTelemedicinePatientRtc(token.trim().toLowerCase());
  const lobby = useTelemedicineLobbyPreview();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/telemedicine/join/${encodeURIComponent(token)}`, {
          headers: { Accept: 'application/json' },
        });
        const json = await res.json();
        if (!res.ok) {
          if (!cancelled) setError(json.error || 'Unable to load this visit.');
          return;
        }
        const payload = json as JoinPayload;
        if (!cancelled) {
          setData(payload);
          if (payload.fullName) setDisplayName(payload.fullName);
        }
      } catch {
        if (!cancelled) setError('Network error. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    return () => {
      void rtc.endCall(false);
    };
  }, [rtc.endCall]);

  if (loading) {
    return (
      <div className="telemed-meet-root telemed-meet-lobby d-flex align-items-center justify-content-center">
        <div className="text-center text-white">
          <div className="spinner-border text-light" role="status" />
          <p className="mb-0 mt-3">Preparing your visit…</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="telemed-meet-root">
        <div className="telemed-meet-lobby">
          <div className="telemed-meet-lobby-card text-center">
            <h1 className="h4 fw-bold mb-3">We couldn&apos;t open this link</h1>
            <p className="text-white-50 mb-4">{error || 'This consultation may not be confirmed yet.'}</p>
            <Link href={all_routes.telemedicine} className="btn btn-primary rounded-pill px-4">
              Book a visit
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const subtitle = `${data.consultLabel} · ${data.displayDate} at ${data.displayTime}${
    data.assignedDoctorName ? ` · ${data.assignedDoctorName}` : ''
  }`;

  return (
    <TelemedicineMeetRoom
      inMeeting={inMeeting}
      displayName={displayName}
      onDisplayNameChange={setDisplayName}
      onJoinMeeting={() => {
        lobby.stopPreview();
        void rtc.startVisit('video');
        setInMeeting(true);
      }}
      onEndCall={() => {
        void rtc.endCall(true);
        setInMeeting(false);
        void lobby.startPreview();
      }}
      lobby={lobby}
      rtc={rtc}
      meetingTitle="Your video visit"
      meetingSubtitle={subtitle}
      joinLabel="Join now"
      backHref={all_routes.telemedicine}
      backLabel="Booking home"
      isStaff={false}
    />
  );
}
