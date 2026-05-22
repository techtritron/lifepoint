/** Stable Jitsi room id derived from booking join token (hex). */
export function telemedicineJitsiRoomName(joinToken: string): string {
  const safe = joinToken.replace(/[^a-f0-9]/gi, '').slice(0, 48);
  return `LifePointTelemed-${safe}`;
}

export function telemedicineJitsiMeetUrl(roomName: string, displayName?: string): string {
  const base = (process.env.NEXT_PUBLIC_JITSI_BASE || 'https://meet.jit.si').replace(/\/$/, '');
  const room = encodeURIComponent(roomName);
  const hash = new URLSearchParams();
  hash.set('config.prejoinPageEnabled', 'false');
  if (displayName) hash.set('userInfo.displayName', displayName);
  return `${base}/${room}#${hash.toString()}`;
}
