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
    if (!stream) {
      el.srcObject = null;
      return;
    }
    el.srcObject = stream;
    void el.play().catch(() => {
      /* autoplay policy — user gesture usually already granted for getUserMedia */
    });
    return () => {
      el.srcObject = null;
    };
  }, [stream]);

  return <video ref={ref} autoPlay playsInline muted={!!muted} className={className} />;
}
