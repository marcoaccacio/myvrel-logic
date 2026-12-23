// SPDX-License-Identifier: AGPL-3.0-only
// Amostras de -1 a 1 -> arquivo WAV mono de 16 bits.
export function paraWav(amostras, taxa) {
  const bytes = new Uint8Array(44 + amostras.length * 2);
  const v = new DataView(bytes.buffer);
  const ascii = (i, texto) => [...texto].forEach((c, k) => v.setUint8(i + k, c.charCodeAt(0)));
  ascii(0, 'RIFF');
  v.setUint32(4, bytes.length - 8, true);
  ascii(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // um canal
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, amostras.length * 2, true);
  for (let i = 0; i < amostras.length; i++) {
    const x = Math.max(-1, Math.min(1, amostras[i] || 0));
    v.setInt16(44 + i * 2, Math.round(x < 0 ? x * 32768 : x * 32767), true);
  }
  return bytes;
}
