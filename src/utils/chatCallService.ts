import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { ChatCallKind, ChatCallRelayMode, ChatCallSession, ChatCallStatus } from '../types';
import { getStoredChatSession, isPhpChatBackendActive } from './chatService';
import { buildPhpRelayApiUrl } from './platformApi';

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.cloudflare.com:3478'] },
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
];

let ringtoneAudioCtx: AudioContext | null = null;
let ringtoneTimer: number | null = null;
let vibrationTimer: number | null = null;

export interface CallIceConfigResult {
  iceServers: RTCIceServer[];
  callRelayMode: ChatCallRelayMode;
}

export interface CallRelayWirePacket {
  seq: number;
  iv: string;
  a?: string;
  v?: string;
  ts?: number;
}

function getChatToken(): string {
  return getStoredChatSession()?.token || '';
}

async function phpCallRequest(
  action: string,
  options: {
    method?: 'GET' | 'POST';
    body?: Record<string, unknown>;
    params?: Record<string, string | number>;
    timeoutMs?: number;
    keepalive?: boolean;
  } = {}
): Promise<{ res: Response; data: Record<string, any> | null }> {
  const token = getChatToken();
  const headers: Record<string, string> = {};
  if (options.body) headers['Content-Type'] = 'application/json';
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    headers['X-Auth-Token'] = token;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 6000);
  try {
    const res = await fetch(buildPhpRelayApiUrl(action, options.params), {
      method: options.method || (options.body ? 'POST' : 'GET'),
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
      keepalive: options.keepalive,
      signal: controller.signal,
    });
    let data: Record<string, any> | null = null;
    try {
      const txt = (await res.text()).trim();
      if (txt && !txt.startsWith('<')) data = JSON.parse(txt);
    } catch {
      data = null;
    }
    return { res, data };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchCallIceConfig(): Promise<CallIceConfigResult> {
  if (isPhpChatBackendActive()) {
    try {
      const { res, data } = await phpCallRequest('chat_call_ice_config', { method: 'GET' });
      if (res.ok && data?.ok) {
        const mode: ChatCallRelayMode =
          data.callRelayMode === 'domestic_host' || data.callRelayMode === 'webrtc'
            ? data.callRelayMode
            : 'auto';
        const servers =
          Array.isArray(data.iceServers) && data.iceServers.length > 0
            ? (data.iceServers as RTCIceServer[])
            : DEFAULT_ICE_SERVERS;
        return { iceServers: servers, callRelayMode: mode };
      }
    } catch {
      // Fallback to default STUN + auto relay
    }
  }
  return { iceServers: DEFAULT_ICE_SERVERS, callRelayMode: 'auto' };
}

export async function fetchCallIceServers(): Promise<RTCIceServer[]> {
  const cfg = await fetchCallIceConfig();
  return cfg.iceServers;
}

export function subscribeToMyCalls(
  profileId: string,
  onUpdate: (calls: ChatCallSession[]) => void,
  intervalMs = 2500
): () => void {
  if (isPhpChatBackendActive()) {
    let cancelled = false;
    const poll = async () => {
      if (cancelled || !getChatToken()) return;
      if (typeof document !== 'undefined' && document.hidden && intervalMs >= 2500) return;
      try {
        const { res, data } = await phpCallRequest('chat_call_poll', { method: 'GET' });
        if (!cancelled && res.ok && data?.ok && Array.isArray(data.calls)) {
          onUpdate(data.calls as ChatCallSession[]);
        }
      } catch {
        // Ignore transient polling errors
      }
    };
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, intervalMs);
    const onVis = () => {
      if (!cancelled && !document.hidden) void poll();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }

  // Firestore fallback mode (preview / non-PHP host)
  const callsMap = new Map<string, ChatCallSession>();
  const emit = () => {
    const now = Date.now();
    const list = Array.from(callsMap.values()).filter((c) => {
      const upd = Date.parse(c.updatedAt || c.createdAt || '') || 0;
      if (c.status === 'ringing' || c.status === 'active') return now - upd < 1800000;
      return now - upd < 18000;
    });
    list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    onUpdate(list);
  };

  const qCaller = query(collection(db, 'chat_calls'), where('callerId', '==', profileId));
  const qCallee = query(collection(db, 'chat_calls'), where('calleeId', '==', profileId));

  const unsub1 = onSnapshot(
    qCaller,
    (snap) => {
      for (const docSnap of snap.docs) {
        callsMap.set(docSnap.id, { ...(docSnap.data() as ChatCallSession), id: docSnap.id });
      }
      emit();
    },
    () => {}
  );
  const unsub2 = onSnapshot(
    qCallee,
    (snap) => {
      for (const docSnap of snap.docs) {
        callsMap.set(docSnap.id, { ...(docSnap.data() as ChatCallSession), id: docSnap.id });
      }
      emit();
    },
    () => {}
  );
  return () => {
    unsub1();
    unsub2();
  };
}

export async function startOutgoingCallApi(params: {
  roomId: string;
  kind: ChatCallKind;
  offerSdp: string;
  callerCandidates: string[];
  callerId: string;
  callerName: string;
  calleeId: string;
  calleeName: string;
  relayMode?: 'webrtc' | 'php-https';
  callerE2eePub?: string;
}): Promise<{ ok: boolean; call?: ChatCallSession; busy?: boolean; error?: string }> {
  if (isPhpChatBackendActive()) {
    const { res, data } = await phpCallRequest('chat_call_start', {
      method: 'POST',
      body: {
        roomId: params.roomId,
        kind: params.kind,
        offerSdp: params.offerSdp,
        callerCandidates: params.callerCandidates,
        relayMode: params.relayMode || 'webrtc',
        callerE2eePub: params.callerE2eePub || '',
      },
    });
    if (!res.ok || !data?.ok || !data?.call) {
      return {
        ok: false,
        busy: Boolean(data?.busy),
        error: String(data?.error || 'برقراری تماس انجام نشد.'),
      };
    }
    return { ok: true, call: data.call as ChatCallSession };
  }

  const nowIso = new Date().toISOString();
  const callId = `call_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const callDoc: ChatCallSession = {
    id: callId,
    roomId: params.roomId,
    kind: params.kind,
    status: 'ringing',
    callerId: params.callerId,
    callerName: params.callerName,
    calleeId: params.calleeId,
    calleeName: params.calleeName,
    offerSdp: params.offerSdp,
    callerCandidates: params.callerCandidates,
    calleeCandidates: [],
    relayMode: params.relayMode || 'webrtc',
    ...(params.callerE2eePub ? { callerE2eePub: params.callerE2eePub } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await setDoc(doc(db, 'chat_calls', callId), callDoc);
  return { ok: true, call: callDoc };
}

export async function answerIncomingCallApi(params: {
  callId: string;
  answerSdp: string;
  calleeCandidates: string[];
  relayMode?: 'webrtc' | 'php-https';
  calleeE2eePub?: string;
}): Promise<{ ok: boolean; call?: ChatCallSession; error?: string }> {
  if (isPhpChatBackendActive()) {
    const { res, data } = await phpCallRequest('chat_call_answer', {
      method: 'POST',
      body: {
        callId: params.callId,
        answerSdp: params.answerSdp,
        calleeCandidates: params.calleeCandidates,
        ...(params.relayMode ? { relayMode: params.relayMode } : {}),
        ...(params.calleeE2eePub ? { calleeE2eePub: params.calleeE2eePub } : {}),
      },
    });
    if (!res.ok || !data?.ok || !data?.call) {
      return { ok: false, error: String(data?.error || 'پاسخ به تماس ناموفق بود.') };
    }
    return { ok: true, call: data.call as ChatCallSession };
  }

  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'chat_calls', params.callId), {
    status: 'active',
    answerSdp: params.answerSdp,
    calleeCandidates: params.calleeCandidates,
    ...(params.relayMode ? { relayMode: params.relayMode } : {}),
    ...(params.calleeE2eePub ? { calleeE2eePub: params.calleeE2eePub } : {}),
    answeredAt: nowIso,
    updatedAt: nowIso,
  });
  const snap = await getDoc(doc(db, 'chat_calls', params.callId));
  return { ok: true, call: snap.data() as ChatCallSession };
}

export async function switchCallToDomesticRelayApi(
  callId: string,
  e2eePub?: string
): Promise<{ ok: boolean; call?: ChatCallSession; error?: string }> {
  if (!callId) return { ok: false, error: 'شناسه تماس نامعتبر است.' };
  if (isPhpChatBackendActive()) {
    const { res, data } = await phpCallRequest('chat_call_switch_relay', {
      method: 'POST',
      body: {
        callId,
        ...(e2eePub ? { e2eePub } : {}),
      },
    });
    if (!res.ok || !data?.ok) {
      return { ok: false, error: String(data?.error || 'فعال‌سازی هاست داخلی انجام نشد.') };
    }
    return { ok: true, call: data.call as ChatCallSession | undefined };
  }
  return { ok: false, error: 'انتقال تماس روی هاست داخلی فقط روی هاست PHP فعال است.' };
}

export async function pushCallRelayPacketApi(
  callId: string,
  packet: CallRelayWirePacket
): Promise<{ ok: boolean; seq?: number }> {
  if (!callId || !isPhpChatBackendActive() || !packet.seq) return { ok: false };
  try {
    const { res, data } = await phpCallRequest('chat_call_relay_push', {
      method: 'POST',
      timeoutMs: 3200,
      body: {
        callId,
        seq: packet.seq,
        iv: packet.iv,
        ...(packet.a ? { a: packet.a } : {}),
        ...(packet.v ? { v: packet.v } : {}),
      },
    });
    if (res.ok && data?.ok) {
      return { ok: true, seq: typeof data.seq === 'number' ? data.seq : packet.seq };
    }
  } catch {
    // Ignore transient packet drop
  }
  return { ok: false };
}

export async function pullCallRelayPacketsApi(
  callId: string,
  afterSeq: number
): Promise<{ ok: boolean; packets: CallRelayWirePacket[]; callStatus?: string }> {
  if (!callId || !isPhpChatBackendActive()) return { ok: false, packets: [] };
  try {
    const { res, data } = await phpCallRequest('chat_call_relay_pull', {
      method: 'GET',
      timeoutMs: 3200,
      params: { callId, after: afterSeq },
    });
    if (res.ok && data?.ok) {
      return {
        ok: true,
        packets: Array.isArray(data.packets) ? (data.packets as CallRelayWirePacket[]) : [],
        callStatus: typeof data.status === 'string' ? data.status : undefined,
      };
    }
  } catch {
    // Ignore transient pull error
  }
  return { ok: false, packets: [] };
}

export async function sendCallIceCandidatesApi(
  callId: string,
  candidates: string[],
  role: 'caller' | 'callee'
): Promise<void> {
  if (!callId || candidates.length === 0) return;
  if (isPhpChatBackendActive()) {
    await phpCallRequest('chat_call_candidate', {
      method: 'POST',
      body: { callId, candidates },
    }).catch(() => {});
    return;
  }

  try {
    const ref = doc(db, 'chat_calls', callId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const data = snap.data() as ChatCallSession;
    const field = role === 'caller' ? 'callerCandidates' : 'calleeCandidates';
    const existing = Array.isArray(data[field]) ? [...(data[field] as string[])] : [];
    let changed = false;
    for (const c of candidates) {
      if (!existing.includes(c) && existing.length < 40) {
        existing.push(c);
        changed = true;
      }
    }
    if (changed) {
      await updateDoc(ref, { [field]: existing, updatedAt: new Date().toISOString() });
    }
  } catch {
    // Ignore
  }
}

export async function endCallApi(
  callId: string,
  status: Extract<ChatCallStatus, 'ended' | 'rejected' | 'missed'> = 'ended'
): Promise<void> {
  if (!callId) return;
  if (isPhpChatBackendActive()) {
    await phpCallRequest('chat_call_end', {
      method: 'POST',
      timeoutMs: 3500,
      keepalive: true,
      body: { callId, status },
    }).catch(() => {});
    return;
  }

  try {
    const nowIso = new Date().toISOString();
    await updateDoc(doc(db, 'chat_calls', callId), {
      status,
      endedAt: nowIso,
      updatedAt: nowIso,
    });
  } catch {
    // Ignore
  }
}

export function stopCallVibration(): void {
  if (vibrationTimer !== null) {
    window.clearInterval(vibrationTimer);
    vibrationTimer = null;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // Ignore
  }
}

export function startCallVibration(): void {
  stopCallVibration();
  const pulse = () => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([500, 220, 500]);
      }
    } catch {
      // Ignore
    }
  };
  pulse();
  vibrationTimer = window.setInterval(pulse, 2000);
}

export function stopCallRingtone(): void {
  stopCallVibration();
  if (ringtoneTimer !== null) {
    window.clearInterval(ringtoneTimer);
    ringtoneTimer = null;
  }
  if (ringtoneAudioCtx) {
    try {
      void ringtoneAudioCtx.close();
    } catch {
      // Ignore
    }
    ringtoneAudioCtx = null;
  }
}

export function startCallRingtone(mode: 'incoming' | 'outgoing'): void {
  stopCallRingtone();
  if (typeof window === 'undefined') return;
  if (mode === 'incoming') {
    startCallVibration();
  }
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    ringtoneAudioCtx = ctx;
    const playTone = () => {
      if (ctx.state === 'closed') return;
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        if (mode === 'incoming') {
          osc.frequency.setValueAtTime(660, now);
          osc.frequency.setValueAtTime(880, now + 0.18);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
          gain.gain.linearRampToValueAtTime(0.001, now + 0.55);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.6);
        } else {
          osc.frequency.setValueAtTime(440, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.08, now + 0.05);
          gain.gain.linearRampToValueAtTime(0.001, now + 0.9);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.95);
        }
      } catch {
        // Autoplay restriction before user interaction
      }
    };
    playTone();
    ringtoneTimer = window.setInterval(playTone, mode === 'incoming' ? 1800 : 2600);
  } catch {
    // Ignore audio context failure
  }
}

export function getCallMediaErrorMessage(err: unknown): { fa: string; ar: string; en: string } {
  const name = err instanceof Error ? err.name : '';
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return {
      fa: 'برای تماس صوتی و تصویری، سایت باید با HTTPS باز شود.',
      ar: 'المكالمات تتطلب اتصالاً آمناً HTTPS.',
      en: 'Voice and video calls require HTTPS.',
    };
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      fa: 'دسترسی به میکروفون یا دوربین داده نشد؛ از تنظیمات مرورگر آن را مجاز کنید.',
      ar: 'تم رفض إذن الميكروفون أو الكاميرا.',
      en: 'Microphone or camera permission was denied.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      fa: 'میکروفون یا دوربین روی این دستگاه پیدا نشد.',
      ar: 'لم يتم العثور على ميكروفون أو كاميرا.',
      en: 'No microphone or camera found on this device.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      fa: 'میکروفون یا دوربین توسط برنامه دیگری در حال استفاده است.',
      ar: 'الميكروفون أو الكاميرا مستخدم بواسطة تطبيق آخر.',
      en: 'Microphone or camera is busy in another app.',
    };
  }
  return {
    fa: 'دسترسی به صدا یا تصویر برقرار نشد.',
    ar: 'تعذّر الوصول إلى الصوت أو الفيديو.',
    en: 'Could not access microphone or camera.',
  };
}

export function formatCallDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
