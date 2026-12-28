/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Creates a clean playable WAV Data URL with a warm melodic tone (for demo/fallback audio).
 * This ensures test recordings play real sound even without an external server or upload.
 */
export function generateMelodicToneDataUrl(durationSeconds = 3, freq = 440): string {
  const sampleRate = 8000;
  const numSamples = sampleRate * durationSeconds;
  const buffer = new Uint8Array(44 + numSamples);

  // RIFF header
  buffer.set([0x52, 0x49, 0x46, 0x46], 0); // "RIFF"
  const fileSize = 36 + numSamples;
  buffer[4] = fileSize & 0xff;
  buffer[5] = (fileSize >> 8) & 0xff;
  buffer[6] = (fileSize >> 16) & 0xff;
  buffer[7] = (fileSize >> 24) & 0xff;

  buffer.set([0x57, 0x41, 0x56, 0x45], 8); // "WAVE"
  buffer.set([0x66, 0x6d, 0x74, 0x20], 12); // "fmt "
  buffer.set([16, 0, 0, 0], 16); // Subchunk1Size (16 for PCM)
  buffer.set([1, 0], 20); // AudioFormat (1 = PCM)
  buffer.set([1, 0], 22); // NumChannels (1 = Mono)

  // SampleRate (8000)
  buffer[24] = sampleRate & 0xff;
  buffer[25] = (sampleRate >> 8) & 0xff;
  buffer[26] = (sampleRate >> 16) & 0xff;
  buffer[27] = (sampleRate >> 24) & 0xff;

  // ByteRate (8000 * 1 * 1 = 8000)
  buffer[28] = sampleRate & 0xff;
  buffer[29] = (sampleRate >> 8) & 0xff;
  buffer[30] = (sampleRate >> 16) & 0xff;
  buffer[31] = (sampleRate >> 24) & 0xff;

  buffer.set([1, 0], 32); // BlockAlign
  buffer.set([8, 0], 34); // BitsPerSample (8)

  buffer.set([0x64, 0x61, 0x74, 0x61], 36); // "data"
  buffer[40] = numSamples & 0xff;
  buffer[41] = (numSamples >> 8) & 0xff;
  buffer[42] = (numSamples >> 16) & 0xff;
  buffer[43] = (numSamples >> 24) & 0xff;

  // Generate pleasant chime tone with envelope fade out
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.exp(-1.5 * t); // smooth decay
    // Chord frequencies
    const wave = 
      0.5 * Math.sin(2 * Math.PI * freq * t) + 
      0.3 * Math.sin(2 * Math.PI * (freq * 1.25) * t) + 
      0.2 * Math.sin(2 * Math.PI * (freq * 1.5) * t);
    
    const sample = Math.floor(128 + 100 * wave * envelope);
    buffer[44 + i] = Math.max(0, Math.min(255, sample));
  }

  // Convert to Base64 data URL
  let binary = '';
  const len = buffer.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(buffer[i]);
  }
  return 'data:audio/wav;base64,' + btoa(binary);
}
