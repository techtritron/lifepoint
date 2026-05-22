/** Stable RTC room per booking (patient + clinician must use the same id). */
export function telemedicineRtcRoomIdForBooking(bookingId: string): string {
  return `tm-b-${String(bookingId).trim()}`;
}

/** @deprecated Legacy token-based room — prefer telemedicineRtcRoomIdForBooking */
export function telemedicineRtcRoomId(joinToken: string): string {
  return `tm-${joinToken.replace(/[^a-f0-9]/gi, '').toLowerCase()}`;
}
