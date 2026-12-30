import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  Users,
  Video,
  Volume2,
} from 'lucide-react';
import type {
  ChatAvatarColor,
  ChatCallKind,
  ChatCallRelayMode,
  ChatGroupCallParticipant,
  ChatGroupCallSession,
  ChatGroupCallSignal,
  ChatProfile,
} from '../types';
import { fetchCallIceConfig } from '../utils/chatCallService';
import { isPhpChatBackendActive } from '../utils/chatService';
import {
  joinGroupCallApi,
  leaveGroupCallApi,
  MAX_GROUP_CALL_PARTICIPANTS,
  pullGroupRelayPacketsApi,
  pushGroupRelayPacketApi,
  sendGroupCallHeartbeatApi,
  startGroupCallApi,
  subscribeToGroupCalls,
} from '../utils/groupCallService';
import {
  GroupDomesticRelaySession,
  importGroupMediaAesKey,
} from '../utils/groupDomesticRelay';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';

export interface GroupCallRequest {
  roomId: string;
  roomTitle: string;
  kind: ChatCallKind;
  joinCallId?: string;
}

interface GroupCallOverlayProps {
  myProfile: ChatProfile | null;
  request: GroupCallRequest | null;
  onClearRequest: () => void;
  onActiveGroupCallsChange?: (calls: ChatGroupCallSession[]) => void;
}

const AVATAR_BG: Record<ChatAvatarColor, string> = {
  emerald: 'from-emerald-600 to-emerald-800',
  amber: 'from-amber-500 to-amber-700',
  teal: 'from-teal-500 to-teal-700',
  indigo: 'from-indigo-500 to-indigo-700',
  rose: 'from-rose-500 to-rose-700',
  slate: 'from-slate-500 to-slate-700',
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ع';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`;
}

const RemoteVideoElement: React.FC<{ stream: MediaStream; className?: string }> = ({
  stream,
  className = '',
}) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    void el.play().catch(() => {});
  }, [stream]);
  return <video ref={ref} autoPlay playsInline className={className} />;
};

const GroupCallOverlay: React.FC<GroupCallOverlayProps> = ({
  myProfile,
  request,
  onClearRequest,
  onActiveGroupCallsChange,
}) => {
  const { tr, language } = useLanguage();
  const toDigits = useCallback(
    (v: string | number) => formatLocalizedDigits(v, language),
    [language]
  );

  const [activeCall, setActiveCall] = useState<ChatGroupCallSession | null>(null);
  const [phase, setPhase] = useState<'idle' | 'joining' | 'active'>('idle');
  const [minimized, setMinimized] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [transport, setTransport] = useState<'webrtc' | 'php-https'>('webrtc');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorText, setErrorText] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [remoteFrames, setRemoteFrames] = useState<Record<string, string>>({});
  const [speakingMap, setSpeakingMap] = useState<Record<string, boolean>>({});
  const [showRelayBtn, setShowRelayBtn] = useState(false);

  const activeCallRef = useRef<ChatGroupCallSession | null>(null);
  const phaseRef = useRef<'idle' | 'joining' | 'active'>('idle');
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const peerConnectionsRef = useRef<Record<string, RTCPeerConnection>>({});
  const pendingIceRef = useRef<Record<string, RTCIceCandidateInit[]>>({});
  const iceServersRef = useRef<RTCIceServer[]>([
    { urls: ['stun:stun.cloudflare.com:3478'] },
    { urls: ['stun:stun.l.google.com:19302'] },
  ]);
  const configuredRelayModeRef = useRef<ChatCallRelayMode>('auto');
  const relaySessionRef = useRef<GroupDomesticRelaySession | null>(null);
  const transportRef = useRef<'webrtc' | 'php-https'>('webrtc');
  const micMutedRef = useRef(false);
  const camOffRef = useRef(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const relayOfferTimerRef = useRef<number | null>(null);
  const startingRelayRef = useRef(false);

  activeCallRef.current = activeCall;
  phaseRef.current = phase;
  localStreamRef.current = localStream;
  transportRef.current = transport;
  micMutedRef.current = micMuted;
  camOffRef.current = camOff;

  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !wakeLockRef.current) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Ignore unsupported wakeLock
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    const wl = wakeLockRef.current;
    wakeLockRef.current = null;
    if (wl) {
      void wl.release().catch(() => {});
    }
  }, []);

  const closeAllPeerConnections = useCallback(() => {
    const pcs = peerConnectionsRef.current;
    for (const pc of Object.values(pcs)) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {
        // ignore
      }
    }
    peerConnectionsRef.current = {};
    pendingIceRef.current = {};
    setRemoteStreams({});
  }, []);

  const stopRelayOnly = useCallback(() => {
    if (relaySessionRef.current) {
      relaySessionRef.current.stop();
      relaySessionRef.current = null;
    }
    setRemoteFrames({});
  }, []);

  const stopLocalMedia = useCallback(() => {
    const stream = localStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    }
    localStreamRef.current = null;
    setLocalStream(null);
  }, []);

  const cleanupAll = useCallback(() => {
    if (relayOfferTimerRef.current !== null) {
      window.clearTimeout(relayOfferTimerRef.current);
      relayOfferTimerRef.current = null;
    }
    closeAllPeerConnections();
    stopRelayOnly();
    stopLocalMedia();
    releaseWakeLock();
    setSpeakingMap({});
    setStatusNotice('');
    setShowRelayBtn(false);
    setElapsedSec(0);
    setMinimized(false);
    startingRelayRef.current = false;
  }, [closeAllPeerConnections, releaseWakeLock, stopLocalMedia, stopRelayOnly]);

  const leaveCall = useCallback(
    (skipServer = false) => {
      const current = activeCallRef.current;
      const myId = myProfile?.id || '';
      // Instant 0ms optimistic dismiss
      activeCallRef.current = null;
      phaseRef.current = 'idle';
      setActiveCall(null);
      setPhase('idle');
      setErrorText('');
      cleanupAll();
      if (!skipServer && current?.id && myId) {
        void leaveGroupCallApi(current.id, myId);
      }
    },
    [cleanupAll, myProfile?.id]
  );

  // Attach local stream to preview video element
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (el.srcObject !== localStream) {
      el.srcObject = localStream;
    }
    if (localStream) {
      void el.play().catch(() => {});
    }
  }, [localStream, minimized, camOff, phase]);

  // Keep screen awake while in group call
  useEffect(() => {
    if (phase === 'idle') {
      releaseWakeLock();
    } else {
      void acquireWakeLock();
    }
  }, [acquireWakeLock, phase, releaseWakeLock]);

  // Elapsed call timer
  useEffect(() => {
    if (phase !== 'active') return;
    const t = window.setInterval(() => setElapsedSec((p) => p + 1), 1000);
    return () => window.clearInterval(t);
  }, [phase]);

  // Best-effort cleanup on unmount / page unload
  useEffect(() => {
    const onUnload = () => {
      const cur = activeCallRef.current;
      if (cur?.id && myProfile?.id) {
        void leaveGroupCallApi(cur.id, myProfile.id);
      }
    };
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('pagehide', onUnload);
      cleanupAll();
    };
  }, [cleanupAll, myProfile?.id]);

  const ensureLocalMedia = useCallback(
    async (kind: ChatCallKind, nextFacing: 'user' | 'environment'): Promise<MediaStream | null> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorText(
          tr(
            'مرورگر شما اجازه دسترسی به میکروفون/دوربین را پشتیبانی نمی‌کند.',
            'متصفحك لا يدعم الوصول إلى الميكروفون/الكاميرا.',
            'Camera/microphone access is not supported in this browser.'
          )
        );
        return null;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video:
            kind === 'video'
              ? {
                  facingMode: nextFacing,
                  width: { ideal: 480, max: 640 },
                  height: { ideal: 360, max: 480 },
                  frameRate: { ideal: 18, max: 24 },
                }
              : false,
        });
        return stream;
      } catch {
        // Retry audio-only if camera permission fails on a video call
        if (kind === 'video') {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
              video: false,
            });
            setCamOff(true);
            camOffRef.current = true;
            setStatusNotice(
              tr(
                'دسترسی دوربین ممکن نشد؛ با صدا متصل شدید.',
                'تعذر الوصول للكاميرا؛ تم الاتصال صوتياً.',
                'Camera unavailable; joined with audio only.'
              )
            );
            return audioOnly;
          } catch {
            // Fall through to error message
          }
        }
        setErrorText(
          tr(
            'لطفاً دسترسی میکروفون (و دوربین) را در تنظیمات مرورگر یا برنامه فعال کنید.',
            'يرجى تفعيل إذن الميكروفون (والكاميرا).',
            'Please allow microphone (and camera) permissions.'
          )
        );
        return null;
      }
    },
    [tr]
  );

  const startDomesticRelay = useCallback(
    async (call: ChatGroupCallSession) => {
      if (startingRelayRef.current || relaySessionRef.current) return;
      if (!isPhpChatBackendActive() || !call.mediaKey) return;
      const stream = localStreamRef.current;
      if (!stream) return;

      startingRelayRef.current = true;
      try {
        const aesKey = await importGroupMediaAesKey(call.mediaKey);
        if (!aesKey || activeCallRef.current?.id !== call.id) return;

        closeAllPeerConnections();
        if (relayOfferTimerRef.current !== null) {
          window.clearTimeout(relayOfferTimerRef.current);
          relayOfferTimerRef.current = null;
        }
        setTransport('php-https');
        transportRef.current = 'php-https';
        setShowRelayBtn(false);
        setStatusNotice(
          tr(
            'حالت امن هاست داخلی فعال است (بدون VPN)',
            'الوضع المحلي الآمن نشط',
            'Encrypted domestic host relay active'
          )
        );

        const session = new GroupDomesticRelaySession({
          aesKey,
          localStream: stream,
          isVideo: call.kind === 'video',
          callbacks: {
            pushPacket: async (pkt) => {
              await pushGroupRelayPacketApi(call.id, pkt);
            },
            pullPackets: async (afterMap) => {
              const res = await pullGroupRelayPacketsApi(call.id, afterMap);
              if (res.ended && activeCallRef.current?.id === call.id) {
                leaveCall(true);
                return [];
              }
              return res.packets;
            },
            onPeerVideoFrame: (peerId, blobUrl) => {
              setRemoteFrames((prev) => ({ ...prev, [peerId]: blobUrl }));
            },
            onPeerSpeaking: (peerId, active) => {
              setSpeakingMap((prev) => (prev[peerId] === active ? prev : { ...prev, [peerId]: active }));
            },
            onLocalSpeaking: (active) => {
              const myId = myProfile?.id;
              if (!myId) return;
              setSpeakingMap((prev) => (prev[myId] === active ? prev : { ...prev, [myId]: active }));
            },
            isMicMuted: () => micMutedRef.current,
            isCamOff: () => camOffRef.current,
          },
        });
        relaySessionRef.current = session;
        session.start();
      } finally {
        startingRelayRef.current = false;
      }
    },
    [closeAllPeerConnections, leaveCall, myProfile?.id, tr]
  );

  const sendSignal = useCallback(
    async (
      callId: string,
      toId: string,
      type: 'offer' | 'answer' | 'candidate',
      payload: string
    ) => {
      if (!myProfile?.id) return;
      await sendGroupCallHeartbeatApi({
        callId,
        profileId: myProfile.id,
        signal: { toId, type, payload },
      });
    },
    [myProfile?.id]
  );

  const getOrCreatePeerConnection = useCallback(
    (callId: string, peerId: string): RTCPeerConnection => {
      const existing = peerConnectionsRef.current[peerId];
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && activeCallRef.current?.id === callId) {
          void sendSignal(callId, peerId, 'candidate', JSON.stringify(ev.candidate.toJSON()));
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams?.[0];
        if (!remoteStream) return;
        setRemoteStreams((prev) => ({ ...prev, [peerId]: remoteStream }));
        if (relayOfferTimerRef.current !== null) {
          window.clearTimeout(relayOfferTimerRef.current);
          relayOfferTimerRef.current = null;
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (st === 'failed' || st === 'disconnected') {
          if (isPhpChatBackendActive() && transportRef.current === 'webrtc') {
            setShowRelayBtn(true);
          }
        }
        if (st === 'closed') {
          setRemoteStreams((prev) => {
            if (!prev[peerId]) return prev;
            const next = { ...prev };
            delete next[peerId];
            return next;
          });
        }
      };

      peerConnectionsRef.current[peerId] = pc;
      return pc;
    },
    [sendSignal]
  );

  const handleIncomingSignals = useCallback(
    async (callId: string, signals: ChatGroupCallSignal[]) => {
      if (!myProfile?.id || transportRef.current === 'php-https') return;
      for (const sig of signals) {
        if (!sig || !sig.fromId || sig.fromId === myProfile.id) continue;
        try {
          if (sig.type === 'offer') {
            const pc = getOrCreatePeerConnection(callId, sig.fromId);
            const desc = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
            await pc.setRemoteDescription(new RTCSessionDescription(desc));
            const queued = pendingIceRef.current[sig.fromId] || [];
            pendingIceRef.current[sig.fromId] = [];
            for (const c of queued) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(c));
              } catch {
                // ignore stale candidate
              }
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription) {
              await sendSignal(callId, sig.fromId, 'answer', JSON.stringify(pc.localDescription));
            }
          } else if (sig.type === 'answer') {
            const pc = peerConnectionsRef.current[sig.fromId];
            if (!pc) continue;
            if (pc.signalingState === 'have-local-offer') {
              const desc = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
              await pc.setRemoteDescription(new RTCSessionDescription(desc));
              const queued = pendingIceRef.current[sig.fromId] || [];
              pendingIceRef.current[sig.fromId] = [];
              for (const c of queued) {
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(c));
                } catch {
                  // ignore
                }
              }
            }
          } else if (sig.type === 'candidate') {
            const cand = JSON.parse(sig.payload) as RTCIceCandidateInit;
            const pc = peerConnectionsRef.current[sig.fromId];
            if (pc && pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } else {
              if (!pendingIceRef.current[sig.fromId]) pendingIceRef.current[sig.fromId] = [];
              pendingIceRef.current[sig.fromId].push(cand);
            }
          }
        } catch {
          // Ignore malformed/stale WebRTC signal
        }
      }
    },
    [getOrCreatePeerConnection, myProfile?.id, sendSignal]
  );

  const syncMeshPeers = useCallback(
    async (call: ChatGroupCallSession) => {
      if (!myProfile?.id || transportRef.current !== 'webrtc' || !localStreamRef.current) return;
      const peerIds = Object.keys(call.participants || {}).filter((id) => id !== myProfile.id);
      const peerSet = new Set(peerIds);

      // Remove departed peers
      for (const existingPeerId of Object.keys(peerConnectionsRef.current)) {
        if (!peerSet.has(existingPeerId)) {
          try {
            peerConnectionsRef.current[existingPeerId].close();
          } catch {
            // ignore
          }
          delete peerConnectionsRef.current[existingPeerId];
          delete pendingIceRef.current[existingPeerId];
          setRemoteStreams((prev) => {
            if (!prev[existingPeerId]) return prev;
            const next = { ...prev };
            delete next[existingPeerId];
            return next;
          });
        }
      }

      // Connect to new peers (lexicographically smaller profileId creates offer)
      for (const peerId of peerIds) {
        if (peerConnectionsRef.current[peerId]) continue;
        const pc = getOrCreatePeerConnection(call.id, peerId);
        if (myProfile.id.localeCompare(peerId) < 0) {
          try {
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: call.kind === 'video',
            });
            await pc.setLocalDescription(offer);
            if (pc.localDescription) {
              await sendSignal(call.id, peerId, 'offer', JSON.stringify(pc.localDescription));
            }
          } catch {
            // Ignore transient offer failure
          }
        }
      }
    },
    [getOrCreatePeerConnection, myProfile?.id, sendSignal]
  );

  // Subscribe to all active group calls (feeds live join banner + current call signaling)
  useEffect(() => {
    if (!myProfile?.id) {
      onActiveGroupCallsChange?.([]);
      return;
    }
    const watchId = activeCall?.id || null;
    const unsub = subscribeToGroupCalls(myProfile.id, {
      watchCallId: watchId,
      intervalMs: watchId ? 1700 : 3200,
      onUpdate: (calls, signals) => {
        onActiveGroupCallsChange?.(calls);
        const cur = activeCallRef.current;
        if (!cur) return;
        const matched = calls.find((c) => c.id === cur.id);
        if (!matched) {
          if (phaseRef.current === 'active') {
            leaveCall(true);
          }
          return;
        }
        setActiveCall(matched);
        if (matched.relayMode === 'php-https' && isPhpChatBackendActive() && !relaySessionRef.current) {
          void startDomesticRelay(matched);
        } else if (transportRef.current === 'webrtc') {
          void syncMeshPeers(matched);
          if (signals.length > 0) {
            void handleIncomingSignals(matched.id, signals);
          }
        }
      },
    });
    return () => unsub();
  }, [
    activeCall?.id,
    handleIncomingSignals,
    leaveCall,
    myProfile?.id,
    onActiveGroupCallsChange,
    startDomesticRelay,
    syncMeshPeers,
  ]);

  // Periodic heartbeat so server keeps us marked active in the group call
  useEffect(() => {
    if (phase !== 'active' || !activeCall?.id || !myProfile?.id) return;
    const callId = activeCall.id;
    const myId = myProfile.id;
    const t = window.setInterval(() => {
      void sendGroupCallHeartbeatApi({
        callId,
        profileId: myId,
        muted: micMutedRef.current,
        cameraOff: camOffRef.current,
      }).then((res) => {
        if (res.ended && activeCallRef.current?.id === callId) {
          leaveCall(true);
        }
      });
    }, 6500);
    return () => window.clearInterval(t);
  }, [activeCall?.id, leaveCall, myProfile?.id, phase]);

  // Handle start / join request triggered from FamilyChatModal
  useEffect(() => {
    if (!request || !myProfile?.id) return;
    const req = request;
    onClearRequest();

    if (activeCallRef.current && activeCallRef.current.roomId === req.roomId) {
      setMinimized(false);
      return;
    }
    if (activeCallRef.current) {
      leaveCall(false);
    }

    let cancelled = false;
    setPhase('joining');
    phaseRef.current = 'joining';
    setErrorText('');
    setStatusNotice('');
    setMicMuted(false);
    micMutedRef.current = false;
    setCamOff(req.kind !== 'video');
    camOffRef.current = req.kind !== 'video';

    void (async () => {
      const cfg = await fetchCallIceConfig();
      iceServersRef.current = cfg.iceServers;
      configuredRelayModeRef.current = cfg.callRelayMode;

      const stream = await ensureLocalMedia(req.kind, facingMode);
      if (cancelled || !stream) {
        if (!cancelled) {
          setPhase('idle');
          phaseRef.current = 'idle';
        }
        return;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      const forceDomestic =
        isPhpChatBackendActive() && cfg.callRelayMode === 'domestic_host';

      const result = req.joinCallId
        ? await joinGroupCallApi({
            callId: req.joinCallId,
            profileId: myProfile.id,
            displayName: myProfile.displayName,
            avatarColor: myProfile.avatarColor,
            muted: false,
            cameraOff: req.kind !== 'video',
          })
        : await startGroupCallApi({
            roomId: req.roomId,
            roomTitle: req.roomTitle,
            kind: req.kind,
            profileId: myProfile.id,
            displayName: myProfile.displayName,
            avatarColor: myProfile.avatarColor,
            forceDomestic,
          });

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      if (!result.ok || !result.call) {
        setErrorText(result.error || tr('امکان برقراری تماس گروهی وجود ندارد.', 'تعذر بدء المكالمة الجماعية.', 'Could not join group call.'));
        stopLocalMedia();
        setPhase('idle');
        phaseRef.current = 'idle';
        return;
      }

      const call = result.call;
      activeCallRef.current = call;
      setActiveCall(call);
      setPhase('active');
      phaseRef.current = 'active';
      setMinimized(false);

      const shouldUseRelay =
        isPhpChatBackendActive() &&
        Boolean(call.mediaKey) &&
        (call.relayMode === 'php-https' || forceDomestic);

      if (shouldUseRelay) {
        await startDomesticRelay(call);
      } else {
        setTransport('webrtc');
        transportRef.current = 'webrtc';
        void syncMeshPeers(call);
        if (isPhpChatBackendActive() && call.mediaKey) {
          relayOfferTimerRef.current = window.setTimeout(() => {
            if (activeCallRef.current?.id === call.id && transportRef.current === 'webrtc') {
              setShowRelayBtn(true);
            }
          }, 5500);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    ensureLocalMedia,
    facingMode,
    leaveCall,
    myProfile?.avatarColor,
    myProfile?.displayName,
    myProfile?.id,
    onClearRequest,
    request,
    startDomesticRelay,
    stopLocalMedia,
    syncMeshPeers,
    tr,
  ]);

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    micMutedRef.current = next;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    if (activeCallRef.current?.id && myProfile?.id) {
      void sendGroupCallHeartbeatApi({
        callId: activeCallRef.current.id,
        profileId: myProfile.id,
        muted: next,
        cameraOff: camOffRef.current,
      });
    }
  };

  const toggleCam = () => {
    if (activeCall?.kind !== 'video') return;
    const next = !camOff;
    setCamOff(next);
    camOffRef.current = next;
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    if (activeCallRef.current?.id && myProfile?.id) {
      void sendGroupCallHeartbeatApi({
        callId: activeCallRef.current.id,
        profileId: myProfile.id,
        muted: micMutedRef.current,
        cameraOff: next,
      });
    }
  };

  const flipCamera = async () => {
    if (activeCall?.kind !== 'video' || !navigator.mediaDevices?.getUserMedia) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: nextFacing,
          width: { ideal: 480, max: 640 },
          height: { ideal: 360, max: 480 },
        },
      });
      const newTrack = nextStream.getVideoTracks()[0];
      if (!newTrack) return;
      newTrack.enabled = !camOffRef.current;

      const curStream = localStreamRef.current;
      if (curStream) {
        curStream.getVideoTracks().forEach((old) => {
          curStream.removeTrack(old);
          old.stop();
        });
        curStream.addTrack(newTrack);
        setLocalStream(new MediaStream(curStream.getTracks()));
      }
      Object.values(peerConnectionsRef.current).forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) void sender.replaceTrack(newTrack).catch(() => {});
      });
      relaySessionRef.current?.updateLocalStream(curStream || nextStream);
      setFacingMode(nextFacing);
    } catch {
      // Ignore flip error on single-camera devices
    }
  };

  const switchToDomesticHostRelay = async () => {
    const cur = activeCallRef.current;
    if (!cur || !myProfile?.id || !isPhpChatBackendActive()) return;
    await sendGroupCallHeartbeatApi({
      callId: cur.id,
      profileId: myProfile.id,
      relayMode: 'php-https',
    });
    await startDomesticRelay({ ...cur, relayMode: 'php-https' });
  };

  const participantsList: ChatGroupCallParticipant[] = useMemo(() => {
    if (!activeCall?.participants) return [];
    return Object.values(activeCall.participants).sort((a, b) => {
      if (a.profileId === myProfile?.id) return -1;
      if (b.profileId === myProfile?.id) return 1;
      return (a.joinedAt || '').localeCompare(b.joinedAt || '');
    });
  }, [activeCall?.participants, myProfile?.id]);

  const gridColsClass = useMemo(() => {
    const n = Math.max(1, participantsList.length);
    if (n === 1) return 'grid-cols-1 max-w-md mx-auto';
    if (n === 2) return 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto';
    if (n <= 4) return 'grid-cols-2 max-w-4xl mx-auto';
    return 'grid-cols-2 sm:grid-cols-3 max-w-5xl mx-auto';
  }, [participantsList.length]);

  // Brief inline error toast if joining failed while overlay closed
  if (phase === 'idle' && !errorText) return null;

  if (phase === 'idle' && errorText) {
    return (
      <div className="fixed bottom-20 inset-x-4 z-[1260] flex justify-center pointer-events-none">
        <div className="pointer-events-auto max-w-md w-full bg-rose-950/95 text-rose-50 border border-rose-500/40 rounded-2xl px-4 py-3 shadow-2xl flex items-center justify-between gap-3">
          <span className="text-xs font-bold">{errorText}</span>
          <button
            type="button"
            onClick={() => setErrorText('')}
            className="text-xs font-black text-rose-200 hover:text-white cursor-pointer shrink-0"
          >
            {tr('بستن', 'إغلاق', 'Close')}
          </button>
        </div>
      </div>
    );
  }

  // Minimized floating pill so user can continue chatting in the room
  if (minimized && activeCall) {
    return (
      <div className="fixed bottom-20 sm:bottom-6 start-4 z-[1260] flex items-center gap-2.5 rounded-full bg-[#0F2A20]/95 text-white border border-emerald-400/40 px-3.5 py-2 shadow-2xl backdrop-blur-md">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2 cursor-pointer"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-bold max-w-[140px] truncate">{activeCall.roomTitle}</span>
          <span className="text-[11px] font-mono text-emerald-200">
            {toDigits(formatDuration(elapsedSec))}
          </span>
          <Maximize2 className="w-3.5 h-3.5 text-emerald-200" />
        </button>
        <button
          type="button"
          onClick={() => leaveCall(false)}
          title={tr('خروج از تماس', 'مغادرة', 'Leave')}
          className="w-7 h-7 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center cursor-pointer"
        >
          <PhoneOff className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[1260] bg-gradient-to-b from-[#071A14] via-[#0C261D] to-[#06130F] text-white flex flex-col safe-area-inset"
      role="dialog"
      aria-modal="true"
    >
      {/* Top Bar */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-black/20 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            {activeCall?.kind === 'video' ? (
              <Video className="w-4 h-4 text-emerald-300" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-300" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black truncate">
              {activeCall?.roomTitle || tr('تماس گروهی خانواده', 'مكالمة جماعية', 'Family Group Call')}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-emerald-200/85">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3" />
                {toDigits(participantsList.length)} / {toDigits(MAX_GROUP_CALL_PARTICIPANTS)}
              </span>
              <span>•</span>
              <span className="font-mono">
                {phase === 'joining'
                  ? tr('در حال اتصال...', 'جارٍ الاتصال...', 'Connecting...')
                  : toDigits(formatDuration(elapsedSec))}
              </span>
              {transport === 'php-https' && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-amber-200">
                    <ShieldCheck className="w-3 h-3" />
                    {tr('هاست داخلی', 'استضافة محلية', 'Domestic')}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMinimized(true)}
          title={tr('کوچک کردن', 'تصغير', 'Minimize')}
          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <Minimize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Optional Status Notice */}
      {statusNotice && (
        <div className="shrink-0 mx-4 mt-2.5 px-3 py-1.5 rounded-xl bg-emerald-900/60 border border-emerald-400/25 text-[11px] text-emerald-100 text-center">
          {statusNotice}
        </div>
      )}

      {/* Participant Grid */}
      <div className="flex-1 overflow-y-auto px-4 py-4 flex items-center justify-center">
        {phase === 'joining' ? (
          <div className="flex flex-col items-center gap-3 text-emerald-100">
            <Loader2 className="w-9 h-9 animate-spin text-emerald-400" />
            <span className="text-sm font-bold">
              {tr('در حال برقراری تماس گروهی...', 'جارٍ الاتصال بالمكالمة الجماعية...', 'Connecting to group call...')}
            </span>
          </div>
        ) : (
          <div className={`w-full grid gap-3 ${gridColsClass}`}>
            {participantsList.map((p) => {
              const isMe = p.profileId === myProfile?.id;
              const isVideoCall = activeCall?.kind === 'video';
              const remoteStream = !isMe ? remoteStreams[p.profileId] : null;
              const remoteFrame = !isMe ? remoteFrames[p.profileId] : null;
              const showLocalVideo = isMe && isVideoCall && !camOff && Boolean(localStream);
              const showRemoteVideo = !isMe && isVideoCall && !p.cameraOff && Boolean(remoteStream);
              const showRemoteRelayFrame = !isMe && isVideoCall && !p.cameraOff && Boolean(remoteFrame);
              const isSpeaking = Boolean(speakingMap[p.profileId]);
              const avatarGrad = AVATAR_BG[p.avatarColor || 'emerald'] || AVATAR_BG.emerald;

              return (
                <div
                  key={p.profileId}
                  className={`relative aspect-[4/3] sm:aspect-video rounded-2xl overflow-hidden bg-gradient-to-br from-emerald-950/90 to-slate-900/95 border transition-all flex items-center justify-center ${
                    isSpeaking
                      ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-lg shadow-emerald-500/20'
                      : 'border-white/15'
                  }`}
                >
                  {showLocalVideo ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
                    />
                  ) : showRemoteVideo && remoteStream ? (
                    <RemoteVideoElement
                      stream={remoteStream}
                      className="w-full h-full object-cover"
                    />
                  ) : showRemoteRelayFrame && remoteFrame ? (
                    <img
                      src={remoteFrame}
                      alt={p.displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      {/* Keep WebRTC audio playing even on voice-only calls */}
                      {!isMe && remoteStream && (
                        <RemoteVideoElement stream={remoteStream} className="hidden" />
                      )}
                      <div className="flex flex-col items-center gap-2.5 p-3">
                        <div
                          className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br ${avatarGrad} border-2 border-white/25 flex items-center justify-center text-xl sm:text-2xl font-black shadow-lg ${
                            isSpeaking ? 'scale-105 transition-transform' : ''
                          }`}
                        >
                          {getInitials(p.displayName)}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Name & Mute Badge */}
                  <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-2 pointer-events-none">
                    <span className="max-w-[78%] truncate rounded-lg bg-black/55 backdrop-blur-xs px-2 py-0.5 text-[11px] font-bold">
                      {p.displayName}
                      {isMe ? ` (${tr('شما', 'أنت', 'You')})` : ''}
                    </span>
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center ${
                        p.muted || (isMe && micMuted)
                          ? 'bg-rose-600/90 text-white'
                          : isSpeaking
                            ? 'bg-emerald-500/90 text-white'
                            : 'bg-black/45 text-emerald-200'
                      }`}
                    >
                      {p.muted || (isMe && micMuted) ? (
                        <MicOff className="w-3 h-3" />
                      ) : (
                        <Mic className="w-3 h-3" />
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="shrink-0 px-4 py-4 border-t border-white/10 bg-black/30 backdrop-blur-md">
        {showRelayBtn && isPhpChatBackendActive() && transport === 'webrtc' && (
          <div className="mb-3 flex justify-center">
            <button
              type="button"
              onClick={() => void switchToDomesticHostRelay()}
              className="px-4 py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/40 text-amber-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {tr('اتصال از طریق هاست داخلی (بدون VPN)', 'الاتصال عبر الاستضافة المحلية', 'Use domestic host relay (no VPN)')}
            </button>
          </div>
        )}

        <div className="flex items-center justify-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={toggleMic}
            title={micMuted ? tr('باز کردن میکروفون', 'فتح الميكروفون', 'Unmute') : tr('بی‌صدا کردن', 'كتم الصوت', 'Mute')}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              micMuted
                ? 'bg-white text-slate-900'
                : 'bg-white/15 hover:bg-white/25 text-white border border-white/15'
            }`}
          >
            {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {activeCall?.kind === 'video' && (
            <>
              <button
                type="button"
                onClick={toggleCam}
                title={camOff ? tr('روشن کردن دوربین', 'تشغيل الكاميرا', 'Turn camera on') : tr('خاموش کردن دوربین', 'إيقاف الكاميرا', 'Turn camera off')}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  camOff
                    ? 'bg-white text-slate-900'
                    : 'bg-white/15 hover:bg-white/25 text-white border border-white/15'
                }`}
              >
                {camOff ? <CameraOff className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={() => void flipCamera()}
                title={tr('تعویض دوربین', 'تبديل الكاميرا', 'Flip camera')}
                className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/15 flex items-center justify-center transition-all cursor-pointer"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </>
          )}

          {isPhpChatBackendActive() && transport === 'webrtc' && activeCall?.mediaKey && !showRelayBtn && (
            <button
              type="button"
              onClick={() => void switchToDomesticHostRelay()}
              title={tr('هاست داخلی (بدون VPN)', 'استضافة محلية', 'Domestic host relay')}
              className="w-12 h-12 rounded-full bg-white/10 hover:bg-amber-500/30 text-amber-200 border border-amber-300/25 flex items-center justify-center transition-all cursor-pointer"
            >
              <ShieldCheck className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => leaveCall(false)}
            title={tr('خروج از تماس', 'مغادرة المكالمة', 'Leave call')}
            className="w-14 h-12 rounded-full bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-900/40 flex items-center justify-center transition-all cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default GroupCallOverlay;
