import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  Loader2,
  Lock,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import type { ChatCallKind, ChatCallRelayMode, ChatCallSession, ChatProfile } from '../types';
import {
  answerIncomingCallApi,
  endCallApi,
  fetchCallIceConfig,
  formatCallDuration,
  getCallMediaErrorMessage,
  pullCallRelayPacketsApi,
  pushCallRelayPacketApi,
  sendCallIceCandidatesApi,
  startCallRingtone,
  startOutgoingCallApi,
  stopCallRingtone,
  subscribeToMyCalls,
  switchCallToDomesticRelayApi,
} from '../utils/chatCallService';
import { derivePairwiseAesKey, generateEphemeralCallKeyPair } from '../utils/chatE2ee';
import { DomesticCallRelaySession, type RelayPacket } from '../utils/domesticCallRelay';
import { isPhpChatBackendActive } from '../utils/chatService';
import { dismissNativeCallNotification } from '../utils/nativeCallBridge';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';

export interface OutgoingCallRequest {
  roomId: string;
  kind: ChatCallKind;
  calleeId: string;
  calleeName: string;
}

export interface PendingCallAction {
  callId: string;
  action: 'answer' | 'decline' | 'open';
}

interface ChatCallOverlayProps {
  myProfile: ChatProfile | null;
  outgoingRequest: OutgoingCallRequest | null;
  onClearOutgoingRequest: () => void;
  pendingCallAction?: PendingCallAction | null;
  onClearPendingCallAction?: () => void;
}

type UiPhase = 'idle' | 'starting' | 'outgoing' | 'incoming' | 'connecting' | 'active' | 'ended';
type ActiveTransport = 'none' | 'webrtc' | 'php-https';

export default function ChatCallOverlay({
  myProfile,
  outgoingRequest,
  onClearOutgoingRequest,
  pendingCallAction,
  onClearPendingCallAction,
}: ChatCallOverlayProps) {
  const { language, dir, tr } = useLanguage();
  const toDigits = (val: string | number) => formatLocalizedDigits(val, language);

  const [phase, setPhase] = useState<UiPhase>('idle');
  const [currentCall, setCurrentCall] = useState<ChatCallSession | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statusNotice, setStatusNotice] = useState('');
  const [errorText, setErrorText] = useState('');
  const [peerConnState, setPeerConnState] = useState<RTCPeerConnectionState>('new');
  const [activeTransport, setActiveTransport] = useState<ActiveTransport>('none');
  const [relayModeSetting, setRelayModeSetting] = useState<ChatCallRelayMode>('auto');
  const [remoteRelayFrameUrl, setRemoteRelayFrameUrl] = useState<string | null>(null);
  const [showRelaySwitchBtn, setShowRelaySwitchBtn] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const relaySessionRef = useRef<DomesticCallRelaySession | null>(null);
  const ephemeralKeyRef = useRef<{ publicKeyStr: string; privateJwk: JsonWebKey } | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const addedCandidatesRef = useRef<Set<string>>(new Set());
  const pendingIceBatchRef = useRef<string[]>([]);
  const iceFlushTimerRef = useRef<number | null>(null);
  const activeCallIdRef = useRef<string | null>(null);
  const phaseRef = useRef<UiPhase>('idle');
  const activeTransportRef = useRef<ActiveTransport>('none');
  const relayModeSettingRef = useRef<ChatCallRelayMode>('auto');
  const micMutedRef = useRef(false);
  const camOffRef = useRef(false);
  const handledEndedCallIdsRef = useRef<Set<string>>(new Set());
  const closeOverlayTimerRef = useRef<number | null>(null);
  const connectFailTimerRef = useRef<number | null>(null);
  const autoFallbackTimerRef = useRef<number | null>(null);
  const callAttemptIdRef = useRef(0);
  const pendingActionHandledRef = useRef<string | null>(null);
  const relayStartingRef = useRef(false);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    activeTransportRef.current = activeTransport;
  }, [activeTransport]);
  useEffect(() => {
    relayModeSettingRef.current = relayModeSetting;
  }, [relayModeSetting]);
  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);
  useEffect(() => {
    camOffRef.current = camOff;
  }, [camOff]);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      try {
        void wakeLockRef.current.release();
      } catch {
        // Ignore
      }
      wakeLockRef.current = null;
    }
  }, []);

  const acquireWakeLock = useCallback(() => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav?.wakeLock?.request && !wakeLockRef.current) {
        void nav.wakeLock
          .request('screen')
          .then((sentinel) => {
            wakeLockRef.current = sentinel;
          })
          .catch(() => {});
      }
    } catch {
      // Unsupported browser
    }
  }, []);

  const attachLocalStream = useCallback((stream: MediaStream | null) => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
  }, []);

  const attachRemoteStream = useCallback((stream: MediaStream | null) => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = stream;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = stream;
      if (stream) {
        void remoteAudioRef.current.play().catch(() => {});
      }
    }
  }, []);

  const stopPcOnly = useCallback(() => {
    if (iceFlushTimerRef.current !== null) {
      window.clearTimeout(iceFlushTimerRef.current);
      iceFlushTimerRef.current = null;
    }
    if (autoFallbackTimerRef.current !== null) {
      window.clearTimeout(autoFallbackTimerRef.current);
      autoFallbackTimerRef.current = null;
    }
    pendingIceBatchRef.current = [];
    addedCandidatesRef.current.clear();
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // Ignore
      }
      pcRef.current = null;
    }
  }, []);

  const stopRelayOnly = useCallback(() => {
    relayStartingRef.current = false;
    if (relaySessionRef.current) {
      try {
        relaySessionRef.current.stop();
      } catch {
        // Ignore
      }
      relaySessionRef.current = null;
    }
    setRemoteRelayFrameUrl(null);
  }, []);

  const ensureLocalMedia = useCallback(
    async (kind: ChatCallKind, facing: 'user' | 'environment' = 'user'): Promise<MediaStream> => {
      if (localStreamRef.current) {
        const hasAudio = localStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live');
        const hasVideo =
          kind !== 'video' || localStreamRef.current.getVideoTracks().some((t) => t.readyState === 'live');
        if (hasAudio && hasVideo) {
          attachLocalStream(localStreamRef.current);
          return localStreamRef.current;
        }
      }
      const constraints: MediaStreamConstraints = {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 16000,
        },
        video:
          kind === 'video'
            ? {
                facingMode: facing,
                width: { ideal: 320, max: 480 },
                height: { ideal: 240, max: 360 },
                frameRate: { ideal: 15, max: 20 },
              }
            : false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      localStreamRef.current = stream;
      attachLocalStream(stream);
      return stream;
    },
    [attachLocalStream]
  );

  const cleanupMediaAndPc = useCallback(() => {
    stopCallRingtone();
    releaseWakeLock();
    if (connectFailTimerRef.current !== null) {
      window.clearTimeout(connectFailTimerRef.current);
      connectFailTimerRef.current = null;
    }
    stopPcOnly();
    stopRelayOnly();
    ephemeralKeyRef.current = null;

    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      for (const track of remoteStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      remoteStreamRef.current = null;
    }
    attachLocalStream(null);
    attachRemoteStream(null);
    setPeerConnState('new');
    setActiveTransport('none');
    setShowRelaySwitchBtn(false);
    setMicMuted(false);
    setCamOff(false);
    setElapsedSec(0);
  }, [attachLocalStream, attachRemoteStream, releaseWakeLock, stopPcOnly, stopRelayOnly]);

  const detachAndDeferCleanup = useCallback(
    (endedId: string) => {
      if (connectFailTimerRef.current !== null) {
        window.clearTimeout(connectFailTimerRef.current);
        connectFailTimerRef.current = null;
      }
      if (iceFlushTimerRef.current !== null) {
        window.clearTimeout(iceFlushTimerRef.current);
        iceFlushTimerRef.current = null;
      }
      if (autoFallbackTimerRef.current !== null) {
        window.clearTimeout(autoFallbackTimerRef.current);
        autoFallbackTimerRef.current = null;
      }
      pendingIceBatchRef.current = [];
      addedCandidatesRef.current.clear();

      const pc = pcRef.current;
      pcRef.current = null;
      const relay = relaySessionRef.current;
      relaySessionRef.current = null;
      relayStartingRef.current = false;
      const localStream = localStreamRef.current;
      localStreamRef.current = null;
      const remoteStream = remoteStreamRef.current;
      remoteStreamRef.current = null;
      const wakeLock = wakeLockRef.current;
      wakeLockRef.current = null;
      ephemeralKeyRef.current = null;

      // Clear DOM media references right away so WebView drops the video layer immediately
      attachLocalStream(null);
      attachRemoteStream(null);
      setRemoteRelayFrameUrl(null);
      setPeerConnState('new');
      setActiveTransport('none');
      activeTransportRef.current = 'none';
      setShowRelaySwitchBtn(false);
      setMicMuted(false);
      setCamOff(false);
      setElapsedSec(0);

      // Stop ringtone synchronously so audio stops instantly on tap
      stopCallRingtone();

      // Defer blocking WebRTC/hardware track teardown to the next macrotask
      // so the call overlay closes on the very next frame (0ms perceived delay)
      window.setTimeout(() => {
        if (endedId) {
          void dismissNativeCallNotification(endedId);
        }
        if (wakeLock) {
          void wakeLock.release().catch(() => {});
        }
        if (relay) {
          try {
            relay.stop();
          } catch {
            // Ignore
          }
        }
        if (pc) {
          try {
            pc.onicecandidate = null;
            pc.ontrack = null;
            pc.onconnectionstatechange = null;
            pc.close();
          } catch {
            // Ignore
          }
        }
        if (localStream) {
          for (const track of localStream.getTracks()) {
            try {
              track.stop();
            } catch {
              // Ignore
            }
          }
        }
        if (remoteStream) {
          for (const track of remoteStream.getTracks()) {
            try {
              track.stop();
            } catch {
              // Ignore
            }
          }
        }
      }, 0);
    },
    [attachLocalStream, attachRemoteStream]
  );

  const immediateDismissCallUi = useCallback(() => {
    const endedId = activeCallIdRef.current || '';
    if (closeOverlayTimerRef.current !== null) {
      window.clearTimeout(closeOverlayTimerRef.current);
      closeOverlayTimerRef.current = null;
    }
    phaseRef.current = 'idle';
    activeCallIdRef.current = null;
    setPhase('idle');
    setCurrentCall(null);
    setStatusNotice('');
    setErrorText('');
    detachAndDeferCleanup(endedId);
  }, [detachAndDeferCleanup]);

  const finishCallUi = useCallback(
    (message: string, delayMs = 700) => {
      if (delayMs <= 0) {
        immediateDismissCallUi();
        return;
      }
      const endedId = activeCallIdRef.current || '';
      activeCallIdRef.current = null;
      phaseRef.current = 'ended';
      detachAndDeferCleanup(endedId);
      setStatusNotice(message);
      setPhase('ended');
      if (closeOverlayTimerRef.current !== null) {
        window.clearTimeout(closeOverlayTimerRef.current);
      }
      closeOverlayTimerRef.current = window.setTimeout(() => {
        closeOverlayTimerRef.current = null;
        phaseRef.current = 'idle';
        setPhase('idle');
        setCurrentCall(null);
        setStatusNotice('');
        setErrorText('');
      }, delayMs);
    },
    [detachAndDeferCleanup, immediateDismissCallUi]
  );

  // Start encrypted domestic PHP HTTPS relay session
  const startDomesticRelaySession = useCallback(
    async (call: ChatCallSession, peerE2eePub?: string) => {
      if (relayStartingRef.current || relaySessionRef.current) return;
      if (!isPhpChatBackendActive()) return;

      relayStartingRef.current = true;
      try {
        const myEph = ephemeralKeyRef.current || (await generateEphemeralCallKeyPair());
        ephemeralKeyRef.current = myEph;
        if (!myEph) return;

        const remotePub =
          peerE2eePub ||
          (myProfile && call.callerId === myProfile.id ? call.calleeE2eePub : call.callerE2eePub);
        if (!remotePub) {
          // Wait for peer's ephemeral public key in signaling poll
          return;
        }

        const aesKey = await derivePairwiseAesKey(
          myEph.privateJwk,
          remotePub,
          call.id,
          'seddiqi-call-relay-v1'
        );
        if (!aesKey || activeCallIdRef.current !== call.id) return;

        // Cleanly tear down WebRTC if it was trying to connect
        stopPcOnly();
        if (connectFailTimerRef.current !== null) {
          window.clearTimeout(connectFailTimerRef.current);
          connectFailTimerRef.current = null;
        }

        const localStream = await ensureLocalMedia(call.kind, facingMode);
        if (activeCallIdRef.current !== call.id || relaySessionRef.current) return;

        stopCallRingtone();
        setErrorText('');
        setShowRelaySwitchBtn(false);
        setActiveTransport('php-https');
        activeTransportRef.current = 'php-https';
        setPhase('active');

        const session = new DomesticCallRelaySession({
          aesKey,
          isVideo: call.kind === 'video',
          localStream,
          callbacks: {
            pushPacket: async (packet: RelayPacket) => {
              await pushCallRelayPacketApi(call.id, packet);
            },
            pullPackets: async (afterSeq: number) => {
              const res = await pullCallRelayPacketsApi(call.id, afterSeq);
              if (!res.ok) return [];
              return res.packets;
            },
            onRemoteVideoFrame: (blobUrl: string) => {
              setRemoteRelayFrameUrl(blobUrl);
            },
            onPacketActive: () => {
              if (phaseRef.current !== 'active') {
                setPhase('active');
              }
            },
            isMicMuted: () => micMutedRef.current,
            isCamOff: () => camOffRef.current,
          },
        });
        relaySessionRef.current = session;
        session.start();
      } finally {
        relayStartingRef.current = false;
      }
    },
    [ensureLocalMedia, facingMode, myProfile, stopPcOnly]
  );

  const triggerManualSwitchToDomesticRelay = useCallback(async () => {
    const call = currentCall;
    if (!call?.id || !isPhpChatBackendActive()) return;
    setErrorText('');
    setStatusNotice(
      tr(
        'در حال انتقال تماس به هاست داخلی (بدون VPN)...',
        'جارٍ التحويل إلى الاستضافة المحلية...',
        'Switching to encrypted domestic host relay...'
      )
    );
    const myEph = ephemeralKeyRef.current || (await generateEphemeralCallKeyPair());
    ephemeralKeyRef.current = myEph;
    const res = await switchCallToDomesticRelayApi(call.id, myEph?.publicKeyStr);
    if (res.ok && res.call) {
      setCurrentCall(res.call);
      const peerPub =
        myProfile && res.call.callerId === myProfile.id
          ? res.call.calleeE2eePub
          : res.call.callerE2eePub;
      if (peerPub) {
        await startDomesticRelaySession(res.call, peerPub);
      } else {
        setShowRelaySwitchBtn(false);
        setActiveTransport('php-https');
      }
    }
  }, [currentCall, myProfile, startDomesticRelaySession, tr]);

  // Keep screen awake during ringing/connecting/active calls
  useEffect(() => {
    if (phase === 'idle' || phase === 'ended') {
      releaseWakeLock();
    } else {
      acquireWakeLock();
    }
  }, [phase, acquireWakeLock, releaseWakeLock]);

  // Elapsed timer during active call
  useEffect(() => {
    if (phase !== 'active') return;
    const t = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [phase]);

  // Re-attach video elements whenever phase changes
  useEffect(() => {
    if (localStreamRef.current) attachLocalStream(localStreamRef.current);
    if (remoteStreamRef.current) attachRemoteStream(remoteStreamRef.current);
  }, [phase, activeTransport, attachLocalStream, attachRemoteStream]);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupMediaAndPc();
      if (closeOverlayTimerRef.current !== null) {
        window.clearTimeout(closeOverlayTimerRef.current);
      }
    };
  }, [cleanupMediaAndPc]);

  const queueIceCandidate = useCallback(
    (candidateJson: string, role: 'caller' | 'callee') => {
      pendingIceBatchRef.current.push(candidateJson);
      if (iceFlushTimerRef.current !== null) return;
      iceFlushTimerRef.current = window.setTimeout(() => {
        iceFlushTimerRef.current = null;
        const callId = activeCallIdRef.current;
        const batch = pendingIceBatchRef.current.splice(0, 20);
        if (callId && batch.length > 0) {
          void sendCallIceCandidatesApi(callId, batch, role);
        }
      }, 350);
    },
    []
  );

  const applyRemoteCandidates = useCallback(async (list?: string[]) => {
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription || !Array.isArray(list)) return;
    for (const raw of list) {
      if (!raw || addedCandidatesRef.current.has(raw)) continue;
      try {
        const init = JSON.parse(raw) as RTCIceCandidateInit;
        addedCandidatesRef.current.add(raw);
        await pc.addIceCandidate(new RTCIceCandidate(init));
      } catch {
        // Ignore stale or invalid candidate
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    async (kind: ChatCallKind, role: 'caller' | 'callee', iceServers: RTCIceServer[]) => {
      const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 2 });
      pcRef.current = pc;

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;
      attachRemoteStream(remoteStream);

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) {
          for (const track of stream.getTracks()) {
            if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
              remoteStream.addTrack(track);
            }
          }
        } else if (event.track) {
          remoteStream.addTrack(event.track);
        }
        attachRemoteStream(remoteStream);
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const json = JSON.stringify(event.candidate.toJSON());
        if (activeCallIdRef.current) {
          queueIceCandidate(json, role);
        } else {
          pendingIceBatchRef.current.push(json);
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        setPeerConnState(st);
        if (st === 'connected') {
          if (connectFailTimerRef.current !== null) {
            window.clearTimeout(connectFailTimerRef.current);
            connectFailTimerRef.current = null;
          }
          if (autoFallbackTimerRef.current !== null) {
            window.clearTimeout(autoFallbackTimerRef.current);
            autoFallbackTimerRef.current = null;
          }
          stopCallRingtone();
          setActiveTransport('webrtc');
          setShowRelaySwitchBtn(false);
          setPhase('active');
          setStatusNotice('');
          setErrorText('');
        } else if (st === 'failed') {
          if (isPhpChatBackendActive() && relayModeSettingRef.current !== 'webrtc' && activeCallIdRef.current) {
            const callId = activeCallIdRef.current;
            const myEph = ephemeralKeyRef.current;
            void switchCallToDomesticRelayApi(callId, myEph?.publicKeyStr);
          } else {
            setShowRelaySwitchBtn(isPhpChatBackendActive());
            setErrorText(
              tr(
                'اتصال مستقیم برقرار نشد. می‌توانید با دکمه زیر از طریق هاست داخلی (بدون فیلترشکن) وصل شوید.',
                'تعذّر الاتصال المباشر؛ يمكنك التحويل إلى الاستضافة المحلية.',
                'Direct connection failed. Switch to the domestic host relay below.'
              )
            );
          }
        }
      };

      const localStream = await ensureLocalMedia(kind, facingMode);
      for (const track of localStream.getTracks()) {
        pc.addTrack(track, localStream);
      }
      return pc;
    },
    [attachRemoteStream, ensureLocalMedia, facingMode, queueIceCandidate, tr]
  );

  // Schedule fast automatic switch to domestic Iranian PHP relay when WebRTC stalls without VPN
  const scheduleAutoDomesticFallback = useCallback(
    (callId: string) => {
      if (autoFallbackTimerRef.current !== null) {
        window.clearTimeout(autoFallbackTimerRef.current);
      }
      if (!isPhpChatBackendActive()) return;
      if (relayModeSettingRef.current === 'webrtc') {
        setShowRelaySwitchBtn(true);
        return;
      }
      autoFallbackTimerRef.current = window.setTimeout(() => {
        if (
          phaseRef.current === 'connecting' &&
          activeTransportRef.current !== 'php-https' &&
          activeCallIdRef.current === callId
        ) {
          setShowRelaySwitchBtn(true);
          const myEph = ephemeralKeyRef.current;
          void switchCallToDomesticRelayApi(callId, myEph?.publicKeyStr);
        }
      }, 3500);
    },
    []
  );

  // Start outgoing call when triggered from FamilyChatModal
  useEffect(() => {
    if (!outgoingRequest || !myProfile?.id) return;
    if (phaseRef.current !== 'idle') {
      onClearOutgoingRequest();
      return;
    }

    const req = outgoingRequest;
    const attemptId = ++callAttemptIdRef.current;
    phaseRef.current = 'starting';
    onClearOutgoingRequest();

    setErrorText('');
    setStatusNotice('');
    setShowRelaySwitchBtn(false);
    setActiveTransport('none');
    setPhase('starting');
    setCurrentCall({
      id: '',
      roomId: req.roomId,
      kind: req.kind,
      status: 'ringing',
      callerId: myProfile.id,
      callerName: myProfile.displayName,
      calleeId: req.calleeId,
      calleeName: req.calleeName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    void (async () => {
      try {
        const [{ iceServers, callRelayMode }, myEph] = await Promise.all([
          fetchCallIceConfig(),
          generateEphemeralCallKeyPair(),
        ]);
        if (callAttemptIdRef.current !== attemptId) return;
        setRelayModeSetting(callRelayMode);
        relayModeSettingRef.current = callRelayMode;
        ephemeralKeyRef.current = myEph;

        const forceDomestic = callRelayMode === 'domestic_host' && isPhpChatBackendActive();

        let offerSdp = 'RELAY_ONLY';
        let initialCandidates: string[] = [];

        if (forceDomestic) {
          // Skip STUN/Google completely — immediate Iranian host HTTPS relay!
          await ensureLocalMedia(req.kind, 'user');
        } else {
          const pc = await createPeerConnection(req.kind, 'caller', iceServers);
          if (callAttemptIdRef.current !== attemptId) {
            cleanupMediaAndPc();
            return;
          }
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: req.kind === 'video',
          });
          if (callAttemptIdRef.current !== attemptId) {
            cleanupMediaAndPc();
            return;
          }
          await pc.setLocalDescription(offer);

          // Fast ICE gather window (450ms) so calls ring immediately even when STUN is blocked in Iran
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(() => {
              pc.onicegatheringstatechange = null;
              resolve();
            }, 450);
            pc.onicegatheringstatechange = () => {
              if (pc.iceGatheringState === 'complete') {
                window.clearTimeout(timer);
                pc.onicegatheringstatechange = null;
                resolve();
              }
            };
          });
          if (callAttemptIdRef.current !== attemptId) {
            cleanupMediaAndPc();
            return;
          }
          offerSdp = pc.localDescription?.sdp || offer.sdp || '';
          initialCandidates = pendingIceBatchRef.current.splice(0, 40);
        }

        const startRes = await startOutgoingCallApi({
          roomId: req.roomId,
          kind: req.kind,
          offerSdp,
          callerCandidates: initialCandidates,
          callerId: myProfile.id,
          callerName: myProfile.displayName,
          calleeId: req.calleeId,
          calleeName: req.calleeName,
          relayMode: forceDomestic ? 'php-https' : 'webrtc',
          callerE2eePub: myEph?.publicKeyStr,
        });

        if (callAttemptIdRef.current !== attemptId) {
          if (startRes.ok && startRes.call?.id) {
            void endCallApi(startRes.call.id, 'missed');
          }
          cleanupMediaAndPc();
          return;
        }

        if (!startRes.ok || !startRes.call) {
          finishCallUi(
            startRes.error ||
              tr('برقراری تماس ناموفق بود.', 'تعذّر بدء المكالمة.', 'Could not start call.'),
            2800
          );
          return;
        }

        activeCallIdRef.current = startRes.call.id;
        setCurrentCall(startRes.call);
        if (forceDomestic) setActiveTransport('php-https');
        setPhase('outgoing');
        startCallRingtone('outgoing');
      } catch (err) {
        if (callAttemptIdRef.current !== attemptId) {
          cleanupMediaAndPc();
          return;
        }
        const msg = getCallMediaErrorMessage(err);
        finishCallUi(tr(msg.fa, msg.ar, msg.en), 3200);
      }
    })();
  }, [
    outgoingRequest,
    myProfile,
    onClearOutgoingRequest,
    createPeerConnection,
    ensureLocalMedia,
    cleanupMediaAndPc,
    finishCallUi,
    tr,
  ]);

  const handleAcceptCall = useCallback(
    async (explicitCall?: ChatCallSession) => {
      const target = explicitCall || currentCall;
      if (!target || !myProfile?.id) return;
      const attemptId = ++callAttemptIdRef.current;
      stopCallRingtone();
      setErrorText('');
      phaseRef.current = 'connecting';
      setPhase('connecting');
      activeCallIdRef.current = target.id;
      setCurrentCall(target);

      try {
        const [{ iceServers, callRelayMode }, myEph] = await Promise.all([
          fetchCallIceConfig(),
          generateEphemeralCallKeyPair(),
        ]);
        if (callAttemptIdRef.current !== attemptId || activeCallIdRef.current !== target.id) return;
        setRelayModeSetting(callRelayMode);
        relayModeSettingRef.current = callRelayMode;
        ephemeralKeyRef.current = myEph;

        const useDomestic =
          isPhpChatBackendActive() &&
          (callRelayMode === 'domestic_host' ||
            target.relayMode === 'php-https' ||
            target.offerSdp === 'RELAY_ONLY');

        if (useDomestic) {
          await ensureLocalMedia(target.kind, 'user');
          if (callAttemptIdRef.current !== attemptId || activeCallIdRef.current !== target.id) {
            cleanupMediaAndPc();
            return;
          }
          const ansRes = await answerIncomingCallApi({
            callId: target.id,
            answerSdp: 'RELAY_ONLY',
            calleeCandidates: [],
            relayMode: 'php-https',
            calleeE2eePub: myEph?.publicKeyStr,
          });
          if (callAttemptIdRef.current !== attemptId || activeCallIdRef.current !== target.id) {
            if (ansRes.ok) void endCallApi(target.id, 'ended');
            cleanupMediaAndPc();
            return;
          }
          if (!ansRes.ok) {
            finishCallUi(
              ansRes.error || tr('تماس دیگر در دسترس نیست.', 'المكالمة لم تعد متاحة.', 'Call unavailable.'),
              1400
            );
            return;
          }
          const updatedCall = ansRes.call || target;
          setCurrentCall(updatedCall);
          await startDomesticRelaySession(updatedCall, updatedCall.callerE2eePub || target.callerE2eePub);
          return;
        }

        if (!target.offerSdp) {
          finishCallUi(tr('اطلاعات تماس ناقص است.', 'بيانات المكالمة ناقصة.', 'Call offer missing.'), 1400);
          return;
        }

        const pc = await createPeerConnection(target.kind, 'callee', iceServers);
        if (callAttemptIdRef.current !== attemptId || activeCallIdRef.current !== target.id) {
          cleanupMediaAndPc();
          return;
        }
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: target.offerSdp }));
        await applyRemoteCandidates(target.callerCandidates);
        const answer = await pc.createAnswer();
        if (callAttemptIdRef.current !== attemptId || activeCallIdRef.current !== target.id) {
          cleanupMediaAndPc();
          return;
        }
        await pc.setLocalDescription(answer);

        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 450);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') {
              window.clearTimeout(timer);
              resolve();
            }
          };
        });
        if (callAttemptIdRef.current !== attemptId || activeCallIdRef.current !== target.id) {
          cleanupMediaAndPc();
          return;
        }

        const calleeCands = pendingIceBatchRef.current.splice(0, 40);
        const ansRes = await answerIncomingCallApi({
          callId: target.id,
          answerSdp: pc.localDescription?.sdp || answer.sdp || '',
          calleeCandidates: calleeCands,
          relayMode: 'webrtc',
          calleeE2eePub: myEph?.publicKeyStr,
        });
        if (callAttemptIdRef.current !== attemptId || activeCallIdRef.current !== target.id) {
          if (ansRes.ok) void endCallApi(target.id, 'ended');
          cleanupMediaAndPc();
          return;
        }
        if (!ansRes.ok) {
          finishCallUi(
            ansRes.error || tr('تماس دیگر در دسترس نیست.', 'المكالمة لم تعد متاحة.', 'Call is no longer available.'),
            1400
          );
          return;
        }
        if (ansRes.call) {
          setCurrentCall(ansRes.call);
        }
        scheduleAutoDomesticFallback(target.id);
        connectFailTimerRef.current = window.setTimeout(() => {
          if (phaseRef.current === 'connecting' && activeTransportRef.current !== 'php-https') {
            setShowRelaySwitchBtn(isPhpChatBackendActive());
            setErrorText(
              tr(
                'برقراری صدا/تصویر طول کشید؛ می‌توانید با دکمه زیر از طریق هاست داخلی (بدون فیلترشکن) وصل شوید.',
                'تأخر الاتصال؛ يمكنك التحويل إلى الاستضافة المحلية.',
                'Connection is slow; try switching to the domestic host relay.'
              )
            );
          }
        }, 12000);
      } catch (err) {
        if (callAttemptIdRef.current !== attemptId) {
          cleanupMediaAndPc();
          return;
        }
        const msg = getCallMediaErrorMessage(err);
        void endCallApi(target.id, 'rejected');
        handledEndedCallIdsRef.current.add(target.id);
        finishCallUi(tr(msg.fa, msg.ar, msg.en), 1800);
      }
    },
    [
      applyRemoteCandidates,
      cleanupMediaAndPc,
      createPeerConnection,
      currentCall,
      ensureLocalMedia,
      finishCallUi,
      myProfile?.id,
      scheduleAutoDomesticFallback,
      startDomesticRelaySession,
      tr,
    ]
  );

  // Listen for incoming calls and live signaling updates
  const pollIntervalMs = phase === 'outgoing' || phase === 'connecting' || phase === 'incoming' ? 1000 : 2500;
  useEffect(() => {
    if (!myProfile?.id) return;
    const unsub = subscribeToMyCalls(
      myProfile.id,
      (calls) => {
        const activeId = activeCallIdRef.current;
        const currPhase = phaseRef.current;

        if (activeId) {
          const matched = calls.find((c) => c.id === activeId);
          if (!matched) return;
          setCurrentCall(matched);

          if (matched.status === 'rejected' || matched.status === 'ended' || matched.status === 'missed') {
            handledEndedCallIdsRef.current.add(matched.id);
            const msg =
              matched.status === 'rejected'
                ? tr('تماس رد شد.', 'تم رفض المكالمة.', 'Call declined.')
                : matched.status === 'missed'
                  ? tr('پاسخی داده نشد.', 'لم يتم الرد.', 'No answer.')
                  : tr('تماس پایان یافت.', 'انتهت المكالمة.', 'Call ended.');
            finishCallUi(msg, 650);
            return;
          }

          const isCaller = matched.callerId === myProfile.id;
          const peerPub = isCaller ? matched.calleeE2eePub : matched.callerE2eePub;

          // Switch seamlessly to encrypted domestic PHP HTTPS relay whenever either side requests it
          if (matched.status === 'active' && matched.relayMode === 'php-https' && isPhpChatBackendActive()) {
            if (!relaySessionRef.current && peerPub) {
              void startDomesticRelaySession(matched, peerPub);
            }
            return;
          }

          if (isCaller && matched.status === 'active' && matched.answerSdp && pcRef.current) {
            const pc = pcRef.current;
            if (!pc.remoteDescription && matched.answerSdp !== 'RELAY_ONLY') {
              stopCallRingtone();
              setPhase('connecting');
              void pc
                .setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: matched.answerSdp }))
                .then(() => applyRemoteCandidates(matched.calleeCandidates))
                .catch(() => {});
              scheduleAutoDomesticFallback(matched.id);
              connectFailTimerRef.current = window.setTimeout(() => {
                if (phaseRef.current === 'connecting' && activeTransportRef.current !== 'php-https') {
                  setShowRelaySwitchBtn(isPhpChatBackendActive());
                  setErrorText(
                    tr(
                      'برقراری صدا/تصویر طول کشید؛ می‌توانید با دکمه زیر از طریق هاست داخلی (بدون فیلترشکن) وصل شوید.',
                      'تأخر الاتصال بسبب قيود الشبكة.',
                      'Connection is slow; try switching to the domestic host relay.'
                    )
                  );
                }
              }, 12000);
            } else {
              void applyRemoteCandidates(matched.calleeCandidates);
            }
          } else if (!isCaller && matched.status === 'active' && pcRef.current) {
            void applyRemoteCandidates(matched.callerCandidates);
          }
          return;
        }

        // Fresh incoming ringing call
        if (currPhase === 'idle') {
          const incoming = calls.find(
            (c) =>
              c.status === 'ringing' &&
              c.calleeId === myProfile.id &&
              !handledEndedCallIdsRef.current.has(c.id)
          );
          if (incoming) {
            activeCallIdRef.current = incoming.id;
            setCurrentCall(incoming);
            setErrorText('');
            setStatusNotice('');
            setPhase('incoming');
            startCallRingtone('incoming');

            // Auto-handle notification action buttons (Answer / Decline)
            if (
              pendingCallAction &&
              pendingCallAction.callId === incoming.id &&
              pendingActionHandledRef.current !== `${incoming.id}:${pendingCallAction.action}`
            ) {
              pendingActionHandledRef.current = `${incoming.id}:${pendingCallAction.action}`;
              const act = pendingCallAction.action;
              onClearPendingCallAction?.();
              if (act === 'answer') {
                void handleAcceptCall(incoming);
              } else if (act === 'decline') {
                handledEndedCallIdsRef.current.add(incoming.id);
                void endCallApi(incoming.id, 'rejected');
                immediateDismissCallUi();
              }
            }
          }
        }
      },
      pollIntervalMs
    );
    return () => unsub();
  }, [
    myProfile?.id,
    pollIntervalMs,
    applyRemoteCandidates,
    finishCallUi,
    handleAcceptCall,
    immediateDismissCallUi,
    onClearPendingCallAction,
    pendingCallAction,
    scheduleAutoDomesticFallback,
    startDomesticRelaySession,
    tr,
  ]);

  // Also apply pendingCallAction if call is already ringing on screen
  useEffect(() => {
    if (!pendingCallAction || !currentCall || currentCall.id !== pendingCallAction.callId) return;
    const key = `${currentCall.id}:${pendingCallAction.action}`;
    if (pendingActionHandledRef.current === key) return;
    if (phaseRef.current !== 'incoming') return;
    pendingActionHandledRef.current = key;
    const act = pendingCallAction.action;
    onClearPendingCallAction?.();
    if (act === 'answer') {
      void handleAcceptCall(currentCall);
    } else if (act === 'decline') {
      handledEndedCallIdsRef.current.add(currentCall.id);
      void endCallApi(currentCall.id, 'rejected');
      immediateDismissCallUi();
    }
  }, [currentCall, handleAcceptCall, immediateDismissCallUi, onClearPendingCallAction, pendingCallAction]);

  const handleDeclineCall = () => {
    callAttemptIdRef.current++;
    const id = activeCallIdRef.current || currentCall?.id;
    if (id) {
      handledEndedCallIdsRef.current.add(id);
      void endCallApi(id, 'rejected');
    }
    immediateDismissCallUi();
  };

  const handleHangup = () => {
    callAttemptIdRef.current++;
    const id = activeCallIdRef.current || currentCall?.id;
    const endStatus =
      phaseRef.current === 'outgoing' || phaseRef.current === 'starting' ? 'missed' : 'ended';
    if (id) {
      handledEndedCallIdsRef.current.add(id);
      void endCallApi(id, endStatus);
    }
    immediateDismissCallUi();
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    const next = !micMuted;
    if (stream) {
      for (const track of stream.getAudioTracks()) {
        track.enabled = !next;
      }
    }
    setMicMuted(next);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    const next = !camOff;
    if (stream) {
      for (const track of stream.getVideoTracks()) {
        track.enabled = !next;
      }
    }
    setCamOff(next);
  };

  const flipCamera = async () => {
    if (!localStreamRef.current) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: nextFacing,
          width: { ideal: 320, max: 480 },
          height: { ideal: 240, max: 360 },
          frameRate: { ideal: 15, max: 20 },
        },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;
      if (pcRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newTrack);
        }
      }
      const oldTracks = localStreamRef.current.getVideoTracks();
      for (const t of oldTracks) {
        t.stop();
        localStreamRef.current.removeTrack(t);
      }
      localStreamRef.current.addTrack(newTrack);
      attachLocalStream(localStreamRef.current);
      setFacingMode(nextFacing);
      setCamOff(false);
    } catch {
      // Ignore camera flip failure on single-camera devices
    }
  };

  if (phase === 'idle' || !currentCall) {
    return null;
  }

  const isVideo = currentCall.kind === 'video';
  const isIncoming = phase === 'incoming';
  const isRelayActive = activeTransport === 'php-https';
  const peerName =
    myProfile && currentCall.callerId === myProfile.id
      ? currentCall.calleeName
      : currentCall.callerName;

  const statusLabel =
    phase === 'ended'
      ? statusNotice || tr('تماس پایان یافت', 'انتهت المكالمة', 'Call ended')
      : phase === 'incoming'
        ? isVideo
          ? tr('تماس تصویری ورودی', 'مكالمة فيديو واردة', 'Incoming video call')
          : tr('تماس صوتی ورودی', 'مكالمة صوتية واردة', 'Incoming voice call')
        : phase === 'starting'
          ? tr('در حال آماده‌سازی...', 'جارٍ التجهيز...', 'Preparing...')
          : phase === 'outgoing'
            ? tr('در حال زنگ خوردن...', 'جارٍ الرنين...', 'Ringing...')
            : phase === 'connecting'
              ? tr('در حال اتصال...', 'جارٍ الاتصال...', 'Connecting...')
              : toDigits(formatCallDuration(elapsedSec));

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[1300] h-[100dvh] w-screen flex items-center justify-center bg-slate-950 text-white select-none overflow-hidden"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Remote video: WebRTC video element */}
      {isVideo && !isRelayActive && (phase === 'active' || phase === 'connecting' || phase === 'outgoing') && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Remote video: Encrypted Iranian host relay JPEG stream */}
      {isVideo && isRelayActive && remoteRelayFrameUrl && (phase === 'active' || phase === 'connecting') && (
        <img
          src={remoteRelayFrameUrl}
          alt={peerName}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Atmospheric full-screen phone call backdrop */}
      {(!isVideo ||
        phase === 'incoming' ||
        phase === 'starting' ||
        phase === 'ended' ||
        (isRelayActive && !remoteRelayFrameUrl)) && (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,_rgba(16,185,129,0.28),_rgba(27,67,50,0.88)_38%,_rgba(2,6,23,0.99)_82%)]" />
      )}

      {/* Subtle dark vignette for crisp text contrast */}
      {isVideo && (
        <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/80 pointer-events-none" />
      )}

      {/* PiP Local Self Preview */}
      {isVideo && phase !== 'incoming' && phase !== 'ended' && (
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className={`absolute top-5 end-4 w-24 sm:w-32 h-32 sm:h-44 rounded-2xl object-cover border-2 border-white/30 shadow-2xl bg-slate-900 z-20 ${
            facingMode === 'user' ? 'scale-x-[-1]' : ''
          } ${camOff ? 'opacity-20' : 'opacity-100'}`}
        />
      )}

      <div className="relative z-10 w-full h-full flex flex-col items-center justify-between pt-[max(3rem,env(safe-area-inset-top))] pb-[max(2.75rem,env(safe-area-inset-bottom))] px-6">
        {/* Top E2EE / Connection Mode Indicator */}
        <div className="w-full flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/35 border border-white/15 backdrop-blur-md text-[11px] font-bold text-emerald-200">
            <Lock className="w-3 h-3 text-emerald-400" />
            <span>
              {isRelayActive
                ? tr('رمزگذاری سرتاسری • هاست داخلی (بدون VPN)', 'تشفير كامل • استضافة محلية', 'E2EE • Domestic Host Relay')
                : activeTransport === 'webrtc'
                  ? tr('رمزگذاری سرتاسری • اتصال مستقیم', 'تشفير كامل • اتصال مباشر', 'E2EE • Direct P2P')
                  : tr('تماس رمزگذاری‌شده خانوادگی', 'مكالمة عائلية مشفرة', 'Encrypted Family Call')}
            </span>
          </div>
          {statusNotice && phase !== 'ended' && (
            <div className="px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-400/30 text-[11px] font-bold text-amber-200">
              {statusNotice}
            </div>
          )}
        </div>

        {/* Center Identity with Native Triple-Ring Pulse */}
        <div className="flex flex-col items-center text-center space-y-5 my-auto">
          {(!isVideo || phase !== 'active' || (isRelayActive && !remoteRelayFrameUrl)) && (
            <div className="relative flex items-center justify-center w-40 h-40">
              {(phase === 'incoming' || phase === 'outgoing' || phase === 'connecting') && (
                <>
                  <span className="absolute inset-0 rounded-full bg-emerald-400/15 animate-ping" />
                  <span className="absolute inset-3 rounded-full bg-emerald-400/20 animate-pulse" />
                  <span className="absolute inset-6 rounded-full border-2 border-emerald-300/35" />
                </>
              )}
              <div className="relative w-28 h-28 rounded-full bg-gradient-to-br from-emerald-600 to-[#1B4332] border-2 border-emerald-300/60 flex items-center justify-center text-5xl font-black shadow-[0_0_50px_rgba(16,185,129,0.35)]">
                {(peerName || '؟').slice(0, 1)}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow-md">
              {peerName}
            </h2>
            <p className="text-sm sm:text-base font-bold text-emerald-200 flex items-center justify-center gap-2">
              {(phase === 'starting' || phase === 'connecting') && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              {isIncoming && (
                isVideo ? <Video className="w-4 h-4 text-emerald-300 animate-pulse" /> : <Phone className="w-4 h-4 text-emerald-300 animate-pulse" />
              )}
              <span>{statusLabel}</span>
            </p>
            {isIncoming && (
              <p className="text-xs text-emerald-100/75 font-medium flex items-center justify-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{tr('چت خانوادگی شجره‌نامه صدیقی', 'الدردشة العائلية', 'Seddiqi Family Chat')}</span>
              </p>
            )}
            {peerConnState === ('reconnecting' as RTCPeerConnectionState) && (
              <p className="text-xs text-amber-300 font-bold">
                {tr('در حال اتصال مجدد...', 'جارٍ إعادة الاتصال...', 'Reconnecting...')}
              </p>
            )}
          </div>

          {errorText && (
            <div className="max-w-sm rounded-2xl bg-rose-950/85 border border-rose-500/40 px-4 py-2.5 text-xs font-bold text-rose-100 leading-relaxed shadow-lg">
              {errorText}
            </div>
          )}

          {showRelaySwitchBtn && !isRelayActive && phase !== 'ended' && phase !== 'incoming' && isPhpChatBackendActive() && (
            <button
              type="button"
              onClick={() => void triggerManualSwitchToDomesticRelay()}
              className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-2 shadow-xl cursor-pointer transition-transform active:scale-95"
            >
              <Wifi className="w-4 h-4" />
              <span>{tr('اتصال از طریق هاست داخلی (بدون VPN)', 'التحويل إلى الاستضافة المحلية', 'Use Domestic Host Relay (No VPN)')}</span>
            </button>
          )}
        </div>

        {/* Bottom Full-Screen Call Controls */}
        <div className="w-full max-w-md flex flex-col items-center gap-5">
          {isIncoming ? (
            <div className="w-full flex items-center justify-around max-w-xs">
              <div className="flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDeclineCall()}
                  className="w-[72px] h-[72px] rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-[0_10px_35px_rgba(225,29,72,0.5)] cursor-pointer transition-transform active:scale-90"
                  aria-label={tr('رد کردن تماس', 'رفض المكالمة', 'Decline call')}
                >
                  <PhoneOff className="w-8 h-8" />
                </button>
                <span className="text-xs font-black text-rose-200">
                  {tr('رد کردن', 'رفض', 'Decline')}
                </span>
              </div>

              <div className="flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleAcceptCall()}
                  className="w-[72px] h-[72px] rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center shadow-[0_10px_35px_rgba(16,185,129,0.55)] animate-bounce cursor-pointer transition-transform active:scale-90"
                  aria-label={tr('پاسخ به تماس', 'الرد على المكالمة', 'Answer call')}
                >
                  {isVideo ? <Video className="w-8 h-8" /> : <Phone className="w-8 h-8" />}
                </button>
                <span className="text-xs font-black text-emerald-200">
                  {tr('پاسخ', 'رد', 'Answer')}
                </span>
              </div>
            </div>
          ) : phase !== 'ended' ? (
            <div className="flex items-center justify-center gap-4 sm:gap-5 px-5 py-3.5 rounded-3xl bg-black/50 backdrop-blur-md border border-white/15 shadow-2xl">
              <button
                type="button"
                onClick={toggleMic}
                title={micMuted ? tr('وصل میکروفون', 'تفعيل الميكروفون', 'Unmute') : tr('قطع میکروفون', 'كتم الميكروفون', 'Mute')}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  micMuted ? 'bg-white text-slate-900' : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {isVideo && (
                <>
                  <button
                    type="button"
                    onClick={toggleCamera}
                    title={camOff ? tr('روشن کردن دوربین', 'تشغيل الكاميرا', 'Turn camera on') : tr('خاموش کردن دوربین', 'إيقاف الكاميرا', 'Turn camera off')}
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      camOff ? 'bg-white text-slate-900' : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                  >
                    {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void flipCamera()}
                    title={tr('تعویض دوربین', 'تبديل الكاميرا', 'Switch camera')}
                    className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <SwitchCamera className="w-5 h-5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => void handleHangup()}
                title={tr('قطع تماس', 'إنهاء المكالمة', 'End call')}
                className="w-14 h-12 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg cursor-pointer transition-transform active:scale-95"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
