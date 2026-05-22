'use client';

import { useEffect, useRef } from 'react';

export function TelemedicineVideoAttachment({
  stream,
  muted,
  className,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    return () => {
      el.srcObject = null;
    };
  }, [stream]);

  return <video ref={ref} autoPlay playsInline muted={!!muted} className={className} />;
}
