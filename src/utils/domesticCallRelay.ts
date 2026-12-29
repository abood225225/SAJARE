/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Self-Hosted Encrypted Domestic Call Relay (runs 100% over HTTPS port 443
 * on the user's own Iranian PHP host — zero Google/Cloudflare STUN, zero VPN!).
 *
 * Audio: 8 kHz mono G.711 µ-law PCM (~8 KB/s) played via Web Audio API.
 *        Works identically across Android Chrome, iOS Safari, Desktop Chrome/Firefox.
 * Video: 240×180 JPEG frames (~4 FPS, ~20–28 KB/s) rendered to canvas/img.
 * Security: Every packet is encrypted client-side with AES-256-GCM using an
 *           ephemeral ECDH P-256 call session key (the host never sees or hears the call!).
 */

import {
  decryptBytesWithKey,
  encryptBytesWithKey,
} from './chatE2ee';

const TARGET_SAMPLE_RATE = 8000;
const CHUNK_FLUSH_MS = 220;
const VIDEO_WIDTH = 240;
const VIDEO_HEIGHT = 180;
const PULL_INTERVAL_MS = 240;
const INFLIGHT_WATCHDOG_MS = 4000;

// G.711 µ-law encoding/decoding (universal, tiny, zero codec mismatch)
function linearToMulaw(sample: number): number {
  const MAX = 0x1fff;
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
  const mulawByte = ~(sign | (exponent << 4) | mantissa) & 0xff;
  return MAX >= 0 ? mulawByte : mulawByte;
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

function decodeMulawToFloat32(bytes: Uint8Array): Float32Array {
  const out = new Float32Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = mulawToLinear(bytes[i]);
  }
  return out;
}

export interface RelayPacket {
  seq: number;
  iv: string;
  /** Encrypted audio bytes (base64url) */
  a?: string;
  /** Encrypted JPEG video frame (base64url) */
  v?: string;
}

export interface DomesticRelayCallbacks {
  pushPacket: (packet: RelayPacket) => Promise<void>;
  pullPackets: (afterSeq: number) => Promise<RelayPacket[]>;
  onRemoteVideoFrame?: (blobUrl: string) => void;
  onPacketActive?: () => void;
  isMicMuted: () => boolean;
  isCamOff: () => boolean;
}

export class DomesticCallRelaySession {
  private readonly aesKey: CryptoKey;
  private readonly isVideo: boolean;
  private readonly cb: DomesticRelayCallbacks;
  private readonly localStream: MediaStream;

  private stopped = false;
  private sendSeq = 0;
  private recvSeq = 0;
  private audioCtx: AudioContext | null = null;
  private captureNode: ScriptProcessorNode | null = null;
  private captureSource: MediaStreamAudioSourceNode | null = null;
  private muteGain: GainNode | null = null;
  private pendingMulawChunks: Uint8Array[] = [];
  private nextPlayTime = 0;

  private captureVideoEl: HTMLVideoElement | null = null;
  private captureCanvas: HTMLCanvasElement | null = null;
  private pendingVideoBytes: Uint8Array | null = null;
  private lastRemoteVideoUrl: string | null = null;

  private flushTimer: number | null = null;
  private videoTimer: number | null = null;
  private pullTimer: number | null = null;
  private pushInflight = false;
  private pullInflight = false;
  private pushInflightSince = 0;
  private pullInflightSince = 0;
  private smoothedRttMs = 350;
  private lastVideoCaptureAt = 0;

  constructor(params: {
    aesKey: CryptoKey;
    localStream: MediaStream;
    isVideo: boolean;
    callbacks: DomesticRelayCallbacks;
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

      // Capture mic -> downsample 8kHz -> G.711 µ-law buffer
      try {
        const audioTracks = this.localStream.getAudioTracks();
        if (audioTracks.length > 0) {
          const micStream = new MediaStream([audioTracks[0]]);
          const src = ctx.createMediaStreamSource(micStream);
          const proc = ctx.createScriptProcessor(2048, 1, 1);
          const zeroGain = ctx.createGain();
          zeroGain.gain.value = 0;

          proc.onaudioprocess = (ev) => {
            if (this.stopped || this.cb.isMicMuted()) return;
            const ch = ev.inputBuffer.getChannelData(0);
            const encoded = downsampleTo8kMulaw(ch, ctx.sampleRate);
            this.pendingMulawChunks.push(encoded);
            // Cap buffer to ~0.9s to minimize voice lag on weak links
            if (this.pendingMulawChunks.length > 8) {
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
        // Ignore capture failure; receive side still runs
      }
    }

    // Optional lightweight video frame grabber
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
    canvas.width = VIDEO_WIDTH;
    canvas.height = VIDEO_HEIGHT;
    this.captureCanvas = canvas;

    this.videoTimer = window.setInterval(() => {
      if (this.stopped || this.cb.isCamOff()) return;
      if (!this.captureVideoEl || !this.captureCanvas) return;
      if (this.captureVideoEl.readyState < 2) return;

      // Adapt video bitrate/FPS dynamically to measured Iranian network RTT (prioritize voice!)
      const rtt = this.smoothedRttMs;
      if (rtt > 1800) return; // Keep audio flowing uninterrupted during severe packet loss
      const minGapMs = rtt > 900 ? 650 : rtt > 450 ? 420 : 280;
      const now = Date.now();
      if (now - this.lastVideoCaptureAt < minGapMs) return;
      this.lastVideoCaptureAt = now;

      const targetW = rtt > 900 ? 160 : rtt > 450 ? 192 : VIDEO_WIDTH;
      const targetH = rtt > 900 ? 120 : rtt > 450 ? 144 : VIDEO_HEIGHT;
      const quality = rtt > 900 ? 0.24 : rtt > 450 ? 0.30 : 0.38;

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
              if (!this.stopped) {
                this.pendingVideoBytes = new Uint8Array(buf);
              }
            });
          },
          'image/jpeg',
          quality
        );
      } catch {
        // Ignore transient canvas capture errors
      }
    }, 180);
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
    const videoBytes = this.smoothedRttMs > 1800 ? null : this.pendingVideoBytes;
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

      if (videoBytes && videoBytes.byteLength > 0 && videoBytes.byteLength < 65000) {
        videoEncrypted = await encryptBytesWithKey(this.aesKey, videoBytes);
      }

      if (!audioEncrypted && !videoEncrypted) return;

      const seq = ++this.sendSeq;
      const packet: RelayPacket = {
        seq,
        iv: audioEncrypted ? audioEncrypted.iv : videoEncrypted!.iv,
        ...(audioEncrypted ? { a: `${audioEncrypted.iv}.${audioEncrypted.ct}` } : {}),
        ...(videoEncrypted ? { v: `${videoEncrypted.iv}.${videoEncrypted.ct}` } : {}),
      };
      await this.cb.pushPacket(packet);
      this.updateRtt(Date.now() - t0);
    } catch {
      this.updateRtt(Date.now() - t0 + 400);
      // Drop packet on transient network blip to stay real-time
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
      const packets = await this.cb.pullPackets(this.recvSeq);
      this.updateRtt(Date.now() - t0);
      if (this.stopped || !Array.isArray(packets) || packets.length === 0) return;

      let latestVideo: string | null = null;
      for (const pkt of packets) {
        if (!pkt || typeof pkt.seq !== 'number') continue;
        if (pkt.seq > this.recvSeq) this.recvSeq = pkt.seq;
        this.cb.onPacketActive?.();

        if (pkt.a && typeof pkt.a === 'string') {
          const dot = pkt.a.indexOf('.');
          if (dot > 0) {
            try {
              const plain = await decryptBytesWithKey(
                this.aesKey,
                pkt.a.slice(0, dot),
                pkt.a.slice(dot + 1)
              );
              this.playMulawAudio(plain);
            } catch {
              // Ignore undecryptable packet
            }
          }
        }
        if (pkt.v && typeof pkt.v === 'string') {
          latestVideo = pkt.v;
        }
      }

      // Render only the newest video frame to stay low-latency
      if (latestVideo && this.cb.onRemoteVideoFrame) {
        const dot = latestVideo.indexOf('.');
        if (dot > 0) {
          try {
            const plainJpg = await decryptBytesWithKey(
              this.aesKey,
              latestVideo.slice(0, dot),
              latestVideo.slice(dot + 1)
            );
            const copy = new Uint8Array(plainJpg.byteLength);
            copy.set(plainJpg);
            const blob = new Blob([copy.buffer], { type: 'image/jpeg' });
            const objUrl = URL.createObjectURL(blob);
            if (this.lastRemoteVideoUrl) {
              URL.revokeObjectURL(this.lastRemoteVideoUrl);
            }
            this.lastRemoteVideoUrl = objUrl;
            this.cb.onRemoteVideoFrame(objUrl);
          } catch {
            // Ignore undecryptable frame
          }
        }
      }
    } catch {
      // Ignore transient pull failure
    } finally {
      this.pullInflight = false;
    }
  }

  private playMulawAudio(mulawBytes: Uint8Array): void {
    const ctx = this.audioCtx;
    if (!ctx || ctx.state === 'closed' || mulawBytes.byteLength === 0) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const samples = decodeMulawToFloat32(mulawBytes);
    const buffer = ctx.createBuffer(1, samples.length, TARGET_SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    if (this.nextPlayTime < now || this.nextPlayTime > now + 0.9) {
      this.nextPlayTime = now + 0.06;
    }
    src.start(this.nextPlayTime);
    this.nextPlayTime += buffer.duration;
  }

  public stop(): void {
    this.stopped = true;
    if (this.flushTimer !== null) {
      window.clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.videoTimer !== null) {
      window.clearInterval(this.videoTimer);
      this.videoTimer = null;
    }
    if (this.pullTimer !== null) {
      window.clearInterval(this.pullTimer);
      this.pullTimer = null;
    }
    if (this.captureNode) {
      try {
        this.captureNode.onaudioprocess = null;
        this.captureNode.disconnect();
      } catch {}
      this.captureNode = null;
    }
    if (this.captureSource) {
      try {
        this.captureSource.disconnect();
      } catch {}
      this.captureSource = null;
    }
    if (this.muteGain) {
      try {
        this.muteGain.disconnect();
      } catch {}
      this.muteGain = null;
    }
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {}
      this.audioCtx = null;
    }
    if (this.captureVideoEl) {
      try {
        this.captureVideoEl.srcObject = null;
      } catch {}
      this.captureVideoEl = null;
    }
    this.captureCanvas = null;
    if (this.lastRemoteVideoUrl) {
      URL.revokeObjectURL(this.lastRemoteVideoUrl);
      this.lastRemoteVideoUrl = null;
    }
    this.pendingMulawChunks = [];
    this.pendingVideoBytes = null;
  }
}
