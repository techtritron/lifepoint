'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { TelemedicineVideoAttachment } from '@/components/telemedicine/TelemedicineVideoAttachment';
import { MEET_REACTION_EMOJIS, type MeetChatMessage, type MeetReactionBurst } from '@/lib/telemedicine/meetTypes';
import '@/styles/telemedicine-meet.css';

export type TelemedicineMeetRtc = {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  callPhase: 'idle' | 'connecting' | 'live' | 'error';
  error: string | null;
  isAudioMuted: boolean;
  isVideoMuted: boolean;
  toggleMuteAudio: () => void;
  toggleMuteVideo: () => void;
  chatMessages: MeetChatMessage[];
  reactionBurst: MeetReactionBurst | null;
  sendChat: (senderName: string, text: string) => Promise<void>;
  sendReaction: (senderName: string, emoji: string) => Promise<void>;
};

type LobbyPreview = {
  previewStream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  error: string | null;
  toggleMic: () => void;
  toggleCam: () => void;
  stopPreview: () => void;
};

type TelemedicineMeetRoomProps = {
  inMeeting: boolean;
  displayName: string;
  onDisplayNameChange: (name: string) => void;
  onJoinMeeting: () => void;
  onEndCall: () => void;
  lobby: LobbyPreview;
  rtc: TelemedicineMeetRtc;
  meetingTitle: string;
  meetingSubtitle?: string;
  joinLabel?: string;
  backHref?: string;
  backLabel?: string;
  notesPanel?: ReactNode;
  notesOpen?: boolean;
  onNotesOpenChange?: (open: boolean) => void;
  isStaff?: boolean;
};

function MeetToolBtn({
  label,
  icon,
  active,
  off,
  onClick,
}: {
  label: string;
  icon: string;
  active?: boolean;
  off?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`telemed-meet-tool ${off ? 'telemed-meet-tool--off' : ''} ${active ? 'telemed-meet-tool--active' : ''}`}
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      <i className={`ti ${icon}`} />
    </button>
  );
}

export default function TelemedicineMeetRoom({
  inMeeting,
  displayName,
  onDisplayNameChange,
  onJoinMeeting,
  onEndCall,
  lobby,
  rtc,
  meetingTitle,
  meetingSubtitle,
  joinLabel = 'Join now',
  backHref,
  backLabel = 'Back',
  notesPanel,
  notesOpen = false,
  onNotesOpenChange,
  isStaff = false,
}: TelemedicineMeetRoomProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.classList.add('telemed-meet-body-lock');
    return () => document.body.classList.remove('telemed-meet-body-lock');
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [rtc.chatMessages, chatOpen]);

  const handleSendChat = async () => {
    const text = chatDraft.trim();
    if (!text || !displayName.trim()) return;
    try {
      await rtc.sendChat(displayName.trim(), text);
      setChatDraft('');
    } catch {
      /* ignore */
    }
  };

  const handleReaction = async (emoji: string) => {
    if (!displayName.trim()) return;
    setReactionsOpen(false);
    try {
      await rtc.sendReaction(displayName.trim(), emoji);
    } catch {
      /* ignore */
    }
  };

  const localStream = inMeeting ? rtc.localStream : lobby.previewStream;
  const micMuted = inMeeting ? rtc.isAudioMuted : !lobby.micOn;
  const videoMuted = inMeeting ? rtc.isVideoMuted : !lobby.camOn;

  const statusLabel =
    rtc.callPhase === 'live'
      ? 'Live'
      : rtc.callPhase === 'connecting'
        ? isStaff
          ? 'Connecting… (waiting for patient)'
          : 'Connecting… (waiting for clinician)'
        : inMeeting
          ? 'In call'
          : 'Ready';

  if (!inMeeting) {
    return (
      <div className="telemed-meet-root">
        <div className="telemed-meet-lobby">
          <div className="telemed-meet-lobby-card">
            <h1 className="h4 fw-bold mb-1">{meetingTitle}</h1>
            {meetingSubtitle ? <p className="small mb-3 opacity-75">{meetingSubtitle}</p> : null}
            <div className="telemed-meet-lobby-preview">
              {localStream && !videoMuted ? (
                <TelemedicineVideoAttachment stream={localStream} muted className="w-100 h-100 object-fit-cover" />
              ) : (
                <div className="telemed-meet-lobby-preview-placeholder">
                  <i className="ti ti-user" />
                </div>
              )}
              <div className="telemed-meet-lobby-controls">
                <MeetToolBtn
                  label={micMuted ? 'Turn on microphone' : 'Turn off microphone'}
                  icon={micMuted ? 'ti-microphone-off' : 'ti-microphone'}
                  off={micMuted}
                  onClick={lobby.toggleMic}
                />
                <MeetToolBtn
                  label={videoMuted ? 'Turn on camera' : 'Turn off camera'}
                  icon={videoMuted ? 'ti-video-off' : 'ti-video'}
                  off={videoMuted}
                  onClick={lobby.toggleCam}
                />
              </div>
            </div>
            <div className="telemed-meet-lobby-name">
              <label htmlFor="telemed-display-name">Your name</label>
              <input
                id="telemed-display-name"
                value={displayName}
                onChange={(e) => onDisplayNameChange(e.target.value)}
                placeholder="Name shown in the visit"
                autoComplete="name"
              />
            </div>
            {(lobby.error || rtc.error) && (
              <p className="small text-warning mb-2">{lobby.error || rtc.error}</p>
            )}
            <button
              type="button"
              className="telemed-meet-join-btn"
              disabled={!displayName.trim()}
              onClick={onJoinMeeting}
            >
              {joinLabel}
            </button>
            {backHref ? (
              <Link href={backHref} className="btn btn-link btn-sm text-white-50 mt-3 d-block text-center">
                {backLabel}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="telemed-meet-root">
      <div className="telemed-meet-stage">
        <div className="telemed-meet-remote">
          {rtc.remoteStream ? (
            <TelemedicineVideoAttachment stream={rtc.remoteStream} className="w-100 h-100 object-fit-cover" />
          ) : (
            <div className="telemed-meet-placeholder">
              <p className="mb-2">
                <strong>Waiting for {isStaff ? 'patient' : 'clinician'}</strong>
              </p>
              <p className="mb-0 small opacity-75">
                {rtc.callPhase === 'connecting'
                  ? isStaff
                    ? 'Ask the patient to open their email link and tap Join now.'
                    : 'Your clinician should open the video room from Telemedicine Queue and tap Join meeting.'
                  : 'They will appear here when both sides have joined.'}
              </p>
            </div>
          )}
        </div>

        {localStream ? (
          <div className="telemed-meet-pip">
            <TelemedicineVideoAttachment stream={localStream} muted className="w-100 h-100 object-fit-cover" />
          </div>
        ) : null}

        {rtc.reactionBurst ? (
          <div className="telemed-meet-reaction-float" key={rtc.reactionBurst.id} title={rtc.reactionBurst.senderName}>
            {rtc.reactionBurst.emoji}
          </div>
        ) : null}
      </div>

      <div className="telemed-meet-topbar">
        <div>
          {backHref ? (
            <Link href={backHref} className="btn btn-sm btn-dark border-secondary me-2">
              ← {backLabel}
            </Link>
          ) : null}
          <span className="telemed-meet-title">{meetingTitle}</span>
          {meetingSubtitle ? <span className="ms-2 small opacity-75 d-none d-md-inline">{meetingSubtitle}</span> : null}
        </div>
        <span className={`telemed-meet-status-pill ${rtc.callPhase === 'live' ? 'telemed-meet-status-pill--live' : ''}`}>
          {statusLabel}
        </span>
      </div>

      {(rtc.error || lobby.error) && <div className="telemed-meet-error-toast">{rtc.error || lobby.error}</div>}

      {reactionsOpen ? (
        <div className="telemed-meet-reaction-picker" role="toolbar" aria-label="Reactions">
          {MEET_REACTION_EMOJIS.map((emoji) => (
            <button key={emoji} type="button" onClick={() => void handleReaction(emoji)} aria-label={`Send ${emoji}`}>
              {emoji}
            </button>
          ))}
        </div>
      ) : null}

      <div className="telemed-meet-toolbar" role="toolbar" aria-label="Meeting controls">
        <MeetToolBtn
          label={micMuted ? 'Unmute' : 'Mute'}
          icon={micMuted ? 'ti-microphone-off' : 'ti-microphone'}
          off={micMuted}
          onClick={() => (inMeeting ? rtc.toggleMuteAudio() : lobby.toggleMic())}
        />
        <MeetToolBtn
          label={videoMuted ? 'Turn on camera' : 'Turn off camera'}
          icon={videoMuted ? 'ti-video-off' : 'ti-video'}
          off={videoMuted}
          onClick={() => (inMeeting ? rtc.toggleMuteVideo() : lobby.toggleCam())}
        />
        <MeetToolBtn
          label="Reactions"
          icon="ti-mood-smile"
          active={reactionsOpen}
          onClick={() => {
            setReactionsOpen((o) => !o);
            setChatOpen(false);
            onNotesOpenChange?.(false);
          }}
        />
        <MeetToolBtn
          label="Chat"
          icon="ti-message"
          active={chatOpen}
          onClick={() => {
            setChatOpen((o) => !o);
            setReactionsOpen(false);
            onNotesOpenChange?.(false);
          }}
        />
        {notesPanel ? (
          <MeetToolBtn
            label="Visit notes"
            icon="ti-notes"
            active={notesOpen}
            onClick={() => {
              onNotesOpenChange?.(!notesOpen);
              setChatOpen(false);
              setReactionsOpen(false);
            }}
          />
        ) : null}
        <button type="button" className="telemed-meet-tool telemed-meet-tool--end" onClick={onEndCall}>
          Leave
        </button>
      </div>

      {chatOpen ? (
        <>
          <button type="button" className="telemed-meet-panel-backdrop" aria-label="Close chat" onClick={() => setChatOpen(false)} />
          <aside className="telemed-meet-panel" role="dialog" aria-label="Chat">
            <div className="telemed-meet-panel-head">
              <span>Messages</span>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => setChatOpen(false)} />
            </div>
            <div className="telemed-meet-panel-body">
              <div className="telemed-meet-chat-list">
                {rtc.chatMessages.length === 0 ? (
                  <p className="small text-muted mb-0">Send a message or reaction to your {isStaff ? 'patient' : 'clinician'}.</p>
                ) : (
                  rtc.chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`telemed-meet-chat-bubble ${
                        m.fromStaff === isStaff ? 'telemed-meet-chat-bubble--mine' : 'telemed-meet-chat-bubble--theirs'
                      }`}
                    >
                      <strong>{m.senderName}</strong>
                      {m.text}
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>
              <div className="telemed-meet-chat-compose">
                <input
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Type a message…"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSendChat();
                  }}
                />
                <button type="button" className="btn btn-primary btn-sm rounded-pill px-3" onClick={() => void handleSendChat()}>
                  Send
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      {notesOpen && notesPanel ? (
        <>
          <button
            type="button"
            className="telemed-meet-panel-backdrop"
            aria-label="Close notes"
            onClick={() => onNotesOpenChange?.(false)}
          />
          <aside className="telemed-meet-panel telemed-meet-panel--notes" role="dialog" aria-label="Visit notes">
            {notesPanel}
          </aside>
        </>
      ) : null}
    </div>
  );
}
