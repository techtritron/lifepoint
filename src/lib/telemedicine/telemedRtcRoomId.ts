/** Room id for telemedicine WebRTC signals (matches confirmed booking join token). */
export function telemedicineRtcRoomId(joinToken: string): string {
  return `tm-${joinToken.replace(/[^a-f0-9]/gi, '').toLowerCase()}`;
}
