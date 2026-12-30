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
import type {
  ChatAvatarColor,
  ChatCallKind,
  ChatGroupCallParticipant,
  ChatGroupCallSession,
  ChatGroupCallSignal,
} from '../types';
import { getStoredChatSession, isPhpChatBackendActive } from './chatService';
import { buildPhpRelayApiUrl } from './platformApi';

export const MAX_GROUP_CALL_PARTICIPANTS = 6;
const STALE_PARTICIPANT_MS = 28_000;

export interface GroupRelayWirePacket {
  fromId: string;
  seq: number;
  iv: string;
  a?: string;
  v?: string;
  ts?: number;
}

function getChatToken(): string {
  return getStoredChatSession()?.token || '';
}

async function phpGroupCallRequest(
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
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 6500);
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

function pruneClientParticipants(
  participants: Record<string, ChatGroupCallParticipant> | undefined
): Record<string, ChatGroupCallParticipant> {
  if (!participants || typeof participants !== 'object') return {};
  const now = Date.now();
  const out: Record<string, ChatGroupCallParticipant> = {};
  for (const [id, p] of Object.entries(participants)) {
    if (!p || !id) continue;
    const hb = Date.parse(p.lastHeartbeatAt || p.joinedAt || '') || 0;
    if (hb > 0 && now - hb > STALE_PARTICIPANT_MS) continue;
    out[id] = p;
  }
  return out;
}

export function subscribeToGroupCalls(
  profileId: string,
  options: {
    watchCallId?: string | null;
    intervalMs?: number;
    onUpdate: (calls: ChatGroupCallSession[], signals: ChatGroupCallSignal[]) => void;
  }
): () => void {
  const { watchCallId = null, intervalMs = 2600, onUpdate } = options;

  if (isPhpChatBackendActive()) {
    let cancelled = false;
    const poll = async () => {
      if (cancelled || !getChatToken()) return;
      if (typeof document !== 'undefined' && document.hidden && !watchCallId) return;
      try {
        const params: Record<string, string | number> = {};
        if (watchCallId) params.callId = watchCallId;
        const { res, data } = await phpGroupCallRequest('chat_group_call_poll', {
          method: 'GET',
          params,
          timeoutMs: 6000,
        });
        if (!cancelled && res.ok && data?.ok && Array.isArray(data.calls)) {
          const calls = (data.calls as ChatGroupCallSession[]).map((c) => ({
            ...c,
            participants: pruneClientParticipants(c.participants),
          }));
          const signals = Array.isArray(data.signals)
            ? (data.signals as ChatGroupCallSignal[])
            : [];
          onUpdate(calls, signals);
        }
      } catch {
        // Ignore transient polling failures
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

  // Firestore fallback mode
  const seenSignalIds = new Set<string>();
  const qActive = query(collection(db, 'chat_group_calls'), where('status', '==', 'active'));
  const unsub = onSnapshot(
    qActive,
    (snap) => {
      const now = Date.now();
      const calls: ChatGroupCallSession[] = [];
      const signals: ChatGroupCallSignal[] = [];
      snap.forEach((d) => {
        const raw = d.data() as ChatGroupCallSession;
        if (!raw || raw.status !== 'active') return;
        const created = Date.parse(raw.createdAt || '') || 0;
        if (created > 0 && now - created > 4 * 3600_000) return;
        const activeParticipants = pruneClientParticipants(raw.participants);
        if (Object.keys(activeParticipants).length === 0) return;
        calls.push({ ...raw, id: d.id, participants: activeParticipants });
        if (watchCallId && d.id === watchCallId && Array.isArray(raw.signals)) {
          for (const sig of raw.signals) {
            if (!sig || sig.toId !== profileId || seenSignalIds.has(sig.id)) continue;
            if (sig.ts && now - sig.ts > 30_000) continue;
            seenSignalIds.add(sig.id);
            signals.push(sig);
          }
        }
      });
      onUpdate(calls, signals);
    },
    () => {
      onUpdate([], []);
    }
  );
  return () => unsub();
}

export async function startGroupCallApi(params: {
  roomId: string;
  roomTitle: string;
  kind: ChatCallKind;
  profileId: string;
  displayName: string;
  avatarColor?: ChatAvatarColor;
  forceDomestic?: boolean;
}): Promise<{ ok: boolean; call?: ChatGroupCallSession; error?: string; joinedExisting?: boolean }> {
  if (isPhpChatBackendActive()) {
    try {
      const { res, data } = await phpGroupCallRequest('chat_group_call_start', {
        method: 'POST',
        body: {
          roomId: params.roomId,
          kind: params.kind,
          relayMode: params.forceDomestic ? 'php-https' : 'webrtc',
        },
      });
      if (res.ok && data?.ok && data.call) {
        return {
          ok: true,
          call: data.call as ChatGroupCallSession,
          joinedExisting: Boolean(data.joinedExisting),
        };
      }
      return { ok: false, error: (data?.error as string) || 'شروع تماس گروهی ناموفق بود.' };
    } catch {
      return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
    }
  }

  // Firestore fallback
  try {
    const nowIso = new Date().toISOString();
    const callId = `gcall_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const callDoc: ChatGroupCallSession = {
      id: callId,
      roomId: params.roomId,
      roomTitle: params.roomTitle,
      kind: params.kind,
      status: 'active',
      hostId: params.profileId,
      hostName: params.displayName,
      participants: {
        [params.profileId]: {
          profileId: params.profileId,
          displayName: params.displayName,
          avatarColor: params.avatarColor || 'emerald',
          muted: false,
          cameraOff: params.kind !== 'video',
          joinedAt: nowIso,
          lastHeartbeatAt: nowIso,
        },
      },
      relayMode: 'webrtc',
      signals: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await setDoc(doc(db, 'chat_group_calls', callId), callDoc);
    return { ok: true, call: callDoc, joinedExisting: false };
  } catch {
    return { ok: false, error: 'خطا در شروع تماس گروهی.' };
  }
}

export async function joinGroupCallApi(params: {
  callId: string;
  profileId: string;
  displayName: string;
  avatarColor?: ChatAvatarColor;
  muted?: boolean;
  cameraOff?: boolean;
}): Promise<{ ok: boolean; call?: ChatGroupCallSession; error?: string }> {
  if (isPhpChatBackendActive()) {
    try {
      const { res, data } = await phpGroupCallRequest('chat_group_call_join', {
        method: 'POST',
        body: {
          callId: params.callId,
          muted: Boolean(params.muted),
          cameraOff: params.cameraOff,
        },
      });
      if (res.ok && data?.ok && data.call) {
        return { ok: true, call: data.call as ChatGroupCallSession };
      }
      return { ok: false, error: (data?.error as string) || 'ورود به تماس گروهی ناموفق بود.' };
    } catch {
      return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
    }
  }

  try {
    const ref = doc(db, 'chat_group_calls', params.callId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'این تماس گروهی به پایان رسیده است.' };
    const existing = snap.data() as ChatGroupCallSession;
    if (existing.status !== 'active') return { ok: false, error: 'این تماس گروهی به پایان رسیده است.' };
    const active = pruneClientParticipants(existing.participants);
    if (!active[params.profileId] && Object.keys(active).length >= MAX_GROUP_CALL_PARTICIPANTS) {
      return { ok: false, error: 'ظرفیت تماس گروهی (حداکثر ۶ نفر) تکمیل است.' };
    }
    const nowIso = new Date().toISOString();
    active[params.profileId] = {
      profileId: params.profileId,
      displayName: params.displayName,
      avatarColor: params.avatarColor || 'emerald',
      muted: Boolean(params.muted),
      cameraOff: params.cameraOff ?? existing.kind !== 'video',
      joinedAt: active[params.profileId]?.joinedAt || nowIso,
      lastHeartbeatAt: nowIso,
    };
    const next: ChatGroupCallSession = { ...existing, id: snap.id, participants: active, updatedAt: nowIso };
    await updateDoc(ref, { participants: active, updatedAt: nowIso });
    return { ok: true, call: next };
  } catch {
    return { ok: false, error: 'خطا در پیوستن به تماس گروهی.' };
  }
}

export async function sendGroupCallHeartbeatApi(params: {
  callId: string;
  profileId: string;
  muted?: boolean;
  cameraOff?: boolean;
  relayMode?: 'php-https';
  signal?: {
    toId: string;
    type: 'offer' | 'answer' | 'candidate';
    payload: string;
  };
}): Promise<{ ok: boolean; ended?: boolean; call?: ChatGroupCallSession }> {
  if (isPhpChatBackendActive()) {
    try {
      const body: Record<string, unknown> = {
        callId: params.callId,
      };
      if (typeof params.muted === 'boolean') body.muted = params.muted;
      if (typeof params.cameraOff === 'boolean') body.cameraOff = params.cameraOff;
      if (params.relayMode === 'php-https') body.relayMode = 'php-https';
      if (params.signal) body.signal = params.signal;
      const { res, data } = await phpGroupCallRequest('chat_group_call_heartbeat', {
        method: 'POST',
        body,
        timeoutMs: 5500,
      });
      if (res.ok && data?.ok) {
        return { ok: true, call: data.call as ChatGroupCallSession };
      }
      return { ok: false, ended: Boolean(data?.ended) };
    } catch {
      return { ok: false };
    }
  }

  try {
    const ref = doc(db, 'chat_group_calls', params.callId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, ended: true };
    const existing = snap.data() as ChatGroupCallSession;
    if (existing.status !== 'active') return { ok: false, ended: true };
    const nowIso = new Date().toISOString();
    const now = Date.now();
    const participants = pruneClientParticipants(existing.participants);
    if (participants[params.profileId]) {
      participants[params.profileId] = {
        ...participants[params.profileId],
        lastHeartbeatAt: nowIso,
        ...(typeof params.muted === 'boolean' ? { muted: params.muted } : {}),
        ...(typeof params.cameraOff === 'boolean' ? { cameraOff: params.cameraOff } : {}),
      };
    }
    const updatePayload: Record<string, unknown> = {
      participants,
      updatedAt: nowIso,
    };
    if (params.signal) {
      const prevSignals = Array.isArray(existing.signals)
        ? existing.signals.filter((s) => s && (!s.ts || now - s.ts < 30_000)).slice(-45)
        : [];
      prevSignals.push({
        id: `sig_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        fromId: params.profileId,
        toId: params.signal.toId,
        type: params.signal.type,
        payload: params.signal.payload,
        ts: now,
      });
      updatePayload.signals = prevSignals;
    }
    await updateDoc(ref, updatePayload);
    return { ok: true, call: { ...existing, id: snap.id, participants, updatedAt: nowIso } };
  } catch {
    return { ok: false };
  }
}

export async function leaveGroupCallApi(
  callId: string,
  profileId: string
): Promise<void> {
  if (!callId) return;
  if (isPhpChatBackendActive()) {
    try {
      await phpGroupCallRequest('chat_group_call_leave', {
        method: 'POST',
        body: { callId },
        keepalive: true,
        timeoutMs: 4500,
      });
    } catch {
      // Ignore leave errors
    }
    return;
  }

  try {
    const ref = doc(db, 'chat_group_calls', callId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const existing = snap.data() as ChatGroupCallSession;
    const participants = pruneClientParticipants(existing.participants);
    delete participants[profileId];
    const nowIso = new Date().toISOString();
    if (Object.keys(participants).length === 0) {
      await updateDoc(ref, {
        status: 'ended',
        participants,
        endedAt: nowIso,
        updatedAt: nowIso,
      });
    } else {
      await updateDoc(ref, { participants, updatedAt: nowIso });
    }
  } catch {
    // Ignore leave errors
  }
}

export async function pushGroupRelayPacketApi(
  callId: string,
  packet: { seq: number; iv: string; a?: string; v?: string }
): Promise<boolean> {
  if (!isPhpChatBackendActive() || !callId) return false;
  try {
    const { res, data } = await phpGroupCallRequest('chat_group_call_relay_push', {
      method: 'POST',
      body: {
        callId,
        seq: packet.seq,
        iv: packet.iv,
        ...(packet.a ? { a: packet.a } : {}),
        ...(packet.v ? { v: packet.v } : {}),
      },
      timeoutMs: 4500,
    });
    return res.ok && Boolean(data?.ok);
  } catch {
    return false;
  }
}

export async function pullGroupRelayPacketsApi(
  callId: string,
  afterMap: Record<string, number>
): Promise<{ ok: boolean; ended?: boolean; packets: GroupRelayWirePacket[] }> {
  if (!isPhpChatBackendActive() || !callId) return { ok: false, packets: [] };
  try {
    const { res, data } = await phpGroupCallRequest('chat_group_call_relay_pull', {
      method: 'GET',
      params: {
        callId,
        afterMap: JSON.stringify(afterMap || {}),
      },
      timeoutMs: 4500,
    });
    if (!res.ok || !data?.ok) return { ok: false, packets: [] };
    return {
      ok: true,
      ended: Boolean(data.ended),
      packets: Array.isArray(data.packets) ? (data.packets as GroupRelayWirePacket[]) : [],
    };
  } catch {
    return { ok: false, packets: [] };
  }
}
