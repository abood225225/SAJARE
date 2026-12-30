/**
 * Multi-party Encrypted Domestic Group Call Relay (HTTPS port 443 over the
 * user's Iranian PHP host — works without VPN!).
 *
 * Audio: 8 kHz mono G.711 µ-law PCM (~8 KB/s) decoded per peer onto separate
 *        Web Audio scheduling queues so multiple participants can speak together.
 * Video: adaptive 192×144 → 128×96 JPEG snapshots per participant.
 * Security: Every packet is encrypted client-side with AES-256-GCM using the
 *           group call's ephemeral mediaKey.
 */

import { decryptBytesWithKey, encryptBytesWithKey } from './chatE2ee';
import type { GroupRelayWirePacket } from './groupCallService';

const TARGET_SAMPLE_RATE = 8000;
const CHUNK_FLUSH_MS = 240;
const PULL_INTERVAL_MS = 260;
const INFLIGHT_WATCHDOG_MS = 4000;

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function importGroupMediaAesKey(mediaKeyB64u: string): Promise<CryptoKey | null> {
  try {
    if (!mediaKeyB64u || !window.crypto?.subtle) return null;
    const raw = base64UrlToBytes(mediaKeyB64u);
    if (raw.byteLength < 16) return null;
    const keyBuf = new ArrayBuffer(32);
    new Uint8Array(keyBuf).set(raw.subarray(0, 32));
    return await window.crypto.subtle.importKey(
      'raw',
      keyBuf,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );
  } catch {
    return null;
  }
}

function linearToMulaw(sample: number): number {
  const BIAS = 0x84;
  let pcm = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)));
  let sign = 0;
  if (pcm < 0) {
    sign = 0x80;
    pcm = -pcm;
  }
  if (pcm > 32635) pcm = 32635;
  pcm += BIAS;
  let exponent = 7;
  for (let mask = 0x4000; (pcm & mask) === 0 && exponent > 0; mask >>= 1) {
    exponent--;
  }
  const mantissa = (pcm >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

function mulawToLinear(mulaw: number): number {
  const m = ~mulaw & 0xff;
  const sign = m & 0x80;
  const exponent = (m >> 4) & 0x07;
  const mantissa = m & 0x0f;
  let sample = ((mantissa << 3) + 0x84) << exponent;
  sample -= 0x84;
  const signed = sign ? -sample : sample;
  return Math.max(-1, Math.min(1, signed / 32768));
}

function downsampleTo8kMulaw(input: Float32Array, inputRate: number): Uint8Array {
  if (inputRate <= TARGET_SAMPLE_RATE) {
    const out = new Uint8Array(input.length);
    for (let i = 0; i < input.length; i++) out[i] = linearToMulaw(input[i]);
    return out;
  }
  const ratio = inputRate / TARGET_SAMPLE_RATE;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Uint8Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    out[i] = linearToMulaw(count > 0 ? sum / count : 0);
  }
  return out;
}

function decodeMulawToFloat32(bytes: Uint8Array): { samples: Float32Array; energy: number } {
  const samples = new Float32Array(bytes.length);
  let sumSq = 0;
  for (let i = 0; i < bytes.length; i++) {
    const s = mulawToLinear(bytes[i]);
    samples[i] = s;
    sumSq += s * s;
  }
  const energy = bytes.length > 0 ? Math.sqrt(sumSq / bytes.length) : 0;
  return { samples, energy };
}

export interface GroupDomesticRelayCallbacks {
  pushPacket: (packet: { seq: number; iv: string; a?: string; v?: string }) => Promise<void>;
  pullPackets: (afterMap: Record<string, number>) => Promise<GroupRelayWirePacket[]>;
  onPeerVideoFrame: (peerId: string, blobUrl: string) => void;
  onPeerSpeaking: (peerId: string, active: boolean) => void;
  onLocalSpeaking?: (active: boolean) => void;
  isMicMuted: () => boolean;
  isCamOff: () => boolean;
}

export class GroupDomesticRelaySession {
  private readonly aesKey: CryptoKey;
  private readonly isVideo: boolean;
  private readonly cb: GroupDomesticRelayCallbacks;
  private readonly localStream: MediaStream;

  private stopped = false;
  private sendSeq = 0;
  private recvSeqMap: Record<string, number> = {};
  private peerNextPlayTime: Record<string, number> = {};
  private peerVideoUrls: Record<string, string> = {};
  private peerSpeakTimers: Record<string, number> = {};

  private audioCtx: AudioContext | null = null;
  private captureNode: ScriptProcessorNode | null = null;
  private captureSource: MediaStreamAudioSourceNode | null = null;
  private muteGain: GainNode | null = null;
  private pendingMulawChunks: Uint8Array[] = [];

  private captureVideoEl: HTMLVideoElement | null = null;
  private captureCanvas: HTMLCanvasElement | null = null;
  private pendingVideoBytes: Uint8Array | null = null;
  private flushTimer: number | null = null;
  private videoTimer: number | null = null;
  private pullTimer: number | null = null;
  private pushInflight = false;
  private pullInflight = false;
  private pushInflightSince = 0;
  private pullInflightSince = 0;
  private smoothedRttMs = 380;
  private lastVideoCaptureAt = 0;
  private lastLocalSpeakState = false;

  constructor(params: {
    aesKey: CryptoKey;
    localStream: MediaStream;
    isVideo: boolean;
    callbacks: GroupDomesticRelayCallbacks;
  }) {
    this.aesKey = params.aesKey;
    this.localStream = params.localStream;
    this.isVideo = params.isVideo;
    this.cb = params.callbacks;
  }

  public start(): void {
    if (this.stopped) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      this.audioCtx = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      try {
        const audioTracks = this.localStream.getAudioTracks();
        if (audioTracks.length > 0) {
          const micStream = new MediaStream([audioTracks[0]]);
          const src = ctx.createMediaStreamSource(micStream);
          const proc = ctx.createScriptProcessor(2048, 1, 1);
          const zeroGain = ctx.createGain();
          zeroGain.gain.value = 0;

          proc.onaudioprocess = (ev) => {
            if (this.stopped || this.cb.isMicMuted()) {
              if (this.lastLocalSpeakState) {
                this.lastLocalSpeakState = false;
                this.cb.onLocalSpeaking?.(false);
              }
              return;
            }
            const ch = ev.inputBuffer.getChannelData(0);
            let sumSq = 0;
            for (let i = 0; i < ch.length; i += 4) sumSq += ch[i] * ch[i];
            const rms = Math.sqrt(sumSq / Math.max(1, ch.length / 4));
            const isSpeaking = rms > 0.032;
            if (isSpeaking !== this.lastLocalSpeakState) {
              this.lastLocalSpeakState = isSpeaking;
              this.cb.onLocalSpeaking?.(isSpeaking);
            }
            const encoded = downsampleTo8kMulaw(ch, ctx.sampleRate);
            this.pendingMulawChunks.push(encoded);
            if (this.pendingMulawChunks.length > 7) {
              this.pendingMulawChunks.shift();
            }
          };

          src.connect(proc);
          proc.connect(zeroGain);
          zeroGain.connect(ctx.destination);
          this.captureSource = src;
          this.captureNode = proc;
          this.muteGain = zeroGain;
        }
      } catch {
        // Receive side continues even if mic capture fails
      }
    }

    if (this.isVideo) {
      this.startVideoCapture(this.localStream);
    }

    this.flushTimer = window.setInterval(() => {
      void this.flushOutgoing();
    }, CHUNK_FLUSH_MS);

    this.pullTimer = window.setInterval(() => {
      void this.pullIncoming();
    }, PULL_INTERVAL_MS);
  }

  public updateLocalStream(nextStream: MediaStream): void {
    if (this.isVideo && this.captureVideoEl) {
      this.captureVideoEl.srcObject = nextStream;
      void this.captureVideoEl.play().catch(() => {});
    }
  }

  private startVideoCapture(stream: MediaStream): void {
    const videoEl = document.createElement('video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.srcObject = stream;
    void videoEl.play().catch(() => {});
    this.captureVideoEl = videoEl;

    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 144;
    this.captureCanvas = canvas;

    this.videoTimer = window.setInterval(() => {
      if (this.stopped || this.cb.isCamOff()) return;
      if (!this.captureVideoEl || !this.captureCanvas) return;
      if (this.captureVideoEl.readyState < 2) return;

      const rtt = this.smoothedRttMs;
      if (rtt > 1900) return;
      const minGapMs = rtt > 900 ? 850 : rtt > 450 ? 560 : 400;
      const now = Date.now();
      if (now - this.lastVideoCaptureAt < minGapMs) return;
      this.lastVideoCaptureAt = now;

      const targetW = rtt > 900 ? 128 : rtt > 450 ? 160 : 192;
      const targetH = rtt > 900 ? 96 : rtt > 450 ? 120 : 144;
      const quality = rtt > 900 ? 0.25 : rtt > 450 ? 0.3 : 0.36;

      if (this.captureCanvas.width !== targetW || this.captureCanvas.height !== targetH) {
        this.captureCanvas.width = targetW;
        this.captureCanvas.height = targetH;
      }

      const ctx = this.captureCanvas.getContext('2d');
      if (!ctx) return;
      try {
        ctx.drawImage(this.captureVideoEl, 0, 0, targetW, targetH);
        this.captureCanvas.toBlob(
          (blob) => {
            if (!blob || this.stopped) return;
            void blob.arrayBuffer().then((buf) => {
              if (!this.stopped) this.pendingVideoBytes = new Uint8Array(buf);
            });
          },
          'image/jpeg',
          quality
        );
      } catch {
        // Ignore transient canvas errors
      }
    }, 220);
  }

  private updateRtt(sampleMs: number): void {
    const clamped = Math.max(40, Math.min(3500, sampleMs));
    this.smoothedRttMs = this.smoothedRttMs * 0.72 + clamped * 0.28;
  }

  private async flushOutgoing(): Promise<void> {
    if (this.stopped) return;
    if (this.pushInflight) {
      if (Date.now() - this.pushInflightSince > INFLIGHT_WATCHDOG_MS) {
        this.pushInflight = false;
      } else {
        return;
      }
    }

    const chunks = this.pendingMulawChunks.splice(0, this.pendingMulawChunks.length);
    const videoBytes = this.smoothedRttMs > 1900 ? null : this.pendingVideoBytes;
    this.pendingVideoBytes = null;
    if (chunks.length === 0 && !videoBytes) return;

    this.pushInflight = true;
    this.pushInflightSince = Date.now();
    const t0 = Date.now();
    try {
      let audioEncrypted: { iv: string; ct: string } | null = null;
      let videoEncrypted: { iv: string; ct: string } | null = null;

      if (chunks.length > 0) {
        const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
        const merged = new Uint8Array(total);
        let offset = 0;
        for (const c of chunks) {
          merged.set(c, offset);
          offset += c.byteLength;
        }
        audioEncrypted = await encryptBytesWithKey(this.aesKey, merged);
      }
      if (videoBytes && videoBytes.byteLength > 0 && videoBytes.byteLength < 55000) {
        videoEncrypted = await encryptBytesWithKey(this.aesKey, videoBytes);
      }
      if (!audioEncrypted && !videoEncrypted) return;

      const seq = ++this.sendSeq;
      await this.cb.pushPacket({
        seq,
        iv: audioEncrypted ? audioEncrypted.iv : videoEncrypted!.iv,
        ...(audioEncrypted ? { a: `${audioEncrypted.iv}.${audioEncrypted.ct}` } : {}),
        ...(videoEncrypted ? { v: `${videoEncrypted.iv}.${videoEncrypted.ct}` } : {}),
      });
      this.updateRtt(Date.now() - t0);
    } catch {
      this.updateRtt(Date.now() - t0 + 350);
    } finally {
      this.pushInflight = false;
    }
  }

  private async pullIncoming(): Promise<void> {
    if (this.stopped) return;
    if (this.pullInflight) {
      if (Date.now() - this.pullInflightSince > INFLIGHT_WATCHDOG_MS) {
        this.pullInflight = false;
      } else {
        return;
      }
    }

    this.pullInflight = true;
    this.pullInflightSince = Date.now();
    const t0 = Date.now();
    try {
      const packets = await this.cb.pullPackets(this.recvSeqMap);
      this.updateRtt(Date.now() - t0);
      if (this.stopped || !Array.isArray(packets) || packets.length === 0) return;

      const latestVideoByPeer: Record<string, string> = {};
      for (const pkt of packets) {
        if (!pkt || !pkt.fromId || typeof pkt.seq !== 'number') continue;
        const prev = this.recvSeqMap[pkt.fromId] || 0;
        if (pkt.seq > prev) this.recvSeqMap[pkt.fromId] = pkt.seq;

        if (pkt.a && typeof pkt.a === 'string') {
          const dot = pkt.a.indexOf('.');
          if (dot > 0) {
            try {
              const plain = await decryptBytesWithKey(
                this.aesKey,
                pkt.a.slice(0, dot),
                pkt.a.slice(dot + 1)
              );
              this.playPeerMulawAudio(pkt.fromId, plain);
            } catch {
              // Ignore undecryptable packet
            }
          }
        }
        if (pkt.v && typeof pkt.v === 'string') {
          latestVideoByPeer[pkt.fromId] = pkt.v;
        }
      }

      for (const [peerId, encV] of Object.entries(latestVideoByPeer)) {
        const dot = encV.indexOf('.');
        if (dot <= 0) continue;
        try {
          const plain = await decryptBytesWithKey(
            this.aesKey,
            encV.slice(0, dot),
            encV.slice(dot + 1)
          );
          const frameCopy = new Uint8Array(plain.byteLength);
          frameCopy.set(plain);
          const blob = new Blob([frameCopy], { type: 'image/jpeg' });
          const nextUrl = URL.createObjectURL(blob);
          const prevUrl = this.peerVideoUrls[peerId];
          this.peerVideoUrls[peerId] = nextUrl;
          if (prevUrl) URL.revokeObjectURL(prevUrl);
          this.cb.onPeerVideoFrame(peerId, nextUrl);
        } catch {
          // Ignore invalid video frame
        }
      }
    } catch {
      this.updateRtt(Date.now() - t0 + 350);
    } finally {
      this.pullInflight = false;
    }
  }

  private playPeerMulawAudio(peerId: string, bytes: Uint8Array): void {
    const ctx = this.audioCtx;
    if (!ctx || bytes.length === 0) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const { samples, energy } = decodeMulawToFloat32(bytes);
    if (energy > 0.035) {
      this.cb.onPeerSpeaking(peerId, true);
      if (this.peerSpeakTimers[peerId]) {
        window.clearTimeout(this.peerSpeakTimers[peerId]);
      }
      this.peerSpeakTimers[peerId] = window.setTimeout(() => {
        if (!this.stopped) this.cb.onPeerSpeaking(peerId, false);
      }, 650);
    }

    const buffer = ctx.createBuffer(1, samples.length, TARGET_SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    const prevEnd = this.peerNextPlayTime[peerId] || 0;
    const startAt = prevEnd < now + 0.02 || prevEnd > now + 1.0 ? now + 0.05 : prevEnd;
    src.start(startAt);
    this.peerNextPlayTime[peerId] = startAt + buffer.duration;
  }

  public stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    if (this.flushTimer !== null) window.clearInterval(this.flushTimer);
    if (this.videoTimer !== null) window.clearInterval(this.videoTimer);
    if (this.pullTimer !== null) window.clearInterval(this.pullTimer);
    this.flushTimer = null;
    this.videoTimer = null;
    this.pullTimer = null;

    Object.values(this.peerSpeakTimers).forEach((t) => window.clearTimeout(t));
    this.peerSpeakTimers = {};

    Object.values(this.peerVideoUrls).forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {
        // ignore
      }
    });
    this.peerVideoUrls = {};

    try {
      this.captureNode?.disconnect();
      this.captureSource?.disconnect();
      this.muteGain?.disconnect();
    } catch {
      // ignore
    }
    this.captureNode = null;
    this.captureSource = null;
    this.muteGain = null;

    if (this.captureVideoEl) {
      try {
        this.captureVideoEl.srcObject = null;
      } catch {
        // ignore
      }
      this.captureVideoEl = null;
    }
    this.captureCanvas = null;

    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // ignore
      }
      this.audioCtx = null;
    }
  }
}
