/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  MessageCircle,
  Users,
  Send,
  Plus,
  Search,
  ChevronRight,
  Reply,
  Trash2,
  Copy,
  Check,
  CheckCheck,
  LogOut,
  UserPlus,
  UserMinus,
  Info,
  Lock,
  Megaphone,
  ArrowUp,
  ArrowDown,
  Archive,
  ShieldAlert,
  Edit3,
  UserCheck,
  Loader2,
  Smile,
  SmilePlus,
  Pin,
  PinOff,
  Bell,
  BellOff,
  Pencil,
  KeyRound,
  User,
  Paperclip,
  Mic,
  Phone,
  Video,
  Download,
  Image as ImageIcon,
  Film,
  ShieldCheck,
} from 'lucide-react';
import type { QueryDocumentSnapshot, DocumentData } from 'firebase/firestore';
import {
  ChatAvatarColor,
  ChatCallKind,
  ChatGroupCallSession,
  ChatMessage,
  ChatMessageAttachment,
  ChatMessageType,
  ChatProfile,
  ChatRoom,
  ChatSession,
  DEFAULT_FAMILY_CHAT_SETTINGS,
  FamilyChatSettings,
  FamilyMember,
} from '../types';
import {
  ChatAttachmentBubble,
  ChatAttachmentMenu,
  ChatMediaLightbox,
  formatAudioDuration,
} from './ChatAttachmentViews';
import {
  CHAT_AVATAR_COLORS,
  CHAT_QUICK_EMOJIS,
  CHAT_REACTION_EMOJIS,
  ChatMediaDownloadPrefs,
  DEFAULT_CHAT_MEDIA_PREFS,
  archiveChatRoom,
  changeChatPasswordApi,
  createGroupRoom,
  editChatMessage,
  getAvatarColorClass,
  getChatAttachmentPreview,
  getChatMediaPrefs,
  getLocalReadMap,
  getMutedRoomIds,
  isProfileOnline,
  loadOlderRoomMessages,
  loginChatAccount,
  markRoomAsRead,
  openOrCreateDirectRoom,
  pinRoomMessage,
  registerChatAccount,
  saveChatMediaPrefs,
  saveStoredChatSession,
  sendChatMessage,
  softDeleteChatMessage,
  subscribeToChatProfiles,
  subscribeToChatSettings,
  subscribeToRoomMessages,
  subscribeToRoomReadStates,
  subscribeToUserChatRooms,
  toggleMessageReaction,
  toggleMutedRoom,
  unpinRoomMessage,
  updateChatProfileApi,
  updateGroupInfo,
  updateGroupMembers,
  updateMyLastSeen,
  uploadChatMediaFile,
  verifyStoredChatSession,
  publishChatE2eeKeyApi,
  saveChatE2eeBackupApi,
  fetchChatE2eeBackupApi,
  saveChatRoomEnvelopesApi,
} from '../utils/chatService';
import {
  E2EE_SEAMLESS_PREFIX,
  E2EE_SERVER_PREVIEW_PLACEHOLDER,
  E2eeDecryptedEnvelope,
  E2eeEncryptedFileMeta,
  LocalE2eeIdentity,
  clearDecryptedMessageCache,
  computeSafetyNumber,
  createEncryptedKeyBackup,
  decryptMessageEnvelope,
  derivePairwiseAesKey,
  deriveSeamlessRoomAesKey,
  encryptFileForChatUpload,
  encryptMessageEnvelope,
  generateRandomRoomKeyB64,
  getOrCreateLocalE2eeIdentity,
  importRawAesKey,
  isE2eeCiphertext,
  isE2eeSupported,
  loadCachedRoomKeyB64,
  restoreEncryptedKeyBackup,
  saveCachedRoomKeyB64,
  unwrapRoomKeyEnvelope,
  wrapRoomKeyForMember,
} from '../utils/chatE2ee';
import {
  ChatNotificationPrefs,
  NotificationPermissionState,
  getChatNotificationDiagnostics,
  getChatNotificationPrefs,
  getNotificationPermissionState,
  parseChatTimestampMs,
  requestChatNotificationPermission,
  saveChatNotificationPrefs,
  sendTestChatNotification,
} from '../utils/chatNotifications';
import {
  isWebPushSupported,
  sendServerTestPush,
  syncWebPushSubscription,
} from '../utils/webPushClient';
import {
  isNativeCallBridgeAvailable,
  openNativeBackgroundPermissions,
  requestNativeCallPermissions,
} from '../utils/nativeCallBridge';
import { APP_VERSION } from '../version';
import { useLanguage } from '../utils/i18n';
import {
  isFemaleMemberLocked,
  useGenderPrivacyUnlocked,
  setGenderPrivacyUnlocked,
  verifyGenderPasscodeAsync,
  getMaskedRelativeLabel,
} from '../utils/genderPrivacy';
import {
  formatLocalizedDigits,
  getLocalizedMemberFullName,
  normalizeSearchText,
} from '../utils/nameTransliteration';

interface FamilyChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  isSuperAdmin: boolean;
  chatSession: ChatSession | null;
  onSessionChange: (session: ChatSession | null) => void;
  onOpenAdminChatSettings: () => void;
  onUnreadCountChange?: (count: number) => void;
  initialTargetProfileId?: string | null;
  onClearInitialTarget?: () => void;
  onStartCall?: (req: {
    roomId: string;
    kind: ChatCallKind;
    calleeId: string;
    calleeName: string;
  }) => void;
  activeGroupCalls?: ChatGroupCallSession[];
  onStartGroupCall?: (req: {
    roomId: string;
    roomTitle: string;
    kind: ChatCallKind;
    joinCallId?: string;
  }) => void;
}

const MESSAGES_PAGE_SIZE = 30;
const URL_REGEX = /(https?:\/\/[^\s<>'"]+)/gi;

function isSafeHttpUrl(candidate: string): boolean {
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderSafeMessageText(text: string, isMine: boolean): React.ReactNode {
  if (!text) return null;
  const parts = text.split(URL_REGEX);
  return parts.map((part, idx) => {
    if (part.match(/^https?:\/\//i) && isSafeHttpUrl(part)) {
      return (
        <a
          key={`lnk-${idx}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className={`underline underline-offset-2 break-all transition-opacity hover:opacity-80 ${
            isMine ? 'text-amber-200' : 'text-emerald-700 dark:text-amber-300'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={`txt-${idx}`}>{part}</React.Fragment>;
  });
}

function getLocaleCode(language: string): string {
  return language === 'ar' ? 'ar-SA' : language === 'en' ? 'en-US' : 'fa-IR';
}

function formatMessageTime(iso: string | undefined, language: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(getLocaleCode(language), { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatRoomListTime(iso: string | undefined, language: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const locale = getLocaleCode(language);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) {
      return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function getDayKey(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  } catch {
    return '';
  }
}

function formatDayLabel(
  iso: string,
  language: string,
  tr: (fa: string, ar: string, en: string) => string
): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yestKey = `${yest.getFullYear()}-${yest.getMonth() + 1}-${yest.getDate()}`;
    const key = getDayKey(iso);
    if (key === todayKey) return tr('امروز', 'اليوم', 'Today');
    if (key === yestKey) return tr('دیروز', 'أمس', 'Yesterday');
    return d.toLocaleDateString(getLocaleCode(language), {
      year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function formatLastSeen(
  lastSeenAt: string | undefined,
  language: string,
  nowMs: number,
  tr: (fa: string, ar: string, en: string) => string
): string {
  if (!lastSeenAt) return tr('آفلاین', 'غير متصل', 'Offline');
  if (isProfileOnline(lastSeenAt, nowMs)) return tr('آنلاین', 'متصل الآن', 'Online');
  const d = new Date(lastSeenAt);
  if (Number.isNaN(d.getTime())) return tr('آفلاین', 'غير متصل', 'Offline');
  const timeStr = d.toLocaleTimeString(getLocaleCode(language), { hour: '2-digit', minute: '2-digit' });
  const now = new Date(nowMs);
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return tr(`آخرین بازدید امروز ${timeStr}`, `آخر ظهور اليوم ${timeStr}`, `Last seen today at ${timeStr}`);
  }
  const dateStr = d.toLocaleDateString(getLocaleCode(language), { month: 'short', day: 'numeric' });
  return tr(`آخرین بازدید ${dateStr}`, `آخر ظهور ${dateStr}`, `Last seen ${dateStr}`);
}

export default function FamilyChatModal({
  isOpen,
  onClose,
  members,
  isSuperAdmin,
  chatSession,
  onSessionChange,
  onOpenAdminChatSettings,
  initialTargetProfileId = null,
  onClearInitialTarget,
  onStartCall,
  activeGroupCalls = [],
  onStartGroupCall,
}: FamilyChatModalProps) {
  const { language, dir, tr } = useLanguage();
  const toDigits = (val: number | string) => formatLocalizedDigits(val, language);

  const [settings, setSettings] = useState<FamilyChatSettings>(DEFAULT_FAMILY_CHAT_SETTINGS);
  const [profiles, setProfiles] = useState<ChatProfile[]>([]);
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [roomFilter, setRoomFilter] = useState<'all' | 'group' | 'direct'>('all');
  const [roomSearch, setRoomSearch] = useState('');
  const [mutedRoomIds, setMutedRoomIds] = useState<string[]>([]);
  const [mediaPrefs, setMediaPrefs] = useState<ChatMediaDownloadPrefs>({ ...DEFAULT_CHAT_MEDIA_PREFS });
  const [notifPrefs, setNotifPrefs] = useState<ChatNotificationPrefs>(() => ({ enabled: true, showPreview: true }));
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(() => getNotificationPermissionState());
  const [notifTestStatus, setNotifTestStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [notifTestBusy, setNotifTestBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Messages state
  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [oldestDoc, setOldestDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [roomReadStates, setRoomReadStates] = useState<Record<string, string>>({});

  // Search inside active room
  const [isRoomMsgSearchOpen, setIsRoomMsgSearchOpen] = useState(false);
  const [roomMsgSearch, setRoomMsgSearch] = useState('');

  // Composer & Message actions state
  const [composerText, setComposerText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [openReactionPickerMsgId, setOpenReactionPickerMsgId] = useState<string | null>(null);
  const [activeMobileMsgId, setActiveMobileMsgId] = useState<string | null>(null);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Sub-views
  const [isNewDirectOpen, setIsNewDirectOpen] = useState(false);
  const [isNewGroupOpen, setIsNewGroupOpen] = useState(false);
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<'profile' | 'media' | 'password' | 'security'>('profile');
  const [myE2eeIdentity, setMyE2eeIdentity] = useState<LocalE2eeIdentity | null>(null);
  const [activeRoomE2eeKey, setActiveRoomE2eeKey] = useState<CryptoKey | null>(null);
  const [seamlessRoomKey, setSeamlessRoomKey] = useState<CryptoKey | null>(null);
  const [decryptedMap, setDecryptedMap] = useState<Record<string, E2eeDecryptedEnvelope>>({});
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [safetyNumber, setSafetyNumber] = useState('');
  const [backupPass, setBackupPass] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const publishedKeyRef = useRef<string>('');
  const wrappedEnvelopesRef = useRef<string>('');
  const prevE2eeRoomIdRef = useRef<string | null>(null);
  const [memberPickerSearch, setMemberPickerSearch] = useState('');
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [selectedGroupMemberIds, setSelectedGroupMemberIds] = useState<string[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Profile editor state
  const [profDisplayName, setProfDisplayName] = useState('');
  const [profBio, setProfBio] = useState('');
  const [profStatusNote, setProfStatusNote] = useState('');
  const [profAvatarColor, setProfAvatarColor] = useState<ChatAvatarColor>('emerald');
  const [profSaving, setProfSaving] = useState(false);
  const [profError, setProfError] = useState('');

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');

  // Edit group info state
  const [editGroupTitle, setEditGroupTitle] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [confirmLeaveGroup, setConfirmLeaveGroup] = useState(false);
  const [addMemberSearch, setAddMemberSearch] = useState('');

  // Auth form state
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authDisplayName, setAuthDisplayName] = useState('');
  const [authLinkedMemberId, setAuthLinkedMemberId] = useState('');
  const [authTreeSearch, setAuthTreeSearch] = useState('');
  const [showAuthTreeDropdown, setShowAuthTreeDropdown] = useState(false);
  const [isPrivacyUnlockOpen, setIsPrivacyUnlockOpen] = useState(false);
  const [privacyPasscodeInput, setPrivacyPasscodeInput] = useState('');
  const [privacyPasscodeError, setPrivacyPasscodeError] = useState('');
  const [privacyUnlockBusy, setPrivacyUnlockBusy] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const genderUnlocked = useGenderPrivacyUnlocked();

  // Rich media attachments & voice recording state
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<{ url: string; fileName?: string } | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceStartRef = useRef<number>(0);
  const voiceCancelledRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const filePickKindRef = useRef<'image' | 'camera' | 'video' | 'audio' | 'file'>('image');

  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const prevRoomIdRef = useRef<string | null>(null);
  const prevLiveLenRef = useRef(0);
  const handledTargetRef = useRef<string | null>(null);

  const pendingTargetProfile = useMemo(
    () => (initialTargetProfileId ? profiles.find((p) => p.id === initialTargetProfileId) || null : null),
    [initialTargetProfileId, profiles]
  );

  // When arriving from a member card's chat icon while signed out, default to Sign In tab
  useEffect(() => {
    if (isOpen && initialTargetProfileId && !chatSession?.profile) {
      setAuthMode('login');
    }
    if (!isOpen) {
      handledTargetRef.current = null;
      setIsEmojiPickerOpen(false);
      setOpenReactionPickerMsgId(null);
      setActiveMobileMsgId(null);
    }
  }, [isOpen, initialTargetProfileId, chatSession?.profile]);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToastMsg({ type, text });
    window.setTimeout(() => {
      setToastMsg((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  }, []);

  // Subscribe to settings & profiles while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const unsubSettings = subscribeToChatSettings(setSettings);
    const unsubProfiles = subscribeToChatProfiles(setProfiles);
    return () => {
      unsubSettings();
      unsubProfiles();
    };
  }, [isOpen]);

  // Refresh stored session token check when opened
  useEffect(() => {
    if (!isOpen || !chatSession?.token) return;
    let cancelled = false;
    verifyStoredChatSession(chatSession.token).then((res) => {
      if (cancelled) return;
      if (res.ok && res.profile) {
        const updated: ChatSession = { profile: res.profile, token: chatSession.token };
        saveStoredChatSession(updated);
        onSessionChange(updated);
      } else if (res.fatal) {
        saveStoredChatSession(null);
        onSessionChange(null);
        if (res.error) setAuthError(res.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const myProfile = chatSession?.profile || null;

  // Load muted rooms & start lightweight presence heartbeat (max once / 90s)
  useEffect(() => {
    if (!isOpen || !myProfile?.id) {
      setRooms([]);
      return;
    }
    setMutedRoomIds(getMutedRoomIds(myProfile.id));
    setMediaPrefs(getChatMediaPrefs(myProfile.id));
    setNotifPrefs(getChatNotificationPrefs(myProfile.id));
    setNotifPermission(getNotificationPermissionState());
    void updateMyLastSeen(myProfile.id);
    const heartbeat = window.setInterval(() => {
      void updateMyLastSeen(myProfile.id);
    }, 90_000);
    const clock = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => {
      window.clearInterval(heartbeat);
      window.clearInterval(clock);
    };
  }, [isOpen, myProfile?.id]);

  // Subscribe to user's rooms
  useEffect(() => {
    if (!isOpen || !myProfile?.id) {
      setRooms([]);
      return;
    }
    const unsub = subscribeToUserChatRooms(myProfile.id, (nextRooms) => {
      setRooms(nextRooms);
    });
    return () => unsub();
  }, [isOpen, myProfile?.id]);

  // Refresh myProfile from live profiles snapshot (to catch mute/suspend status changes immediately)
  const liveMyProfile = useMemo(() => {
    if (!myProfile) return null;
    return profiles.find((p) => p.id === myProfile.id) || myProfile;
  }, [profiles, myProfile]);

  // Automatically open or create the targeted 1-to-1 chat once the user is signed in
  useEffect(() => {
    if (!isOpen || !initialTargetProfileId || !liveMyProfile) return;
    if (handledTargetRef.current === initialTargetProfileId) return;
    const target = profiles.find((p) => p.id === initialTargetProfileId);
    if (!target) return;

    handledTargetRef.current = initialTargetProfileId;
    if (target.id === liveMyProfile.id) {
      showToast('ok', tr('این حساب کاربری خودتان است.', 'هذا حسابك الشخصي.', 'This is your own chat account.'));
      onClearInitialTarget?.();
      return;
    }
    const targetIsProtectedFemale = Boolean(
      target.isProtectedFemale ||
        (target.linkedMemberId &&
          members[target.linkedMemberId] &&
          isFemaleMemberLocked(members[target.linkedMemberId], members, false))
    );
    if (!genderUnlocked && settings.hideProtectedFemalesWhenLocked !== false && targetIsProtectedFemale) {
      onClearInitialTarget?.();
      return;
    }
    if (!settings.allowDirectChats && !isSuperAdmin) {
      showToast('err', tr('ایجاد گفتگوی خصوصی توسط مدیر ارشد غیرفعال است.', 'المحادثات الخاصة معطلة حالياً.', 'Direct chats are disabled.'));
      onClearInitialTarget?.();
      return;
    }

    let cancelled = false;
    setCreatingRoom(true);
    openOrCreateDirectRoom(liveMyProfile, target)
      .then((room) => {
        if (cancelled) return;
        setRooms((prev) => (prev.some((r) => r.id === room.id) ? prev : [room, ...prev]));
        setIsNewDirectOpen(false);
        setIsNewGroupOpen(false);
        setSelectedRoomId(room.id);
        onClearInitialTarget?.();
      })
      .catch(() => {
        if (cancelled) return;
        handledTargetRef.current = null;
        showToast('err', tr('خطا در باز کردن گفتگوی مستقیم.', 'تعذر فتح المحادثة المباشرة.', 'Could not open direct chat.'));
      })
      .finally(() => {
        if (!cancelled) setCreatingRoom(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, initialTargetProfileId, liveMyProfile, profiles, settings.allowDirectChats, isSuperAdmin]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || null,
    [rooms, selectedRoomId]
  );

  // Subscribe to active room messages & read states (for DM read receipt ticks)
  useEffect(() => {
    if (!isOpen || !activeRoom?.id) {
      setLiveMessages([]);
      setOlderMessages([]);
      setOldestDoc(null);
      setHasMoreOlder(false);
      setRoomReadStates({});
      return;
    }
    setOlderMessages([]);
    setOldestDoc(null);
    setHasMoreOlder(false);
    setReplyTo(null);
    setEditingMsg(null);
    setConfirmDeleteMsgId(null);
    setOpenReactionPickerMsgId(null);
    setActiveMobileMsgId(null);
    setConfirmLeaveGroup(false);
    setIsGroupInfoOpen(false);
    setIsRoomMsgSearchOpen(false);
    setRoomMsgSearch('');
    setIsEmojiPickerOpen(false);
    setShowScrollBottom(false);
    setEditGroupTitle(activeRoom.title);
    setEditGroupDesc(activeRoom.description || '');

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('chat-active-room-changed', {
          detail: { roomId: isOpen ? activeRoom.id : null },
        })
      );
    }

    const unsubMsgs = subscribeToRoomMessages(activeRoom.id, MESSAGES_PAGE_SIZE, (msgs, oldest, more) => {
      setLiveMessages(msgs);
      if (prevRoomIdRef.current !== activeRoom.id) {
        setOldestDoc(oldest);
        setHasMoreOlder(more);
        prevRoomIdRef.current = activeRoom.id;
      } else {
        setOldestDoc((curr) => curr || oldest);
        setHasMoreOlder((curr) => (olderMessages.length > 0 ? curr : more));
      }
      if (myProfile?.id && (typeof document === 'undefined' || !document.hidden)) {
        const latestMsgIso = msgs.length > 0 ? msgs[msgs.length - 1].createdAt : activeRoom.lastMessageAt;
        if (latestMsgIso) {
          void markRoomAsRead(activeRoom.id, myProfile.id, latestMsgIso);
        }
      }
    });
    const unsubReads = subscribeToRoomReadStates(activeRoom.id, setRoomReadStates);
    return () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('chat-active-room-changed', { detail: { roomId: null } }));
      }
      unsubMsgs();
      unsubReads();
    };
  }, [isOpen, activeRoom?.id, myProfile?.id]);

  const mergedMessages = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of olderMessages) map.set(m.id, m);
    for (const m of liveMessages) map.set(m.id, m);
    return Array.from(map.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [olderMessages, liveMessages]);

  // E2EE: Generate/load local identity keypair and publish public key
  useEffect(() => {
    if (!isOpen || !liveMyProfile?.id || !isE2eeSupported()) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await getOrCreateLocalE2eeIdentity(liveMyProfile.id);
        if (!res || cancelled) return;
        setMyE2eeIdentity(res.identity);
        const pubTag = `${liveMyProfile.id}:${res.identity.publicKeyStr}`;
        if (
          publishedKeyRef.current !== pubTag &&
          liveMyProfile.e2eePublicKey !== res.identity.publicKeyStr
        ) {
          publishedKeyRef.current = pubTag;
          await publishChatE2eeKeyApi(
            liveMyProfile.id,
            res.identity.publicKeyStr,
            res.identity.fingerprint
          );
        }
      } catch {
        // Ignore transient Web Crypto errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, liveMyProfile?.id, liveMyProfile?.e2eePublicKey]);

  const activeRoomParticipantSig = useMemo(
    () => (activeRoom?.participantIds ? Array.from(new Set(activeRoom.participantIds)).sort().join(',') : ''),
    [activeRoom?.participantIds]
  );

  const activeRoomOtherPeerPubKey = useMemo(() => {
    if (!activeRoom || activeRoom.type !== 'direct' || !liveMyProfile?.id) return '';
    const otherId = activeRoom.participantIds.find((id) => id !== liveMyProfile.id);
    return otherId ? profiles.find((p) => p.id === otherId)?.e2eePublicKey || '' : '';
  }, [activeRoom?.type, activeRoomParticipantSig, liveMyProfile?.id, profiles]);

  const activeRoomEnvelopesSig = useMemo(() => {
    const env = activeRoom?.e2eeEnvelopes || {};
    return Object.keys(env).sort().map((k) => `${k}:${env[k]?.iv || ''}`).join('|');
  }, [activeRoom?.e2eeEnvelopes]);

  // Derive seamless cross-device AES-256-GCM key immediately when active room changes
  useEffect(() => {
    const nextRoomId = isOpen && activeRoom?.id ? activeRoom.id : null;
    if (prevE2eeRoomIdRef.current !== nextRoomId) {
      prevE2eeRoomIdRef.current = nextRoomId;
      setDecryptedMap({});
    }
    if (!isOpen || !activeRoom?.id || !isE2eeSupported()) {
      setSeamlessRoomKey(null);
      return;
    }
    let cancelled = false;
    deriveSeamlessRoomAesKey(activeRoom.id, activeRoom.participantIds)
      .then((key) => {
        if (!cancelled) setSeamlessRoomKey(key);
      })
      .catch(() => {
        if (!cancelled) setSeamlessRoomKey(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeRoom?.id, activeRoomParticipantSig]);

  // E2EE: Derive or unwrap strict per-device AES-256-GCM key for active room (never wipe decryptedMap on polls!)
  useEffect(() => {
    if (!isOpen || !activeRoom || !liveMyProfile || !myE2eeIdentity || !isE2eeSupported()) {
      setActiveRoomE2eeKey(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        if (activeRoom.type === 'direct') {
          if (!activeRoomOtherPeerPubKey) {
            if (!cancelled) setActiveRoomE2eeKey(null);
            return;
          }
          const key = await derivePairwiseAesKey(
            myE2eeIdentity.privateJwk,
            activeRoomOtherPeerPubKey,
            activeRoom.id
          );
          if (!cancelled) setActiveRoomE2eeKey(key);
          return;
        }

        // Group room: load cached raw key, unwrap our envelope, or initialize a new one
        let rawB64 = loadCachedRoomKeyB64(liveMyProfile.id, activeRoom.id);
        const existingEnvelopes = activeRoom.e2eeEnvelopes || {};
        if (!rawB64 && existingEnvelopes[liveMyProfile.id]) {
          rawB64 = await unwrapRoomKeyEnvelope(
            myE2eeIdentity,
            activeRoom.id,
            existingEnvelopes[liveMyProfile.id]
          );
          if (rawB64) {
            saveCachedRoomKeyB64(liveMyProfile.id, activeRoom.id, rawB64);
          }
        }
        if (!rawB64 && Object.keys(existingEnvelopes).length === 0) {
          rawB64 = await generateRandomRoomKeyB64();
          saveCachedRoomKeyB64(liveMyProfile.id, activeRoom.id, rawB64);
        }
        if (!rawB64) {
          if (!cancelled) setActiveRoomE2eeKey(null);
          return;
        }
        const key = await importRawAesKey(rawB64);
        if (!cancelled) setActiveRoomE2eeKey(key);

        // Wrap and distribute the room key to any member who has a public key but lacks an envelope
        const missing: Record<string, { senderId: string; senderPubKey: string; iv: string; ct: string }> = {};
        for (const pid of activeRoom.participantIds) {
          if (existingEnvelopes[pid]) continue;
          const pub =
            pid === liveMyProfile.id
              ? myE2eeIdentity.publicKeyStr
              : profiles.find((p) => p.id === pid)?.e2eePublicKey;
          if (!pub) continue;
          const env = await wrapRoomKeyForMember(myE2eeIdentity, activeRoom.id, rawB64, pub);
          if (env) missing[pid] = env;
        }
        const missingIds = Object.keys(missing);
        if (missingIds.length > 0 && !cancelled) {
          const wrapSig = `${activeRoom.id}:${missingIds.sort().join(',')}`;
          if (wrappedEnvelopesRef.current !== wrapSig) {
            wrappedEnvelopesRef.current = wrapSig;
            await saveChatRoomEnvelopesApi(activeRoom.id, missing);
          }
        }
      } catch {
        if (!cancelled) setActiveRoomE2eeKey(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    activeRoom?.id,
    activeRoom?.type,
    activeRoomParticipantSig,
    activeRoomOtherPeerPubKey,
    activeRoomEnvelopesSig,
    liveMyProfile?.id,
    myE2eeIdentity,
  ]);

  // E2EE: Decrypt both E2EE1 (device-ECDH) and E2EE2 (seamless cross-device AES-256-GCM) asynchronously
  useEffect(() => {
    if ((!activeRoomE2eeKey && !seamlessRoomKey) || mergedMessages.length === 0) return;
    let cancelled = false;
    (async () => {
      const additions: Record<string, E2eeDecryptedEnvelope> = {};
      for (const msg of mergedMessages) {
        if (!isE2eeCiphertext(msg.text)) continue;
        if (decryptedMap[msg.id]) continue;
        const env = await decryptMessageEnvelope(
          activeRoomE2eeKey,
          msg.text,
          `${activeRoom?.id || ''}:${msg.id}:${msg.updatedAt || msg.createdAt}`,
          seamlessRoomKey
        );
        if (env && !cancelled) {
          additions[msg.id] = env;
        }
      }
      if (!cancelled && Object.keys(additions).length > 0) {
        setDecryptedMap((prev) => ({ ...prev, ...additions }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeRoomE2eeKey, seamlessRoomKey, mergedMessages, activeRoom?.id]);

  // Compute 60-digit Safety Number when verification modal opens for a direct chat
  useEffect(() => {
    if (!isSecurityModalOpen || !activeRoom || activeRoom.type !== 'direct' || !liveMyProfile || !myE2eeIdentity) {
      setSafetyNumber('');
      return;
    }
    const otherId = activeRoom.participantIds.find((id) => id !== liveMyProfile.id);
    const otherProfile = otherId ? profiles.find((p) => p.id === otherId) : null;
    if (!otherProfile?.e2eePublicKey) {
      setSafetyNumber('');
      return;
    }
    let cancelled = false;
    computeSafetyNumber(myE2eeIdentity.publicKeyStr, otherProfile.e2eePublicKey)
      .then((num) => {
        if (!cancelled) setSafetyNumber(num);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isSecurityModalOpen, activeRoom, liveMyProfile, myE2eeIdentity, profiles]);

  const getDisplayMsgText = useCallback(
    (msg: ChatMessage | null | undefined): string => {
      if (!msg) return '';
      if (msg.isDeleted) return msg.text;
      if (isE2eeCiphertext(msg.text)) {
        const dec = decryptedMap[msg.id];
        if (dec) return dec.t;
        return tr(
          '🔒 پیام رمزگذاری‌شده (ارسال‌شده در دستگاه قبلی)',
          '🔒 رسالة مشفّرة (من جهاز سابق)',
          '🔒 Encrypted on previous device'
        );
      }
      return msg.text;
    },
    [decryptedMap, tr]
  );

  const visibleMessages = useMemo(() => {
    const hideLocked = !genderUnlocked && settings.hideProtectedFemalesWhenLocked !== false;
    const isSenderHidden = (senderId: string): boolean => {
      if (!hideLocked || !senderId || senderId === myProfile?.id) return false;
      const p = profiles.find((row) => row.id === senderId);
      if (!p) return false;
      return Boolean(
        p.isProtectedFemale ||
          (p.linkedMemberId &&
            members[p.linkedMemberId] &&
            isFemaleMemberLocked(members[p.linkedMemberId], members, false))
      );
    };
    const q = roomMsgSearch.trim().toLowerCase();
    return mergedMessages.filter((m) => {
      if (isSenderHidden(m.senderId)) return false;
      if (!q) return true;
      const plainText = isE2eeCiphertext(m.text) ? decryptedMap[m.id]?.t || '' : m.text;
      return (
        m.type !== 'system' &&
        (plainText.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q))
      );
    });
  }, [mergedMessages, roomMsgSearch, genderUnlocked, settings.hideProtectedFemalesWhenLocked, myProfile?.id, profiles, members, decryptedMap]);

  // Auto-scroll when new live message arrives (only if near bottom or initial load)
  useEffect(() => {
    const scroller = messagesScrollRef.current;
    const nearBottom = scroller
      ? scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 220
      : true;
    if (liveMessages.length > prevLiveLenRef.current && (prevLiveLenRef.current === 0 || nearBottom)) {
      messagesEndRef.current?.scrollIntoView({ behavior: prevLiveLenRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevLiveLenRef.current = liveMessages.length;
  }, [liveMessages.length, activeRoom?.id]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowScrollBottom(false);
  };

  const jumpToMessage = (messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(messageId);
      window.setTimeout(() => {
        setHighlightedMsgId((curr) => (curr === messageId ? null : curr));
      }, 1800);
    } else {
      showToast('ok', tr('این پیام در صفحه قدیمی‌تر قرار دارد.', 'هذه الرسالة في صفحة أقدم.', 'This message is in an older page.'));
    }
  };

  // Family tree member list for onboarding picker (reactive to female privacy unlock!)

  const handleInlinePrivacyUnlock = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const code = privacyPasscodeInput.trim();
    if (!code) {
      setPrivacyPasscodeError(tr('لطفاً رمز نمایش بانوان را وارد کنید.', 'يرجى إدخال رمز الخصوصية.', 'Please enter the privacy passcode.'));
      return;
    }
    setPrivacyUnlockBusy(true);
    setPrivacyPasscodeError('');
    try {
      const ok = await verifyGenderPasscodeAsync(code);
      if (!ok) {
        setPrivacyPasscodeError(tr('رمز واردشده نادرست است.', 'الرمز غير صحيح.', 'Incorrect passcode.'));
        return;
      }
      setGenderPrivacyUnlocked(true);
      setPrivacyPasscodeInput('');
      setIsPrivacyUnlockOpen(false);
      setShowAuthTreeDropdown(true);
      showToast('ok', tr('اسامی بانوان باز شد و می‌توانید ثبت‌نام و چت کنید.', 'تم فتح أسماء النساء بنجاح.', 'Female names unlocked.'));
    } finally {
      setPrivacyUnlockBusy(false);
    }
  };

  const selectableTreeMembers = useMemo(() => {
    const q = normalizeSearchText(authTreeSearch);
    const list = Object.values(members || {})
      .filter((m) => m && m.id && !isFemaleMemberLocked(m, members, genderUnlocked))
      .map((m) => {
        const rawFull =
          getLocalizedMemberFullName(m, language) ||
          `${m.firstName || ''} ${m.lastName || ''}`.trim();
        const fallbackFa = `${m.firstName || ''} ${m.lastName || ''}`.trim();
        const father = m.fatherId ? members[m.fatherId] : undefined;
        const fatherName =
          father && !isFemaleMemberLocked(father, members, genderUnlocked)
            ? father.firstName || ''
            : '';
        return {
          id: m.id,
          fullName: rawFull || fallbackFa,
          fatherName,
          searchBlob: normalizeSearchText(`${rawFull} ${fallbackFa} ${fatherName}`),
        };
      })
      .filter((item) => item.fullName.length > 0);

    if (!q) {
      return list.slice(0, 80);
    }
    return list.filter((item) => item.searchBlob.includes(q)).slice(0, 60);
  }, [members, authTreeSearch, language, genderUnlocked]);

  const hideFemalesWhenLocked = settings.hideProtectedFemalesWhenLocked !== false;

  const isProfileProtectedFemale = (profile: ChatProfile): boolean => {
    if (profile.isProtectedFemale) return true;
    if (profile.linkedMemberId && members[profile.linkedMemberId]) {
      return isFemaleMemberLocked(members[profile.linkedMemberId], members, false);
    }
    return false;
  };

  const isProfileHiddenWhenLocked = (profile: ChatProfile): boolean => {
    if (genderUnlocked || !hideFemalesWhenLocked) return false;
    if (profile.id === myProfile?.id) return false;
    return isProfileProtectedFemale(profile);
  };

  const isProfileIdHiddenWhenLocked = (profileId?: string): boolean => {
    if (genderUnlocked || !hideFemalesWhenLocked || !profileId) return false;
    if (profileId === myProfile?.id) return false;
    const p = profiles.find((row) => row.id === profileId);
    return p ? isProfileProtectedFemale(p) : false;
  };

  const isRoomHiddenWhenLocked = (room: ChatRoom): boolean => {
    if (room.type !== 'direct' || genderUnlocked || !hideFemalesWhenLocked || !myProfile) {
      return false;
    }
    const otherId = room.participantIds.find((id) => id !== myProfile.id);
    if (!otherId) return false;
    return isProfileIdHiddenWhenLocked(otherId);
  };

  // Close the currently opened direct chat immediately if user switches back to Men Only
  useEffect(() => {
    if (!activeRoom) return;
    if (isRoomHiddenWhenLocked(activeRoom)) {
      setSelectedRoomId(null);
      setIsGroupInfoOpen(false);
    }
  }, [activeRoom?.id, genderUnlocked, hideFemalesWhenLocked, profiles, members, myProfile?.id]);

  const getOtherParticipantProfile = (room: ChatRoom): ChatProfile | null => {
    if (room.type !== 'direct' || !myProfile) return null;
    const otherId = room.participantIds.find((id) => id !== myProfile.id);
    if (!otherId) return null;
    return profiles.find((p) => p.id === otherId) || null;
  };

  const getProfileDisplayName = (profile: ChatProfile): string => {
    if (isProfileProtectedFemale(profile) && !genderUnlocked && profile.id !== myProfile?.id) {
      return getMaskedRelativeLabel('lady', language, true);
    }
    return profile.displayName;
  };

  const getSenderDisplayName = (senderId: string | undefined, fallbackName: string): string => {
    if (!senderId || genderUnlocked) return fallbackName;
    const liveSender = profiles.find((p) => p.id === senderId);
    if (liveSender) return getProfileDisplayName(liveSender);
    return fallbackName;
  };

  const getRoomDisplayTitle = (room: ChatRoom): string => {
    if (room.type === 'group') return room.title;
    if (!myProfile) return room.title;
    const otherId = room.participantIds.find((id) => id !== myProfile.id);
    if (!otherId) return room.title;
    const liveOther = profiles.find((p) => p.id === otherId);
    if (liveOther) return getProfileDisplayName(liveOther);
    if (room.participantNames && room.participantNames[otherId]) {
      return room.participantNames[otherId];
    }
    return room.title;
  };

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      if (isRoomHiddenWhenLocked(r)) return false;
      if (roomFilter !== 'all' && r.type !== roomFilter) return false;
      if (!q) return true;
      const title = getRoomDisplayTitle(r).toLowerCase();
      return (
        title.includes(q) ||
        String(r.lastMessageText || '').toLowerCase().includes(q) ||
        String(r.description || '').toLowerCase().includes(q)
      );
    });
  }, [rooms, roomFilter, roomSearch, profiles, members, myProfile?.id, genderUnlocked, hideFemalesWhenLocked]);

  const otherProfiles = useMemo(() => {
    const q = normalizeSearchText(memberPickerSearch);
    return profiles
      .filter((p) => p.id !== myProfile?.id && p.status !== 'suspended' && !isProfileHiddenWhenLocked(p))
      .filter((p) => {
        if (!q) return true;
        return (
          normalizeSearchText(getProfileDisplayName(p)).includes(q) ||
          normalizeSearchText(p.username).includes(q) ||
          normalizeSearchText(String(p.statusNote || '')).includes(q)
        );
      });
  }, [profiles, members, myProfile?.id, memberPickerSearch, genderUnlocked, hideFemalesWhenLocked]);

  const readMap = useMemo(
    () => (myProfile?.id ? getLocalReadMap(myProfile.id) : {}),
    [myProfile?.id, rooms, selectedRoomId]
  );

  const isRoomUnread = (room: ChatRoom): boolean => {
    if (!myProfile?.id || room.id === selectedRoomId) return false;
    const msgMs = parseChatTimestampMs(room.lastMessageAt);
    if (!msgMs) return false;
    if (room.lastMessageSenderId === myProfile.id) return false;
    const lastReadMs = parseChatTimestampMs(readMap[room.id]);
    return msgMs > lastReadMs;
  };

  const otherDmLastReadAt = useMemo(() => {
    if (!activeRoom || activeRoom.type !== 'direct' || !liveMyProfile) return '';
    const otherId = activeRoom.participantIds.find((id) => id !== liveMyProfile.id);
    if (!otherId) return '';
    return roomReadStates[otherId] || '';
  }, [activeRoom, liveMyProfile, roomReadStates]);

  const handleLoadOlder = async () => {
    if (!activeRoom?.id || !oldestDoc || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await loadOlderRoomMessages(activeRoom.id, oldestDoc, MESSAGES_PAGE_SIZE);
      if (res.messages.length > 0) {
        setOlderMessages((prev) => [...res.messages, ...prev]);
      }
      setOldestDoc(res.oldestDoc);
      setHasMoreOlder(res.hasMore);
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      if (authMode === 'register') {
        const res = await registerChatAccount({
          displayName: authDisplayName.trim(),
          username: authUsername.trim().toLowerCase(),
          password: authPassword,
          linkedMemberId: authLinkedMemberId || undefined,
          isProtectedFemale: authLinkedMemberId
            ? isFemaleMemberLocked(members[authLinkedMemberId], members, false)
            : false,
        });
        if (!res.ok || !res.session) {
          setAuthError(res.error || 'خطا در ساخت حساب کاربری چت.');
          return;
        }
        onSessionChange(res.session);
        setAuthPassword('');
      } else {
        const res = await loginChatAccount({
          username: authUsername.trim().toLowerCase(),
          password: authPassword,
        });
        if (!res.ok || !res.session) {
          setAuthError(res.error || 'نام کاربری یا رمز عبور نادرست است.');
          return;
        }
        onSessionChange(res.session);
        setAuthPassword('');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    saveStoredChatSession(null);
    onSessionChange(null);
    setSelectedRoomId(null);
    setRooms([]);
    setIsProfileModalOpen(false);
  };

  const openProfileEditor = () => {
    if (!liveMyProfile) return;
    setProfDisplayName(liveMyProfile.displayName || '');
    setProfBio(liveMyProfile.bio || '');
    setProfStatusNote(liveMyProfile.statusNote || '');
    setProfAvatarColor(liveMyProfile.avatarColor || 'emerald');
    setProfError('');
    setPwError('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setProfileTab('profile');
    setIsProfileModalOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatSession?.token || profSaving) return;
    setProfError('');
    if (profDisplayName.trim().length < 2) {
      setProfError(tr('نام نمایشی باید حداقل ۲ کاراکتر باشد.', 'الاسم يجب أن يكون حرفين على الأقل.', 'Display name must be at least 2 characters.'));
      return;
    }
    setProfSaving(true);
    try {
      const res = await updateChatProfileApi(chatSession.token, {
        displayName: profDisplayName.trim(),
        bio: profBio.trim(),
        statusNote: profStatusNote.trim(),
        avatarColor: profAvatarColor,
      });
      if (!res.ok || !res.profile) {
        setProfError(res.error || tr('ذخیره پروفایل انجام نشد.', 'تعذر حفظ الملف.', 'Could not save profile.'));
        return;
      }
      const nextSession: ChatSession = { profile: res.profile, token: chatSession.token };
      saveStoredChatSession(nextSession);
      onSessionChange(nextSession);
      showToast('ok', tr('پروفایل شما با موفقیت به‌روزرسانی شد.', 'تم تحديث ملفك الشخصي.', 'Profile updated.'));
      setIsProfileModalOpen(false);
    } finally {
      setProfSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatSession?.token || pwSaving) return;
    setPwError('');
    if (newPassword.length < 6) {
      setPwError(tr('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.', 'كلمة المرور الجديدة ٦ أحرف على الأقل.', 'New password must be at least 6 characters.'));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError(tr('رمز عبور جدید و تکرار آن یکسان نیستند.', 'كلمتا المرور غير متطابقتين.', 'Passwords do not match.'));
      return;
    }
    setPwSaving(true);
    try {
      const res = await changeChatPasswordApi(chatSession.token, {
        currentPassword,
        newPassword,
      });
      if (!res.ok) {
        setPwError(res.error || tr('تغییر رمز عبور ناموفق بود.', 'فشل تغيير كلمة المرور.', 'Password change failed.'));
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      showToast('ok', tr('رمز عبور شما با موفقیت تغییر یافت.', 'تم تغيير كلمة المرور بنجاح.', 'Password updated successfully.'));
      setIsProfileModalOpen(false);
    } finally {
      setPwSaving(false);
    }
  };

  const handleStartDirect = async (target: ChatProfile) => {
    if (!liveMyProfile) return;
    if (!settings.allowDirectChats && !isSuperAdmin) {
      showToast('err', tr('ایجاد گفتگوی خصوصی توسط مدیر ارشد غیرفعال است.', 'المحادثات الخاصة معطلة حالياً.', 'Direct chats are disabled.'));
      return;
    }
    setCreatingRoom(true);
    try {
      const room = await openOrCreateDirectRoom(liveMyProfile, target);
      setIsNewDirectOpen(false);
      setSelectedRoomId(room.id);
      setMemberPickerSearch('');
    } catch {
      showToast('err', tr('خطا در ایجاد گفتگوی خصوصی.', 'تعذر إنشاء المحادثة.', 'Could not start conversation.'));
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveMyProfile) return;
    if (!settings.allowGroupCreation && !isSuperAdmin) {
      showToast('err', tr('ایجاد گروه جدید توسط مدیر ارشد غیرفعال است.', 'إنشاء المجموعات معطل حالياً.', 'Group creation is disabled.'));
      return;
    }
    if (newGroupTitle.trim().length < 2) {
      showToast('err', tr('لطفاً نام گروه را وارد کنید.', 'يرجى إدخال اسم المجموعة.', 'Please enter a group name.'));
      return;
    }
    setCreatingRoom(true);
    try {
      const selectedMembers = profiles.filter((p) => selectedGroupMemberIds.includes(p.id));
      const room = await createGroupRoom({
        creator: liveMyProfile,
        title: newGroupTitle.trim(),
        description: newGroupDesc.trim(),
        members: selectedMembers,
        maxGroupMembers: settings.maxGroupMembers,
      });
      setIsNewGroupOpen(false);
      setNewGroupTitle('');
      setNewGroupDesc('');
      setSelectedGroupMemberIds([]);
      setMemberPickerSearch('');
      setSelectedRoomId(room.id);
      showToast('ok', tr('گروه جدید با موفقیت ساخته شد.', 'تم إنشاء المجموعة بنجاح.', 'Group created successfully.'));
    } catch {
      showToast('err', tr('خطا در ساخت گروه.', 'تعذر إنشاء المجموعة.', 'Failed to create group.'));
    } finally {
      setCreatingRoom(false);
    }
  };

  const canSendInActiveRoom = useMemo(() => {
    if (!activeRoom || !liveMyProfile) return false;
    if (isSuperAdmin) return true;
    if (!settings.enabled || settings.readOnlyMode) return false;
    if (activeRoom.isArchived) return false;
    if (liveMyProfile.status === 'muted' || liveMyProfile.status === 'suspended') return false;
    return true;
  }, [activeRoom, liveMyProfile, settings.enabled, settings.readOnlyMode, isSuperAdmin]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeRoom || !liveMyProfile || sending || !canSendInActiveRoom) return;
    const trimmed = composerText.trim();
    if (!trimmed) return;
    setSending(true);
    setIsEmojiPickerOpen(false);
    try {
      const encryptKey = seamlessRoomKey || activeRoomE2eeKey;
      const encryptPrefix = seamlessRoomKey ? E2EE_SEAMLESS_PREFIX : undefined;
      const canEncrypt = Boolean(encryptKey && isE2eeSupported());
      if (editingMsg) {
        const latestMsg = mergedMessages[mergedMessages.length - 1];
        let payloadText = trimmed;
        let isEncrypted = false;
        if (canEncrypt && encryptKey) {
          const prevMeta = decryptedMap[editingMsg.id]?.f;
          payloadText = await encryptMessageEnvelope(
            encryptKey,
            {
              v: 1,
              t: trimmed,
              ...(prevMeta ? { f: prevMeta } : {}),
            },
            encryptPrefix
          );
          isEncrypted = true;
        }
        await editChatMessage({
          roomId: activeRoom.id,
          messageId: editingMsg.id,
          text: payloadText,
          maxMessageLength: settings.maxMessageLength,
          updateRoomPreview: latestMsg?.id === editingMsg.id,
          isEncrypted,
        });
        setEditingMsg(null);
        setComposerText('');
        showToast('ok', tr('پیام ویرایش شد.', 'تم تعديل الرسالة.', 'Message edited.'));
      } else {
        const targetReply = settings.allowReplies ? replyTo : null;
        let payloadText = trimmed;
        let isEncrypted = false;
        let replyPreviewOverride: string | undefined;
        if (canEncrypt && encryptKey) {
          const replyDec = targetReply
            ? getChatAttachmentPreview(
                targetReply.type,
                targetReply.attachment,
                isE2eeCiphertext(targetReply.text)
                  ? decryptedMap[targetReply.id]?.t || ''
                  : targetReply.text
              ).slice(0, 120)
            : '';
          payloadText = await encryptMessageEnvelope(
            encryptKey,
            {
              v: 1,
              t: trimmed,
              ...(replyDec ? { r: replyDec } : {}),
            },
            encryptPrefix
          );
          isEncrypted = true;
          if (targetReply) {
            replyPreviewOverride = E2EE_SERVER_PREVIEW_PLACEHOLDER;
          }
        }
        await sendChatMessage({
          room: activeRoom,
          sender: liveMyProfile,
          text: payloadText,
          maxMessageLength: settings.maxMessageLength,
          replyTo: targetReply,
          isEncrypted,
          replyPreviewOverride,
        });
        setComposerText('');
        setReplyTo(null);
      }
    } catch {
      showToast('err', tr('عملیات ناموفق بود. لطفاً اتصال اینترنت را بررسی کنید.', 'فشل إرسال الرسالة.', 'Action failed. Check connection.'));
    } finally {
      setSending(false);
    }
  };

  const handleSendAttachmentMessage = async (
    type: ChatMessageType,
    attachment: ChatMessageAttachment,
    caption?: string,
    e2eeFileMeta?: E2eeEncryptedFileMeta
  ) => {
    if (!activeRoom || !liveMyProfile || !canSendInActiveRoom) return;
    const rawCaption = (caption ?? composerText).trim();
    const targetReply = settings.allowReplies ? replyTo : null;
    let payloadText = rawCaption;
    let isEncrypted = false;
    let replyPreviewOverride: string | undefined;
    const encryptKey = seamlessRoomKey || activeRoomE2eeKey;
    const encryptPrefix = seamlessRoomKey ? E2EE_SEAMLESS_PREFIX : undefined;
    if (encryptKey && isE2eeSupported()) {
      const replyDec = targetReply
        ? getChatAttachmentPreview(
            targetReply.type,
            targetReply.attachment,
            isE2eeCiphertext(targetReply.text)
              ? decryptedMap[targetReply.id]?.t || ''
              : targetReply.text
          ).slice(0, 120)
        : '';
      payloadText = await encryptMessageEnvelope(
        encryptKey,
        {
          v: 1,
          t: rawCaption,
          ...(replyDec ? { r: replyDec } : {}),
          ...(e2eeFileMeta ? { f: e2eeFileMeta } : {}),
        },
        encryptPrefix
      );
      isEncrypted = true;
      if (targetReply) {
        replyPreviewOverride = E2EE_SERVER_PREVIEW_PLACEHOLDER;
      }
    }
    await sendChatMessage({
      room: activeRoom,
      sender: liveMyProfile,
      text: payloadText,
      type,
      attachment,
      maxMessageLength: settings.maxMessageLength,
      replyTo: targetReply,
      isEncrypted,
      replyPreviewOverride,
    });
    if (rawCaption) {
      setComposerText('');
    }
    setReplyTo(null);
  };

  const handleUploadAndSendFile = async (file: File, forcedType?: ChatMessageType, durationSec?: number) => {
    if (!activeRoom || !liveMyProfile || !canSendInActiveRoom) return;
    let detectedType: ChatMessageType = forcedType || 'file';
    if (!forcedType) {
      if (file.type.startsWith('image/')) detectedType = 'image';
      else if (file.type.startsWith('video/')) detectedType = 'video';
      else if (file.type.startsWith('audio/')) detectedType = 'audio';
      else detectedType = 'file';
    }
    setUploadingMedia(true);
    setIsAttachMenuOpen(false);
    try {
      let fileToUpload = file;
      let e2eeMeta: E2eeEncryptedFileMeta | undefined;
      if (activeRoomE2eeKey && isE2eeSupported()) {
        const enc = await encryptFileForChatUpload(file);
        fileToUpload = enc.encryptedFile;
        e2eeMeta = enc.meta;
      }
      const uploaded = await uploadChatMediaFile(
        activeRoom.id,
        fileToUpload,
        e2eeMeta ? { skipImageCompression: true } : undefined
      );
      await handleSendAttachmentMessage(
        detectedType,
        {
          url: uploaded.url,
          mimeType: uploaded.mimeType,
          fileName: e2eeMeta ? 'encrypted.bin' : uploaded.fileName,
          fileSize: uploaded.fileSize,
          ...(durationSec && durationSec > 0 ? { durationSec: Math.round(durationSec * 10) / 10 } : {}),
        },
        undefined,
        e2eeMeta
      );
    } catch (err: any) {
      showToast('err', err?.message || tr('ارسال فایل ناموفق بود.', 'تعذر رفع الملف.', 'File upload failed.'));
    } finally {
      setUploadingMedia(false);
    }
  };

  const triggerFilePicker = (kind: 'image' | 'camera' | 'video' | 'audio' | 'file') => {
    filePickKindRef.current = kind;
    const inp = fileInputRef.current;
    if (!inp) return;
    inp.value = '';
    if (kind === 'image') {
      inp.accept = 'image/jpeg,image/png,image/webp,image/gif';
      inp.removeAttribute('capture');
    } else if (kind === 'camera') {
      inp.accept = 'image/*';
      inp.setAttribute('capture', 'environment');
    } else if (kind === 'video') {
      inp.accept = 'video/mp4,video/webm,video/quicktime,video/*';
      inp.removeAttribute('capture');
    } else if (kind === 'audio') {
      inp.accept = 'audio/*';
      inp.removeAttribute('capture');
    } else {
      inp.accept = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar';
      inp.removeAttribute('capture');
    }
    inp.click();
  };

  const cleanupVoiceResources = () => {
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    voiceChunksRef.current = [];
    setIsRecordingVoice(false);
    setVoiceSeconds(0);
  };

  const handleStartVoiceRecord = async () => {
    if (!canSendInActiveRoom || uploadingMedia || isRecordingVoice) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      showToast(
        'err',
        tr(
          'مرورگر شما از ضبط صدا پشتیبانی نمی‌کند. می‌توانید فایل صوتی ارسال کنید.',
          'المتصفح لا يدعم تسجيل الصوت.',
          'Voice recording is not supported.'
        )
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      voiceCancelledRef.current = false;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          voiceChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        const wasCancelled = voiceCancelledRef.current;
        const elapsed = Math.max(0.5, (Date.now() - voiceStartRef.current) / 1000);
        const rawType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(voiceChunksRef.current, { type: rawType });
        cleanupVoiceResources();
        if (!wasCancelled && blob.size > 200) {
          const ext = rawType.includes('mp4') ? 'm4a' : rawType.includes('ogg') ? 'ogg' : 'webm';
          const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: rawType });
          void handleUploadAndSendFile(file, 'audio', elapsed);
        }
      };
      voiceStartRef.current = Date.now();
      recorder.start();
      setIsRecordingVoice(true);
      setIsAttachMenuOpen(false);
      setIsEmojiPickerOpen(false);
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceSeconds(Math.floor((Date.now() - voiceStartRef.current) / 1000));
      }, 400);
    } catch {
      cleanupVoiceResources();
      showToast(
        'err',
        tr('اجازه دسترسی به میکروفون داده نشد.', 'لم يُسمح بالوصول إلى الميكروفون.', 'Microphone permission denied.')
      );
    }
  };

  const handleStopVoiceRecord = (cancel: boolean) => {
    voiceCancelledRef.current = cancel;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupVoiceResources();
      }
    } else {
      cleanupVoiceResources();
    }
  };

  useEffect(() => {
    return () => {
      voiceCancelledRef.current = true;
      if (voiceTimerRef.current !== null) window.clearInterval(voiceTimerRef.current);
      if (voiceStreamRef.current) voiceStreamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleStartEditMessage = (msg: ChatMessage) => {
    setReplyTo(null);
    setEditingMsg(msg);
    const plain = isE2eeCiphertext(msg.text) ? decryptedMap[msg.id]?.t || '' : msg.text;
    setComposerText(plain);
    setActiveMobileMsgId(null);
    setOpenReactionPickerMsgId(null);
    composerRef.current?.focus();
  };

  const handleToggleReaction = async (msg: ChatMessage, emoji: string) => {
    if (!activeRoom || !liveMyProfile || msg.isDeleted) return;
    setOpenReactionPickerMsgId(null);
    setActiveMobileMsgId(null);
    try {
      await toggleMessageReaction({
        roomId: activeRoom.id,
        messageId: msg.id,
        emoji,
        profileId: liveMyProfile.id,
        currentReactions: msg.reactions,
      });
    } catch {
      showToast('err', tr('ثبت واکنش انجام نشد.', 'تعذر إضافة التفاعل.', 'Could not react.'));
    }
  };

  const isRoomAdmin = Boolean(
    activeRoom &&
      liveMyProfile &&
      (isSuperAdmin ||
        activeRoom.creatorId === liveMyProfile.id ||
        activeRoom.adminIds?.includes(liveMyProfile.id))
  );

  const canPinInActiveRoom = Boolean(
    activeRoom && (activeRoom.type === 'direct' || isRoomAdmin)
  );

  const handlePinToggle = async (msg: ChatMessage) => {
    if (!activeRoom || !canPinInActiveRoom || msg.isDeleted) return;
    setActiveMobileMsgId(null);
    setOpenReactionPickerMsgId(null);
    try {
      if (activeRoom.pinnedMessageId === msg.id) {
        await unpinRoomMessage({ roomId: activeRoom.id, messageId: msg.id });
        showToast('ok', tr('پین پیام برداشته شد.', 'تم إلغاء التثبيت.', 'Message unpinned.'));
      } else {
        await pinRoomMessage({
          roomId: activeRoom.id,
          message: msg,
          previousPinnedId: activeRoom.pinnedMessageId,
        });
        showToast('ok', tr('پیام در بالای گفتگو پین شد.', 'تم تثبيت الرسالة.', 'Message pinned.'));
      }
    } catch {
      showToast('err', tr('پین کردن پیام ناموفق بود.', 'تعذر تثبيت الرسالة.', 'Could not pin message.'));
    }
  };

  const handleUnpinBanner = async () => {
    if (!activeRoom || !canPinInActiveRoom || !activeRoom.pinnedMessageId) return;
    try {
      await unpinRoomMessage({ roomId: activeRoom.id, messageId: activeRoom.pinnedMessageId });
      showToast('ok', tr('پین پیام برداشته شد.', 'تم إلغاء التثبيت.', 'Message unpinned.'));
    } catch {
      showToast('err', tr('عملیات ناموفق بود.', 'تعذر الإجراء.', 'Action failed.'));
    }
  };

  const handleDeleteMessage = async (msg: ChatMessage) => {
    if (!activeRoom) return;
    try {
      await softDeleteChatMessage(activeRoom.id, msg.id);
      if (activeRoom.pinnedMessageId === msg.id) {
        void unpinRoomMessage({ roomId: activeRoom.id });
      }
      setConfirmDeleteMsgId(null);
      setActiveMobileMsgId(null);
      showToast('ok', tr('پیام حذف شد.', 'تم حذف الرسالة.', 'Message deleted.'));
    } catch {
      showToast('err', tr('حذف پیام ناموفق بود.', 'تعذر حذف الرسالة.', 'Could not delete message.'));
    }
  };

  const handleToggleMuteActiveRoom = () => {
    if (!liveMyProfile || !activeRoom) return;
    const next = toggleMutedRoom(liveMyProfile.id, activeRoom.id);
    setMutedRoomIds(next);
    const muted = next.includes(activeRoom.id);
    showToast(
      'ok',
      muted
        ? tr('اعلان‌های این گفتگو بی‌صدا شد.', 'تم كتم إشعارات هذه المحادثة.', 'Conversation muted.')
        : tr('اعلان‌های این گفتگو فعال شد.', 'تم تفعيل الإشعارات.', 'Conversation unmuted.')
    );
  };

  const handleAddMemberToGroup = async (target: ChatProfile) => {
    if (!activeRoom || !liveMyProfile) return;
    if (activeRoom.participantIds.length >= settings.maxGroupMembers) {
      showToast('err', tr(`حداکثر ظرفیت گروه ${toDigits(settings.maxGroupMembers)} نفر است.`, 'بلغت المجموعة الحد الأقصى.', 'Group is full.'));
      return;
    }
    const existingProfiles = activeRoom.participantIds.map(
      (id) =>
        profiles.find((p) => p.id === id) || {
          id,
          username: id,
          displayName: activeRoom.participantNames?.[id] || 'عضو',
          role: 'member' as const,
          status: 'active' as const,
          lastSeenAt: '',
          createdAt: '',
        }
    );
    try {
      await updateGroupMembers({
        room: activeRoom,
        actor: liveMyProfile,
        nextMembers: [...existingProfiles, target],
        systemText: `${getProfileDisplayName(target)} توسط ${liveMyProfile.displayName} به گروه افزوده شد.`,
        maxGroupMembers: settings.maxGroupMembers,
      });
      setAddMemberSearch('');
      showToast('ok', tr('عضو جدید به گروه اضافه شد.', 'تمت إضافة العضو.', 'Member added.'));
    } catch {
      showToast('err', tr('افزودن عضو ناموفق بود.', 'تعذرت الإضافة.', 'Failed to add member.'));
    }
  };

  const handleRemoveMemberFromGroup = async (targetId: string) => {
    if (!activeRoom || !liveMyProfile) return;
    const remainingIds = activeRoom.participantIds.filter((id) => id !== targetId);
    if (remainingIds.length === 0) return;
    const targetName =
      profiles.find((p) => p.id === targetId)?.displayName ||
      activeRoom.participantNames?.[targetId] ||
      'عضو';
    const nextMembers = remainingIds.map(
      (id) =>
        profiles.find((p) => p.id === id) || {
          id,
          username: id,
          displayName: activeRoom.participantNames?.[id] || 'عضو',
          role: 'member' as const,
          status: 'active' as const,
          lastSeenAt: '',
          createdAt: '',
        }
    );
    const isSelf = targetId === liveMyProfile.id;
    try {
      await updateGroupMembers({
        room: activeRoom,
        actor: liveMyProfile,
        nextMembers,
        systemText: isSelf
          ? `${liveMyProfile.displayName} از گروه خارج شد.`
          : `${targetName} توسط ${liveMyProfile.displayName} از گروه حذف شد.`,
        maxGroupMembers: settings.maxGroupMembers,
      });
      if (isSelf) {
        setSelectedRoomId(null);
        setIsGroupInfoOpen(false);
        setConfirmLeaveGroup(false);
      }
      showToast('ok', isSelf ? tr('از گروه خارج شدید.', 'غادرت المجموعة.', 'You left the group.') : tr('عضو حذف شد.', 'تمت إزالة العضو.', 'Member removed.'));
    } catch {
      showToast('err', tr('انجام عملیات ناموفق بود.', 'تعذر تنفيذ العملية.', 'Operation failed.'));
    }
  };

  const handleSaveGroupInfo = async () => {
    if (!activeRoom || editGroupTitle.trim().length < 2) return;
    try {
      await updateGroupInfo({
        roomId: activeRoom.id,
        title: editGroupTitle.trim(),
        description: editGroupDesc.trim(),
      });
      showToast('ok', tr('مشخصات گروه ذخیره شد.', 'تم حفظ معلومات المجموعة.', 'Group info updated.'));
    } catch {
      showToast('err', tr('ذخیره مشخصات ناموفق بود.', 'تعذر الحفظ.', 'Failed to update group info.'));
    }
  };

  const handleToggleArchiveRoom = async () => {
    if (!activeRoom) return;
    try {
      await archiveChatRoom(activeRoom.id, !activeRoom.isArchived);
      showToast(
        'ok',
        !activeRoom.isArchived
          ? tr('گروه بایگانی (فقط‌خواندنی) شد.', 'تمت أرشفة المحادثة.', 'Conversation archived.')
          : tr('گروه از بایگانی خارج شد.', 'تمت استعادة المحادثة.', 'Conversation restored.')
      );
    } catch {
      showToast('err', tr('تغییر وضعیت ناموفق بود.', 'تعذر تغيير الحالة.', 'Action failed.'));
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setComposerText((prev) => `${prev}${emoji}`.slice(0, settings.maxMessageLength));
    composerRef.current?.focus();
  };

  const handleScrollMessages = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distFromBottom > 180);
  };

  const handleSaveKeyBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveMyProfile || !myE2eeIdentity || backupBusy) return;
    if (backupPass.trim().length < 6) {
      setBackupStatus({
        ok: false,
        text: tr('رمز پشتیبان باید حداقل ۶ کاراکتر باشد.', 'كلمة مرور النسخة الاحتياطية 6 أحرف على الأقل.', 'Passphrase must be at least 6 characters.'),
      });
      return;
    }
    setBackupBusy(true);
    setBackupStatus(null);
    try {
      const blob = await createEncryptedKeyBackup(myE2eeIdentity, backupPass.trim());
      const res = await saveChatE2eeBackupApi(liveMyProfile.id, blob);
      if (res.ok) {
        setBackupPass('');
        setBackupStatus({
          ok: true,
          text: tr(
            'پشتیبان رمزگذاری‌شده کلید با موفقیت ذخیره شد. فقط با همین رمز روی دستگاه جدید باز می‌شود.',
            'تم حفظ النسخة الاحتياطية المشفّرة بنجاح.',
            'Encrypted key backup saved.'
          ),
        });
      } else {
        setBackupStatus({ ok: false, text: res.error || tr('ذخیره پشتیبان ناموفق بود.', 'تعذر الحفظ.', 'Backup failed.') });
      }
    } catch {
      setBackupStatus({ ok: false, text: tr('خطا در ساخت پشتیبان رمزگذاری‌شده.', 'خطأ في إنشاء النسخة الاحتياطية.', 'Could not encrypt backup.') });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreKeyBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveMyProfile || backupBusy) return;
    if (!restorePass.trim()) return;
    setBackupBusy(true);
    setBackupStatus(null);
    try {
      const fetched = await fetchChatE2eeBackupApi(liveMyProfile.id);
      if (!fetched.ok || !fetched.backup) {
        setBackupStatus({
          ok: false,
          text: fetched.error || tr('پشتیبانی برای حساب شما یافت نشد.', 'لم يتم العثور على نسخة احتياطية.', 'No key backup found.'),
        });
        return;
      }
      const restored = await restoreEncryptedKeyBackup(
        liveMyProfile.id,
        {
          v: 1,
          salt: fetched.backup.salt,
          iv: fetched.backup.iv,
          ct: fetched.backup.ct,
          fingerprint: fetched.backup.fingerprint || '',
          updatedAt: fetched.backup.updatedAt || new Date().toISOString(),
        },
        restorePass.trim()
      );
      setMyE2eeIdentity(restored);
      clearDecryptedMessageCache();
      setDecryptedMap({});
      setRestorePass('');
      publishedKeyRef.current = `${liveMyProfile.id}:${restored.publicKeyStr}`;
      await publishChatE2eeKeyApi(liveMyProfile.id, restored.publicKeyStr, restored.fingerprint);
      setBackupStatus({
        ok: true,
        text: tr('کلید رمزنگاری بازیابی شد و پیام‌های قبلی بازگشایی می‌شوند.', 'تم استعادة المفتاح بنجاح.', 'Encryption key restored.'),
      });
    } catch {
      setBackupStatus({
        ok: false,
        text: tr('رمز عبور اشتباه است یا فایل پشتیبان نامعتبر است.', 'كلمة المرور غير صحيحة.', 'Wrong passphrase or invalid backup.'),
      });
    } finally {
      setBackupBusy(false);
    }
  };

  if (!isOpen) return null;

  const activeOtherProfile = activeRoom ? getOtherParticipantProfile(activeRoom) : null;
  const activeRoomMuted = activeRoom ? mutedRoomIds.includes(activeRoom.id) : false;

  return (
    <div
      dir={dir}
      id="family-chat-modal-backdrop"
      className="fixed inset-0 z-[1060] bg-black/65 backdrop-blur-xs flex items-stretch sm:items-center justify-center sm:p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="family-chat-modal"
        className="relative w-full h-full sm:h-[90vh] sm:max-w-5xl bg-stone-50 dark:bg-slate-950 sm:rounded-3xl border border-stone-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Header */}
        <div className="shrink-0 bg-[#1B4332] dark:bg-slate-900 text-white px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2 border-b border-emerald-900/40 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            {liveMyProfile ? (
              <button
                type="button"
                id="btn-chat-open-profile"
                onClick={openProfileEditor}
                title={tr('ویرایش پروفایل و رمز عبور', 'تعديل الملف وكلمة المرور', 'Edit Profile & Password')}
                className={`relative w-9 h-9 rounded-2xl border border-amber-300/45 flex items-center justify-center shrink-0 font-black text-sm cursor-pointer transition-transform hover:scale-105 ${getAvatarColorClass(
                  liveMyProfile.avatarColor
                )}`}
              >
                {liveMyProfile.displayName.slice(0, 1)}
                <span className="absolute -bottom-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#1B4332] dark:border-slate-900" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-2xl bg-amber-400/20 border border-amber-300/35 flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5 text-amber-300" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate leading-tight">
                {tr('چت خانوادگی صدیقی کاریان', 'دردشة عائلة صديقي كاريان', 'Family Chat')}
              </h2>
              <p className="text-[10px] sm:text-[11px] text-emerald-100/85 truncate">
                {liveMyProfile
                  ? `${liveMyProfile.displayName}${liveMyProfile.statusNote ? ` • ${liveMyProfile.statusNote}` : ` (@${liveMyProfile.username})`}`
                  : tr('گفتگوی مستقیم و گروهی اعضای خاندان', 'محادثات فردية وجماعية لأفراد العائلة', 'Direct & group messaging for family members')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {liveMyProfile && (
              <button
                type="button"
                onClick={openProfileEditor}
                title={tr('پروفایل من', 'ملفي الشخصي', 'My Profile')}
                className="min-h-[36px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center gap-1.5 text-[11px] font-bold transition-colors cursor-pointer"
              >
                <User className="w-4 h-4" />
                <span className="hidden md:inline">{tr('پروفایل', 'حسابي', 'Profile')}</span>
              </button>
            )}
            {liveMyProfile && (
              <button
                type="button"
                id="btn-chat-logout"
                onClick={handleLogout}
                title={tr('خروج از حساب چت', 'تسجيل الخروج', 'Sign out of chat')}
                className="min-h-[36px] w-9 rounded-xl bg-white/10 hover:bg-rose-500/30 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              id="btn-chat-close"
              onClick={onClose}
              aria-label={tr('بستن', 'إغلاق', 'Close')}
              className="min-h-[36px] w-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toast Banner */}
        {toastMsg && (
          <div
            className={`shrink-0 px-4 py-1.5 text-xs font-bold text-center transition-all ${
              toastMsg.type === 'ok' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            {toastMsg.text}
          </div>
        )}

        {/* Disabled State (for non-super-admins) */}
        {!settings.enabled && !isSuperAdmin ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h3 className="text-base font-black text-stone-800 dark:text-slate-100">
              {tr('بخش چت موقتاً غیرفعال است', 'قسم الدردشة معطل مؤقتاً', 'Family Chat is temporarily paused')}
            </h3>
            <p className="text-xs text-stone-500 dark:text-slate-400 max-w-sm leading-relaxed">
              {tr(
                'دسترسی به چت خانوادگی توسط مدیریت ارشد موقتاً بسته شده است. لطفاً بعداً دوباره سر بزنید.',
                'تم إغلاق الدردشة مؤقتاً من قبل الإدارة العليا.',
                'Chat has been temporarily disabled by the Super Admin.'
              )}
            </p>
          </div>
        ) : !liveMyProfile ? (
          /* Onboarding: Register / Login */
          <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex items-start sm:items-center justify-center">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-stone-200 dark:border-slate-800 shadow-lg p-5 sm:p-6 space-y-4">
              {pendingTargetProfile && !isProfileHiddenWhenLocked(pendingTargetProfile) && (
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800/60 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2 leading-relaxed">
                  <MessageCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      `برای شروع گفتگوی مستقیم با «${getProfileDisplayName(pendingTargetProfile)}»، لطفاً ابتدا وارد حساب خود شوید یا ثبت‌نام کنید.`,
                      `لبدء محادثة مباشرة مع «${getProfileDisplayName(pendingTargetProfile)}»، يرجى تسجيل الدخول أو إنشاء حساب أولاً.`,
                      `To chat directly with "${getProfileDisplayName(pendingTargetProfile)}", please sign in or create an account first.`
                    )}
                  </span>
                </div>
              )}
              {settings.welcomeNotice && (
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  {settings.welcomeNotice}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 dark:bg-slate-800 rounded-2xl">
                <button
                  type="button"
                  id="btn-chat-auth-tab-register"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                  }}
                  className={`min-h-[40px] rounded-xl text-xs font-black transition-all cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-[#1B4332] text-white shadow-xs'
                      : 'text-stone-600 dark:text-slate-300'
                  }`}
                >
                  {tr('عضویت جدید', 'تسجيل جديد', 'Create Account')}
                </button>
                <button
                  type="button"
                  id="btn-chat-auth-tab-login"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                  className={`min-h-[40px] rounded-xl text-xs font-black transition-all cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-[#1B4332] text-white shadow-xs'
                      : 'text-stone-600 dark:text-slate-300'
                  }`}
                >
                  {tr('ورود با رمز', 'تسجيل الدخول', 'Sign In')}
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {authMode === 'register' && (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                          {tr('اتصال به نام شما در شجره‌نامه', 'ربط اسمك في الشجرة', 'Link to Family Tree Member')}
                          {settings.requireTreeMemberLink ? (
                            <span className="text-rose-600 mr-1">*</span>
                          ) : (
                            <span className="text-[10px] font-medium text-stone-400 mr-1">
                              ({tr('اختیاری', 'اختياري', 'Optional')})
                            </span>
                          )}
                        </label>
                        {!genderUnlocked && (
                          <button
                            type="button"
                            id="btn-chat-unlock-female-names"
                            onClick={() => {
                              setIsPrivacyUnlockOpen((v) => !v);
                              setPrivacyPasscodeError('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800/70 text-[10px] font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                          >
                            <Lock className="w-3 h-3" />
                            <span>{tr('باز کردن اسامی بانوان با رمز', 'فتح أسماء النساء بالرمز', 'Unlock female names')}</span>
                          </button>
                        )}
                      </div>

                      {!genderUnlocked && isPrivacyUnlockOpen && (
                        <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="password"
                              id="input-chat-privacy-passcode"
                              value={privacyPasscodeInput}
                              onChange={(e) => setPrivacyPasscodeInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleInlinePrivacyUnlock();
                                }
                              }}
                              placeholder={tr('رمز نمایش اسامی بانوان...', 'رمز الخصوصية...', 'Privacy passcode...')}
                              className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                            />
                            <button
                              type="button"
                              disabled={privacyUnlockBusy}
                              onClick={() => void handleInlinePrivacyUnlock()}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black cursor-pointer disabled:opacity-60"
                            >
                              {privacyUnlockBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : tr('تأیید', 'تأكيد', 'Unlock')}
                            </button>
                          </div>
                          {privacyPasscodeError && (
                            <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400">{privacyPasscodeError}</p>
                          )}
                        </div>
                      )}

                      <input
                        type="text"
                        value={authTreeSearch}
                        onFocus={() => setShowAuthTreeDropdown(true)}
                        onChange={(e) => {
                          setAuthTreeSearch(e.target.value);
                          setShowAuthTreeDropdown(true);
                        }}
                        placeholder={
                          genderUnlocked
                            ? tr('جستجوی نام آقایان یا بانوان در شجره‌نامه...', 'ابحث عن اسم في الشجرة...', 'Search any member in family tree...')
                            : tr('جستجوی نام در شجره‌نامه...', 'ابحث في الشجرة...', 'Search family tree...')
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                      />
                      {(showAuthTreeDropdown || authTreeSearch.trim().length > 0) && (
                        <div className="max-h-40 overflow-y-auto rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-stone-100 dark:divide-slate-800">
                          {selectableTreeMembers.length === 0 ? (
                            <div className="p-2.5 text-[11px] text-stone-400 text-center">
                              {tr('موردی یافت نشد.', 'لا توجد نتائج.', 'No matches found.')}
                            </div>
                          ) : (
                            selectableTreeMembers.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setAuthLinkedMemberId(m.id);
                                  if (!authDisplayName.trim()) setAuthDisplayName(m.fullName);
                                  setAuthTreeSearch('');
                                  setShowAuthTreeDropdown(false);
                                }}
                                className="w-full px-3 py-2 text-start text-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="font-bold text-stone-800 dark:text-slate-100 truncate">
                                  {m.fullName}
                                </span>
                                {m.fatherName && (
                                  <span className="text-[10px] text-stone-400 shrink-0">
                                    {tr(`فرزند ${m.fatherName}`, `ابن ${m.fatherName}`, `s/o ${m.fatherName}`)}
                                  </span>
                                )}
                              </button>
                            ))
                          )}
                        </div>
                      )}
                      {authLinkedMemberId && (
                        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs">
                          <span className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-200 font-bold truncate">
                            <UserCheck className="w-3.5 h-3.5 shrink-0" />
                            {(() => {
                              const m = members[authLinkedMemberId];
                              if (!m || isFemaleMemberLocked(m, members, genderUnlocked)) {
                                return getMaskedRelativeLabel('lady', language, true);
                              }
                              return getLocalizedMemberFullName(m, language);
                            })()}
                          </span>
                          <button
                            type="button"
                            onClick={() => setAuthLinkedMemberId('')}
                            className="text-stone-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                        {tr('نام نمایشی در چت', 'الاسم المعروض', 'Display Name')}
                      </label>
                      <input
                        id="input-chat-display-name"
                        type="text"
                        required
                        maxLength={80}
                        value={authDisplayName}
                        onChange={(e) => setAuthDisplayName(e.target.value)}
                        placeholder={tr('مثلاً: محمد صدیقی', 'مثال: محمد صديقي', 'e.g. Mohammad Sedighi')}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                    {tr('نام کاربری (انگلیسی)', 'اسم المستخدم (إنجليزي)', 'Username (Latin)')}
                  </label>
                  <input
                    id="input-chat-username"
                    type="text"
                    required
                    dir="ltr"
                    maxLength={40}
                    value={authUsername}
                    onChange={(e) => setAuthUsername(e.target.value)}
                    placeholder="mohammad.karian"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                    {tr('رمز عبور شخصی چت', 'كلمة مرور الدردشة', 'Chat Password')}
                  </label>
                  <input
                    id="input-chat-password"
                    type="password"
                    required
                    dir="ltr"
                    minLength={authMode === 'register' ? 6 : 4}
                    maxLength={64}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                  />
                </div>

                {authError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  id="btn-chat-auth-submit"
                  disabled={authSubmitting}
                  className="w-full min-h-[44px] rounded-2xl bg-[#1B4332] hover:bg-[#143527] text-white font-black text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {authMode === 'register'
                      ? tr('ثبت‌نام و ورود به چت', 'تسجيل والدخول للدردشة', 'Join Family Chat')
                      : tr('ورود به گفتگوها', 'دخول إلى المحادثات', 'Sign In')}
                  </span>
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* Main Split-Pane Chat Workspace */
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Pinned Announcement or Read-Only Notice */}
            {(settings.pinnedAnnouncement || settings.readOnlyMode || !settings.enabled) && (
              <div className="shrink-0 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-800/50 px-4 py-1.5 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                <Megaphone className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="truncate font-bold">
                  {!settings.enabled
                    ? tr('چت برای اعضای عادی غیرفعال است (حالت نمایش مدیر ارشد).', 'الدردشة معطلة للعامة.', 'Chat is paused for members (Super Admin preview).')
                    : settings.readOnlyMode
                    ? tr('چت موقتاً در حالت فقط‌خواندنی است.', 'الدردشة في وضع القراءة فقط.', 'Chat is currently in read-only mode.')
                    : settings.pinnedAnnouncement}
                </span>
              </div>
            )}

            <div className="flex-1 min-h-0 flex relative overflow-hidden">
              {/* Rooms Sidebar */}
              <aside
                className={`${
                  selectedRoomId ? 'hidden md:flex' : 'flex'
                } w-full md:w-[324px] shrink-0 flex-col bg-white dark:bg-slate-900 border-e border-stone-200 dark:border-slate-800 min-h-0`}
              >
                {/* Actions */}
                <div className="p-3 space-y-2 border-b border-stone-100 dark:border-slate-800">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      id="btn-chat-new-direct"
                      onClick={() => {
                        setIsNewDirectOpen(true);
                        setIsNewGroupOpen(false);
                        setMemberPickerSearch('');
                      }}
                      disabled={!settings.allowDirectChats && !isSuperAdmin}
                      className="min-h-[38px] px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-[#1B4332] dark:text-emerald-200 border border-emerald-200/80 dark:border-emerald-800/50 text-[11px] font-black flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{tr('گفتگوی خصوصی', 'محادثة خاصة', 'Direct Chat')}</span>
                    </button>
                    <button
                      type="button"
                      id="btn-chat-new-group"
                      onClick={() => {
                        setIsNewGroupOpen(true);
                        setIsNewDirectOpen(false);
                        setMemberPickerSearch('');
                      }}
                      disabled={!settings.allowGroupCreation && !isSuperAdmin}
                      className="min-h-[38px] px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/50 text-[11px] font-black flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>{tr('گروه جدید', 'مجموعة جديدة', 'New Group')}</span>
                    </button>
                  </div>

                  {/* Search */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute top-1/2 -translate-y-1/2 start-3" />
                    <input
                      type="text"
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder={tr('جستجو در گفتگوها...', 'بحث في المحادثات...', 'Search chats...')}
                      className="w-full ps-8 pe-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/35"
                    />
                  </div>

                  {/* Filter Tabs */}
                  <div className="grid grid-cols-3 gap-1 bg-stone-100 dark:bg-slate-800 p-1 rounded-xl">
                    {([
                      ['all', tr('همه', 'الكل', 'All')],
                      ['group', tr('گروه‌ها', 'المجموعات', 'Groups')],
                      ['direct', tr('خصوصی', 'الخاصة', 'Direct')],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setRoomFilter(key)}
                        className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          roomFilter === key
                            ? 'bg-white dark:bg-slate-900 text-[#1B4332] dark:text-amber-300 shadow-2xs'
                            : 'text-stone-500 dark:text-slate-400'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rooms List */}
                <div className="flex-1 overflow-y-auto divide-y divide-stone-100 dark:divide-slate-800/80">
                  {filteredRooms.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <MessageCircle className="w-9 h-9 text-stone-300 dark:text-slate-700 mx-auto" />
                      <p className="text-xs font-bold text-stone-500 dark:text-slate-400">
                        {tr('هنوز گفتگویی ندارید.', 'لا توجد محادثات بعد.', 'No conversations yet.')}
                      </p>
                      <p className="text-[11px] text-stone-400 dark:text-slate-500">
                        {tr(
                          'از دکمه‌های بالا یک گفتگوی خصوصی یا گروه خانوادگی بسازید.',
                          'ابدأ محادثة خاصة أو أنشئ مجموعة عائلية.',
                          'Use the buttons above to start a chat or create a group.'
                        )}
                      </p>
                    </div>
                  ) : (
                    filteredRooms.map((room) => {
                      const active = room.id === selectedRoomId;
                      const unread = isRoomUnread(room);
                      const isMuted = mutedRoomIds.includes(room.id);
                      const title = getRoomDisplayTitle(room);
                      const otherP = getOtherParticipantProfile(room);
                      const online = otherP ? isProfileOnline(otherP.lastSeenAt, nowMs) : false;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => {
                            setSelectedRoomId(room.id);
                            setIsNewDirectOpen(false);
                            setIsNewGroupOpen(false);
                          }}
                          className={`w-full px-3.5 py-3 text-start flex items-center gap-3 transition-colors cursor-pointer border-s-3 ${
                            active
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-[#1B4332] dark:border-amber-400'
                              : 'border-transparent hover:bg-stone-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div
                            className={`relative w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 font-black text-sm ${
                              room.type === 'group'
                                ? 'bg-amber-100 dark:bg-amber-900/45 text-amber-900 dark:text-amber-200'
                                : getAvatarColorClass(otherP?.avatarColor)
                            }`}
                          >
                            {room.type === 'group' ? <Users className="w-5 h-5" /> : title.slice(0, 1)}
                            {online && (
                              <span className="absolute -bottom-0.5 -end-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-black text-stone-900 dark:text-slate-100 truncate flex items-center gap-1">
                                <span className="truncate">{title}</span>
                                {isMuted && <BellOff className="w-3 h-3 text-stone-400 shrink-0" />}
                              </span>
                              <span className="text-[10px] text-stone-400 shrink-0">
                                {formatRoomListTime(room.lastMessageAt || room.updatedAt, language)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                              <span className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                                {room.lastMessageText
                                  ? `${room.lastMessageSenderId === liveMyProfile.id ? `${tr('شما', 'أنت', 'You')}: ` : room.lastMessageSenderName && room.type === 'group' ? `${room.lastMessageSenderName}: ` : ''}${
                                      isE2eeCiphertext(room.lastMessageText)
                                        ? tr('🔒 پیام رمزگذاری‌شده', '🔒 رسالة مشفرة', '🔒 Encrypted message')
                                        : room.lastMessageText
                                    }`
                                  : room.type === 'group'
                                  ? `${toDigits(room.memberCount)} ${tr('عضو', 'عضو', 'members')}`
                                  : tr('شروع گفتگو...', 'ابدأ المحادثة...', 'Say hello...')}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {room.pinnedMessageId && (
                                  <Pin className="w-3 h-3 text-amber-600/80" />
                                )}
                                {unread && (
                                  <span
                                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                      isMuted ? 'bg-stone-400' : 'bg-emerald-600'
                                    }`}
                                  />
                                )}
                                {room.isArchived && (
                                  <Archive className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                )}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* Main Conversation / Creation Pane */}
              <main
                className={`${
                  !selectedRoomId && !isNewDirectOpen && !isNewGroupOpen
                    ? 'hidden md:flex'
                    : 'flex'
                } flex-1 min-w-0 min-h-0 flex-col bg-[#f3efe7] dark:bg-slate-950 relative`}
              >
                {isNewDirectOpen ? (
                  <div className="flex-1 flex flex-col min-h-0 p-4 space-y-3 bg-stone-50 dark:bg-slate-950">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-black text-stone-800 dark:text-slate-100">
                        {tr('شروع گفتگوی خصوصی جدید', 'بدء محادثة خاصة', 'Start Direct Chat')}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsNewDirectOpen(false)}
                        className="p-1.5 rounded-xl hover:bg-stone-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="w-4 h-4 text-stone-500" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={memberPickerSearch}
                        onChange={(e) => setMemberPickerSearch(e.target.value)}
                        placeholder={tr('جستجوی نام یا نام کاربری اعضا...', 'ابحث عن عضو...', 'Search members...')}
                        className="flex-1 px-3.5 py-2.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700"
                      />
                      {!genderUnlocked && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsPrivacyUnlockOpen((v) => !v);
                            setPrivacyPasscodeError('');
                          }}
                          title={tr('نمایش اسامی بانوان با رمز', 'فتح أسماء النساء بالرمز', 'Unlock female names')}
                          className="shrink-0 min-h-[40px] px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>{tr('بانوان', 'النساء', 'Women')}</span>
                        </button>
                      )}
                    </div>
                    {!genderUnlocked && isPrivacyUnlockOpen && (
                      <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="password"
                            value={privacyPasscodeInput}
                            onChange={(e) => setPrivacyPasscodeInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleInlinePrivacyUnlock();
                              }
                            }}
                            placeholder={tr('رمز نمایش اسامی بانوان...', 'رمز الخصوصية...', 'Privacy passcode...')}
                            className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700"
                          />
                          <button
                            type="button"
                            disabled={privacyUnlockBusy}
                            onClick={() => void handleInlinePrivacyUnlock()}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black cursor-pointer disabled:opacity-60"
                          >
                            {privacyUnlockBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : tr('تأیید', 'تأكيد', 'Unlock')}
                          </button>
                        </div>
                        {privacyPasscodeError && (
                          <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400">{privacyPasscodeError}</p>
                        )}
                      </div>
                    )}
                    <div className="flex-1 overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-stone-200 dark:border-slate-800 divide-y divide-stone-100 dark:divide-slate-800">
                      {otherProfiles.length === 0 ? (
                        <div className="p-6 text-center text-xs text-stone-400">
                          {tr('هنوز عضو دیگری در چت ثبت‌نام نکرده است.', 'لا يوجد أعضاء آخرون بعد.', 'No other registered chat members yet.')}
                        </div>
                      ) : (
                        otherProfiles.map((p) => {
                          const online = isProfileOnline(p.lastSeenAt, nowMs);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              disabled={creatingRoom}
                              onClick={() => handleStartDirect(p)}
                              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className={`relative w-10 h-10 rounded-xl font-black flex items-center justify-center shrink-0 ${getAvatarColorClass(p.avatarColor)}`}>
                                  {getProfileDisplayName(p).slice(0, 1)}
                                  {online && (
                                    <span className="absolute -bottom-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900" />
                                  )}
                                </div>
                                <div className="text-start min-w-0">
                                  <div className="text-xs font-black text-stone-800 dark:text-slate-100 truncate">
                                    {getProfileDisplayName(p)}
                                  </div>
                                  <div className="text-[10px] text-stone-400 truncate">
                                    {p.statusNote
                                      ? p.statusNote
                                      : online
                                      ? tr('آنلاین', 'متصل الآن', 'Online')
                                      : `@${p.username}`}
                                  </div>
                                </div>
                              </div>
                              <MessageCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : isNewGroupOpen ? (
                  <form onSubmit={handleCreateGroup} className="flex-1 flex flex-col min-h-0 p-4 space-y-3 overflow-y-auto bg-stone-50 dark:bg-slate-950">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-black text-stone-800 dark:text-slate-100">
                        {tr('ساخت گروه خانوادگی جدید', 'إنشاء مجموعة عائلية جديدة', 'Create Family Group')}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsNewGroupOpen(false)}
                        className="p-1.5 rounded-xl hover:bg-stone-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="w-4 h-4 text-stone-500" />
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={newGroupTitle}
                      onChange={(e) => setNewGroupTitle(e.target.value)}
                      placeholder={tr('نام گروه (مثلاً: هماهنگی گردهمایی کاریان)', 'اسم المجموعة...', 'Group name...')}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700"
                    />
                    <input
                      type="text"
                      maxLength={300}
                      value={newGroupDesc}
                      onChange={(e) => setNewGroupDesc(e.target.value)}
                      placeholder={tr('توضیحات کوتاه گروه (اختیاری)', 'وصف قصير (اختياري)', 'Short description (optional)')}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700"
                    />
                    <div className="flex items-center justify-between text-[11px] font-bold text-stone-600 dark:text-slate-300">
                      <span>{tr('انتخاب اعضای گروه', 'اختيار الأعضاء', 'Select Members')}</span>
                      <span>
                        {toDigits(selectedGroupMemberIds.length + 1)} / {toDigits(settings.maxGroupMembers)}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={memberPickerSearch}
                      onChange={(e) => setMemberPickerSearch(e.target.value)}
                      placeholder={tr('جستجوی عضو...', 'بحث عن عضو...', 'Search member...')}
                      className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700"
                    />
                    <div className="flex-1 min-h-[160px] max-h-64 overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-stone-200 dark:border-slate-800 divide-y divide-stone-100 dark:divide-slate-800">
                      {otherProfiles.map((p) => {
                        const checked = selectedGroupMemberIds.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSelectedGroupMemberIds((prev) => {
                                if (prev.includes(p.id)) return prev.filter((id) => id !== p.id);
                                if (prev.length + 1 >= settings.maxGroupMembers) {
                                  showToast('err', tr('حداکثر ظرفیت مجاز گروه پر شده است.', 'بلغت الحد الأقصى.', 'Max group size reached.'));
                                  return prev;
                                }
                                return [...prev, p.id];
                              });
                            }}
                            className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer ${
                              checked ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'hover:bg-stone-50 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-black text-[11px] shrink-0 ${getAvatarColorClass(p.avatarColor)}`}>
                                {getProfileDisplayName(p).slice(0, 1)}
                              </span>
                              <span className="font-bold text-stone-800 dark:text-slate-100 truncate">
                                {getProfileDisplayName(p)}
                              </span>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-lg flex items-center justify-center border shrink-0 ${
                                checked
                                  ? 'bg-[#1B4332] border-[#1B4332] text-white'
                                  : 'border-stone-300 dark:border-slate-600'
                              }`}
                            >
                              {checked && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="submit"
                      disabled={creatingRoom}
                      className="min-h-[44px] rounded-2xl bg-[#1B4332] hover:bg-[#143527] text-white text-xs font-black flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      {creatingRoom && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{tr('ایجاد گروه', 'إنشاء المجموعة', 'Create Group')}</span>
                    </button>
                  </form>
                ) : !activeRoom ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2 bg-stone-50 dark:bg-slate-950">
                    <div className="w-16 h-16 rounded-3xl bg-emerald-100 dark:bg-emerald-950/40 text-[#1B4332] dark:text-emerald-300 flex items-center justify-center shadow-xs">
                      <MessageCircle className="w-8 h-8" />
                    </div>
                    <h3 className="text-sm font-black text-stone-800 dark:text-slate-100">
                      {tr('یک گفتگو را انتخاب کنید', 'اختر محادثة', 'Select a conversation')}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-slate-400 max-w-xs leading-relaxed">
                      {tr(
                        'برای شروع گفتگو یکی از اتاق‌ها را از فهرست انتخاب کنید یا گروه جدید بسازید.',
                        'اختر غرفة من القائمة أو أنشئ مجموعة جديدة.',
                        'Pick a conversation from the list or start a new direct/group chat.'
                      )}
                    </p>
                  </div>
                ) : (
                  /* Active Conversation */
                  <>
                    {/* Room Header */}
                    <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-stone-200 dark:border-slate-800 px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 z-10">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedRoomId(null)}
                          className="md:hidden min-h-[36px] min-w-[36px] rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                          aria-label={tr('بازگشت', 'رجوع', 'Back')}
                        >
                          <ChevronRight className={`w-5 h-5 text-stone-700 dark:text-slate-200 ${dir === 'ltr' ? 'rotate-180' : ''}`} />
                        </button>
                        <div
                          className={`relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-black ${
                            activeRoom.type === 'group'
                              ? 'bg-amber-100 dark:bg-amber-900/45 text-amber-900 dark:text-amber-200'
                              : getAvatarColorClass(activeOtherProfile?.avatarColor)
                          }`}
                        >
                          {activeRoom.type === 'group' ? (
                            <Users className="w-5 h-5" />
                          ) : (
                            getRoomDisplayTitle(activeRoom).slice(0, 1)
                          )}
                          {activeOtherProfile && isProfileOnline(activeOtherProfile.lastSeenAt, nowMs) && (
                            <span className="absolute -bottom-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-black text-stone-900 dark:text-slate-100 truncate">
                            {getRoomDisplayTitle(activeRoom)}
                          </div>
                          <div className="text-[10px] truncate flex items-center gap-1.5">
                            {activeRoom.type === 'group' ? (
                              <span className="text-stone-500 dark:text-slate-400">
                                {toDigits(activeRoom.memberCount)} {tr('عضو', 'عضو', 'members')}
                                {activeRoom.isArchived ? ` • ${tr('بایگانی', 'مؤرشفة', 'Archived')}` : ''}
                              </span>
                            ) : (
                              <span
                                className={
                                  activeOtherProfile && isProfileOnline(activeOtherProfile.lastSeenAt, nowMs)
                                    ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                    : 'text-stone-500 dark:text-slate-400'
                                }
                              >
                                {formatLastSeen(activeOtherProfile?.lastSeenAt, language, nowMs, tr)}
                                {activeOtherProfile?.statusNote ? ` • ${activeOtherProfile.statusNote}` : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setIsSecurityModalOpen(true)}
                          title={
                            seamlessRoomKey || activeRoomE2eeKey
                              ? tr('رمزگذاری AES-256 فعال — مشاهده امنیت گفتگو', 'التشفير AES-256 مفعّل', 'AES-256 encryption active')
                              : tr('در حال آماده‌سازی امنیت گفتگو', 'جاري تجهيز الأمان', 'Preparing encryption')
                          }
                          aria-label={tr('وضعیت رمزگذاری', 'حالة التشفير', 'Encryption status')}
                          className={`min-h-[34px] w-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                            seamlessRoomKey || activeRoomE2eeKey
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                              : 'bg-stone-100 dark:bg-slate-800 text-stone-400 hover:bg-stone-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </button>
                        {activeRoom.type === 'direct' &&
                          activeOtherProfile &&
                          settings.allowCalls !== false &&
                          onStartCall && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onStartCall({
                                    roomId: activeRoom.id,
                                    kind: 'audio',
                                    calleeId: activeOtherProfile.id,
                                    calleeName: getRoomDisplayTitle(activeRoom),
                                  })
                                }
                                title={tr('تماس صوتی', 'مكالمة صوتية', 'Voice call')}
                                aria-label={tr('تماس صوتی', 'مكالمة صوتية', 'Voice call')}
                                className="min-h-[34px] w-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#1B4332] dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Phone className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onStartCall({
                                    roomId: activeRoom.id,
                                    kind: 'video',
                                    calleeId: activeOtherProfile.id,
                                    calleeName: getRoomDisplayTitle(activeRoom),
                                  })
                                }
                                title={tr('تماس تصویری', 'مكالمة فيديو', 'Video call')}
                                aria-label={tr('تماس تصویری', 'مكالمة فيديو', 'Video call')}
                                className="min-h-[34px] w-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#1B4332] dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Video className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsRoomMsgSearchOpen((prev) => !prev);
                            if (isRoomMsgSearchOpen) setRoomMsgSearch('');
                          }}
                          title={tr('جستجو در این گفتگو', 'بحث في المحادثة', 'Search in conversation')}
                          className={`min-h-[34px] w-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                            isRoomMsgSearchOpen
                              ? 'bg-[#1B4332] text-white'
                              : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          <Search className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleMuteActiveRoom}
                          title={activeRoomMuted ? tr('باصدا کردن اعلان‌ها', 'إلغاء الكتم', 'Unmute') : tr('بی‌صدا کردن اعلان‌ها', 'كتم الإشعارات', 'Mute')}
                          className={`min-h-[34px] w-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                            activeRoomMuted
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {activeRoomMuted ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                        </button>
                        {activeRoom.type === 'group' && (
                          <>
                            {settings.allowCalls !== false && onStartGroupCall && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const existing = activeGroupCalls.find(
                                      (gc) => gc.roomId === activeRoom.id && gc.status === 'active'
                                    );
                                    onStartGroupCall({
                                      roomId: activeRoom.id,
                                      roomTitle: getRoomDisplayTitle(activeRoom),
                                      kind: existing ? existing.kind : 'audio',
                                      joinCallId: existing?.id,
                                    });
                                  }}
                                  title={tr('تماس صوتی گروهی', 'مكالمة صوتية جماعية', 'Group voice call')}
                                  aria-label={tr('تماس صوتی گروهی', 'مكالمة صوتية جماعية', 'Group voice call')}
                                  className="min-h-[34px] w-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#1B4332] dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Phone className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const existing = activeGroupCalls.find(
                                      (gc) => gc.roomId === activeRoom.id && gc.status === 'active'
                                    );
                                    onStartGroupCall({
                                      roomId: activeRoom.id,
                                      roomTitle: getRoomDisplayTitle(activeRoom),
                                      kind: existing ? existing.kind : 'video',
                                      joinCallId: existing?.id,
                                    });
                                  }}
                                  title={tr('تماس تصویری گروهی', 'مكالمة فيديو جماعية', 'Group video call')}
                                  aria-label={tr('تماس تصویری گروهی', 'مكالمة فيديو جماعية', 'Group video call')}
                                  className="min-h-[34px] w-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#1B4332] dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Video className="w-4 h-4" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setIsGroupInfoOpen((prev) => !prev)}
                              className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                isGroupInfoOpen
                                  ? 'bg-[#1B4332] text-white'
                                  : 'bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-200'
                              }`}
                            >
                              <Info className="w-4 h-4" />
                              <span className="hidden sm:inline">{tr('اعضا', 'الأعضاء', 'Info')}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Live Active Group Call Join Banner */}
                    {activeRoom.type === 'group' &&
                      settings.allowCalls !== false &&
                      onStartGroupCall &&
                      (() => {
                        const liveCall = activeGroupCalls.find(
                          (gc) => gc.roomId === activeRoom.id && gc.status === 'active'
                        );
                        if (!liveCall) return null;
                        const count = Object.keys(liveCall.participants || {}).length;
                        const isJoined = Boolean(
                          chatSession?.profile?.id &&
                            liveCall.participants?.[chatSession.profile.id]
                        );
                        return (
                          <div className="shrink-0 bg-emerald-700 text-white px-3.5 py-2 flex items-center justify-between gap-2.5 border-b border-emerald-800 z-10">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-200 animate-pulse shrink-0" />
                              <span className="text-[11px] font-bold truncate">
                                {liveCall.kind === 'video'
                                  ? tr('تماس تصویری گروهی فعال', 'مكالمة فيديو جماعية نشطة', 'Active group video call')
                                  : tr('تماس صوتی گروهی فعال', 'مكالمة صوتية جماعية نشطة', 'Active group voice call')}
                                {' • '}
                                {toDigits(count)} {tr('نفر', 'مشترك', 'in call')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onStartGroupCall({
                                  roomId: activeRoom.id,
                                  roomTitle: getRoomDisplayTitle(activeRoom),
                                  kind: liveCall.kind,
                                  joinCallId: liveCall.id,
                                })
                              }
                              className="shrink-0 px-3 py-1 rounded-full bg-white text-emerald-900 hover:bg-emerald-50 text-[11px] font-black cursor-pointer transition-colors"
                            >
                              {isJoined
                                ? tr('بازگشت', 'عودة', 'Return')
                                : tr('پیوستن', 'انضمام', 'Join')}
                            </button>
                          </div>
                        );
                      })()}

                    {/* In-Conversation Search Bar */}
                    {isRoomMsgSearchOpen && (
                      <div className="shrink-0 bg-stone-100/95 dark:bg-slate-900 border-b border-stone-200 dark:border-slate-800 px-3 py-2 flex items-center gap-2 z-10">
                        <Search className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <input
                          type="text"
                          autoFocus
                          value={roomMsgSearch}
                          onChange={(e) => setRoomMsgSearch(e.target.value)}
                          placeholder={tr('جستجو در پیام‌های این گفتگو...', 'ابحث في الرسائل...', 'Search messages...')}
                          className="flex-1 bg-transparent text-xs text-stone-800 dark:text-slate-100 focus:outline-none"
                        />
                        {roomMsgSearch && (
                          <span className="text-[10px] font-bold text-stone-500 shrink-0">
                            {toDigits(visibleMessages.length)} {tr('نتیجه', 'نتيجة', 'found')}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRoomMsgSearch('');
                            setIsRoomMsgSearchOpen(false);
                          }}
                          className="text-stone-400 hover:text-stone-700 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {/* Pinned Message Sticky Bar */}
                    {activeRoom.pinnedMessageId && activeRoom.pinnedMessageText && (
                      <div className="shrink-0 bg-amber-50/95 dark:bg-slate-900 border-b border-amber-200/80 dark:border-slate-800 px-3.5 py-2 flex items-center justify-between gap-2 z-10">
                        <button
                          type="button"
                          onClick={() => jumpToMessage(activeRoom.pinnedMessageId!)}
                          className="flex-1 min-w-0 flex items-center gap-2 text-start cursor-pointer hover:opacity-85"
                        >
                          <Pin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[10px] font-black text-amber-800 dark:text-amber-300 truncate">
                              {tr('پیام پین‌شده', 'رسالة مثبتة', 'Pinned Message')}
                              {activeRoom.pinnedMessageSenderName ? ` • ${activeRoom.pinnedMessageSenderName}` : ''}
                            </div>
                            <div className="text-[11px] text-stone-700 dark:text-slate-300 truncate">
                              {isE2eeCiphertext(activeRoom.pinnedMessageText)
                                ? decryptedMap[activeRoom.pinnedMessageId]?.t ||
                                  tr('🔒 پیام رمزگذاری‌شده', '🔒 رسالة مشفرة', '🔒 Encrypted message')
                                : activeRoom.pinnedMessageText}
                            </div>
                          </div>
                        </button>
                        {canPinInActiveRoom && (
                          <button
                            type="button"
                            onClick={handleUnpinBanner}
                            title={tr('برداشتن پین', 'إلغاء التثبيت', 'Unpin')}
                            className="p-1 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                          >
                            <PinOff className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {/* Group Info & Member Management Drawer */}
                    {isGroupInfoOpen && activeRoom.type === 'group' && (
                      <div className="shrink-0 max-h-64 overflow-y-auto bg-white dark:bg-slate-900 border-b border-stone-200 dark:border-slate-800 p-3.5 space-y-3 z-10">
                        {isRoomAdmin ? (
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                            <input
                              type="text"
                              maxLength={100}
                              value={editGroupTitle}
                              onChange={(e) => setEditGroupTitle(e.target.value)}
                              className="px-3 py-1.5 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700"
                              placeholder={tr('نام گروه', 'اسم المجموعة', 'Group title')}
                            />
                            <input
                              type="text"
                              maxLength={300}
                              value={editGroupDesc}
                              onChange={(e) => setEditGroupDesc(e.target.value)}
                              className="px-3 py-1.5 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700"
                              placeholder={tr('توضیحات گروه', 'وصف المجموعة', 'Description')}
                            />
                            <button
                              type="button"
                              onClick={handleSaveGroupInfo}
                              className="px-3 py-1.5 rounded-xl bg-[#1B4332] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{tr('ذخیره', 'حفظ', 'Save')}</span>
                            </button>
                          </div>
                        ) : (
                          activeRoom.description && (
                            <p className="text-xs text-stone-600 dark:text-slate-300">{activeRoom.description}</p>
                          )
                        )}

                        <div className="space-y-1.5">
                          <div className="text-[11px] font-black text-stone-500 dark:text-slate-400">
                            {tr('اعضای گروه', 'أعضاء المجموعة', 'Members')} ({toDigits(activeRoom.participantIds.filter((pid) => !isProfileIdHiddenWhenLocked(pid)).length)})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {activeRoom.participantIds
                              .filter((pid) => !isProfileIdHiddenWhenLocked(pid))
                              .map((pid) => {
                              const p = profiles.find((row) => row.id === pid);
                              const label = p
                                ? getProfileDisplayName(p)
                                : activeRoom.participantNames?.[pid] || 'عضو';
                              const isCreator = pid === activeRoom.creatorId;
                              return (
                                <span
                                  key={pid}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-stone-100 dark:bg-slate-800 text-[11px] font-bold text-stone-800 dark:text-slate-200"
                                >
                                  <span className={`w-4 h-4 rounded-md text-[9px] font-black flex items-center justify-center ${getAvatarColorClass(p?.avatarColor)}`}>
                                    {label.slice(0, 1)}
                                  </span>
                                  <span>{label}</span>
                                  {isCreator && (
                                    <span className="text-[9px] px-1 py-0.5 rounded bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200">
                                      {tr('مدیر', 'مشرف', 'Admin')}
                                    </span>
                                  )}
                                  {isRoomAdmin && !isCreator && pid !== liveMyProfile.id && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveMemberFromGroup(pid)}
                                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                      title={tr('حذف از گروه', 'إزالة', 'Remove')}
                                    >
                                      <UserMinus className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        {isRoomAdmin && activeRoom.participantIds.length < settings.maxGroupMembers && (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={addMemberSearch}
                              onChange={(e) => setAddMemberSearch(e.target.value)}
                              placeholder={tr('افزودن عضو جدید به گروه...', 'إضافة عضو...', 'Add member to group...')}
                              className="w-full px-3 py-1.5 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700"
                            />
                            {addMemberSearch.trim() && (
                              <div className="flex flex-wrap gap-1.5">
                                {profiles
                                  .filter(
                                    (p) =>
                                      p.status !== 'suspended' &&
                                      !isProfileHiddenWhenLocked(p) &&
                                      !activeRoom.participantIds.includes(p.id) &&
                                      getProfileDisplayName(p).toLowerCase().includes(addMemberSearch.trim().toLowerCase())
                                  )
                                  .slice(0, 8)
                                  .map((p) => (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() => handleAddMemberToGroup(p)}
                                      className="px-2.5 py-1 rounded-xl bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/60 text-[#1B4332] dark:text-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                    >
                                      <UserPlus className="w-3 h-3" />
                                      <span>{getProfileDisplayName(p)}</span>
                                    </button>
                                  ))}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {isRoomAdmin && (
                            <button
                              type="button"
                              onClick={handleToggleArchiveRoom}
                              className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>
                                {activeRoom.isArchived
                                  ? tr('بازگشایی گروه', 'إعادة فتح المجموعة', 'Restore Group')
                                  : tr('بایگانی گروه', 'أرشفة المجموعة', 'Archive Group')}
                              </span>
                            </button>
                          )}
                          {!confirmLeaveGroup ? (
                            <button
                              type="button"
                              onClick={() => setConfirmLeaveGroup(true)}
                              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>{tr('خروج از گروه', 'مغادرة المجموعة', 'Leave Group')}</span>
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleRemoveMemberFromGroup(liveMyProfile.id)}
                                className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                {tr('تایید خروج', 'تأكيد المغادرة', 'Confirm Leave')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmLeaveGroup(false)}
                                className="px-2.5 py-1.5 rounded-xl bg-stone-200 dark:bg-slate-700 text-stone-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                              >
                                {tr('انصراف', 'إلغاء', 'Cancel')}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Messages Scroll Area with subtle heritage dot pattern */}
                    <div
                      ref={messagesScrollRef}
                      onScroll={handleScrollMessages}
                      onClick={() => {
                        setOpenReactionPickerMsgId(null);
                        setActiveMobileMsgId(null);
                        setIsEmojiPickerOpen(false);
                      }}
                      className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5 bg-[radial-gradient(#d6cbb7_0.75px,transparent_0.75px)] dark:bg-[radial-gradient(#1e293b_0.85px,transparent_0.85px)] [background-size:18px_18px]"
                    >
                      {hasMoreOlder && !roomMsgSearch && (
                        <div className="flex justify-center pb-2">
                          <button
                            type="button"
                            onClick={handleLoadOlder}
                            disabled={loadingOlder}
                            className="px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-[11px] font-bold text-stone-600 dark:text-slate-300 flex items-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            {loadingOlder ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ArrowUp className="w-3.5 h-3.5" />
                            )}
                            <span>{tr('بارگذاری پیام‌های قدیمی‌تر', 'تحميل رسائل أقدم', 'Load older messages')}</span>
                          </button>
                        </div>
                      )}

                      {visibleMessages.length === 0 ? (
                        <div className="h-full flex items-center justify-center">
                          <span className="px-4 py-2 rounded-2xl bg-white/85 dark:bg-slate-900/85 border border-stone-200/80 dark:border-slate-800 text-xs font-bold text-stone-500 dark:text-slate-400">
                            {roomMsgSearch
                              ? tr('پیامی با این عبارت یافت نشد.', 'لم يتم العثور على رسائل.', 'No matching messages.')
                              : tr('هنوز پیامی ارسال نشده است. اولین پیام را بفرستید!', 'لا توجد رسائل بعد.', 'No messages yet. Send the first message!')}
                          </span>
                        </div>
                      ) : (
                        visibleMessages.map((msg, index) => {
                          const prevMsg = index > 0 ? visibleMessages[index - 1] : null;
                          const showDayDivider =
                            !prevMsg || getDayKey(prevMsg.createdAt) !== getDayKey(msg.createdAt);

                          if (msg.type === 'system') {
                            return (
                              <React.Fragment key={msg.id}>
                                {showDayDivider && (
                                  <div className="flex justify-center my-2.5">
                                    <span className="px-3 py-0.5 rounded-full bg-white/90 dark:bg-slate-800/90 border border-stone-200/70 dark:border-slate-700 text-[10px] font-bold text-stone-500 dark:text-slate-300 shadow-2xs">
                                      {formatDayLabel(msg.createdAt, language, tr)}
                                    </span>
                                  </div>
                                )}
                                <div className="flex justify-center my-1.5">
                                  <span className="px-3 py-1 rounded-full bg-stone-200/90 dark:bg-slate-800 text-[10px] font-bold text-stone-600 dark:text-slate-300 text-center">
                                    {msg.text}
                                  </span>
                                </div>
                              </React.Fragment>
                            );
                          }

                          const isMine = msg.senderId === liveMyProfile.id;
                          const canDelete =
                            !msg.isDeleted &&
                            (isSuperAdmin || (settings.allowMessageDeletion && (isMine || isRoomAdmin)));
                          const canEdit = !msg.isDeleted && isMine && canSendInActiveRoom;
                          const isSeenByOther =
                            isMine &&
                            activeRoom.type === 'direct' &&
                            Boolean(otherDmLastReadAt && otherDmLastReadAt >= msg.createdAt);
                          const isHighlighted = highlightedMsgId === msg.id;
                          const isPinned = activeRoom.pinnedMessageId === msg.id || msg.isPinned;
                          const reactionEntries = msg.reactions
                            ? Object.entries(msg.reactions).filter(([, arr]) => Array.isArray(arr) && arr.length > 0)
                            : [];
                          const showToolbar = activeMobileMsgId === msg.id || openReactionPickerMsgId === msg.id;

                          return (
                            <React.Fragment key={msg.id}>
                              {showDayDivider && (
                                <div className="flex justify-center my-2.5">
                                  <span className="px-3 py-0.5 rounded-full bg-white/90 dark:bg-slate-800/90 border border-stone-200/70 dark:border-slate-700 text-[10px] font-bold text-stone-500 dark:text-slate-300 shadow-2xs">
                                    {formatDayLabel(msg.createdAt, language, tr)}
                                  </span>
                                </div>
                              )}
                              <div
                                id={`chat-msg-${msg.id}`}
                                className={`group flex flex-col ${isMine ? 'items-start' : 'items-end'} transition-all`}
                              >
                                <div
                                  onClick={(e) => {
                                    if (!msg.isDeleted) {
                                      e.stopPropagation();
                                      setActiveMobileMsgId((curr) => (curr === msg.id ? null : msg.id));
                                    }
                                  }}
                                  className={`relative max-w-[85%] sm:max-w-[72%] rounded-2xl px-3.5 py-2 shadow-xs space-y-1 border transition-all ${
                                    isMine
                                      ? 'bg-[#1B4332] text-white border-[#143527] rounded-tr-sm'
                                      : 'bg-white dark:bg-slate-900 text-stone-900 dark:text-slate-100 border-stone-200/90 dark:border-slate-800 rounded-tl-sm'
                                  } ${isHighlighted ? 'ring-2 ring-amber-400 scale-[1.01]' : ''}`}
                                >
                                  {/* Floating Action Toolbar */}
                                  {!msg.isDeleted && (
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className={`absolute -top-8 ${
                                        isMine ? 'start-1' : 'end-1'
                                      } z-20 flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-md transition-opacity ${
                                        showToolbar
                                          ? 'opacity-100 pointer-events-auto'
                                          : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto'
                                      }`}
                                    >
                                      {canSendInActiveRoom && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setOpenReactionPickerMsgId((curr) =>
                                              curr === msg.id ? null : msg.id
                                            )
                                          }
                                          className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-600 dark:text-slate-200 cursor-pointer"
                                          title={tr('واکنش', 'تفاعل', 'React')}
                                        >
                                          <SmilePlus className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {settings.allowReplies && canSendInActiveRoom && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingMsg(null);
                                            setReplyTo(msg);
                                            setActiveMobileMsgId(null);
                                            composerRef.current?.focus();
                                          }}
                                          className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-600 dark:text-slate-200 cursor-pointer"
                                          title={tr('پاسخ', 'رد', 'Reply')}
                                        >
                                          <Reply className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {canEdit && (
                                        <button
                                          type="button"
                                          onClick={() => handleStartEditMessage(msg)}
                                          className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-600 dark:text-slate-200 cursor-pointer"
                                          title={tr('ویرایش', 'تعديل', 'Edit')}
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {canPinInActiveRoom && (
                                        <button
                                          type="button"
                                          onClick={() => handlePinToggle(msg)}
                                          className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-700 text-amber-600 cursor-pointer"
                                          title={isPinned ? tr('برداشتن پین', 'إلغاء التثبيت', 'Unpin') : tr('پین کردن', 'تثبيت', 'Pin')}
                                        >
                                          {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard?.writeText(getDisplayMsgText(msg)).catch(() => {});
                                          setCopiedMsgId(msg.id);
                                          setTimeout(() => setCopiedMsgId(null), 1500);
                                        }}
                                        className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-600 dark:text-slate-200 cursor-pointer"
                                        title={tr('کپی متن', 'نسخ', 'Copy')}
                                      >
                                        {copiedMsgId === msg.id ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                      {canDelete && (
                                        confirmDeleteMsgId === msg.id ? (
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteMessage(msg)}
                                            className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold cursor-pointer"
                                          >
                                            {tr('حذف؟', 'حذف؟', 'Delete?')}
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteMsgId(msg.id)}
                                            className="p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-500 cursor-pointer"
                                            title={tr('حذف پیام', 'حذف', 'Delete')}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )
                                      )}
                                    </div>
                                  )}

                                  {/* Quick Reaction Picker Popover */}
                                  {openReactionPickerMsgId === msg.id && !msg.isDeleted && (
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className={`absolute -top-18 ${
                                        isMine ? 'start-1' : 'end-1'
                                      } z-30 flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-lg`}
                                    >
                                      {CHAT_REACTION_EMOJIS.map((emoji) => (
                                        <button
                                          key={emoji}
                                          type="button"
                                          onClick={() => handleToggleReaction(msg, emoji)}
                                          className="w-7 h-7 rounded-full hover:bg-stone-100 dark:hover:bg-slate-700 text-base flex items-center justify-center transition-transform hover:scale-125 cursor-pointer"
                                        >
                                          {emoji}
                                        </button>
                                      ))}
                                    </div>
                                  )}

                                  {!isMine && activeRoom.type === 'group' && (
                                    <div className="text-[10px] font-black text-emerald-700 dark:text-amber-300">
                                      {getSenderDisplayName(msg.senderId, msg.senderName)}
                                    </div>
                                  )}

                                  {msg.replyToId && !msg.isDeleted && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        jumpToMessage(msg.replyToId!);
                                      }}
                                      className={`w-full text-start px-2.5 py-1.5 rounded-xl text-[10px] border-s-2 cursor-pointer transition-opacity hover:opacity-85 ${
                                        isMine
                                          ? 'bg-white/10 border-amber-300 text-emerald-50'
                                          : 'bg-stone-100 dark:bg-slate-800 border-emerald-600 text-stone-600 dark:text-slate-300'
                                      }`}
                                    >
                                      <div className="font-black opacity-90">
                                        {getSenderDisplayName(
                                          mergedMessages.find((m) => m.id === msg.replyToId)?.senderId,
                                          msg.replyToSenderName || ''
                                        )}
                                      </div>
                                      <div className="truncate opacity-80">
                                        {decryptedMap[msg.id]?.r ||
                                          (isE2eeCiphertext(msg.replyToText)
                                            ? tr('🔒 پیام رمزگذاری‌شده', '🔒 رسالة مشفرة', '🔒 Encrypted message')
                                            : msg.replyToText)}
                                      </div>
                                    </button>
                                  )}

                                  {!msg.isDeleted && msg.attachment && msg.type !== 'text' && (
                                    <ChatAttachmentBubble
                                      message={msg}
                                      isMine={isMine}
                                      autoDownloadImages={mediaPrefs.autoDownloadImages}
                                      autoDownloadAudio={mediaPrefs.autoDownloadAudio}
                                      autoDownloadVideo={mediaPrefs.autoDownloadVideo}
                                      onOpenImageLightbox={(url, fileName) => setLightboxMedia({ url, fileName })}
                                      e2eeFileMeta={decryptedMap[msg.id]?.f}
                                    />
                                  )}

                                  {(msg.isDeleted ||
                                    Boolean(isE2eeCiphertext(msg.text) ? decryptedMap[msg.id]?.t : msg.text) ||
                                    (isE2eeCiphertext(msg.text) && !decryptedMap[msg.id])) && (
                                    <p
                                      className={`text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                                        msg.isDeleted || (isE2eeCiphertext(msg.text) && !decryptedMap[msg.id])
                                          ? 'italic opacity-70'
                                          : ''
                                      }`}
                                    >
                                      {msg.isDeleted
                                        ? msg.text
                                        : isE2eeCiphertext(msg.text)
                                        ? decryptedMap[msg.id]
                                          ? renderSafeMessageText(decryptedMap[msg.id].t, isMine)
                                          : tr(
                                              '🔒 پیام رمزگذاری‌شده (روی دستگاه قبلی ارسال شده)',
                                              '🔒 رسالة مشفّرة (من جهاز سابق)',
                                              '🔒 Encrypted on previous device'
                                            )
                                        : renderSafeMessageText(msg.text, isMine)}
                                    </p>
                                  )}

                                  <div
                                    className={`flex items-center justify-end gap-1.5 pt-0.5 text-[10px] ${
                                      isMine ? 'text-emerald-100/80' : 'text-stone-400'
                                    }`}
                                  >
                                    {(msg.isEncrypted || isE2eeCiphertext(msg.text)) && !msg.isDeleted && (
                                      <Lock className="w-2.5 h-2.5 opacity-80" />
                                    )}
                                    {isPinned && !msg.isDeleted && <Pin className="w-2.5 h-2.5 opacity-80" />}
                                    {msg.isEdited && !msg.isDeleted && (
                                      <span className="italic opacity-80">
                                        {tr('ویرایش‌شده', 'معدّلة', 'edited')}
                                      </span>
                                    )}
                                    <span>{formatMessageTime(msg.createdAt, language)}</span>
                                    {isMine && activeRoom.type === 'direct' && !msg.isDeleted && (
                                      isSeenByOther ? (
                                        <CheckCheck className="w-3.5 h-3.5 text-amber-300" />
                                      ) : (
                                        <Check className="w-3.5 h-3.5 opacity-75" />
                                      )
                                    )}
                                  </div>
                                </div>

                                {/* Reaction Pills Below Bubble */}
                                {reactionEntries.length > 0 && !msg.isDeleted && (
                                  <div className="flex flex-wrap gap-1 mt-1 px-1">
                                    {reactionEntries.map(([emoji, users]) => {
                                      const reacted = users.includes(liveMyProfile.id);
                                      return (
                                        <button
                                          key={emoji}
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void handleToggleReaction(msg, emoji);
                                          }}
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                                            reacted
                                              ? 'bg-emerald-100 dark:bg-emerald-950/70 border-emerald-400 dark:border-emerald-700 text-[#1B4332] dark:text-emerald-200'
                                              : 'bg-white/95 dark:bg-slate-900 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:border-stone-300'
                                          }`}
                                        >
                                          <span>{emoji}</span>
                                          <span className="text-[10px]">{toDigits(users.length)}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </React.Fragment>
                          );
                        })
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Floating Jump-to-Bottom Button */}
                    {showScrollBottom && (
                      <button
                        type="button"
                        onClick={scrollToBottom}
                        aria-label={tr('رفتن به آخرین پیام', 'الانتقال للأسفل', 'Scroll to bottom')}
                        className="absolute bottom-20 end-4 z-20 w-9 h-9 rounded-full bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-lg flex items-center justify-center text-[#1B4332] dark:text-amber-300 hover:scale-105 transition-transform cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    )}

                    {/* Composer */}
                    <div className="shrink-0 relative bg-white dark:bg-slate-900 border-t border-stone-200 dark:border-slate-800 p-2.5 sm:p-3 space-y-2 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] z-20">
                      {/* Quick Emoji Picker Popover */}
                      {isEmojiPickerOpen && (
                        <div className="p-2 rounded-2xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-md grid grid-cols-6 sm:grid-cols-8 gap-1">
                          {CHAT_QUICK_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleInsertEmoji(emoji)}
                              className="h-9 rounded-xl hover:bg-stone-200/70 dark:hover:bg-slate-700 text-lg flex items-center justify-center transition-transform hover:scale-110 cursor-pointer"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}

                      {(replyTo || editingMsg) && (
                        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50 text-xs">
                          <div className="min-w-0 flex items-center gap-1.5">
                            {editingMsg ? (
                              <Pencil className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            ) : (
                              <Reply className="w-3.5 h-3.5 text-emerald-700 dark:text-amber-300 shrink-0" />
                            )}
                            <div className="min-w-0 truncate">
                              <span className="font-black text-[#1B4332] dark:text-amber-300">
                                {editingMsg
                                  ? tr('در حال ویرایش پیام:', 'تعديل الرسالة:', 'Editing message:')
                                  : `${tr('در پاسخ به', 'رداً على', 'Replying to')} ${getSenderDisplayName(replyTo?.senderId, replyTo?.senderName || '')}:`}{' '}
                              </span>
                              <span className="text-stone-600 dark:text-slate-300">
                                {editingMsg
                                  ? getDisplayMsgText(editingMsg)
                                  : replyTo
                                  ? getChatAttachmentPreview(
                                      replyTo.type,
                                      replyTo.attachment,
                                      isE2eeCiphertext(replyTo.text)
                                        ? decryptedMap[replyTo.id]?.t || tr('🔒 پیام رمزگذاری‌شده', '🔒 رسالة مشفرة', '🔒 Encrypted message')
                                        : replyTo.text
                                    )
                                  : ''}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(null);
                              if (editingMsg) {
                                setEditingMsg(null);
                                setComposerText('');
                              }
                            }}
                            className="text-stone-400 hover:text-stone-700 cursor-pointer shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      {!canSendInActiveRoom ? (
                        <div className="text-center py-2 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl">
                          {liveMyProfile.status === 'muted'
                            ? tr('ارسال پیام برای حساب شما موقتاً محدود شده است.', 'حسابك مكتوم مؤقتاً.', 'Your account is temporarily muted.')
                            : activeRoom.isArchived
                            ? tr('این گفتگو بایگانی شده و امکان ارسال پیام جدید وجود ندارد.', 'هذه المحادثة مؤرشفة.', 'This conversation is archived.')
                            : tr('ارسال پیام موقتاً غیرفعال است.', 'إرسال الرسائل معطل مؤقتاً.', 'Messaging is currently read-only.')}
                        </div>
                      ) : (
                        <>
                          <input
                            ref={fileInputRef}
                            type="file"
                            className="hidden"
                            onChange={(e) => {
                              const picked = e.target.files?.[0];
                              e.target.value = '';
                              if (!picked) return;
                              const kind = filePickKindRef.current;
                              const forced: ChatMessageType =
                                kind === 'image' || kind === 'camera'
                                  ? 'image'
                                  : kind === 'video'
                                  ? 'video'
                                  : kind === 'audio'
                                  ? 'audio'
                                  : 'file';
                              void handleUploadAndSendFile(picked, forced);
                            }}
                          />
                          {isAttachMenuOpen && !editingMsg && (
                            <ChatAttachmentMenu
                              onClose={() => setIsAttachMenuOpen(false)}
                              onPickFile={triggerFilePicker}
                              onSendAttachment={handleSendAttachmentMessage}
                              members={members}
                              hideFemalesLocked={hideFemalesWhenLocked}
                              isMemberLocked={(m) => isFemaleMemberLocked(m, members, genderUnlocked)}
                            />
                          )}
                          {uploadingMedia && (
                            <div className="mb-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>{tr('در حال بارگذاری و ارسال فایل...', 'جارٍ رفع وإرسال الملف...', 'Uploading and sending...')}</span>
                            </div>
                          )}
                          {isRecordingVoice ? (
                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                              <button
                                type="button"
                                onClick={() => handleStopVoiceRecord(true)}
                                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{tr('لغو', 'إلغاء', 'Cancel')}</span>
                              </button>
                              <div className="flex items-center gap-2 text-xs font-black text-rose-700 dark:text-rose-200">
                                <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
                                <span className="font-mono" dir="ltr">{formatAudioDuration(voiceSeconds)}</span>
                                <span>{tr('در حال ضبط صدا...', 'جارٍ التسجيل...', 'Recording...')}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleStopVoiceRecord(false)}
                                className="px-3.5 py-1.5 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                              >
                                <Send className={`w-3.5 h-3.5 ${dir === 'rtl' ? '-scale-x-100' : ''}`} />
                                <span>{tr('ارسال صدا', 'إرسال', 'Send')}</span>
                              </button>
                            </div>
                          ) : (
                            <form onSubmit={handleSendMessage} className="flex items-end gap-1.5 sm:gap-2">
                              {!editingMsg && (
                                <button
                                  type="button"
                                  id="btn-chat-attach"
                                  onClick={() => {
                                    setIsAttachMenuOpen((prev) => !prev);
                                    setIsEmojiPickerOpen(false);
                                  }}
                                  disabled={uploadingMedia}
                                  title={tr('ارسال عکس، فیلم، صدا، فایل، موقعیت و شماره', 'إرسال مرفقات', 'Attach media, location or contact')}
                                  className={`min-h-[42px] min-w-[40px] rounded-2xl flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                                    isAttachMenuOpen
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-[#1B4332] dark:text-emerald-300'
                                      : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  <Paperclip className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setIsEmojiPickerOpen((prev) => !prev);
                                  setIsAttachMenuOpen(false);
                                }}
                                title={tr('شکلک‌ها', 'الرموز التعبيرية', 'Emojis')}
                                className={`min-h-[42px] min-w-[40px] rounded-2xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                                  isEmojiPickerOpen
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                    : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                <Smile className="w-5 h-5" />
                              </button>
                              <textarea
                                ref={composerRef}
                                id="input-chat-message"
                                rows={1}
                                maxLength={settings.maxMessageLength}
                                value={composerText}
                                onChange={(e) => setComposerText(e.target.value)}
                                onPaste={(e) => {
                                  if (editingMsg || uploadingMedia) return;
                                  const items = e.clipboardData?.items;
                                  if (!items) return;
                                  for (let i = 0; i < items.length; i += 1) {
                                    if (items[i].type.startsWith('image/')) {
                                      const imgFile = items[i].getAsFile();
                                      if (imgFile) {
                                        e.preventDefault();
                                        void handleUploadAndSendFile(imgFile, 'image');
                                        return;
                                      }
                                    }
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    void handleSendMessage();
                                  }
                                }}
                                placeholder={
                                  editingMsg
                                    ? tr('متن جدید پیام را بنویسید...', 'اكتب النص الجديد...', 'Edit message text...')
                                    : tr('پیام خود را بنویسید...', 'اكتب رسالتك...', 'Type a message...')
                                }
                                className="flex-1 resize-none max-h-28 px-3.5 py-2.5 text-xs sm:text-[13px] rounded-2xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                              />
                              {composerText.trim() || editingMsg ? (
                                <button
                                  type="submit"
                                  id="btn-chat-send"
                                  disabled={sending || !composerText.trim()}
                                  className="min-h-[42px] min-w-[42px] rounded-2xl bg-[#1B4332] hover:bg-[#143527] text-white flex items-center justify-center transition-colors disabled:opacity-45 cursor-pointer shrink-0"
                                  aria-label={editingMsg ? tr('ذخیره ویرایش', 'حفظ التعديل', 'Save edit') : tr('ارسال', 'إرسال', 'Send')}
                                >
                                  {sending ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : editingMsg ? (
                                    <Check className="w-4 h-4" />
                                  ) : (
                                    <Send className={`w-4 h-4 ${dir === 'rtl' ? '-scale-x-100' : ''}`} />
                                  )}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  id="btn-chat-voice-record"
                                  disabled={uploadingMedia}
                                  onClick={() => void handleStartVoiceRecord()}
                                  title={tr('ضبط پیام صوتی', 'تسجيل رسالة صوتية', 'Record voice message')}
                                  className="min-h-[42px] min-w-[42px] rounded-2xl bg-[#1B4332] hover:bg-[#143527] text-white flex items-center justify-center transition-colors disabled:opacity-45 cursor-pointer shrink-0"
                                >
                                  <Mic className="w-4 h-4" />
                                </button>
                              )}
                            </form>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}
              </main>
            </div>
          </div>
        )}

        {/* Profile & Change Password Sub-Modal */}
        {isProfileModalOpen && liveMyProfile && (
          <div
            className="absolute inset-0 z-40 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsProfileModalOpen(false);
            }}
          >
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-5 space-y-4 max-h-[88vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-stone-900 dark:text-slate-100">
                  {tr('تنظیمات حساب چت من', 'إعدادات حسابي', 'My Chat Profile')}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4 text-stone-500" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1 p-1 bg-stone-100 dark:bg-slate-800 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setProfileTab('profile')}
                  className={`py-2 px-1 rounded-xl text-[10px] sm:text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                    profileTab === 'profile'
                      ? 'bg-[#1B4332] text-white'
                      : 'text-stone-600 dark:text-slate-300'
                  }`}
                >
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tr('مشخصات', 'الملف', 'Profile')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProfileTab('media')}
                  className={`py-2 px-1 rounded-xl text-[10px] sm:text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                    profileTab === 'media'
                      ? 'bg-[#1B4332] text-white'
                      : 'text-stone-600 dark:text-slate-300'
                  }`}
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tr('اعلان', 'الإشعار', 'Alerts')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProfileTab('security')}
                  className={`py-2 px-1 rounded-xl text-[10px] sm:text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                    profileTab === 'security'
                      ? 'bg-[#1B4332] text-white'
                      : 'text-stone-600 dark:text-slate-300'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tr('امنیت', 'الأمان', 'Security')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProfileTab('password')}
                  className={`py-2 px-1 rounded-xl text-[10px] sm:text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                    profileTab === 'password'
                      ? 'bg-[#1B4332] text-white'
                      : 'text-stone-600 dark:text-slate-300'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tr('رمز', 'المرور', 'Pass')}</span>
                </button>
              </div>

              {profileTab === 'media' ? (
                <div className="space-y-3">
                <div className="rounded-2xl border border-stone-200 dark:border-slate-700 bg-stone-50/80 dark:bg-slate-800/60 overflow-hidden divide-y divide-stone-200/80 dark:divide-slate-700/80">
                  <div className="p-3.5 space-y-2.5 bg-white/70 dark:bg-slate-900/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-stone-900 dark:text-slate-100">
                        {tr('دریافت فایل‌ها و رسانه‌ها', 'استلام الملفات والوسائط', 'Media Download Mode')}
                      </span>
                      <div className="inline-flex p-0.5 rounded-xl bg-stone-200/80 dark:bg-slate-700/80">
                        <button
                          type="button"
                          onClick={() => {
                            const next: ChatMediaDownloadPrefs = {
                              autoDownloadImages: true,
                              autoDownloadAudio: true,
                              autoDownloadVideo: true,
                            };
                            setMediaPrefs(next);
                            saveChatMediaPrefs(liveMyProfile.id, next);
                            showToast('ok', tr('دانلود خودکار برای همه رسانه‌ها فعال شد.', 'تم تفعيل التحميل التلقائي.', 'Auto-download enabled.'));
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-colors cursor-pointer ${
                            mediaPrefs.autoDownloadImages && mediaPrefs.autoDownloadAudio && mediaPrefs.autoDownloadVideo
                              ? 'bg-[#1B4332] text-white shadow-xs'
                              : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-white'
                          }`}
                        >
                          {tr('خودکار', 'تلقائي', 'Auto')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next: ChatMediaDownloadPrefs = {
                              autoDownloadImages: false,
                              autoDownloadAudio: false,
                              autoDownloadVideo: false,
                            };
                            setMediaPrefs(next);
                            saveChatMediaPrefs(liveMyProfile.id, next);
                            showToast('ok', tr('حالت دستی فعال شد.', 'تم تفعيل الوضع اليدوي.', 'Manual mode enabled.'));
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-colors cursor-pointer ${
                            !mediaPrefs.autoDownloadImages && !mediaPrefs.autoDownloadAudio && !mediaPrefs.autoDownloadVideo
                              ? 'bg-[#1B4332] text-white shadow-xs'
                              : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-white'
                          }`}
                        >
                          {tr('دستی', 'يدوي', 'Manual')}
                        </button>
                      </div>
                    </div>
                  </div>

                  {(
                    [
                      {
                        key: 'autoDownloadImages' as const,
                        icon: <ImageIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />,
                        title: tr('عکس‌ها', 'الصور', 'Photos'),
                      },
                      {
                        key: 'autoDownloadAudio' as const,
                        icon: <Mic className="w-4 h-4 text-teal-700 dark:text-teal-300" />,
                        title: tr('پیام‌های صوتی', 'الرسائل الصوتية', 'Voice Messages'),
                      },
                      {
                        key: 'autoDownloadVideo' as const,
                        icon: <Film className="w-4 h-4 text-amber-700 dark:text-amber-300" />,
                        title: tr('فیلم‌ها و ویدیوها', 'الفيديوهات', 'Videos'),
                      },
                    ]
                  ).map((item) => {
                    const enabled = mediaPrefs[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          const next: ChatMediaDownloadPrefs = {
                            ...mediaPrefs,
                            [item.key]: !enabled,
                          };
                          setMediaPrefs(next);
                          saveChatMediaPrefs(liveMyProfile.id, next);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-stone-100/90 dark:hover:bg-slate-800 transition-colors text-start cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                            {item.icon}
                          </div>
                          <span className="text-xs font-bold text-stone-900 dark:text-slate-100 truncate">
                            {item.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-bold text-stone-500 dark:text-slate-400">
                            {enabled ? tr('خودکار', 'تلقائي', 'Auto') : tr('دستی', 'يدوي', 'Manual')}
                          </span>
                          <span
                            dir="ltr"
                            className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                              enabled ? 'bg-[#1B4332] justify-end' : 'bg-stone-300 dark:bg-slate-600 justify-start'
                            }`}
                          >
                            <span className="h-4 w-4 rounded-full bg-white shadow-xs transition-all" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="rounded-2xl border border-stone-200 dark:border-slate-700 bg-stone-50/80 dark:bg-slate-800/60 overflow-hidden divide-y divide-stone-200/80 dark:divide-slate-700/80">
                  <div className="p-3.5 flex items-center justify-between gap-3 bg-white/70 dark:bg-slate-900/40">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                        {notifPrefs.enabled ? (
                          <Bell className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />
                        ) : (
                          <BellOff className="w-4 h-4 text-stone-400" />
                        )}
                      </div>
                      <span className="text-xs font-black text-stone-900 dark:text-slate-100 truncate">
                        {tr('اعلان و نشان روی آیکون برنامه', 'الإشعار والشارة على الأيقونة', 'Alerts & App Icon Badge')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next: ChatNotificationPrefs = {
                          ...notifPrefs,
                          enabled: !notifPrefs.enabled,
                        };
                        setNotifPrefs(next);
                        saveChatNotificationPrefs(next, liveMyProfile.id);
                        if (next.enabled && getNotificationPermissionState() === 'default') {
                          void requestChatNotificationPermission().then((perm) => {
                            setNotifPermission(perm);
                            window.dispatchEvent(new CustomEvent('chat-notif-prefs-changed'));
                            if (perm === 'granted') {
                              void syncWebPushSubscription(liveMyProfile.id);
                            }
                          });
                        } else {
                          window.dispatchEvent(new CustomEvent('chat-notif-prefs-changed'));
                          void syncWebPushSubscription(liveMyProfile.id);
                        }
                      }}
                      aria-label={tr('تغییر وضعیت اعلان‌ها', 'تبديل الإشعارات', 'Toggle notifications')}
                      className="shrink-0 cursor-pointer"
                    >
                      <span
                        dir="ltr"
                        className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                          notifPrefs.enabled ? 'bg-[#1B4332] justify-end' : 'bg-stone-300 dark:bg-slate-600 justify-start'
                        }`}
                      >
                        <span className="h-4 w-4 rounded-full bg-white shadow-xs transition-all" />
                      </span>
                    </button>
                  </div>

                  {notifPrefs.enabled && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const next: ChatNotificationPrefs = {
                            ...notifPrefs,
                            showPreview: !notifPrefs.showPreview,
                          };
                          setNotifPrefs(next);
                          saveChatNotificationPrefs(next, liveMyProfile.id);
                          void syncWebPushSubscription(liveMyProfile.id);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-stone-100/90 dark:hover:bg-slate-800 transition-colors text-start cursor-pointer"
                      >
                        <span className="text-xs font-bold text-stone-800 dark:text-slate-200 truncate">
                          {tr('نمایش متن پیام در اعلان', 'إظهار نص الرسالة في الإشعار', 'Show message text preview')}
                        </span>
                        <span
                          dir="ltr"
                          className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                            notifPrefs.showPreview ? 'bg-[#1B4332] justify-end' : 'bg-stone-300 dark:bg-slate-600 justify-start'
                          }`}
                        >
                          <span className="h-4 w-4 rounded-full bg-white shadow-xs transition-all" />
                        </span>
                      </button>

                      {notifPermission === 'default' && (
                        <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-stone-600 dark:text-slate-300">
                            {tr('برای نمایش اعلان و شمارنده روی آیکون، مجوز دهید.', 'اسمح بالإشعارات لإظهار الشارة والتنبيهات.', 'Allow notifications for banners and icon badge.')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              void requestChatNotificationPermission().then((perm) => {
                                setNotifPermission(perm);
                                window.dispatchEvent(new CustomEvent('chat-notif-prefs-changed'));
                                if (perm === 'granted') {
                                  void syncWebPushSubscription(liveMyProfile.id).then((res) => {
                                    if (res.subscribed) {
                                      setNotifTestStatus({
                                        ok: true,
                                        text: tr(
                                          'اعلان واقعی (پوش) برای دریافت پیام حتی هنگام بسته بودن برنامه فعال شد.',
                                          'تم تفعيل الإشعارات الفورية حتى عند إغلاق التطبيق.',
                                          'Push notifications enabled for closed-app delivery.'
                                        ),
                                      });
                                    }
                                  });
                                }
                              });
                            }}
                            className="shrink-0 px-3 py-1.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-[11px] font-black cursor-pointer transition-colors"
                          >
                            {tr('فعال‌سازی اعلان', 'تفعيل الإشعار', 'Enable')}
                          </button>
                        </div>
                      )}

                      {notifPermission === 'denied' && (
                        <div className="px-3.5 py-2.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                          {tr(
                            'دسترسی اعلان در مرورگر مسدود است؛ از تنظیمات مرورگر یا گوشی آن را مجاز کنید.',
                            'تم حظر الإشعارات في المتصفح؛ فعّلها من إعدادات المتصفح أو الهاتف.',
                            'Notifications are blocked in your browser settings.'
                          )}
                        </div>
                      )}

                      {(() => {
                        const diag = getChatNotificationDiagnostics();
                        if (diag.isIOS && !diag.isStandalone) {
                          return (
                            <div className="px-3.5 py-2.5 text-[11px] font-medium text-amber-800 dark:text-amber-200 bg-amber-50/70 dark:bg-amber-950/30">
                              {tr(
                                'در آیفون (iOS 16.4+) ابتدا سایت را با Share ← Add to Home Screen به صفحه اصلی اضافه کنید و برنامه را فقط از آیکون روی صفحه اصلی باز کنید.',
                                'في آيفون (iOS 16.4+) ثبّت الموقع عبر Share ← Add to Home Screen وافتحه من الأيقونة.',
                                'On iPhone (iOS 16.4+), add to Home Screen via Share → Add to Home Screen and open from the icon.'
                              )}
                            </div>
                          );
                        }
                        if (!diag.isSecureContext) {
                          return (
                            <div className="px-3.5 py-2.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                              {tr(
                                'اعلان و نشان آیکون فقط روی آدرس امن HTTPS فعال می‌شود.',
                                'الإشعارات والشارة تتطلب HTTPS.',
                                'Notifications require HTTPS.'
                              )}
                            </div>
                          );
                        }
                        return null;
                      })()}

                      <div className="px-3.5 py-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-stone-600 dark:text-slate-300">
                            {tr(
                              'تست ارسال اعلان واقعی (پوش) از سرور به این دستگاه',
                              'اختبار إرسال إشعار فوري من السيرفر لهذا الجهاز',
                              'Test real server push to this device'
                            )}
                          </span>
                          <button
                            type="button"
                            disabled={notifTestBusy}
                            onClick={() => {
                              setNotifTestBusy(true);
                              setNotifTestStatus(null);
                              const runTest = async () => {
                                const diag = getChatNotificationDiagnostics();
                                if (diag.isIOS && !diag.isStandalone) {
                                  return sendTestChatNotification(liveMyProfile.id);
                                }
                                if (diag.permission === 'default') {
                                  const perm = await requestChatNotificationPermission();
                                  setNotifPermission(perm);
                                  if (perm !== 'granted') {
                                    return sendTestChatNotification(liveMyProfile.id);
                                  }
                                }
                                if (isWebPushSupported()) {
                                  const pushRes = await sendServerTestPush(liveMyProfile.id);
                                  if (pushRes.ok && pushRes.sent > 0) {
                                    return {
                                      ok: true,
                                      badgeSet: true,
                                      messageFa: 'اعلان واقعی (پوش) از سرور ارسال شد! حتی اگر برنامه کاملاً بسته باشد روی اندروید و آیفون می‌رسد.',
                                      messageAr: 'تم إرسال إشعار فوري حقيقي من السيرفر بنجاح.',
                                      messageEn: 'Real server push notification sent successfully.',
                                    };
                                  }
                                  const localRes = await sendTestChatNotification(liveMyProfile.id);
                                  return {
                                    ok: localRes.ok,
                                    badgeSet: localRes.badgeSet,
                                    messageFa: pushRes.error
                                      ? `پوش سرور: ${pushRes.error}`
                                      : localRes.messageFa,
                                    messageAr: pushRes.error || localRes.messageAr,
                                    messageEn: pushRes.error || localRes.messageEn,
                                  };
                                }
                                return sendTestChatNotification(liveMyProfile.id);
                              };
                              void runTest()
                                .then((res) => {
                                  setNotifPermission(getNotificationPermissionState());
                                  setNotifTestStatus({
                                    ok: res.ok,
                                    text: tr(res.messageFa, res.messageAr, res.messageEn),
                                  });
                                })
                                .finally(() => setNotifTestBusy(false));
                            }}
                            className="shrink-0 px-3 py-1.5 rounded-xl border border-[#1B4332]/30 dark:border-emerald-500/40 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 text-[#1B4332] dark:text-emerald-300 text-[11px] font-black cursor-pointer transition-colors disabled:opacity-50"
                          >
                            {notifTestBusy
                              ? tr('در حال ارسال...', 'جارٍ الإرسال...', 'Sending...')
                              : tr('تست اعلان', 'اختبار الإشعار', 'Test Alert')}
                          </button>
                        </div>
                        {notifTestStatus && (
                          <div
                            className={`text-[11px] font-bold rounded-xl px-2.5 py-1.5 ${
                              notifTestStatus.ok
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200'
                            }`}
                          >
                            {notifTestStatus.text}
                          </div>
                        )}
                      </div>
                      {isNativeCallBridgeAvailable() && (
                        <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2">
                          <div className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                            {tr(
                              'تماس تمام‌صفحه هنگام قفل گوشی (اندروید)',
                              'شاشة الاتصال الكاملة أثناء قفل الهاتف (أندرويد)',
                              'Full-Screen Incoming Calls on Lock Screen (Android)'
                            )}
                          </div>
                          <p className="text-[11px] text-emerald-900/80 dark:text-emerald-200/80 leading-relaxed">
                            {tr(
                              'برای اینکه تماس صوتی و تصویری حتی وقتی برنامه بسته یا صفحه قفل است دقیقاً مثل واتساپ تمام‌صفحه زنگ بخورد، مجوز اعلان، میکروفون، دوربین و نمایش تمام‌صفحه را فعال کنید.',
                              'فعّل صلاحية الإشعارات والملء التلقائي للشاشة لاستقبال المكالمات بملء الشاشة حتى عند قفل الهاتف.',
                              'Enable notification, microphone, camera, and full-screen intent permissions so calls wake the lock screen like WhatsApp.'
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              void requestNativeCallPermissions().then((res) => {
                                showToast(
                                  res.ok ? 'ok' : 'err',
                                  res.openedFullScreenSettings
                                    ? tr(
                                        'در صفحه تنظیمات بازشده، گزینه نمایش تمام‌صفحه را روشن کنید.',
                                        'فعّل خيار ملء الشاشة من الإعدادات.',
                                        'Enable Full-Screen Intent in the opened settings page.'
                                      )
                                    : tr(
                                        'مجوزهای تماس تمام‌صفحه بررسی و فعال شدند.',
                                        'تم فحص صلاحيات الاتصال بملء الشاشة.',
                                        'Full-screen call permissions checked.'
                                      )
                                );
                              });
                            }}
                            className="w-full min-h-[38px] rounded-xl bg-[#1B4332] hover:bg-[#143527] text-white text-[11px] font-black cursor-pointer"
                          >
                            {tr('فعال‌سازی تماس تمام‌صفحه اندروید', 'تفعيل الاتصال بملء الشاشة', 'Enable Android Full-Screen Calls')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void openNativeBackgroundPermissions();
                            }}
                            className="w-full min-h-[36px] rounded-xl border border-emerald-700/30 dark:border-emerald-500/40 bg-white dark:bg-slate-900 text-emerald-900 dark:text-emerald-200 text-[11px] font-bold cursor-pointer"
                          >
                            {tr('تنظیمات شیائومی / نمایش روی صفحه قفل', 'إعدادات شاومي / شاشة القفل', 'Xiaomi / Lock-Screen Pop-up Settings')}
                          </button>
                        </div>
                      )}
                      {!isNativeCallBridgeAvailable() && (
                        <div className="p-3.5 bg-amber-50/75 dark:bg-amber-950/25 space-y-1">
                          <div className="text-[11px] font-black text-amber-900 dark:text-amber-200">
                            {tr(
                              'نسخه فعلی: وب / مرورگر (یا APK نسخه TWA)',
                              'الإصدار الحالي: ويب / متصفح (أو TWA)',
                              'Current Mode: Web / Browser (or TWA)'
                            )}
                          </div>
                          <p className="text-[10.5px] text-amber-900/85 dark:text-amber-200/85 leading-relaxed">
                            {tr(
                              `در مرورگر و فایل آماده TWA، تماس هنگام بسته بودن برنامه فقط به‌صورت نوتیفیکیشن می‌آید. برای تماس تمام‌صفحه واقعی روی صفحه قفل، نسخه کامل Capacitor (فایل shajareh-sediqi-offline-${APP_VERSION}.apk از GitHub Actions یا Android Studio) را نصب کنید.`,
                              `في المتصفح أو ملف TWA تظهر المكالمة كإشعار عند إغلاق التطبيق. للحصول على شاشة الاتصال الكاملة أثناء القفل، ثبّت نسخة Capacitor (shajareh-sediqi-offline-${APP_VERSION}.apk).`,
                              `In browsers or TWA, closed-app calls show as a notification. For real lock-screen full-screen calls, install the Capacitor APK (shajareh-sediqi-offline-${APP_VERSION}.apk).`
                            )}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
                </div>
              ) : profileTab === 'profile' ? (
                <form onSubmit={handleSaveProfile} className="space-y-3">
                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-stone-50 dark:bg-slate-800/70">
                    <div className={`w-12 h-12 rounded-2xl font-black text-lg flex items-center justify-center shrink-0 ${getAvatarColorClass(profAvatarColor)}`}>
                      {(profDisplayName || liveMyProfile.displayName).slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-stone-900 dark:text-slate-100 truncate">
                        {profDisplayName || liveMyProfile.displayName}
                      </div>
                      <div className="text-[11px] text-stone-400 truncate" dir="ltr">
                        @{liveMyProfile.username}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                      {tr('رنگ آواتار', 'لون الصورة الرمزية', 'Avatar Color')}
                    </label>
                    <div className="flex items-center gap-2">
                      {CHAT_AVATAR_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setProfAvatarColor(c.id)}
                          title={language === 'ar' ? c.labelAr : language === 'en' ? c.labelEn : c.labelFa}
                          className={`w-8 h-8 rounded-full ${c.swatch} flex items-center justify-center transition-transform cursor-pointer ${
                            profAvatarColor === c.id ? 'ring-2 ring-offset-2 ring-amber-500 scale-110' : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          {profAvatarColor === c.id && <Check className="w-4 h-4 text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                      {tr('نام نمایشی', 'الاسم المعروض', 'Display Name')}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={profDisplayName}
                      onChange={(e) => setProfDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                      {tr('وضعیت کوتاه (زیر نام نمایش داده می‌شود)', 'الحالة القصيرة', 'Short Status Note')}
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={profStatusNote}
                      onChange={(e) => setProfStatusNote(e.target.value)}
                      placeholder={tr('مثلاً: در حال سفر / در دسترس', 'مثال: متاح للحديث', 'e.g. Available')}
                      className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                      {tr('معرفی کوتاه (بیو)', 'نبذة قصيرة', 'Bio')}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={220}
                      value={profBio}
                      onChange={(e) => setProfBio(e.target.value)}
                      placeholder={tr('چند کلمه درباره خودتان...', 'كلمات قليلة عنك...', 'A few words about you...')}
                      className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100 resize-none"
                    />
                  </div>

                  {profError && (
                    <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
                      {profError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={profSaving}
                    className="w-full min-h-[42px] rounded-2xl bg-[#1B4332] hover:bg-[#143527] text-white text-xs font-black flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {profSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{tr('ذخیره تغییرات پروفایل', 'حفظ التغييرات', 'Save Profile')}</span>
                  </button>
                </form>
              ) : profileTab === 'security' ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-black text-emerald-800 dark:text-emerald-300">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>{tr('رمزگذاری سرتاسری (AES-256-GCM)', 'تشفير تام بين الطرفين', 'End-to-End Encryption (AES-256-GCM)')}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-emerald-900/80 dark:text-emerald-200/80">
                      {tr(
                        'کلید خصوصی فقط روی دستگاه شما نگهداری می‌شود. سرور و دیتابیس فقط متن و فایل رمزگذاری‌شده را می‌بینند.',
                        'يُحفظ المفتاح الخاص على جهازك فقط. لا يمكن للخادم قراءة رسائلك أو ملفاتك.',
                        'Your private key stays only on your device. The server only stores opaque ciphertext.'
                      )}
                    </p>
                    {myE2eeIdentity?.fingerprint && (
                      <div className="pt-1">
                        <div className="text-[10px] font-bold text-emerald-800/70 dark:text-emerald-300/70">
                          {tr('اثر انگشت کلید این دستگاه:', 'بصمة مفتاح هذا الجهاز:', 'Device key fingerprint:')}
                        </div>
                        <div className="mt-0.5 font-mono text-xs font-black tracking-wider text-emerald-900 dark:text-emerald-200" dir="ltr">
                          {myE2eeIdentity.fingerprint}
                        </div>
                      </div>
                    )}
                  </div>

                  <form onSubmit={handleSaveKeyBackup} className="p-3 rounded-2xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/50 space-y-2">
                    <div className="text-xs font-black text-stone-900 dark:text-slate-100">
                      {tr('پشتیبان‌گیری رمزگذاری‌شده از کلید', 'نسخ احتياطي مشفّر للمفتاح', 'Encrypted Key Backup')}
                    </div>
                    <p className="text-[10px] text-stone-500 dark:text-slate-400">
                      {tr(
                        'اگر گوشی خود را عوض کردید، فقط با این رمز می‌توانید پیام‌های قبلی را بازگشایی کنید.',
                        'يتيح لك استعادة رسائلك السابقة على جهاز جديد باستخدام كلمة مرور تختارها.',
                        'Protect your key with a passphrase to read past messages on a new device.'
                      )}
                    </p>
                    <input
                      type="password"
                      minLength={6}
                      maxLength={64}
                      dir="ltr"
                      value={backupPass}
                      onChange={(e) => setBackupPass(e.target.value)}
                      placeholder={tr('رمز دلخواه پشتیبان (حداقل ۶ کاراکتر)', 'كلمة مرور النسخة', 'Backup passphrase (min 6 chars)')}
                      className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={backupBusy || !myE2eeIdentity}
                      className="w-full min-h-[38px] rounded-xl bg-[#1B4332] hover:bg-[#143527] text-white text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                    >
                      {backupBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{tr('ذخیره پشتیبان رمزگذاری‌شده', 'حفظ النسخة المشفرة', 'Save Encrypted Backup')}</span>
                    </button>
                  </form>

                  <form onSubmit={handleRestoreKeyBackup} className="p-3 rounded-2xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/50 space-y-2">
                    <div className="text-xs font-black text-stone-900 dark:text-slate-100">
                      {tr('بازیابی کلید روی دستگاه جدید', 'استعادة المفتاح على جهاز جديد', 'Restore Key on New Device')}
                    </div>
                    <input
                      type="password"
                      dir="ltr"
                      value={restorePass}
                      onChange={(e) => setRestorePass(e.target.value)}
                      placeholder={tr('رمز پشتیبان قبلی', 'كلمة مرور النسخة السابقة', 'Previous backup passphrase')}
                      className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={backupBusy}
                      className="w-full min-h-[38px] rounded-xl bg-stone-800 dark:bg-slate-700 hover:bg-stone-900 text-white text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                    >
                      {backupBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{tr('بازیابی کلید', 'استعادة المفتاح', 'Restore Key')}</span>
                    </button>
                  </form>

                  {backupStatus && (
                    <div
                      className={`p-2.5 rounded-xl text-[11px] font-bold border ${
                        backupStatus.ok
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {backupStatus.text}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleChangePassword} className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                      {tr('رمز عبور فعلی', 'كلمة المرور الحالية', 'Current Password')}
                    </label>
                    <input
                      type="password"
                      required
                      dir="ltr"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                      {tr('رمز عبور جدید (حداقل ۶ کاراکتر)', 'كلمة المرور الجديدة', 'New Password (min 6 chars)')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      maxLength={64}
                      dir="ltr"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                      {tr('تکرار رمز عبور جدید', 'تأكيد كلمة المرور', 'Confirm New Password')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      maxLength={64}
                      dir="ltr"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-slate-100"
                    />
                  </div>

                  {pwError && (
                    <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
                      {pwError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={pwSaving}
                    className="w-full min-h-[42px] rounded-2xl bg-[#1B4332] hover:bg-[#143527] text-white text-xs font-black flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {pwSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{tr('تغییر رمز عبور', 'تحديث كلمة المرور', 'Update Password')}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
        {isSecurityModalOpen && activeRoom && (
          <div
            className="fixed inset-0 z-[1085] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsSecurityModalOpen(false);
            }}
          >
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-black text-stone-900 dark:text-slate-100">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${activeRoomE2eeKey ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300' : 'bg-stone-100 dark:bg-slate-800 text-stone-500'}`}>
                    <ShieldCheck className="w-4.5 h-4.5" />
                  </div>
                  <span>{tr('تأیید رمزگذاری سرتاسری', 'التحقق من التشفير التام', 'Verify Encryption')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSecurityModalOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4 text-stone-500" />
                </button>
              </div>

              {activeRoomE2eeKey ? (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-stone-600 dark:text-slate-300">
                    {tr(
                      'پیام‌ها، پاسخ‌ها، عکس‌ها، ویس‌ها و فایل‌های این گفتگو با کلید اختصاصی AES-256-GCM رمزگذاری می‌شوند. حتی سرور هم نمی‌تواند آن‌ها را بخواند.',
                      'يتم تشفير الرسائل والردود والوسائط في هذه المحادثة بتقنية AES-256-GCM.',
                      'Messages, replies, voice notes, images, and files in this chat are end-to-end encrypted with AES-256-GCM.'
                    )}
                  </p>
                  {activeRoom.type === 'direct' && safetyNumber ? (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 space-y-2 text-center">
                      <div className="text-[11px] font-black text-emerald-800 dark:text-emerald-300">
                        {tr('کد امنیتی ۶۰ رقمی (Safety Number)', 'رقم الأمان (60 رقماً)', '60-Digit Safety Number')}
                      </div>
                      <div
                        className="font-mono text-xs sm:text-[13px] font-bold tracking-widest leading-7 text-emerald-950 dark:text-emerald-100 grid grid-cols-3 gap-x-2 gap-y-1"
                        dir="ltr"
                      >
                        {safetyNumber.split(' ').map((grp, i) => (
                          <span key={i}>{grp}</span>
                        ))}
                      </div>
                      <p className="text-[10px] text-emerald-900/75 dark:text-emerald-200/75">
                        {tr(
                          'اگر این اعداد با گوشی طرف مقابل یکی باشد، اتصال شما کاملاً امن و بدون واسطه است.',
                          'إذا تطابقت هذه الأرقام مع جهاز الطرف الآخر فالمحادثة آمنة تماماً.',
                          'If these digits match your contact’s device, the chat is fully verified.'
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      {tr(
                        'کلید مشترک گروه به‌صورت جداگانه با کلید عمومی هر عضو بسته‌بندی و محافظت شده است.',
                        'تم حماية مفتاح المجموعة بشكل منفصل لكل عضو.',
                        'The group key is securely wrapped individually for each member.'
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                  {tr(
                    'طرف مقابل هنوز با نسخه جدید وارد چت نشده است. به‌محض باز کردن چت توسط او، کلید امنیتی به‌صورت خودکار ساخته و رمزگذاری سرتاسری فعال می‌شود.',
                    'لم يقم الطرف الآخر بفتح النسخة الجديدة بعد. سيتم تفعيل التشفير تلقائياً فور دخوله.',
                    'Your contact has not opened the updated app yet. Encryption activates automatically once they do.'
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsSecurityModalOpen(false);
                  setProfileTab('security');
                  setIsProfileModalOpen(true);
                }}
                className="w-full min-h-[40px] rounded-2xl bg-[#1B4332] hover:bg-[#143527] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{tr('مدیریت کلید و پشتیبان‌گیری', 'إدارة المفتاح والنسخ الاحتياطي', 'Manage Key & Backup')}</span>
              </button>
            </div>
          </div>
        )}
        {lightboxMedia && (
          <ChatMediaLightbox
            url={lightboxMedia.url}
            fileName={lightboxMedia.fileName}
            onClose={() => setLightboxMedia(null)}
          />
        )}
      </div>
    </div>
  );
}
