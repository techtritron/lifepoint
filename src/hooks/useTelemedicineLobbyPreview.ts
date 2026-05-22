'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export function useTelemedicineLobbyPreview() {
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopPreview = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setPreviewStream(null);
  }, []);

  const startPreview = useCallback(async () => {
    stopPreview();
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      streamRef.current = stream;
      setPreviewStream(stream);
      setMicOn(true);
      setCamOn(true);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Could not access camera or microphone';
      setError(msg);
    }
  }, [stopPreview]);

  const toggleMic = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    const next = !micOn;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicOn(next);
  }, [micOn]);

  const toggleCam = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    const next = !camOn;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamOn(next);
  }, [camOn]);

  useEffect(() => {
    void startPreview();
    return () => stopPreview();
  }, [startPreview, stopPreview]);

  return {
    previewStream,
    micOn,
    camOn,
    error,
    startPreview,
    stopPreview,
    toggleMic,
    toggleCam,
  };
}
