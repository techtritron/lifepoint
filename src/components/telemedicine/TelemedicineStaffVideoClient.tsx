'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'react-toastify';
import { useTelemedicineStaffRtc } from '@/hooks/useTelemedicineSessionRtc';
import { useTelemedicineLobbyPreview } from '@/hooks/useTelemedicineLobbyPreview';
import TelemedicineMeetRoom from '@/components/telemedicine/TelemedicineMeetRoom';
import { all_routes } from '@/router/all_routes';

type SpeechRecognitionResultList = {
  length: number;
  [index: number]: { isFinal: boolean; 0?: { transcript?: string } };
};

type BrowserSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: SpeechRecognitionResultList }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export default function TelemedicineStaffVideoClient({ bookingId }: { bookingId: string }) {
  const { data: session } = useSession();
  const rtc = useTelemedicineStaffRtc(bookingId);
  const rtcRef = useRef(rtc);
  rtcRef.current = rtc;
  const lobby = useTelemedicineLobbyPreview();

  const [inMeeting, setInMeeting] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [notesOpen, setNotesOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesSaving, setNotesSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [dictating, setDictating] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    const name = session?.user?.name?.trim();
    if (name) setDisplayName(name);
  }, [session?.user?.name]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setNotesLoading(true);
      try {
        const res = await fetch(`/api/telemedicine/bookings/${encodeURIComponent(bookingId)}/staff-notes`, {
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { notes?: string };
        if (!cancelled && data.notes) setNotes(data.notes);
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setNotesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      void rtcRef.current.endCall(false);
    };
  }, []);

  const handleJoinMeeting = useCallback(() => {
    lobby.stopPreview();
    void rtc.joinVisit('video');
    setInMeeting(true);
  }, [lobby, rtc]);

  const handleEndCall = useCallback(() => {
    void rtc.endCall(true);
    setInMeeting(false);
    setNotesOpen(false);
    void lobby.startPreview();
  }, [lobby, rtc]);

  const saveNotes = useCallback(async () => {
    setNotesSaving(true);
    try {
      const res = await fetch(`/api/telemedicine/bookings/${encodeURIComponent(bookingId)}/staff-notes`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes }),
      });
      if (!res.ok) throw new Error(await res.text());
      toast.success('Visit notes saved');
    } catch {
      toast.error('Could not save notes');
    } finally {
      setNotesSaving(false);
    }
  }, [bookingId, notes]);

  const runAiPolish = useCallback(
    async (mode: 'polish' | 'soap') => {
      if (!notes.trim()) {
        toast.info('Type some notes first, then use AI assist.');
        return;
      }
      setAiBusy(true);
      try {
        const res = await fetch('/api/telemedicine/staff-notes-ai', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bookingId, text: notes, mode }),
        });
        const data = (await res.json()) as { text?: string; message?: string; usedAi?: boolean };
        if (!res.ok) throw new Error((data as { error?: string }).error || 'AI request failed');
        if (data.text) setNotes(data.text);
        if (data.message) toast.info(data.message);
        else if (data.usedAi) toast.success('Notes updated with AI assist');
      } catch {
        toast.error('AI assist failed');
      } finally {
        setAiBusy(false);
      }
    },
    [bookingId, notes]
  );

  const toggleDictation = useCallback(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      toast.info('Voice dictation needs Chrome or Edge.');
      return;
    }
    if (dictating) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setDictating(false);
      return;
    }
    const rec = new SR();
    rec.lang = 'en-NG';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev: { resultIndex: number; results: SpeechRecognitionResultList }) => {
      let line = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r?.isFinal) line += r[0]?.transcript ?? '';
      }
      const t = line.trim();
      if (t) setNotes((prev) => (prev ? `${prev.trim()}\n${t}` : t));
    };
    rec.onerror = () => {
      setDictating(false);
      recognitionRef.current = null;
    };
    rec.onend = () => {
      setDictating(false);
      recognitionRef.current = null;
    };
    try {
      rec.start();
      recognitionRef.current = { stop: () => rec.stop() };
      setDictating(true);
    } catch {
      toast.error('Could not start dictation');
    }
  }, [dictating]);

  return (
    <TelemedicineMeetRoom
      inMeeting={inMeeting}
      displayName={displayName}
      onDisplayNameChange={setDisplayName}
      onJoinMeeting={handleJoinMeeting}
      onEndCall={handleEndCall}
      lobby={lobby}
      rtc={rtc}
      meetingTitle="Clinician video visit"
      meetingSubtitle={`Booking ${bookingId.slice(-6)}`}
      joinLabel="Join meeting"
      backHref={all_routes.telemedicineQueue}
      backLabel="Queue"
      isStaff
      notesOpen={notesOpen}
      onNotesOpenChange={setNotesOpen}
      notesPanel={
        <>
          <div className="telemed-meet-panel-head">
            <span>Visit notes</span>
            <button type="button" className="btn-close" aria-label="Close" onClick={() => setNotesOpen(false)} />
          </div>
          <div className="telemed-meet-panel-body">
            {notesLoading ? <span className="text-muted small">Loading…</span> : null}
            <textarea
              className="form-control"
              rows={12}
              placeholder="History, exam, plan…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={notesLoading}
            />
            <div className="d-flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary btn-sm" disabled={notesSaving} onClick={() => void saveNotes()}>
                {notesSaving ? 'Saving…' : 'Save'}
              </button>
              <button type="button" className="btn btn-outline-primary btn-sm" disabled={aiBusy} onClick={() => void runAiPolish('polish')}>
                AI polish
              </button>
              <button type="button" className="btn btn-outline-primary btn-sm" disabled={aiBusy} onClick={() => void runAiPolish('soap')}>
                AI → SOAP
              </button>
              <button
                type="button"
                className={`btn btn-sm ${dictating ? 'btn-warning' : 'btn-outline-secondary'}`}
                onClick={toggleDictation}
              >
                {dictating ? 'Stop dictation' : 'Dictate'}
              </button>
            </div>
          </div>
        </>
      }
    />
  );
}
