/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { FamilyMember, COLOR_THEMES, IdentityDocument, VideoMemory, TreeCardDisplayConfig, DEFAULT_TREE_CARD_DISPLAY_CONFIG, MemberDetailDisplayConfig, DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG, FeaturesVisibilityConfig, DEFAULT_FEATURES_VISIBILITY, QuranGatheringSession, QuranSessionReportRecord, DEFAULT_QURAN_SESSION, HighlightedKinshipPath, AppLanguage } from './types';
import { reconcileQuranSessionWithArchive } from './utils/quranHelper';
import { useLanguage } from './utils/i18n';
import { getLocalizedMemberFullName, formatLocalizedDigits, getLocalizedText } from './utils/nameTransliteration';
import {
  getDisplayMemberName,
  isGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  setGenderPrivacyUnlocked,
  verifyGenderPasscodeAsync,
} from './utils/genderPrivacy';
import { isSectionPasscodeRequired } from './utils/sectionSecurity';
import { warmupAvatarCache } from './utils/imageOptimizer';
import { isCapacitorNativeApp, isTabletOrMobileDevice, REMOTE_BACKEND_ORIGIN, resolveBackendApiUrl, resolvePhpRelayPath } from './utils/platformApi';
import {
  AdminSubTab,
  AppMainTab,
  buildAppRouteUrl,
  buildMemberSlug,
  CharityTab,
  FeatureModalRoute,
  parseAppRouteFromLocation,
  QuranTab,
  ReportsSubTab,
  resolveMemberIdFromParam,
  ReunionTab,
} from './utils/urlRouting';
import {
  subscribeToMembers,
  saveMemberToFirestore,
  deleteMemberFromFirestore,
  saveAllMembersToFirestore,
  forceSyncToCloud,
  subscribeToProposals,
  submitProposal,
  isProposalQueuedOffline,
  refreshProposalsNow,
  approveProposal,
  approveAllProposals,
  oneClickPublishAll,
  rejectProposal,
  recordAuditLog,
  subscribeToSettings,
  saveSettingsToFirestore,
  getQueuedOperations,
  forceProcessSyncQueue,
  processSyncQueue,
  retryFailedSyncOps,
  fetchMembersOnce,
  saveMemberToFirestoreDirect,
  deleteMemberFromFirestoreDirect,
  deleteMembersBatchDirect,
  clearAllMembersDirectly,
  saveDeletedMemberIdsToFirestore,
  getDeletedMemberIdsFromFirestore,
  subscribeToDeletedMemberIds,
  GlobalSettings,
  ChangeProposal,
  subscribeToFeaturesVisibility,
  saveFeaturesVisibilityToFirestore,
  subscribeToQuranSession,
  subscribeToQuranSessionReports,
  subscribeToQuotaStatus,
  isQuotaLimitExceeded,
  isFirestoreQuotaError,
  clearSyncQueue,
  fetchCloudSnapshotViaRelay,
  pruneObsoleteQueueOps,
  saveMembersBatchDirect,
  removeDeletedMemberIdsFromFirestore,
  clearDeletedMemberIdsInFirestore,
  getSyncedDataRevision,
  markLocallySyncedDataRevision,
  subscribeLocalDataRevision,
  getSyncedSettingsRevision,
  markLocallySyncedSettingsRevision,
  subscribeToPasscodeLocks,
  isDedicatedHostMysqlActive,
  subscribeDedicatedHostMysqlStatus,
  overlayPendingQueuedOps,
  sanitizeMemberMediaPlaceholders,
} from './firebase';
import { normalizeFamilyMembers, fetchNormalizedInitialData, validateAndRepairFamilyTree } from './utils/memberDataNormalizer';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { OfflineSyncBanner, formatWaitDurationPersian } from './components/OfflineSyncBanner';
import type { PrintSettings } from './components/PrintSetupModal';
import { installGlobalPrintFallback } from './utils/printManager';
import {
  DEFAULT_HORIZONTAL_NODE_SPACING,
  DEFAULT_VERTICAL_NODE_SPACING,
  MIN_HORIZONTAL_NODE_SPACING,
  MAX_HORIZONTAL_NODE_SPACING,
  MIN_VERTICAL_NODE_SPACING,
  MAX_VERTICAL_NODE_SPACING,
} from './utils/layout';
import ErrorBoundary from './components/ErrorBoundary';

// Import FamilyTreeCanvas directly so the primary view renders immediately without a chained dynamic import failure on WebKit/Safari
import FamilyTreeCanvas from './components/FamilyTreeCanvas';

const PrintSetupModal = lazyWithRetry(() => import('./components/PrintSetupModal').then((m) => ({ default: m.PrintSetupModal })));
const ManagementView = lazyWithRetry(() => import('./components/ManagementView'));
const ListView = lazyWithRetry(() => import('./components/ListView'));
const AboutView = lazyWithRetry(() => import('./components/AboutView'));
const ReportsView = lazyWithRetry(() => import('./components/ReportsView'));
const KinshipCalculatorModal = lazyWithRetry(() => import('./components/KinshipCalculatorModal'));
const AddEditMemberModal = lazyWithRetry(() => import('./components/AddEditMemberModal'));
const MemberDetailModal = lazyWithRetry(() => import('./components/MemberDetailModal'));
const AdminAuthModal = lazyWithRetry(() => import('./components/AdminAuthModal'));
const TraditionalLeafTreeModal = lazyWithRetry(() => import('./components/TraditionalLeafTreeModal'));
const PWAInstallModal = lazyWithRetry(() => import('./components/PWAInstallModal'));
const OfflineUpdateModal = lazyWithRetry(() => import('./components/OfflineUpdateModal'));
import type { OfflineUpdateResult } from './components/OfflineUpdateModal';
const AccessibilityModal = lazyWithRetry(() => import('./components/AccessibilityModal'));
const ThemeSettingsModal = lazyWithRetry(() => import('./components/ThemeSettingsModal'));
const QuickShortcutsModal = lazyWithRetry(() => import('./components/QuickShortcutsModal'));
const DigitalHeritageCardModal = lazyWithRetry(() => import('./components/DigitalHeritageCardModal'));
const FamilyReunionModal = lazyWithRetry(() => import('./components/FamilyReunionModal'));
const GuestContributionModal = lazyWithRetry(() => import('./components/GuestContributionModal'));
const FacialResemblanceModal = lazyWithRetry(() => import('./components/FacialResemblanceModal'));
const AdvancedSearchModal = lazyWithRetry(() => import('./components/AdvancedSearchModal'));
const PhotoRestorationModal = lazyWithRetry(() => import('./components/PhotoRestorationModal'));
const ShafiiInheritanceModal = lazyWithRetry(() => import('./components/ShafiiInheritanceModal'));
const KarianCemeteryModal = lazyWithRetry(() => import('./components/KarianCemeteryModal'));
const QuranGatheringModal = lazyWithRetry(() => import('./components/QuranGatheringModal'));
const WednesdayGatheringModal = lazyWithRetry(() => import('./components/WednesdayGatheringModal'));
const CharityFundModal = lazyWithRetry(() => import('./components/CharityFundModal'));
const CommunityAdsModal = lazyWithRetry(() => import('./components/CommunityAdsModal'));
const FamilyChatModal = lazyWithRetry(() => import('./components/FamilyChatModal'));
const CommandPaletteModal = lazyWithRetry(() => import('./components/CommandPaletteModal'));
const HeritageOverviewModal = lazyWithRetry(() => import('./components/HeritageOverviewModal'));
const LineageStoryModal = lazyWithRetry(() => import('./components/LineageStoryModal'));
import type { CommandActionId } from './components/CommandPaletteModal';
import MobileBottomNav from './components/MobileBottomNav';
import {
  TreeWorkspaceSkeleton,
  ReportsWorkspaceSkeleton,
  ListWorkspaceSkeleton,
  PanelContentSkeleton,
} from './components/SkeletonLoaders';

let cachedFallbackInitialData: Record<string, FamilyMember> | null = null;
async function loadFallbackInitialData(): Promise<Record<string, FamilyMember>> {
  if (cachedFallbackInitialData) return cachedFallbackInitialData;
  try {
    const mod = await import('../public/initial_data.json');
    cachedFallbackInitialData = normalizeFamilyMembers(mod.default ?? mod);
  } catch {
    cachedFallbackInitialData = {};
  }
  return cachedFallbackInitialData;
}

import { BranchColorConfig, DEFAULT_BRANCH_CONFIG } from './utils/branchHelper';
import {
  getStoredChatSession,
  getLocalReadMap,
  getMutedRoomIds,
  subscribeToChatProfiles,
  subscribeToUserChatRooms,
} from './utils/chatService';
import {
  parseChatTimestampMs,
  syncAppBadge,
  getChatNotificationPrefs,
  triggerNewChatMessageNotification,
} from './utils/chatNotifications';
import {
  syncWebPushSubscription,
  unsubscribeWebPush,
} from './utils/webPushClient';
import {
  clearNativeCallListener,
  clearNativeChatNotifications,
  consumeNativePendingCallAction,
  consumeNativePendingOpenChat,
  getNativeCallPermissionStatus,
  requestNativeCallPermissions,
  setNativeAppInForeground,
  syncNativeCallListener,
} from './utils/nativeCallBridge';
import ChatCallOverlay, { type OutgoingCallRequest, type PendingCallAction } from './components/ChatCallOverlay';
import GroupCallOverlay, { type GroupCallRequest } from './components/GroupCallOverlay';
import { isE2eeCiphertext } from './utils/chatE2ee';
import type { ChatGroupCallSession, ChatProfile, ChatSession } from './types';
import { useAutoTheme } from './utils/themeEngine';
import VoiceSearchButton from './components/VoiceSearchButton';
import SeoManager from './components/SeoManager';
import { 
  usePWAUpdateState,
  checkForServiceWorkerUpdate,
  applyPendingAppUpdate,
} from './sw-register';
import {
  saveOfflineMembersSnapshot,
  loadOfflineMembersSnapshot,
  precacheMemberAvatars,
  getStoredOfflineMeta,
  OfflineVaultMeta,
} from './utils/offlineSnapshotStore';
import { parseGEDCOM } from './utils/gedcomHelper';
import { parseCSV } from './utils/csvHelper';
import { findRashidSeddiqiFocalMember, resolveDefaultFocalMemberId } from './utils/layout';
import { 
  saveCompressedToLocalStorage, 
  loadCompressedFromLocalStorage, 
  decompressData 
} from './utils/compression';
import { 
  Trees,
  Network, 
  List, 
  BarChart2, 
  Calendar, 
  Download, 
  Upload, 
  RotateCcw, 
  Plus, 
  UserPlus, 
  Users,
  Menu,
  X,
  Search,
  Sliders,
  HelpCircle,
  Sparkles,
  Smartphone,
  Eye,
  Check,
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  Info,
  Sun,
  Moon,
  Clock,
  Laptop,
  Palette,
  MessageCircle,
  Keyboard,
  ShieldCheck,
  QrCode,
  Scroll,
  BookOpen,
  ChevronDown,
  FileText,
  Send,
  Camera,
  GitBranch,
  Scale,
  MapPin,
  Wand2,
  Trash2,
  Globe,
  Lock,
  RefreshCw,
  HeartHandshake,
  Megaphone,
  LayoutGrid,
} from 'lucide-react';
import { APP_VERSION, BUILD_TIMESTAMP } from './version';
import { trackPageVisit } from './utils/visitTracker';

const GUEST_EDITS_KEY = 'shajareh_guest_local_edits_v1';

const DEFAULT_ADMIN_WHATSAPP = '989177144910';

export const formatWhatsAppNumber = (rawNumber?: string): string => {
  if (!rawNumber || !rawNumber.trim()) return DEFAULT_ADMIN_WHATSAPP;
  let digits = rawNumber.replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) {
    digits = digits.substring(2);
  } else if (digits.startsWith('0')) {
    digits = '98' + digits.substring(1);
  }
  if (!digits || digits.length < 8) return DEFAULT_ADMIN_WHATSAPP;
  return digits;
};

export const openDirectWhatsApp = (message: string, customPhone?: string) => {
  const phone = formatWhatsAppNumber(customPhone || DEFAULT_ADMIN_WHATSAPP);
  const encodedText = encodeURIComponent(message);
  const url = `https://api.whatsapp.com/send?phone=${phone}&text=${encodedText}`;
  if (typeof document !== 'undefined') {
    try {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (e) {
      console.debug('Direct WhatsApp open notice:', e);
    }
  }
};

/**
 * Hook to periodically monitor IndexedDB queue status.
 * If transactions are stuck or delayed, alerts the admin and suggests manual sync retry.
 * Exclusively active for admin users.
 */
export function useIndexedDBQueueMonitor(isAdmin: boolean) {
  const [stuckQueueAlert, setStuckQueueAlert] = useState<{
    pendingCount: number;
    stuckDurationSec: number;
    hasFailed: boolean;
  } | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    if (!isAdmin) {
      setStuckQueueAlert(null);
      return;
    }

    const checkQueueStatus = async () => {
      try {
        await pruneObsoleteQueueOps().catch(() => {});
        const ops = await getQueuedOperations();
        const pendingOrProcessing = ops.filter(
          (o) =>
            o.type !== 'record_audit_log' &&
            (o.status === 'pending' || o.status === 'processing')
        );
        const hasFailed = ops.some(
          (o) => o.type !== 'record_audit_log' && o.status === 'failed'
        );

        if (pendingOrProcessing.length === 0 && !hasFailed) {
          setStuckQueueAlert(null);
          return;
        }

        const now = Date.now();
        let maxWaitMs = 0;
        for (const op of pendingOrProcessing) {
          const waitTime = now - (op.createdAt || now);
          if (waitTime > maxWaitMs) {
            maxWaitMs = waitTime;
          }
        }

        const waitSec = Math.floor(maxWaitMs / 1000);
        // Alert if critical operations have been waiting for > 75 seconds or if operations have failed
        if (waitSec >= 75 || hasFailed) {
          setStuckQueueAlert({
            pendingCount: pendingOrProcessing.length,
            stuckDurationSec: waitSec,
            hasFailed,
          });
        } else {
          setStuckQueueAlert(null);
        }
      } catch (err) {
        console.warn('Error checking IndexedDB queue:', err);
      }
    };

    checkQueueStatus();
    const interval = setInterval(checkQueueStatus, 8000);
    return () => clearInterval(interval);
  }, [isAdmin]);

  const triggerManualSync = async () => {
    setIsRetrying(true);
    try {
      await forceProcessSyncQueue();
      const ops = await getQueuedOperations();
      const pending = ops.filter((o) => o.status === 'pending' || o.status === 'processing');
      if (pending.length === 0 && !ops.some((o) => o.status === 'failed')) {
        setStuckQueueAlert(null);
      }
    } finally {
      setIsRetrying(false);
    }
  };

  const purgeQueue = async () => {
    setIsRetrying(true);
    try {
      await clearSyncQueue();
      setStuckQueueAlert(null);
    } finally {
      setIsRetrying(false);
    }
  };

  const dismissAlert = () => setStuckQueueAlert(null);

  return {
    stuckQueueAlert,
    isRetrying,
    triggerManualSync,
    purgeQueue,
    dismissAlert,
  };
}

async function fetchSameOriginVersionManifest(): Promise<{ version?: string; buildTimestamp?: string; dataRevision?: string; settingsRevision?: string } | null> {
  const hostFirst = !isCapacitorNativeApp() && isDedicatedHostMysqlActive();
  const candidates = isCapacitorNativeApp()
    ? [
        resolvePhpRelayPath(`/api/cloud-relay.php?action=version&t=${Date.now()}`),
        `${REMOTE_BACKEND_ORIGIN}/api/app-version?t=${Date.now()}`,
        `${REMOTE_BACKEND_ORIGIN}/app-version.json?t=${Date.now()}`,
      ]
    : hostFirst
    ? [
        `/api/cloud-relay.php?action=version&t=${Date.now()}`,
        `/app-version.json?t=${Date.now()}`,
      ]
    : [
        `/api/app-version?t=${Date.now()}`,
        `/api/cloud-relay.php?action=version&t=${Date.now()}`,
        `/app-version.json?t=${Date.now()}`,
      ];
  for (const url of candidates) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate', Pragma: 'no-cache' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const text = await res.text();
      if (!text.trimStart().startsWith('{')) continue;
      const json = JSON.parse(text);
      if (json && json.version && json.buildTimestamp) {
        return json;
      }
    } catch {}
  }
  return null;
}

export default function App() {
  const { language, setLanguage, dir, isRtl, t, tr } = useLanguage();
  // Central Auto Theme Engine Hook (supports 'light' | 'dark' | 'auto-system' | 'auto-time')
  const autoTheme = useAutoTheme(language);
  const fmtDigits = (v: string | number) => formatLocalizedDigits(v, language);
  const [highlightedKinshipPath, setHighlightedKinshipPath] = useState<HighlightedKinshipPath | null>(null);
  const [pendingConfirmDialog, setPendingConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant: 'danger' | 'warning';
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  // Document title, canonical URL, meta tags, and JSON-LD are managed centrally by <SeoManager />

  // Clean up legacy tree cache, auto-prune obsolete dead IndexedDB ops, & auto-check same-origin build version
  useEffect(() => {
    try {
      (window as unknown as { __bootStage?: string }).__bootStage = 'app-mounted';
      localStorage.removeItem('family_tree_organizer_data_v2');
      localStorage.removeItem('family_tree_organizer_data');
      if (typeof window !== 'undefined' && window.location.search.includes('_cb=')) {
        const url = new URL(window.location.href);
        url.searchParams.delete('_cb');
        window.history.replaceState({}, '', url.toString());
      }
    } catch (e) {}

    pruneObsoleteQueueOps().catch(() => {});

    let cancelled = false;
    const checkServerVersion = async () => {
      if (cancelled || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      try {
        // Silently check Workbox Service Worker in background WITHOUT wiping offline caches.
        const swStatus = await checkForServiceWorkerUpdate().catch(() => null);
        if (cancelled) return;
        if (swStatus?.hasWaitingUpdate) {
          setHasServerUpdate(true);
        }

        const data = await fetchSameOriginVersionManifest();
        if (!data || cancelled) return;
        const serverBuild = String(data.buildTimestamp || '');
        const serverVersion = String(data.version || '');
        if (serverBuild && serverVersion && (serverVersion !== APP_VERSION || serverBuild !== BUILD_TIMESTAMP)) {
          setServerBuildTag(`${serverVersion}:${serverBuild}`);
          setHasServerUpdate(true);
        }

        const remoteDataRev = typeof data.dataRevision === 'string' ? data.dataRevision.trim() : '';
        if (remoteDataRev) {
          const currentSynced = getSyncedDataRevision();
          if (!currentSynced) {
            // First-time visit: silently adopt current revision so no false banner appears
            markLocallySyncedDataRevision(remoteDataRev);
            setSyncedDataRevision(remoteDataRev);
          }
          setServerDataRevision(remoteDataRev);
        }

        const remoteSettingsRev = typeof data.settingsRevision === 'string' ? data.settingsRevision.trim() : '';
        if (remoteSettingsRev) {
          const currentSettingsSynced = getSyncedSettingsRevision();
          if (!currentSettingsSynced) {
            markLocallySyncedSettingsRevision(remoteSettingsRev);
          } else if (remoteSettingsRev !== currentSettingsSynced && !currentSettingsSynced.endsWith('_local')) {
            markLocallySyncedSettingsRevision(remoteSettingsRev);
            void fetchCloudSnapshotViaRelay({ force: true });
          }
        }
      } catch {}
    };

    const bootTimer = setTimeout(checkServerVersion, 2200);
    const pollInterval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        checkServerVersion();
      }
    }, 25_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        checkServerVersion();
      }
    };
    const onOnline = () => {
      checkServerVersion();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      clearTimeout(bootTimer);
      clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  // Firebase hooks and data listeners readiness tracking for robust ManagementView navigation
  const [isSettingsListenerReady, setIsSettingsListenerReady] = useState(false);
  const [isMembersListenerReady, setIsMembersListenerReady] = useState(false);
  const [isProposalsListenerReady, setIsProposalsListenerReady] = useState(false);
  const [isInitialGracePeriodElapsed, setIsInitialGracePeriodElapsed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsInitialGracePeriodElapsed(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  // 1. Core Remote Members State with Instant Cache-First Local Storage Hydration & Deletion Persistence
  const MEMBERS_CACHE_KEY = 'shajareh_cached_members_snapshot';
  const DELETED_MEMBERS_KEY = 'shajareh_deleted_members_ids';

  // Persistent tracking of member IDs that were deleted to permanently prevent resurrection
  const [deletedMemberIds, setDeletedMemberIds] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(DELETED_MEMBERS_KEY);
      if (stored) return new Set(JSON.parse(stored));
    } catch {}
    return new Set();
  });
  const deletedMemberIdsRef = useRef<Set<string>>(deletedMemberIds);
  useEffect(() => {
    deletedMemberIdsRef.current = deletedMemberIds;
  }, [deletedMemberIds]);
  const hasLiveServerMembersRef = useRef<boolean>(false);
  const isAdminAuthenticatedRef = useRef<boolean>(false);

  const healDeletedManifestIds = useCallback((idsToRestore: string[]) => {
    if (!idsToRestore || idsToRestore.length === 0) return;
    const restoreSet = new Set(idsToRestore.filter(Boolean).map(String));
    if (restoreSet.size === 0) return;

    setDeletedMemberIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      restoreSet.forEach((id) => {
        if (next.delete(id)) changed = true;
      });
      if (changed) {
        try {
          localStorage.setItem(DELETED_MEMBERS_KEY, JSON.stringify(Array.from(next)));
        } catch {}
      }
      return changed ? next : prev;
    });

    if (isAdminAuthenticatedRef.current) {
      removeDeletedMemberIdsFromFirestore(Array.from(restoreSet)).catch(() => {});
    }
  }, []);

  // Real-time synchronization of deleted member IDs across ALL connected devices and IPs
  useEffect(() => {
    const unsubscribe = subscribeToDeletedMemberIds((cloudIds) => {
      if (cloudIds && cloudIds.length > 0) {
        setDeletedMemberIds((prev) => {
          const next = new Set(prev);
          let changed = false;
          cloudIds.forEach((id) => {
            if (!next.has(id)) {
              next.add(id);
              changed = true;
            }
          });
          if (changed) {
            try {
              localStorage.setItem(DELETED_MEMBERS_KEY, JSON.stringify(Array.from(next)));
            } catch {}
          }
          return changed ? next : prev;
        });

        // Only prune from cache during initial bootstrap before authoritative server members snapshot arrives
        if (!hasLiveServerMembersRef.current) {
          setRemoteMembers((prev) => {
            let hasDeleted = false;
            const clean: Record<string, FamilyMember> = {};
            Object.entries(prev).forEach(([id, m]) => {
              if (cloudIds.includes(id)) {
                hasDeleted = true;
              } else {
                clean[id] = m;
              }
            });
            if (hasDeleted) {
              try {
                localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(clean));
              } catch {}
              return clean;
            }
            return prev;
          });
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const [remoteMembers, setRemoteMembers] = useState<Record<string, FamilyMember>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const storedVersion = localStorage.getItem('shajareh_app_version');
        if (storedVersion !== APP_VERSION) {
          // Preserve offline cached snapshot across updates; clean only truly legacy keys
          localStorage.removeItem('family_members_v2');
          localStorage.removeItem('family_tree_organizer_data_v2');
          localStorage.removeItem('family_tree_organizer_data');
          localStorage.setItem('shajareh_app_version', APP_VERSION);
        }
      } catch {}
    }

    let isCleared = false;
    try {
      isCleared = typeof window !== 'undefined' && localStorage.getItem('shajareh_tree_cleared') === 'true';
    } catch {}
    if (isCleared) return {};

    let deletedIds = new Set<string>();
    try {
      const stored = localStorage.getItem(DELETED_MEMBERS_KEY);
      if (stored) deletedIds = new Set(JSON.parse(stored));
    } catch {}

    try {
      const cached = localStorage.getItem(MEMBERS_CACHE_KEY);
      if (cached) {
        const normalized = normalizeFamilyMembers(cached, { synthesizeMissingRelatives: false });
        const clean: Record<string, FamilyMember> = {};
        Object.entries(normalized).forEach(([id, m]) => {
          if (!deletedIds.has(id)) clean[id] = m;
        });
        if (Object.keys(clean).length > 0) {
          return clean;
        }
      }
    } catch (e) {}

    return {};
  });
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      if (localStorage.getItem('shajareh_tree_cleared') === 'true') return false;
      const cached = localStorage.getItem(MEMBERS_CACHE_KEY);
      return !cached || cached.length < 10;
    } catch {
      return true;
    }
  });

  // Safe initial hydration: IndexedDB Offline Vault first, then initial_data.json fallback
  useEffect(() => {
    if (Object.keys(remoteMembers).length > 0) {
      setIsInitialLoading(false);
      // Ensure IndexedDB vault is also seeded on first load if not stored yet
      if (!getStoredOfflineMeta()) {
        saveOfflineMembersSnapshot(remoteMembers, 'local')
          .then((meta) => setOfflineVaultMeta(meta))
          .catch(() => {});
      }
      return;
    }
    let isMounted = true;
    (async () => {
      try {
        const isCleared = typeof window !== 'undefined' && localStorage.getItem('shajareh_tree_cleared') === 'true';
        if (isCleared) {
          if (isMounted) setIsInitialLoading(false);
          return;
        }

        // 1. Hydrate from IndexedDB persistent vault first (handles >5MB offline datasets reliably)
        const vaultSnap = await loadOfflineMembersSnapshot().catch(() => null);
        if (!isMounted) return;
        if (vaultSnap && Object.keys(vaultSnap.members).length > 0) {
          let deletedIds = new Set<string>();
          try {
            const stored = localStorage.getItem(DELETED_MEMBERS_KEY);
            if (stored) deletedIds = new Set(JSON.parse(stored));
          } catch {}

          const normalizedVault = normalizeFamilyMembers(vaultSnap.members, { synthesizeMissingRelatives: false });
          const cleanVault: Record<string, FamilyMember> = {};
          Object.entries(normalizedVault).forEach(([id, m]) => {
            if (!deletedIds.has(id)) cleanVault[id] = m;
          });
          if (Object.keys(cleanVault).length > 0) {
            setRemoteMembers((prev) => (Object.keys(prev).length > 0 ? prev : cleanVault));
            if (vaultSnap.meta) setOfflineVaultMeta(vaultSnap.meta);
            try {
              localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(cleanVault));
            } catch {}
            setIsInitialLoading(false);
            return;
          }
        }

        // 2. If host database mode is active on this domain, NEVER seed or overwrite state from bundled initial_data.json;
        // wait strictly for the live snapshot from the Host DB so member counts never fluctuate.
        if (isDedicatedHostMysqlActive()) {
          return;
        }

        // 3. Fallback to bundled / cached initial_data.json (non-host / local preview only)
        const initData = await fetchNormalizedInitialData();
        if (!isMounted) return;

        const baseData = (initData && Object.keys(initData).length > 0)
          ? initData
          : await loadFallbackInitialData();
        if (!isMounted) return;

        let deletedIds = new Set<string>();
        try {
          const stored = localStorage.getItem(DELETED_MEMBERS_KEY);
          if (stored) deletedIds = new Set(JSON.parse(stored));
        } catch {}

        const cleanBase: Record<string, FamilyMember> = {};
        Object.entries(baseData).forEach(([id, m]) => {
          if (!deletedIds.has(id)) {
            cleanBase[id] = m;
          }
        });

        setRemoteMembers((prev) => {
          if (Object.keys(prev).length > 0) {
            return prev;
          }
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(cleanBase));
          } catch (e) {}
          return cleanBase;
        });

        if (Object.keys(cleanBase).length > 0) {
          saveOfflineMembersSnapshot(cleanBase, 'initial')
            .then((meta) => {
              if (isMounted) setOfflineVaultMeta(meta);
            })
            .catch(() => {});
        }
      } catch (err) {
        console.warn('Initial data load notice:', err);
      } finally {
        if (isMounted) {
          setIsInitialLoading(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guest Local Modifications State (edits & deletions pending admin approval, stored locally until approved/cleared)
  const [guestEdits, setGuestEdits] = useState<Record<string, FamilyMember | null>>(() => {
    return loadCompressedFromLocalStorage<Record<string, FamilyMember | null>>(GUEST_EDITS_KEY, {});
  });

  // Persist guest local modifications compressed with debounce to prevent rapid re-renders
  useEffect(() => {
    const timer = setTimeout(() => {
      saveCompressedToLocalStorage(GUEST_EDITS_KEY, guestEdits);
    }, 300);
    return () => clearTimeout(timer);
  }, [guestEdits]);

  // Combined Active Members: Remote dataset overridden by guest local modifications
  const members = useMemo(() => {
    const merged: Record<string, FamilyMember> = {};
    (Object.values(remoteMembers) as FamilyMember[]).forEach((m) => {
      if (m && m.id) {
        merged[m.id] = {
          ...m,
          fatherId: m.fatherId && m.fatherId !== m.id ? m.fatherId : undefined,
          motherId: m.motherId && m.motherId !== m.id ? m.motherId : undefined,
          spouseId: m.spouseId && m.spouseId !== m.id ? m.spouseId : undefined,
        };
      }
    });

    Object.entries(guestEdits).forEach(([id, rawItem]) => {
      const item = rawItem as FamilyMember | null;
      if (item === null) {
        if (Object.keys(merged).length > 2) {
          delete merged[id];
        }
      } else if (item && item.id) {
        // Remove stale key if it was different
        if (id !== item.id) {
          delete merged[id];
        }
        merged[item.id] = {
          ...item,
          fatherId: item.fatherId && item.fatherId !== item.id ? item.fatherId : undefined,
          motherId: item.motherId && item.motherId !== item.id ? item.motherId : undefined,
          spouseId: item.spouseId && item.spouseId !== item.id ? item.spouseId : undefined,
        };
      }
    });

    return merged;
  }, [remoteMembers, guestEdits]);

  // Track site visit for analytics (deferred to idle time so initial tree load gets 100% network & CPU priority)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        (window as any).requestIdleCallback(() => trackPageVisit(), { timeout: 3000 });
      } else {
        trackPageVisit();
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const [isCloudSynced, setIsCloudSynced] = useState(false);
  
  // Centralized Graphical Settings state for persistent, immediate application
  const [bgPattern, setBgPattern] = useState<string>(() => {
    try {
      return localStorage.getItem('family_tree_bg_pattern') || 'parchment';
    } catch (e) {
      return 'parchment';
    }
  });

  const [theme, setTheme] = useState<string>(() => {
    try {
      return localStorage.getItem('family-tree-theme-id') || 'olive';
    } catch (e) {
      return 'olive';
    }
  });

  const [connectorStyle, setConnectorStyle] = useState<'straight' | 'bezier' | 'rounded'>(() => {
    try {
      const saved = localStorage.getItem('shajareh_connector');
      if (saved === 'straight' || saved === 'bezier' || saved === 'rounded') return saved;
      return 'bezier';
    } catch (e) {
      return 'bezier';
    }
  });

  const [showGrid, setShowGrid] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('shajareh_show_grid');
      return saved !== null ? saved === 'true' : true;
    } catch (e) {
      return true;
    }
  });

  const [genderBorders, setGenderBorders] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('shajareh_gender_borders');
      return saved !== null ? saved === 'true' : false;
    } catch (e) {
      return false;
    }
  });

  // Lite / High-Performance Mode (Disables heavy animations, complex gradients, and bulky preloading on mobile)
  const [isLiteMode, setIsLiteMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = localStorage.getItem('family-tree-lite-mode');
      if (saved !== null) return saved === 'true';
    } catch {}
    return window.innerWidth < 768;
  });

  const handleToggleLiteMode = useCallback((forcedValue?: boolean) => {
    setIsLiteMode((prev) => (forcedValue !== undefined ? forcedValue : !prev));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('family-tree-lite-mode', String(isLiteMode));
    } catch {}
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('lite-mode-active', isLiteMode);
    }
  }, [isLiteMode]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'family-tree-lite-mode' && e.newValue !== null) {
        setIsLiteMode(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Prevent iOS Safari / Standalone PWA from leaving root scroll offset non-zero after keyboard dismissal or rotation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let resetTimer: number | null = null;
    const scheduleViewportReset = () => {
      if (resetTimer !== null) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        try {
          if (window.scrollX !== 0 || window.scrollY !== 0) {
            window.scrollTo(0, 0);
          }
          if (document.documentElement.scrollTop !== 0) {
            document.documentElement.scrollTop = 0;
          }
          if (document.body.scrollTop !== 0) {
            document.body.scrollTop = 0;
          }
        } catch {}
      }, 60);
    };
    window.addEventListener('focusout', scheduleViewportReset, true);
    window.addEventListener('orientationchange', scheduleViewportReset);
    return () => {
      if (resetTimer !== null) window.clearTimeout(resetTimer);
      window.removeEventListener('focusout', scheduleViewportReset, true);
      window.removeEventListener('orientationchange', scheduleViewportReset);
    };
  }, []);

  const initialParsedRoute = useMemo(() => parseAppRouteFromLocation(), []);
  const pwaUpdateState = usePWAUpdateState();
  const [hasServerUpdate, setHasServerUpdate] = useState(false);
  const [serverBuildTag, setServerBuildTag] = useState<string>('');
  const [syncedDataRevision, setSyncedDataRevision] = useState<string>(() => getSyncedDataRevision());
  const [serverDataRevision, setServerDataRevision] = useState<string>('');
  const [dismissedUpdateToken, setDismissedUpdateToken] = useState<string>('');
  const [isOfflineUpdateModalOpen, setIsOfflineUpdateModalOpen] = useState(
    initialParsedRoute.openModal === 'offline-update'
  );
  const [offlineVaultMeta, setOfflineVaultMeta] = useState<OfflineVaultMeta | null>(() => getStoredOfflineMeta());
  const hasAnyPendingAppUpdate = pwaUpdateState.needRefresh || hasServerUpdate;
  const hasNewCloudData = Boolean(
    syncedDataRevision &&
    serverDataRevision &&
    serverDataRevision !== syncedDataRevision &&
    !syncedDataRevision.endsWith('_local')
  );
  const hasSiteCodeUpdate = Boolean(hasAnyPendingAppUpdate);
  const updateBannerToken = `app:${serverBuildTag || (pwaUpdateState.needRefresh ? 'sw' : '')}:${APP_VERSION}`;
  const showUpdateBanner = hasSiteCodeUpdate && dismissedUpdateToken !== updateBannerToken;
  const isAddEditOpenRef = useRef(false);
  const silentDataSyncInFlightRef = useRef(false);

  useEffect(() => {
    return subscribeLocalDataRevision((rev) => {
      setSyncedDataRevision(rev);
      if (rev) {
        setServerDataRevision((prev) => (prev && !prev.endsWith('_local') && !rev.endsWith('_local') ? prev : rev));
      }
    });
  }, []);

  // Automatically and silently apply server data changes in the background (no update banner needed for data edits)
  useEffect(() => {
    if (!hasNewCloudData || !serverDataRevision) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (silentDataSyncInFlightRef.current || isAddEditOpenRef.current) return;

    let cancelled = false;
    silentDataSyncInFlightRef.current = true;
    const runSilentSync = async () => {
      try {
        let updatedMembers: Record<string, FamilyMember> | null = null;
        let updateSource: 'relay' | 'cloud' = 'relay';
        const relaySnap = await fetchCloudSnapshotViaRelay({
          force: true,
          includeProposals: isAdminAuthenticatedRef.current,
        }).catch(() => null);
        if (relaySnap?.ok && relaySnap.members && Object.keys(relaySnap.members).length > 0) {
          updatedMembers = normalizeFamilyMembers(relaySnap.members, { synthesizeMissingRelatives: false });
          updateSource = 'relay';
        } else if (!relaySnap?.quotaExceeded && !isQuotaLimitExceeded()) {
          const freshMembers = await fetchMembersOnce().catch(() => null);
          if (freshMembers && Object.keys(freshMembers).length > 0 && !isQuotaLimitExceeded()) {
            updatedMembers = normalizeFamilyMembers(freshMembers, { synthesizeMissingRelatives: false });
            updateSource = 'cloud';
          }
        }
        if (cancelled || !updatedMembers || Object.keys(updatedMembers).length === 0) return;
        // Skip overwriting UI if user opened add/edit modal mid-flight
        if (isAddEditOpenRef.current) return;

        hasLiveServerMembersRef.current = true;
        const { merged: safeUpdatedMembers, pendingCount } = await overlayPendingQueuedOps(updatedMembers);
        if (cancelled || isAddEditOpenRef.current) return;

        setRemoteMembers((prev) => {
          const safeMap: Record<string, FamilyMember> = {};
          Object.entries(safeUpdatedMembers).forEach(([id, m]) => {
            safeMap[id] = sanitizeMemberMediaPlaceholders(m, prev[id]) as FamilyMember;
          });
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(safeMap));
          } catch {}
          void saveOfflineMembersSnapshot(safeMap, pendingCount > 0 ? 'local' : updateSource)
            .then((meta) => setOfflineVaultMeta(meta))
            .catch(() => {});
          return safeMap;
        });
        healDeletedManifestIds(Object.keys(safeUpdatedMembers));
        setIsCloudSynced(pendingCount === 0);

        const resolvedRev =
          (typeof relaySnap?.dataRevision === 'string' && relaySnap.dataRevision.trim()) ||
          serverDataRevision;
        if (resolvedRev && pendingCount === 0) {
          markLocallySyncedDataRevision(resolvedRev);
          setSyncedDataRevision(resolvedRev);
          setServerDataRevision(resolvedRev);
        }
      } catch {
        // Silent background retry on next poll
      } finally {
        silentDataSyncInFlightRef.current = false;
      }
    };
    void runSilentSync();
    return () => {
      cancelled = true;
    };
  }, [hasNewCloudData, serverDataRevision, healDeletedManifestIds]);

  const handleAutoInstallClick = () => {
    setIsOfflineUpdateModalOpen(true);
  };

  const [cardScale, setCardScale] = useState<'compact' | 'standard' | 'spacious'>(() => {
    try {
      return (localStorage.getItem('shajareh_card_scale') as 'compact' | 'standard' | 'spacious') || 'standard';
    } catch (e) {
      return 'standard';
    }
  });

  const [cardDisplayConfig, setCardDisplayConfig] = useState<TreeCardDisplayConfig>(() => {
    try {
      const saved = localStorage.getItem('shajareh_card_display_config');
      if (saved) {
        return {
          ...DEFAULT_TREE_CARD_DISPLAY_CONFIG,
          ...JSON.parse(saved),
        };
      }
    } catch (e) {}
    return DEFAULT_TREE_CARD_DISPLAY_CONFIG;
  });

  const [memberDetailDisplayConfig, setMemberDetailDisplayConfig] = useState<MemberDetailDisplayConfig>(() => {
    try {
      const saved = localStorage.getItem('shajareh_member_detail_display_config');
      if (saved) {
        return {
          ...DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG,
          ...JSON.parse(saved),
        };
      }
    } catch (e) {}
    return DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG;
  });

  const [animatedFlow, setAnimatedFlow] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('shajareh_animated_flow');
      return saved !== null ? saved === 'true' : false;
    } catch (e) {
      return false;
    }
  });

  const [treeOrientation, setTreeOrientation] = useState<'vertical' | 'horizontal'>(() => {
    try {
      return (localStorage.getItem('shajareh_tree_orientation') as 'vertical' | 'horizontal') || 'vertical';
    } catch (e) {
      return 'vertical';
    }
  });

  const [nodeHorizontalSpacing, setNodeHorizontalSpacing] = useState<number>(() => {
    try {
      const saved = parseInt(localStorage.getItem('shajareh_global_node_spacing_x') || '', 10);
      if (Number.isFinite(saved)) {
        return Math.max(MIN_HORIZONTAL_NODE_SPACING, Math.min(MAX_HORIZONTAL_NODE_SPACING, saved));
      }
    } catch {}
    return DEFAULT_HORIZONTAL_NODE_SPACING;
  });

  const [nodeVerticalSpacing, setNodeVerticalSpacing] = useState<number>(() => {
    try {
      const saved = parseInt(localStorage.getItem('shajareh_global_node_spacing_y') || '', 10);
      if (Number.isFinite(saved)) {
        return Math.max(MIN_VERTICAL_NODE_SPACING, Math.min(MAX_VERTICAL_NODE_SPACING, saved));
      }
    } catch {}
    return DEFAULT_VERTICAL_NODE_SPACING;
  });

  const [nodeIcon, setNodeIcon] = useState<string>(() => {
    try {
      return localStorage.getItem('shajareh_node_icon') || 'tree';
    } catch (e) {
      return 'tree';
    }
  });

  const [focalMemberId, setFocalMemberId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('shajareh_focal_member_id') || null;
    } catch (e) {
      return null;
    }
  });

  const [initialZoomLevel, setInitialZoomLevel] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('shajareh_initial_zoom');
      return saved ? parseFloat(saved) : 0.7;
    } catch (e) {
      return 0.7;
    }
  });

  const [instantSyncMode, setInstantSyncMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('shajareh_instant_sync');
      if (saved !== null) return saved === 'true';
      return true; // Default to TRUE for fast real-time sync across all devices
    } catch (e) {
      return true;
    }
  });

  const [adminWhatsApp, setAdminWhatsApp] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('shajareh_admin_whatsapp');
      return saved ? formatWhatsAppNumber(saved) : DEFAULT_ADMIN_WHATSAPP;
    } catch (e) {
      return DEFAULT_ADMIN_WHATSAPP;
    }
  });

  const [webhookNotificationUrl, setWebhookNotificationUrl] = useState<string>(() => {
    try {
      return localStorage.getItem('shajareh_webhook_url') || '';
    } catch {
      return '';
    }
  });

  const [telegramBotToken, setTelegramBotToken] = useState<string>(() => {
    try {
      return localStorage.getItem('shajareh_tg_token') || '';
    } catch {
      return '';
    }
  });

  const [telegramChatId, setTelegramChatId] = useState<string>(() => {
    try {
      return localStorage.getItem('shajareh_tg_chat_id') || '';
    } catch {
      return '';
    }
  });

  const [privacyShieldEnabled, setPrivacyShieldEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('shajareh_privacy_shield');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [twaPackageName, setTwaPackageName] = useState<string>(() => {
    try {
      return localStorage.getItem('shajareh_twa_package_name') || '';
    } catch {
      return '';
    }
  });

  const [twaSha256Fingerprints, setTwaSha256Fingerprints] = useState<string>(() => {
    try {
      return localStorage.getItem('shajareh_twa_sha256') || '';
    } catch {
      return '';
    }
  });

  const [branchColorConfig, setBranchColorConfig] = useState<BranchColorConfig>(() => {
    try {
      const saved = localStorage.getItem('shajareh_branch_colors');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_BRANCH_CONFIG, ...parsed };
        }
      }
    } catch (e) {}
    return DEFAULT_BRANCH_CONFIG;
  });

  const handleUpdateBranchColorConfig = (partial: Partial<BranchColorConfig>) => {
    const updated = { ...branchColorConfig, ...partial };
    setBranchColorConfig(updated);
    try {
      localStorage.setItem('shajareh_branch_colors', JSON.stringify(updated));
    } catch (e) {}
    if (isAdminAuthenticatedRef.current) {
      void handleUpdateSetting({ branchColorConfig: updated });
    }
  };

  // Persist focal member and initial zoom level
  useEffect(() => {
    try {
      if (focalMemberId) localStorage.setItem('shajareh_focal_member_id', focalMemberId);
      else localStorage.removeItem('shajareh_focal_member_id');
      localStorage.setItem('shajareh_initial_zoom', initialZoomLevel.toString());
    } catch (e) {}
  }, [focalMemberId, initialZoomLevel]);

  // Persist node icon selection
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('shajareh_node_icon', nodeIcon);
      } catch (e) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [nodeIcon]);

  // Persist tree orientation
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('shajareh_tree_orientation', treeOrientation);
      } catch (e) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [treeOrientation]);

  // Persist background pattern
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('family_tree_bg_pattern', bgPattern);
      } catch (e) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [bgPattern]);

  // Dynamic CSS primary theme variables sync
  useEffect(() => {
    const selected = COLOR_THEMES.find(t => t.id === theme) || COLOR_THEMES[0];
    const root = document.documentElement;
    root.setAttribute('data-color-theme', selected.id);
    root.style.setProperty('--primary-theme', selected.primary);
    root.style.setProperty('--primary-theme-hover', selected.hover);
    root.style.setProperty('--color-primary', selected.primary);
    root.style.setProperty('--color-primary-hover', selected.hover);
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('family-tree-theme-id', selected.id);
        localStorage.setItem('family-tree-theme', JSON.stringify({
          primary: selected.primary,
          hover: selected.hover,
        }));
      } catch (e) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [theme]);

  // Settings persistence sync
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('shajareh_connector', connectorStyle);
      } catch (e) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [connectorStyle]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('shajareh_show_grid', String(showGrid));
      } catch (e) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [showGrid]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('shajareh_gender_borders', String(genderBorders));
      } catch (e) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [genderBorders]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('shajareh_card_scale', cardScale);
      } catch (e) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [cardScale]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('shajareh_animated_flow', String(animatedFlow));
      } catch (e) {}
    }, 200);
    return () => clearTimeout(timer);
  }, [animatedFlow]);

  const autoThemeRef = useRef(autoTheme);
  autoThemeRef.current = autoTheme;

  // Subscribe to Global Settings in Firebase Firestore
  useEffect(() => {
    const unsub = subscribeToSettings((settings) => {
      setIsSettingsListenerReady(true);
      if (settings) {
        if (settings.theme) setTheme(settings.theme);
        if (settings.bgPattern) setBgPattern(settings.bgPattern);
        if (settings.appFont && ['vazirmatn', 'yekan', 'shabnam', 'nastaliq'].includes(settings.appFont)) {
          autoThemeRef.current.setFont(settings.appFont);
        }
        if (settings.themeMode && ['light', 'dark', 'auto-system', 'auto-time'].includes(settings.themeMode)) {
          autoThemeRef.current.setThemeMode(settings.themeMode);
        }
        if (typeof settings.nightStartHour === 'number' && Number.isFinite(settings.nightStartHour)) {
          autoThemeRef.current.setNightStartHour(settings.nightStartHour);
        }
        if (typeof settings.nightEndHour === 'number' && Number.isFinite(settings.nightEndHour)) {
          autoThemeRef.current.setNightEndHour(settings.nightEndHour);
        }
        if (typeof settings.liteMode === 'boolean') {
          setIsLiteMode(settings.liteMode);
        }
        if (settings.branchColorConfig && typeof settings.branchColorConfig === 'object') {
          setBranchColorConfig((prev) => {
            const merged = { ...DEFAULT_BRANCH_CONFIG, ...prev, ...settings.branchColorConfig };
            try { localStorage.setItem('shajareh_branch_colors', JSON.stringify(merged)); } catch {}
            return merged;
          });
        }
        if (Array.isArray(settings.hiddenMemberIds)) {
          const nextHidden = new Set(settings.hiddenMemberIds.filter(Boolean).map(String));
          setHiddenMemberIds(nextHidden);
          try {
            localStorage.setItem('shajareh_hidden_member_ids_v1', JSON.stringify(Array.from(nextHidden)));
          } catch {}
        }
        if (settings.connectorStyle) setConnectorStyle(settings.connectorStyle);
        if (settings.showGrid !== undefined) setShowGrid(settings.showGrid);
        if (settings.genderBorders !== undefined) setGenderBorders(settings.genderBorders);
        if (settings.cardScale) setCardScale(settings.cardScale);
        if (settings.treeOrientation) setTreeOrientation(settings.treeOrientation);
        if (typeof settings.nodeHorizontalSpacing === 'number' && Number.isFinite(settings.nodeHorizontalSpacing)) {
          const clampedX = Math.max(
            MIN_HORIZONTAL_NODE_SPACING,
            Math.min(MAX_HORIZONTAL_NODE_SPACING, Math.round(settings.nodeHorizontalSpacing))
          );
          setNodeHorizontalSpacing(clampedX);
          try { localStorage.setItem('shajareh_global_node_spacing_x', String(clampedX)); } catch {}
        }
        if (typeof settings.nodeVerticalSpacing === 'number' && Number.isFinite(settings.nodeVerticalSpacing)) {
          const clampedY = Math.max(
            MIN_VERTICAL_NODE_SPACING,
            Math.min(MAX_VERTICAL_NODE_SPACING, Math.round(settings.nodeVerticalSpacing))
          );
          setNodeVerticalSpacing(clampedY);
          try { localStorage.setItem('shajareh_global_node_spacing_y', String(clampedY)); } catch {}
        }
        if (settings.animatedFlow !== undefined) setAnimatedFlow(settings.animatedFlow);
        if (settings.nodeIcon) setNodeIcon(settings.nodeIcon);
        if (settings.defaultRootMemberId !== undefined) setFocalMemberId(settings.defaultRootMemberId || null);
        if (settings.defaultInitialZoom !== undefined) setInitialZoomLevel(settings.defaultInitialZoom);
        if (settings.instantSyncMode !== undefined) {
          setInstantSyncMode(settings.instantSyncMode);
          try { localStorage.setItem('shajareh_instant_sync', String(settings.instantSyncMode)); } catch (e) {}
        }
        if (settings.adminWhatsApp !== undefined) {
          const formatted = formatWhatsAppNumber(settings.adminWhatsApp);
          setAdminWhatsApp(formatted);
          try { localStorage.setItem('shajareh_admin_whatsapp', formatted); } catch (e) {}
        }
        if (settings.webhookNotificationUrl !== undefined) {
          setWebhookNotificationUrl(settings.webhookNotificationUrl);
          try { localStorage.setItem('shajareh_webhook_url', settings.webhookNotificationUrl); } catch (e) {}
        }
        if (settings.telegramBotToken !== undefined) {
          setTelegramBotToken(settings.telegramBotToken);
          try { localStorage.setItem('shajareh_tg_token', settings.telegramBotToken); } catch (e) {}
        }
        if (settings.telegramChatId !== undefined) {
          setTelegramChatId(settings.telegramChatId);
          try { localStorage.setItem('shajareh_tg_chat_id', settings.telegramChatId); } catch (e) {}
        }
        if (settings.privacyShieldEnabled !== undefined) {
          setPrivacyShieldEnabled(settings.privacyShieldEnabled);
          try { localStorage.setItem('shajareh_privacy_shield', String(settings.privacyShieldEnabled)); } catch (e) {}
        }
        if (settings.twaPackageName !== undefined) {
          setTwaPackageName(settings.twaPackageName);
          try { localStorage.setItem('shajareh_twa_package_name', settings.twaPackageName); } catch (e) {}
        }
        if (settings.twaSha256Fingerprints !== undefined) {
          setTwaSha256Fingerprints(settings.twaSha256Fingerprints);
          try { localStorage.setItem('shajareh_twa_sha256', settings.twaSha256Fingerprints); } catch (e) {}
        }
        if (settings.cardDisplayConfig) {
          setCardDisplayConfig((prev) => {
            const merged = { ...prev, ...settings.cardDisplayConfig };
            try { localStorage.setItem('shajareh_card_display_config', JSON.stringify(merged)); } catch (e) {}
            return merged;
          });
        }
        if (settings.memberDetailDisplayConfig) {
          setMemberDetailDisplayConfig((prev) => {
            const merged = { ...prev, ...settings.memberDetailDisplayConfig };
            try { localStorage.setItem('shajareh_member_detail_display_config', JSON.stringify(merged)); } catch (e) {}
            return merged;
          });
        }
      }
    });
    return () => unsub();
  }, []);

  // Centralized Setting Update Handler with Toast Notifications & Cloud Sync
  const handleUpdateSetting = async (fields: Partial<GlobalSettings>) => {
    const prevSettingsSnapshot: Partial<GlobalSettings> = {
      ...(fields.theme !== undefined ? { theme } : {}),
      ...(fields.bgPattern !== undefined ? { bgPattern } : {}),
      ...(fields.appFont !== undefined ? { appFont: autoTheme.currentFont } : {}),
      ...(fields.themeMode !== undefined ? { themeMode: autoTheme.themeMode } : {}),
      ...(fields.nightStartHour !== undefined ? { nightStartHour: autoTheme.nightStartHour } : {}),
      ...(fields.nightEndHour !== undefined ? { nightEndHour: autoTheme.nightEndHour } : {}),
      ...(fields.liteMode !== undefined ? { liteMode: isLiteMode } : {}),
      ...(fields.branchColorConfig !== undefined ? { branchColorConfig } : {}),
      ...(fields.connectorStyle !== undefined ? { connectorStyle } : {}),
      ...(fields.showGrid !== undefined ? { showGrid } : {}),
      ...(fields.genderBorders !== undefined ? { genderBorders } : {}),
      ...(fields.cardScale !== undefined ? { cardScale } : {}),
      ...(fields.cardDisplayConfig !== undefined ? { cardDisplayConfig } : {}),
      ...(fields.memberDetailDisplayConfig !== undefined ? { memberDetailDisplayConfig } : {}),
      ...(fields.treeOrientation !== undefined ? { treeOrientation } : {}),
      ...(fields.nodeHorizontalSpacing !== undefined ? { nodeHorizontalSpacing } : {}),
      ...(fields.nodeVerticalSpacing !== undefined ? { nodeVerticalSpacing } : {}),
      ...(fields.animatedFlow !== undefined ? { animatedFlow } : {}),
      ...(fields.nodeIcon !== undefined ? { nodeIcon } : {}),
      ...(fields.defaultRootMemberId !== undefined ? { defaultRootMemberId: focalMemberId || undefined } : {}),
      ...(fields.defaultInitialZoom !== undefined ? { defaultInitialZoom: initialZoomLevel } : {}),
    };

    // 1. Immediate local state update
    if (fields.theme) setTheme(fields.theme);
    if (fields.bgPattern) setBgPattern(fields.bgPattern);
    if (fields.appFont) autoThemeRef.current.setFont(fields.appFont);
    if (fields.themeMode) autoThemeRef.current.setThemeMode(fields.themeMode);
    if (typeof fields.nightStartHour === 'number' && Number.isFinite(fields.nightStartHour)) {
      autoThemeRef.current.setNightStartHour(fields.nightStartHour);
    }
    if (typeof fields.nightEndHour === 'number' && Number.isFinite(fields.nightEndHour)) {
      autoThemeRef.current.setNightEndHour(fields.nightEndHour);
    }
    if (typeof fields.liteMode === 'boolean') setIsLiteMode(fields.liteMode);
    if (fields.branchColorConfig && typeof fields.branchColorConfig === 'object') {
      const mergedBranch = { ...DEFAULT_BRANCH_CONFIG, ...fields.branchColorConfig };
      setBranchColorConfig(mergedBranch);
      try { localStorage.setItem('shajareh_branch_colors', JSON.stringify(mergedBranch)); } catch {}
    }
    if (Array.isArray(fields.hiddenMemberIds)) {
      const nextHidden = new Set(fields.hiddenMemberIds.filter(Boolean).map(String));
      setHiddenMemberIds(nextHidden);
      try {
        localStorage.setItem('shajareh_hidden_member_ids_v1', JSON.stringify(Array.from(nextHidden)));
      } catch {}
    }
    if (fields.connectorStyle) setConnectorStyle(fields.connectorStyle);
    if (fields.showGrid !== undefined) setShowGrid(fields.showGrid);
    if (fields.genderBorders !== undefined) setGenderBorders(fields.genderBorders);
    if (fields.cardScale) setCardScale(fields.cardScale);
    if (fields.cardDisplayConfig) {
      setCardDisplayConfig((prev) => {
        const merged = { ...prev, ...fields.cardDisplayConfig };
        try { localStorage.setItem('shajareh_card_display_config', JSON.stringify(merged)); } catch (e) {}
        return merged;
      });
    }
    if (fields.memberDetailDisplayConfig) {
      setMemberDetailDisplayConfig((prev) => {
        const merged = { ...prev, ...fields.memberDetailDisplayConfig };
        try { localStorage.setItem('shajareh_member_detail_display_config', JSON.stringify(merged)); } catch (e) {}
        return merged;
      });
    }
    if (fields.treeOrientation) setTreeOrientation(fields.treeOrientation);
    if (typeof fields.nodeHorizontalSpacing === 'number' && Number.isFinite(fields.nodeHorizontalSpacing)) {
      const clampedX = Math.max(
        MIN_HORIZONTAL_NODE_SPACING,
        Math.min(MAX_HORIZONTAL_NODE_SPACING, Math.round(fields.nodeHorizontalSpacing))
      );
      setNodeHorizontalSpacing(clampedX);
      try { localStorage.setItem('shajareh_global_node_spacing_x', String(clampedX)); } catch {}
    }
    if (typeof fields.nodeVerticalSpacing === 'number' && Number.isFinite(fields.nodeVerticalSpacing)) {
      const clampedY = Math.max(
        MIN_VERTICAL_NODE_SPACING,
        Math.min(MAX_VERTICAL_NODE_SPACING, Math.round(fields.nodeVerticalSpacing))
      );
      setNodeVerticalSpacing(clampedY);
      try { localStorage.setItem('shajareh_global_node_spacing_y', String(clampedY)); } catch {}
    }
    if (fields.animatedFlow !== undefined) setAnimatedFlow(fields.animatedFlow);
    if (fields.nodeIcon) setNodeIcon(fields.nodeIcon);
    if (fields.defaultRootMemberId !== undefined) setFocalMemberId(fields.defaultRootMemberId || null);
    if (fields.defaultInitialZoom !== undefined) setInitialZoomLevel(fields.defaultInitialZoom);
    if (fields.instantSyncMode !== undefined) {
      setInstantSyncMode(fields.instantSyncMode);
      try { localStorage.setItem('shajareh_instant_sync', String(fields.instantSyncMode)); } catch (e) {}
    }
    if (fields.adminWhatsApp !== undefined) {
      const formatted = formatWhatsAppNumber(fields.adminWhatsApp);
      setAdminWhatsApp(formatted);
      try { localStorage.setItem('shajareh_admin_whatsapp', formatted); } catch (e) {}
    }
    if (fields.webhookNotificationUrl !== undefined) {
      setWebhookNotificationUrl(fields.webhookNotificationUrl);
      try { localStorage.setItem('shajareh_webhook_url', fields.webhookNotificationUrl); } catch (e) {}
    }
    if (fields.telegramBotToken !== undefined) {
      setTelegramBotToken(fields.telegramBotToken);
      try { localStorage.setItem('shajareh_tg_token', fields.telegramBotToken); } catch (e) {}
    }
    if (fields.telegramChatId !== undefined) {
      setTelegramChatId(fields.telegramChatId);
      try { localStorage.setItem('shajareh_tg_chat_id', fields.telegramChatId); } catch (e) {}
    }
    if (fields.privacyShieldEnabled !== undefined) {
      setPrivacyShieldEnabled(fields.privacyShieldEnabled);
      try { localStorage.setItem('shajareh_privacy_shield', String(fields.privacyShieldEnabled)); } catch (e) {}
    }
    if (fields.twaPackageName !== undefined) {
      setTwaPackageName(fields.twaPackageName);
      try { localStorage.setItem('shajareh_twa_package_name', fields.twaPackageName); } catch (e) {}
    }
    if (fields.twaSha256Fingerprints !== undefined) {
      setTwaSha256Fingerprints(fields.twaSha256Fingerprints);
      try { localStorage.setItem('shajareh_twa_sha256', fields.twaSha256Fingerprints); } catch (e) {}
    }

    if (isAdminAuthenticatedRef.current) {
      try {
        const savedOk = await saveSettingsToFirestore(fields);
        if (savedOk) {
          setSyncToast({
            text: tr(
              'تنظیمات با موفقیت در فضای ابری ثبت و در تمامی دستگاه‌ها همگام گردید.',
              'تم حفظ الإعدادات في السحابة ومزامنتها عبر جميع الأجهزة بنجاح.',
              'Settings saved to the cloud and synced across all devices.'
            ),
            type: 'success',
          });
        } else {
          setSyncToast({
            text: tr(
              'خطا در ذخیره تنظیمات در سرور ابری؛ لطفاً اتصال اینترنت یا سهمیه را بررسی کنید.',
              'تعذر حفظ الإعدادات في الخادم السحابي؛ يرجى التحقق من الاتصال.',
              'Could not save settings to cloud server; please check your connection.'
            ),
            type: 'error',
          });
        }
        setTimeout(() => setSyncToast(null), 3500);
      } catch (err) {
        console.error('Error saving settings to cloud:', err);
        setSyncToast({
          text: tr('خطا در ذخیره تنظیمات روی سرور.', 'خطأ في حفظ الإعدادات على الخادم.', 'Error saving settings to server.'),
          type: 'error',
        });
        setTimeout(() => setSyncToast(null), 3500);
      }
    } else {
      try {
        const propId = await submitProposal({
          type: 'settings',
          memberId: 'global',
          memberName: tr('تنظیمات ظاهری شجره‌نامه', 'إعدادات مظهر شجرة العائلة', 'Family Tree Appearance Settings'),
          previousData: prevSettingsSnapshot,
          proposedData: fields,
          authorName: tr('کاربر مهمان (تغییر تنظیمات)', 'مستخدم ضيف (تغيير الإعدادات)', 'Guest Visitor (Settings)'),
          timestamp: new Date().toISOString(),
          status: 'pending',
          clientNote: tr('تغییر تنظیمات توسط کاربر مهمان', 'تغيير الإعدادات بواسطة مستخدم ضيف', 'Settings updated by guest visitor'),
        });
        const queuedOffline = isProposalQueuedOffline(propId);
        setSyncToast({
          text: queuedOffline
            ? tr(
                'اتصال ابری برقرار نشد؛ تنظیمات فعلاً روی مرورگر شما در صف ارسال ذخیره شد.',
                'تعذر الوصول للخادم؛ تم حفظ الإعدادات محلياً بانتظار الاتصال.',
                'Offline: settings proposal queued locally on this device.'
              )
            : tr(
                'تنظیمات به صورت محلی ثبت شد و جهت تأیید نهایی برای مدیریت ارسال گردید.',
                'تم حفظ الإعدادات محلياً وإرسالها إلى الإدارة للاعتماد النهائي.',
                'Settings saved locally and sent to the administrator for final approval.'
              ),
          type: queuedOffline ? 'error' : 'success',
        });
        setTimeout(() => setSyncToast(null), 4000);
      } catch (err: any) {
        console.error('Error submitting settings proposal:', err);
        setSyncToast({
          text: err?.message || tr('خطا در ارسال درخواست تغییر تنظیمات به سرور.', 'خطأ أثناء إرسال طلب تغيير الإعدادات.', 'Failed to send settings change request.'),
          type: 'error',
        });
        setTimeout(() => setSyncToast(null), 4000);
      }
    }
  };

  const [isOnline, setIsOnline] = useState<boolean>(() => typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [hasPendingWrites, setHasPendingWrites] = useState(false);
  const [isFromCache, setIsFromCache] = useState(false);
  const [isQuotaExceeded, setIsQuotaExceeded] = useState<boolean>(() => isQuotaLimitExceeded());
  const [isHostDbLocked, setIsHostDbLocked] = useState<boolean>(() => isDedicatedHostMysqlActive());
  const [isQuotaBannerDismissed, setIsQuotaBannerDismissed] = useState<boolean>(false);

  // Monitor Firestore quota limits and Dedicated Host DB status across all listeners
  useEffect(() => {
    const unsubQuota = subscribeToQuotaStatus((exceeded) => {
      setIsQuotaExceeded(exceeded);
    });
    const unsubHost = subscribeDedicatedHostMysqlStatus((active) => {
      setIsHostDbLocked(active);
    });
    return () => {
      unsubQuota();
      unsubHost();
    };
  }, []);

  // Record current app version in localStorage (SW/cache purge is already executed inline in index.html)
  useEffect(() => {
    try {
      localStorage.setItem('shajareh_app_version', APP_VERSION);
    } catch (e) {
      console.warn('Cache bust notice:', e);
    }
  }, []);


  // Monitor network online/offline state
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Real-time Cloud Synchronization with Firebase Firestore
  useEffect(() => {
    let hasSeeded = false;
    let isDisposed = false;
    let snapshotSeq = 0;

    const unsubscribe = subscribeToMembers(
      (membersData, meta) => {
        const mySeq = ++snapshotSeq;
        setIsMembersListenerReady(true);
        setIsInitialLoading(false);
        setIsCloudSynced(!meta.fromCache && !isQuotaLimitExceeded());
        setHasPendingWrites(meta.hasPendingWrites);
        setIsFromCache(meta.fromCache);
        const keys = Object.keys(membersData);

        const deletedIds = new Set<string>(deletedMemberIdsRef.current);
        try {
          const stored = localStorage.getItem(DELETED_MEMBERS_KEY);
          if (stored) {
            const arr = JSON.parse(stored);
            if (Array.isArray(arr)) arr.forEach((id: string) => deletedIds.add(id));
          }
        } catch {}

        if (keys.length > 0) {
          const normalized = normalizeFamilyMembers(membersData, { synthesizeMissingRelatives: false });
          let cleanMembers: Record<string, FamilyMember>;

          if (!meta.fromCache) {
            // Authoritative live Cloud Firestore / Server Relay snapshot:
            // All documents present in the cloud collection are genuinely active; never let a stale deleted_manifest hide them.
            hasLiveServerMembersRef.current = true;
            cleanMembers = normalized;
          } else {
            // Offline cache snapshot: keep filtering against deletedIds to avoid stale local resurrection
            cleanMembers = {};
            Object.entries(normalized).forEach(([id, m]) => {
              if (!deletedIds.has(id)) {
                cleanMembers[id] = m;
              }
            });
          }

          void (async () => {
            const { merged, pendingCount } = await overlayPendingQueuedOps(cleanMembers);
            if (isDisposed || mySeq !== snapshotSeq) return;

            // Preserve any existing real local photos if the incoming server doc carries placeholders
            setRemoteMembers((prev) => {
              const safeMerged: Record<string, FamilyMember> = {};
              Object.entries(merged).forEach(([id, m]) => {
                safeMerged[id] = sanitizeMemberMediaPlaceholders(m, prev[id]) as FamilyMember;
              });
              try {
                localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(safeMerged));
              } catch (e) {}

              if (!meta.fromCache) {
                saveOfflineMembersSnapshot(safeMerged, pendingCount > 0 ? 'local' : 'cloud')
                  .then((vaultMeta) => setOfflineVaultMeta(vaultMeta))
                  .catch(() => {});
                if (typeof navigator !== 'undefined' && navigator.onLine) {
                  precacheMemberAvatars(safeMerged).catch(() => {});
                }
              }
              return safeMerged;
            });

            if (!meta.fromCache) {
              // Only heal deleted_manifest for IDs that are still active after applying pending local deletes
              const lingeringDeletedIds = Object.keys(merged).filter((id) => deletedIds.has(id));
              if (lingeringDeletedIds.length > 0) {
                healDeletedManifestIds(lingeringDeletedIds);
              }
            }
          })();

          // Clean up any stale local guest overrides for members now synced from cloud
          setGuestEdits((prev) => {
            const next = { ...prev };
            let changed = false;
            keys.forEach((id) => {
              if (next[id] !== undefined) {
                delete next[id];
                changed = true;
              }
            });
            return changed ? next : prev;
          });
        } else if (!meta.fromCache) {
          // If collection appears empty, check if it was intentionally cleared by admin
          let isCleared = false;
          try {
            isCleared = typeof window !== 'undefined' && localStorage.getItem('shajareh_tree_cleared') === 'true';
          } catch {}
          if (isCleared) {
            setRemoteMembers({});
            try {
              localStorage.removeItem(MEMBERS_CACHE_KEY);
            } catch {}
            return;
          }

          // When Dedicated Host DB is active, never auto-seed from client-side initial_data.json
          // AND never erase existing non-empty local members unless admin explicitly cleared the tree.
          if (isDedicatedHostMysqlActive()) {
            setRemoteMembers((prev) => (Object.keys(prev).length > 0 ? prev : {}));
            return;
          }

          if (!hasSeeded) {
            hasSeeded = true;
            (async () => {
              try {
                // SAFETY: Check IndexedDB vault BEFORE ever falling back to bundled initial_data.json
                const existingVault = await loadOfflineMembersSnapshot().catch(() => null);
                if (existingVault && Object.keys(existingVault.members).length > 0) {
                  const { merged } = await overlayPendingQueuedOps(existingVault.members);
                  if (!isDisposed && Object.keys(merged).length > 0) {
                    setRemoteMembers(merged);
                    try {
                      localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(merged));
                    } catch (e) {}
                    return;
                  }
                }

                const initData = await fetchNormalizedInitialData();
                const dataToUse = (initData && Object.keys(initData).length > 0)
                  ? initData
                  : await loadFallbackInitialData();
                const cleanToSeed: Record<string, FamilyMember> = {};
                Object.entries(dataToUse).forEach(([id, m]) => {
                  if (!deletedIds.has(id)) cleanToSeed[id] = m;
                });
                const { merged: finalSeed } = await overlayPendingQueuedOps(cleanToSeed);
                if (!isDisposed && Object.keys(finalSeed).length > 0) {
                  setRemoteMembers(finalSeed);
                  try {
                    localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(finalSeed));
                  } catch (e) {}
                  saveOfflineMembersSnapshot(finalSeed, 'initial')
                    .then((vaultMeta) => setOfflineVaultMeta(vaultMeta))
                    .catch(() => {});
                  saveAllMembersToFirestore(finalSeed);
                }
              } catch {}
            })();
          }
        }
      },
      (error) => {
        if (!isFirestoreQuotaError(error)) {
          console.warn('Firestore real-time sync offline/connecting:', error);
        }
        setIsInitialLoading(false);
        setIsCloudSynced(false);
      }
    );

    return () => {
      isDisposed = true;
      unsubscribe();
    };
  }, []);

  const [syncToast, setSyncToast] = useState<{ text: string; type: 'success' | 'error' | 'loading' | 'info' } | null>(null);

  const handleForceCloudSync = async () => {
    setSyncToast({
      text: tr(
        'در حال ثبت اطلاعات در پایگاه داده ابری...',
        'جاري حفظ البيانات في قاعدة البيانات السحابية...',
        'Saving data to the cloud database...'
      ),
      type: 'loading',
    });
    const res = await forceSyncToCloud(members);
    if (res.success) {
      setIsCloudSynced(true);
      setSyncToast({ text: res.message, type: 'success' });
    } else {
      setIsCloudSynced(false);
      setSyncToast({ text: res.message, type: 'error' });
    }
    setTimeout(() => {
      setSyncToast(null);
    }, 4500);
  };

  // 2. Navigation State (initialized synchronously from current browser URL)
  const [activeTab, setActiveTab] = useState<AppMainTab>(initialParsedRoute.activeTab);
  const [reportsSubTab, setReportsSubTab] = useState<ReportsSubTab>(initialParsedRoute.reportsSubTab);
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab | undefined>(initialParsedRoute.adminSubTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCompactNavLayout, setIsCompactNavLayout] = useState<boolean>(() => isTabletOrMobileDevice());

  useEffect(() => {
    const syncLayout = () => {
      const next = isTabletOrMobileDevice();
      setIsCompactNavLayout(next);
      document.documentElement.classList.toggle('compact-nav-layout', next);
    };
    syncLayout();
    window.addEventListener('resize', syncLayout);
    window.addEventListener('orientationchange', syncLayout);
    return () => {
      window.removeEventListener('resize', syncLayout);
      window.removeEventListener('orientationchange', syncLayout);
      document.documentElement.classList.remove('compact-nav-layout');
    };
  }, []);

  // Helper to find the most recently added member ID (highest timestamp)
  const getLatestMemberId = (memberMap: Record<string, FamilyMember>): string | null => {
    const keys = Object.keys(memberMap);
    if (keys.length === 0) return null;
    
    // Sort keys based on numeric timestamp value in ID (e.g., m_1700000000)
    const sortedKeys = [...keys].sort((a, b) => {
      const numA = parseInt(a.replace(/\D/g, '')) || 0;
      const numB = parseInt(b.replace(/\D/g, '')) || 0;
      return numB - numA; // highest first
    });
    return sortedKeys[0];
  };

  // 3. Selection & Modals State
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(initialParsedRoute.memberId);
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const hasInitializedSelectionRef = useRef(false);
  const pendingDeepLinkMemberIdRef = useRef<string | null>(
    !initialParsedRoute.openModal && initialParsedRoute.memberId ? initialParsedRoute.memberId : null
  );
  const selectedMemberIdRef = useRef(selectedMemberId);
  selectedMemberIdRef.current = selectedMemberId;
  const hasPerformedInitialUrlSyncRef = useRef(false);
  const isApplyingPopStateRef = useRef(false);
  const lastSyncedRelativeUrlRef = useRef('');

  // Check URL member-dependent params on mount once members data is available
  useEffect(() => {
    const memberCount = Object.keys(members).length;
    if (memberCount === 0) return;

    const isPrivacyLocked = (m: FamilyMember) =>
      isFemaleMemberLocked(m, members, isGenderPrivacyUnlocked());
    const resolveParam = (raw: string | null | undefined) =>
      resolveMemberIdFromParam(raw, members, isPrivacyLocked);

    const parsed = parseAppRouteFromLocation();
    const memberParam = pendingDeepLinkMemberIdRef.current || parsed.memberId;

    if (!hasInitializedSelectionRef.current) {
      const resolvedTargetId = resolveParam(parsed.targetMemberId);
      const resolvedAncestorId = resolveParam(parsed.ancestorId);
      const resolvedDescendantId = resolveParam(parsed.descendantId);

      if (parsed.openModal === 'contribute' && resolvedTargetId) {
        setContributionInitialMemberId(resolvedTargetId);
      }
      if (parsed.openModal === 'resemblance') {
        if (resolvedAncestorId) {
          setResemblanceInitialAncestorId(resolvedAncestorId);
        }
        if (resolvedDescendantId) {
          setResemblanceInitialDescendantId(resolvedDescendantId);
        }
      }
      if (parsed.openModal === 'photo-restore' && resolvedTargetId) {
        setPhotoRestorationMemberId(resolvedTargetId);
      }
      if (parsed.openModal === 'inheritance' && resolvedTargetId) {
        setInheritanceDeceasedMemberId(resolvedTargetId);
      }
      if (parsed.openModal === 'cemetery' && resolvedTargetId) {
        setCemeteryInitialMemberId(resolvedTargetId);
      }
      if (parsed.openModal === 'leaf-tree' && resolvedTargetId) {
        setTraditionalLeafInitialMemberId(resolvedTargetId);
      }
    }

    // If site was opened with a direct share link containing a member parameter (ID or name slug), select and open detail panel once
    if (memberParam && !hasInitializedSelectionRef.current) {
      const resolvedMemberId = resolveParam(memberParam);
      if (resolvedMemberId && members[resolvedMemberId]) {
        pendingDeepLinkMemberIdRef.current = null;
        hasInitializedSelectionRef.current = true;
        setSelectedMemberId(resolvedMemberId);
        if (!parsed.openModal) {
          setIsDetailDrawerOpen(true);
        }
        return;
      }

      // Keep waiting if a direct share link targets a member not yet present in cached/initial data
      // until the authoritative live cloud snapshot has arrived.
      if (!isMembersListenerReady || isFromCache) {
        return;
      }

      // Authoritative data has loaded and the deep-linked member truly does not exist
      pendingDeepLinkMemberIdRef.current = null;
    }

    // Also handle a pending deep-link ref explicitly waiting for live cloud data
    if (pendingDeepLinkMemberIdRef.current) {
      const resolvedPendingId = resolveParam(pendingDeepLinkMemberIdRef.current);
      if (resolvedPendingId && members[resolvedPendingId]) {
        pendingDeepLinkMemberIdRef.current = null;
        hasInitializedSelectionRef.current = true;
        setSelectedMemberId(resolvedPendingId);
        if (!parsed.openModal) {
          setIsDetailDrawerOpen(true);
        }
        return;
      }
      if (!isMembersListenerReady || isFromCache) {
        return;
      }
      pendingDeepLinkMemberIdRef.current = null;
    }

    // If already initialized and currently selected member is valid, don't auto-override user choice
    if (hasInitializedSelectionRef.current) {
      if (selectedMemberIdRef.current && !members[selectedMemberIdRef.current]) {
        setSelectedMemberId(null);
        setIsDetailDrawerOpen(false);
      }
      return;
    }

    // On standard initial load without member URL param, do NOT auto-select or force camera swoop
    hasInitializedSelectionRef.current = true;
    setSelectedMemberId(null);
    setIsDetailDrawerOpen(false);
  }, [members, focalMemberId, isMembersListenerReady, isFromCache]);

  // Warm up thumbnail cache for all member avatars in background for instant loading (Disabled in Lite Mode to prevent heavy background loads on mobile)
  useEffect(() => {
    if (isLiteMode) {
      return;
    }
    const avatars = (Object.values(members) as FamilyMember[]).map((m) => m.avatar).filter((a): a is string => Boolean(a));
    if (avatars.length > 0) {
      warmupAvatarCache(avatars, 56);
      warmupAvatarCache(avatars, 96);
    }
  }, [members, isLiteMode]);

  // Check if management data prerequisites are fully satisfied before rendering ManagementView
  const isManagementDataReady = useMemo(() => {
    const hasMembers = Boolean(members && typeof members === 'object');
    const listenersReady = isSettingsListenerReady && isProposalsListenerReady;
    return Boolean(hasMembers && (listenersReady || isInitialGracePeriodElapsed));
  }, [members, isSettingsListenerReady, isProposalsListenerReady, isInitialGracePeriodElapsed]);

  const handleSelectMember = (id: string) => {
    pendingDeepLinkMemberIdRef.current = null;
    setSelectedMemberId(id);
    setIsDetailDrawerOpen(true);
  };

  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  isAddEditOpenRef.current = isAddEditOpen;
  const [editMember, setEditMember] = useState<FamilyMember | null>(null);
  const [relativeOf, setRelativeOf] = useState<{ memberId: string; type: 'father' | 'mother' | 'spouse' | 'child' } | null>(null);
  const [isAdvancedSearchOpen, setIsAdvancedSearchOpen] = useState(
    initialParsedRoute.openModal === 'search'
  );
  const [initialSearchQuery, setInitialSearchQuery] = useState(initialParsedRoute.searchQuery);
  const [isPWAInstallOpen, setIsPWAInstallOpen] = useState(initialParsedRoute.openModal === 'install');
  const [isAccessibilityOpen, setIsAccessibilityOpen] = useState(
    initialParsedRoute.openModal === 'accessibility'
  );
  const [isThemeSettingsOpen, setIsThemeSettingsOpen] = useState(initialParsedRoute.openModal === 'theme');
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(
    initialParsedRoute.openModal === 'shortcuts'
  );
  const [adminRole, setAdminRole] = useState<'super' | 'editor' | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const storedRole = (localStorage.getItem('shajareh_admin_role') || sessionStorage.getItem('shajareh_admin_role')) as 'super' | 'editor' | null;
        if (storedRole === 'super' || storedRole === 'editor') return storedRole;
        if (localStorage.getItem('shajareh_admin_authenticated') === 'true') return 'super';
      } catch {
        return null;
      }
    }
    return null;
  });

  const isAdminAuthenticated = Boolean(adminRole);
  isAdminAuthenticatedRef.current = isAdminAuthenticated;
  const isSuperAdmin = adminRole === 'super';

  const setIsAdminAuthenticated = (auth: boolean, role: 'super' | 'editor' = 'super') => {
    setAdminRole(auth ? role : null);
  };

  // Keep admin authentication state persisted
  useEffect(() => {
    try {
      if (adminRole) {
        localStorage.setItem('shajareh_admin_role', adminRole);
        sessionStorage.setItem('shajareh_admin_role', adminRole);
        localStorage.setItem('shajareh_admin_authenticated', 'true');
        sessionStorage.setItem('shajareh_admin_authenticated', 'true');
      } else {
        localStorage.removeItem('shajareh_admin_role');
        sessionStorage.removeItem('shajareh_admin_role');
        localStorage.removeItem('shajareh_admin_authenticated');
        sessionStorage.removeItem('shajareh_admin_authenticated');
      }
    } catch (e) {}
  }, [adminRole]);

  // Hook to periodically monitor IndexedDB queue status and prompt admin for manual sync if stuck
  const {
    stuckQueueAlert,
    isRetrying: isQueueRetrying,
    triggerManualSync: triggerQueueManualSync,
    purgeQueue: purgeStuckQueue,
    dismissAlert: dismissStuckAlert,
  } = useIndexedDBQueueMonitor(isAdminAuthenticated);

  const [isHeritageCardModalOpen, setIsHeritageCardModalOpen] = useState(
    initialParsedRoute.openModal === 'heritage-card'
  );
  const [isReunionModalOpen, setIsReunionModalOpen] = useState(initialParsedRoute.openModal === 'reunion');
  const [isPrintSetupModalOpen, setIsPrintSetupModalOpen] = useState(false);
  const [externalPrintConfig, setExternalPrintConfig] = useState<(PrintSettings & { triggerNonce: number }) | null>(null);
  const [reunionInitialTab, setReunionInitialTab] = useState<ReunionTab>(initialParsedRoute.reunionTab);

  // Guest Contribution Modal State (Feature 1)
  const [isGuestContributionOpen, setIsGuestContributionOpen] = useState(
    initialParsedRoute.openModal === 'contribute'
  );
  const [contributionInitialMemberId, setContributionInitialMemberId] = useState<string | null>(
    initialParsedRoute.openModal === 'contribute' ? initialParsedRoute.targetMemberId : null
  );

  // Facial Resemblance & Generational Photo Matrix Modal State (Feature 2)
  const [isFacialResemblanceOpen, setIsFacialResemblanceOpen] = useState(
    initialParsedRoute.openModal === 'resemblance'
  );
  const [resemblanceInitialAncestorId, setResemblanceInitialAncestorId] = useState<string | null>(
    initialParsedRoute.openModal === 'resemblance' ? initialParsedRoute.ancestorId : null
  );
  const [resemblanceInitialDescendantId, setResemblanceInitialDescendantId] = useState<string | null>(
    initialParsedRoute.openModal === 'resemblance' ? initialParsedRoute.descendantId : null
  );

  // Kinship Calculator Modal State
  const [isKinshipModalOpen, setIsKinshipModalOpen] = useState(initialParsedRoute.openModal === 'kinship');
  const [kinshipViaMemberId, setKinshipViaMemberId] = useState<string | null>(null);
  const [kinshipInitialPair, setKinshipInitialPair] = useState<{
    personAId?: string;
    personBId?: string;
  } | null>(null);

  // Female Privacy Passcode Prompt before opening Kinship Calculator with a female member
  const [isKinshipPrivacyModalOpen, setIsKinshipPrivacyModalOpen] = useState(false);
  const [kinshipPrivacyPasscode, setKinshipPrivacyPasscode] = useState('');
  const [kinshipPrivacyError, setKinshipPrivacyError] = useState('');
  const [pendingKinshipOpenArgs, setPendingKinshipOpenArgs] = useState<{
    viaMemberId: string | null;
    pair: { personAId?: string; personBId?: string } | null;
  } | null>(null);

  const openKinshipCalculator = useCallback(
    (
      viaMemberId: string | null = null,
      presetPair: { personAId?: string; personBId?: string } | null = null
    ) => {
      const targetVia = viaMemberId ? members[viaMemberId] : null;
      const targetPairA = presetPair?.personAId ? members[presetPair.personAId] : null;
      const targetPairB = presetPair?.personBId ? members[presetPair.personBId] : null;

      const needsPasscode =
        !isGenderPrivacyUnlocked() &&
        [targetVia, targetPairA, targetPairB].some((m) =>
          Boolean(m && (m.gender === 'female' || isFemaleMemberLocked(m, members, false)))
        );

      if (needsPasscode) {
        setPendingKinshipOpenArgs({ viaMemberId, pair: presetPair });
        setKinshipPrivacyPasscode('');
        setKinshipPrivacyError('');
        setIsKinshipPrivacyModalOpen(true);
        return;
      }

      setKinshipViaMemberId(viaMemberId);
      setKinshipInitialPair(presetPair);
      setIsKinshipModalOpen(true);
    },
    [members]
  );

  // Photo Restoration Modal State (احیاگر و رنگی‌ساز عکس‌های قدیمی)
  const [isPhotoRestorationOpen, setIsPhotoRestorationOpen] = useState(
    initialParsedRoute.openModal === 'photo-restore'
  );
  const [photoRestorationMemberId, setPhotoRestorationMemberId] = useState<string | null>(
    initialParsedRoute.openModal === 'photo-restore' ? initialParsedRoute.targetMemberId : null
  );

  // Shafii Inheritance Modal State (ماشین‌حساب احکام ارث و انحصار وراثت شافعی)
  const [isShafiiInheritanceOpen, setIsShafiiInheritanceOpen] = useState(
    initialParsedRoute.openModal === 'inheritance'
  );
  const [inheritanceDeceasedMemberId, setInheritanceDeceasedMemberId] = useState<string | null>(
    initialParsedRoute.openModal === 'inheritance' ? initialParsedRoute.targetMemberId : null
  );

  // Karian Cemetery Map Modal State (نقشه مزار درگذشتگان کاریان)
  const [isKarianCemeteryOpen, setIsKarianCemeteryOpen] = useState(
    initialParsedRoute.openModal === 'cemetery'
  );
  const [cemeteryInitialMemberId, setCemeteryInitialMemberId] = useState<string | null>(
    initialParsedRoute.openModal === 'cemetery' ? initialParsedRoute.targetMemberId : null
  );

  // Weekly Quran Gathering Modal State (محفل هفتگی قرآن‌خوانی خاندان)
  const [isQuranGatheringOpen, setIsQuranGatheringOpen] = useState(initialParsedRoute.openModal === 'quran');
  const [quranGatheringInitialTab, setQuranGatheringInitialTab] = useState<QuranTab>(initialParsedRoute.quranTab);

  // Traditional Leaf & Botanical Tree Modal State (شجره‌نامه برگی سنتی - بوستان نیاکان)
  const [isTraditionalLeafTreeOpen, setIsTraditionalLeafTreeOpen] = useState(
    initialParsedRoute.openModal === 'leaf-tree'
  );
  const [traditionalLeafInitialMemberId, setTraditionalLeafInitialMemberId] = useState<string | null>(
    initialParsedRoute.openModal === 'leaf-tree' ? initialParsedRoute.targetMemberId : null
  );

  // Clan Charity & Qard al-Hasan Fund Modal State (صندوق خیریه و قرض‌الحسنه طایفه)
  const [isCharityFundOpen, setIsCharityFundOpen] = useState(initialParsedRoute.openModal === 'charity');
  const [charityFundInitialTab, setCharityFundInitialTab] = useState<CharityTab>(initialParsedRoute.charityTab);

  // Community Ads ("تبلیغات شما") Modal State
  const [isCommunityAdsOpen, setIsCommunityAdsOpen] = useState(initialParsedRoute.openModal === 'ads');
  // Family Chat & Group Messaging Modal State
  const [isFamilyChatOpen, setIsFamilyChatOpen] = useState(initialParsedRoute.openModal === 'chat');
  const [chatSession, setChatSession] = useState<ChatSession | null>(() => getStoredChatSession());
  const [outgoingCallRequest, setOutgoingCallRequest] = useState<OutgoingCallRequest | null>(null);
  const [groupCallRequest, setGroupCallRequest] = useState<GroupCallRequest | null>(null);
  const [activeGroupCalls, setActiveGroupCalls] = useState<ChatGroupCallSession[]>([]);
  const [pendingCallAction, setPendingCallAction] = useState<PendingCallAction | null>(() => {
    try {
      if (typeof window === 'undefined') return null;
      const sp = new URLSearchParams(window.location.search);
      const callId = sp.get('call');
      const act = sp.get('callAction');
      if (!callId) return null;
      return {
        callId,
        action: act === 'answer' || act === 'decline' ? act : 'open',
      };
    } catch {
      return null;
    }
  });
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [chatProfilesList, setChatProfilesList] = useState<ChatProfile[]>([]);
  const [pendingChatTargetProfileId, setPendingChatTargetProfileId] = useState<string | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isOverviewModalOpen, setIsOverviewModalOpen] = useState(false);
  const [lineageStoryMemberId, setLineageStoryMemberId] = useState<string | null>(null);

  // Global Ctrl+K / Cmd+K Quick Command Palette shortcut
  useEffect(() => {
    const handleGlobalCmdKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalCmdKey);
    return () => window.removeEventListener('keydown', handleGlobalCmdKey);
  }, []);

  const handleCommandAction = useCallback((action: CommandActionId) => {
    switch (action) {
      case 'overview':
        setIsOverviewModalOpen(true);
        break;
      case 'tree':
        setActiveTab('tree');
        break;
      case 'reports':
        setActiveTab('reports');
        break;
      case 'documents':
        setReportsSubTab('documents');
        setActiveTab('documents');
        break;
      case 'management':
        handleOpenManagementTab();
        break;
      case 'about':
        setActiveTab('about');
        break;
      case 'ads':
        setCommunityAdsInitialAdId(null);
        setIsCommunityAdsOpen(true);
        break;
      case 'charity':
        setIsCharityFundOpen(true);
        break;
      case 'cemetery':
        setIsKarianCemeteryOpen(true);
        break;
      case 'kinship':
        setIsKinshipModalOpen(true);
        break;
      case 'inheritance':
        setIsShafiiInheritanceOpen(true);
        break;
      case 'facial':
        setIsFacialResemblanceOpen(true);
        break;
      case 'photoRestore':
        setIsPhotoRestorationOpen(true);
        break;
      case 'reunion':
        setIsReunionModalOpen(true);
        break;
      case 'quran':
        setIsQuranGatheringOpen(true);
        break;
      case 'wednesday':
        setIsWednesdayModalOpen(true);
        break;
      case 'leafTree':
        setTraditionalLeafInitialMemberId(selectedMemberId || null);
        setIsTraditionalLeafTreeOpen(true);
        break;
      case 'accessibility':
        setIsAccessibilityOpen(true);
        break;
      case 'pwaInstall':
        setIsPWAInstallOpen(true);
        break;
    }
  }, [selectedMemberId]);
  const [communityAdsInitialAdId, setCommunityAdsInitialAdId] = useState<string | null>(initialParsedRoute.adId);
  const [settingsTabJumpTarget, setSettingsTabJumpTarget] = useState<'visibility' | 'appearance' | 'community' | 'ads' | 'chat' | 'system' | undefined>(undefined);

  // Track last seen message timestamp (epoch ms) per room so initial load never spams notifications
  const seenLatestMsgSigsRef = useRef<Record<string, number> | null>(null);
  const forcedUnreadRoomIdsRef = useRef<Set<string>>(new Set());
  const activeChatRoomIdRef = useRef<string | null>(null);
  const unreadChatCountRef = useRef(0);

  // Open Family Chat when user taps a system notification or service worker posts OPEN_FAMILY_CHAT
  useEffect(() => {
    const handleOpenChatEvent = () => {
      setIsFamilyChatOpen(true);
    };
    const handleSwMessage = (event: MessageEvent) => {
      if (!event.data) return;
      if (event.data.type === 'OPEN_FAMILY_CHAT') {
        setIsFamilyChatOpen(true);
      } else if (event.data.type === 'INCOMING_CALL' && event.data.callId) {
        // Incoming call takes over full-screen overlay immediately without a toast banner
        setPendingCallAction({ callId: String(event.data.callId), action: 'open' });
      } else if (event.data.type === 'INCOMING_CALL_ACTION' && event.data.callId) {
        const act = event.data.action;
        setPendingCallAction({
          callId: String(event.data.callId),
          action: act === 'answer' || act === 'decline' ? act : 'open',
        });
      }
    };
    const handleActiveRoomChanged = (event: Event) => {
      const custom = event as CustomEvent<{ roomId?: string | null }>;
      activeChatRoomIdRef.current = custom.detail?.roomId || null;
    };
    const handleRoomRead = (event: Event) => {
      const custom = event as CustomEvent<{ roomId?: string }>;
      const rid = custom.detail?.roomId;
      if (rid && forcedUnreadRoomIdsRef.current.has(rid)) {
        forcedUnreadRoomIdsRef.current.delete(rid);
      }
    };
    const handleBackendSwitched = () => {
      seenLatestMsgSigsRef.current = null;
    };
    const handleNativeCallAction = (event: Event) => {
      const custom = event as CustomEvent<{ callId?: string; action?: string }>;
      const callId = custom.detail?.callId;
      if (!callId) return;
      const act = custom.detail?.action;
      setPendingCallAction({
        callId: String(callId),
        action: act === 'answer' || act === 'decline' ? act : 'open',
      });
    };
    const handleVisibilityForNativeCalls = () => {
      void setNativeAppInForeground(document.visibilityState === 'visible');
    };
    void setNativeAppInForeground(document.visibilityState === 'visible');
    void consumeNativePendingCallAction().then((pending) => {
      if (pending?.callId) {
        setPendingCallAction(pending);
      }
    });
    void consumeNativePendingOpenChat().then((shouldOpen) => {
      if (shouldOpen) {
        setIsFamilyChatOpen(true);
      }
    });
    window.addEventListener('open-family-chat', handleOpenChatEvent);
    window.addEventListener('chat-active-room-changed', handleActiveRoomChanged);
    window.addEventListener('chat-room-read', handleRoomRead);
    window.addEventListener('chat-backend-switched', handleBackendSwitched);
    window.addEventListener('native-call-action', handleNativeCallAction);
    document.addEventListener('visibilitychange', handleVisibilityForNativeCalls);
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }
    return () => {
      window.removeEventListener('open-family-chat', handleOpenChatEvent);
      window.removeEventListener('chat-active-room-changed', handleActiveRoomChanged);
      window.removeEventListener('chat-room-read', handleRoomRead);
      window.removeEventListener('chat-backend-switched', handleBackendSwitched);
      window.removeEventListener('native-call-action', handleNativeCallAction);
      document.removeEventListener('visibilitychange', handleVisibilityForNativeCalls);
      if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  // Re-sync app icon badge, server Web Push, and native Android prefs when notification preferences change
  useEffect(() => {
    const handlePrefsChanged = () => {
      syncAppBadge(unreadChatCountRef.current, chatSession?.profile?.id);
      if (chatSession?.profile?.id) {
        const prefs = getChatNotificationPrefs(chatSession.profile.id);
        void syncWebPushSubscription(chatSession.profile.id);
        if (chatSession?.token) {
          void syncNativeCallListener({
            authToken: chatSession.token,
            profileId: chatSession.profile.id,
            enabled: true,
            notificationsEnabled: prefs.enabled,
            showPreview: prefs.showPreview,
          });
        }
      }
    };
    window.addEventListener('chat-notif-prefs-changed', handlePrefsChanged);
    return () => window.removeEventListener('chat-notif-prefs-changed', handlePrefsChanged);
  }, [chatSession?.profile?.id, chatSession?.token]);

  // Clear native Android chat message notifications whenever the chat modal opens
  useEffect(() => {
    if (isFamilyChatOpen) {
      void clearNativeChatNotifications();
    }
  }, [isFamilyChatOpen]);

  // Keep server Web Push & native Android background call/message listener synced with chat session
  const prevPushProfileIdRef = useRef<string | null>(null);
  const didAutoPromptNativeNotifRef = useRef(false);
  useEffect(() => {
    const profileId = chatSession?.profile?.id || null;
    const token = chatSession?.token || '';
    if (profileId) {
      prevPushProfileIdRef.current = profileId;
      const prefs = getChatNotificationPrefs(profileId);
      void syncWebPushSubscription(profileId);
      if (token) {
        void syncNativeCallListener({
          authToken: token,
          profileId,
          enabled: true,
          notificationsEnabled: prefs.enabled,
          showPreview: prefs.showPreview,
        }).then((ok) => {
          if (!ok || didAutoPromptNativeNotifRef.current) return;
          didAutoPromptNativeNotifRef.current = true;
          void getNativeCallPermissionStatus().then((status) => {
            if (status && !status.notificationsGranted) {
              void requestNativeCallPermissions({ openFullScreenSettings: false });
            }
          });
        });
      }
    } else if (prevPushProfileIdRef.current) {
      prevPushProfileIdRef.current = null;
      didAutoPromptNativeNotifRef.current = false;
      void unsubscribeWebPush();
      void clearNativeCallListener();
    }
  }, [chatSession?.profile?.id, chatSession?.token]);

  // Lightweight unread chat counter subscription (only when user has an active chat session)
  useEffect(() => {
    const profileId = chatSession?.profile?.id;
    if (!profileId) {
      setUnreadChatCount(0);
      unreadChatCountRef.current = 0;
      seenLatestMsgSigsRef.current = null;
      forcedUnreadRoomIdsRef.current.clear();
      syncAppBadge(0, null);
      return;
    }
    const unsub = subscribeToUserChatRooms(profileId, (rooms) => {
      const readMap = getLocalReadMap(profileId);
      const mutedSet = new Set(getMutedRoomIds(profileId));
      const prevSigs = seenLatestMsgSigsRef.current;
      const nextSigs: Record<string, number> = {};
      const isHidden = typeof document !== 'undefined' && document.hidden;
      const currentlyViewedRoomId = isFamilyChatOpen && !isHidden ? activeChatRoomIdRef.current : null;

      let newestIncoming: (typeof rooms)[number] | null = null;
      let newestIncomingMs = 0;

      for (const room of rooms) {
        const msgMs = parseChatTimestampMs(room.lastMessageAt);
        if (!msgMs) continue;
        nextSigs[room.id] = msgMs;

        const isIncoming = room.lastMessageSenderId !== profileId;
        if (prevSigs && isIncoming) {
          const prevMs = prevSigs[room.id] || 0;
          const isNewArrival = msgMs > prevMs;
          const isViewingThisRoomNow = currentlyViewedRoomId === room.id;
          if (isNewArrival && !isViewingThisRoomNow) {
            // Protect against phone/server clock skew where local lastReadAt may be slightly ahead
            forcedUnreadRoomIdsRef.current.add(room.id);
            if (!mutedSet.has(room.id) && (!newestIncoming || msgMs > newestIncomingMs)) {
              newestIncoming = room;
              newestIncomingMs = msgMs;
            }
          }
        }
        if (currentlyViewedRoomId === room.id) {
          forcedUnreadRoomIdsRef.current.delete(room.id);
        }
      }
      seenLatestMsgSigsRef.current = nextSigs;

      const unread = rooms.reduce((acc, room) => {
        const msgMs = parseChatTimestampMs(room.lastMessageAt);
        if (!msgMs) return acc;
        if (room.lastMessageSenderId === profileId) return acc;
        if (forcedUnreadRoomIdsRef.current.has(room.id)) return acc + 1;
        const lastReadMs = parseChatTimestampMs(readMap[room.id]);
        return msgMs > lastReadMs ? acc + 1 : acc;
      }, 0);

      setUnreadChatCount(unread);
      unreadChatCountRef.current = unread;
      syncAppBadge(unread, profileId);

      if (newestIncoming) {
        const rawPreview = newestIncoming.lastMessageText || '';
        const safePreview = isE2eeCiphertext(rawPreview)
          ? '🔒 یک پیام رمزگذاری‌شده جدید دریافت کردید'
          : rawPreview || 'یک پیام جدید در چت خانواده دارید';
        triggerNewChatMessageNotification(
          newestIncoming.lastMessageSenderName || 'پیام جدید',
          safePreview,
          unread,
          profileId,
          newestIncoming.id
        );
      }
    });
    return () => unsub();
  }, [chatSession?.profile?.id, isFamilyChatOpen]);

  // Subscribe to global section passcode lock status
  useEffect(() => {
    const unsub = subscribeToPasscodeLocks(() => {});
    return () => unsub();
  }, []);

  // Master Features Visibility Configuration
  const [featuresVisibility, setFeaturesVisibility] = useState<FeaturesVisibilityConfig>(() => {
    try {
      const stored = localStorage.getItem('shajareh_features_visibility_v1');
      if (stored) return { ...DEFAULT_FEATURES_VISIBILITY, ...JSON.parse(stored) };
    } catch {}
    return DEFAULT_FEATURES_VISIBILITY;
  });

  // Subscribe to registered chat profiles so MemberDetailModal can display direct-chat icon next to link button
  useEffect(() => {
    if (featuresVisibility.showFamilyChat === false) {
      setChatProfilesList([]);
      return;
    }
    const unsub = subscribeToChatProfiles(setChatProfilesList);
    return () => unsub();
  }, [featuresVisibility.showFamilyChat]);

  const chatProfileByTreeMemberId = useMemo(() => {
    const map = new Map<string, ChatProfile>();
    for (const p of chatProfilesList) {
      if (p.linkedMemberId && p.status !== 'suspended') {
        map.set(p.linkedMemberId, p);
      }
    }
    return map;
  }, [chatProfilesList]);

  useEffect(() => {
    const unsub = subscribeToFeaturesVisibility((cfg) => {
      if (cfg) setFeaturesVisibility(cfg);
    });
    return () => unsub();
  }, []);

  const hasAnyVisibleFeature = useMemo(() => {
    return Boolean(
      featuresVisibility.showTraditionalLeafTree !== false ||
      featuresVisibility.showKinshipCalculator !== false ||
      featuresVisibility.showReunionHub !== false ||
      featuresVisibility.showLineageScroll !== false ||
      featuresVisibility.showGuestContribution !== false ||
      featuresVisibility.showFacialResemblance !== false ||
      featuresVisibility.showPhotoRestoration !== false ||
      featuresVisibility.showShafiiInheritance !== false ||
      featuresVisibility.showKarianCemetery !== false ||
      featuresVisibility.showQuranGathering !== false ||
      featuresVisibility.showCharityFund !== false ||
      featuresVisibility.showCommunityAds !== false
    );
  }, [featuresVisibility]);

  useEffect(() => {
    const canTree = featuresVisibility.showFamilyTree !== false;
    const canReports = featuresVisibility.showReportsTab !== false;
    const canDocuments = featuresVisibility.showDocumentsTab !== false && canReports;
    const canAbout = featuresVisibility.showAboutTab !== false;

    const isInvalidTab =
      (activeTab === 'tree' && !canTree) ||
      ((activeTab === 'reports' || activeTab === 'stats' || activeTab === 'timeline') && !canReports) ||
      (activeTab === 'documents' && !canDocuments) ||
      (activeTab === 'about' && !canAbout);

    if (isInvalidTab) {
      if (canTree) setActiveTab('tree');
      else if (canReports) setActiveTab('reports');
      else if (canDocuments) setActiveTab('documents');
      else if (canAbout) setActiveTab('about');
      else setActiveTab('management');
    }
  }, [activeTab, featuresVisibility]);

  // Active Quran Gathering Session + Reports Archive (همگام‌سازی زنده نشست هفتگی محفل قرآن با آرشیو)
  const [rawQuranSession, setRawQuranSession] = useState<QuranGatheringSession>(() => {
    try {
      const cached = localStorage.getItem('shajareh_quran_session_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (
          !parsed.hostName ||
          parsed.hostName.trim() === 'حاج عبدالحمید صدیقی' ||
          parsed.hostName.includes('اعلام به زودی')
        ) {
          parsed.hostName = '';
          parsed.hostPhone = '';
          parsed.location = '';
          parsed.dateStr = '';
          parsed.timeStr = '';
        }
        return { ...DEFAULT_QURAN_SESSION, ...parsed };
      }
    } catch {}
    return DEFAULT_QURAN_SESSION;
  });
  const [quranReportsArchive, setQuranReportsArchive] = useState<QuranSessionReportRecord[]>([]);
  const lastReconciledQuranSigRef = useRef<string>('');

  const activeQuranSession = useMemo(() => {
    return reconcileQuranSessionWithArchive(rawQuranSession, quranReportsArchive).session;
  }, [rawQuranSession, quranReportsArchive]);

  useEffect(() => {
    const unsubSession = subscribeToQuranSession((sess) => {
      if (sess) setRawQuranSession(sess);
    });
    const unsubReports = subscribeToQuranSessionReports((reports) => {
      setQuranReportsArchive(Array.isArray(reports) ? reports : []);
    });
    return () => {
      unsubSession();
      unsubReports();
    };
  }, []);

  useEffect(() => {
    if (quranReportsArchive.length === 0) return;
    const { session: reconciled, changed } = reconcileQuranSessionWithArchive(rawQuranSession, quranReportsArchive);
    if (!changed) return;
    const sig = `${reconciled.sessionNumber}-${reconciled.startPage}-${Boolean(reconciled.isFinished)}`;
    if (lastReconciledQuranSigRef.current === sig) return;
    lastReconciledQuranSigRef.current = sig;
    setRawQuranSession(reconciled);
  }, [rawQuranSession, quranReportsArchive]);

  // Wednesday Floating Gathering Reminder Modal (ماژول شناور چهارشنبه)
  const [isWednesdayModalOpen, setIsWednesdayModalOpen] = useState(
    initialParsedRoute.openModal === 'wednesday'
  );

  // Keep browser address bar synchronized with active section, sub-tab, modal, and member
  const activeOpenModal: FeatureModalRoute | null = isCharityFundOpen
    ? 'charity'
    : isCommunityAdsOpen
    ? 'ads'
    : isFamilyChatOpen
    ? 'chat'
    : isQuranGatheringOpen
    ? 'quran'
    : isReunionModalOpen
    ? 'reunion'
    : isKarianCemeteryOpen
    ? 'cemetery'
    : isTraditionalLeafTreeOpen
    ? 'leaf-tree'
    : isFacialResemblanceOpen
    ? 'resemblance'
    : isKinshipModalOpen
    ? 'kinship'
    : isShafiiInheritanceOpen
    ? 'inheritance'
    : isPhotoRestorationOpen
    ? 'photo-restore'
    : isGuestContributionOpen
    ? 'contribute'
    : isHeritageCardModalOpen
    ? 'heritage-card'
    : isAdvancedSearchOpen
    ? 'search'
    : isThemeSettingsOpen
    ? 'theme'
    : isAccessibilityOpen
    ? 'accessibility'
    : isShortcutsModalOpen
    ? 'shortcuts'
    : isWednesdayModalOpen
    ? 'wednesday'
    : isPWAInstallOpen
    ? 'install'
    : isOfflineUpdateModalOpen
    ? 'offline-update'
    : null;

  const activeModalMemberId =
    activeOpenModal === 'cemetery'
      ? cemeteryInitialMemberId
      : activeOpenModal === 'leaf-tree'
      ? traditionalLeafInitialMemberId
      : activeOpenModal === 'photo-restore'
      ? photoRestorationMemberId
      : activeOpenModal === 'inheritance'
      ? inheritanceDeceasedMemberId
      : activeOpenModal === 'contribute'
      ? contributionInitialMemberId
      : null;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isPrivacyLocked = (m: FamilyMember) =>
      isFemaleMemberLocked(m, members, isGenderPrivacyUnlocked());
    const initialResolvedMemberId = initialParsedRoute.memberId
      ? resolveMemberIdFromParam(initialParsedRoute.memberId, members, isPrivacyLocked)
      : null;

    const hasPendingDrawerOpenForDeepLink = Boolean(
      !activeOpenModal &&
        !isDetailDrawerOpen &&
        selectedMemberId &&
        members[selectedMemberId] &&
        initialResolvedMemberId === selectedMemberId &&
        !hasPerformedInitialUrlSyncRef.current
    );
    const hasPendingMemberLookup = Boolean(
      pendingDeepLinkMemberIdRef.current ||
        hasPendingDrawerOpenForDeepLink ||
        ((initialParsedRoute.memberId ||
          initialParsedRoute.targetMemberId ||
          initialParsedRoute.ancestorId ||
          initialParsedRoute.descendantId) &&
          !hasInitializedSelectionRef.current &&
          Object.keys(members).length === 0)
    );
    if (hasPendingMemberLookup) return;

    const selectedMemberSlug =
      selectedMemberId && members[selectedMemberId]
        ? buildMemberSlug(members[selectedMemberId], members, isPrivacyLocked)
        : null;

    const targetRelativeUrl = buildAppRouteUrl({
      activeTab,
      reportsSubTab,
      adminSubTab: adminSubTab || 'health',
      openModal: activeOpenModal,
      charityTab: charityFundInitialTab,
      quranTab: quranGatheringInitialTab,
      reunionTab: reunionInitialTab,
      selectedMemberId,
      selectedMemberSlug,
      isDetailDrawerOpen,
      hasValidSelectedMember: Boolean(selectedMemberId && members[selectedMemberId]),
      searchQuery: initialSearchQuery,
      modalMemberId: activeModalMemberId,
      resemblanceAncestorId: resemblanceInitialAncestorId,
      resemblanceDescendantId: resemblanceInitialDescendantId,
      adId: communityAdsInitialAdId,
    });

    const currentRelativeUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (isApplyingPopStateRef.current) {
      isApplyingPopStateRef.current = false;
      lastSyncedRelativeUrlRef.current = targetRelativeUrl;
      hasPerformedInitialUrlSyncRef.current = true;
      return;
    }

    if (targetRelativeUrl === currentRelativeUrl) {
      lastSyncedRelativeUrlRef.current = targetRelativeUrl;
      hasPerformedInitialUrlSyncRef.current = true;
      return;
    }

    if (!hasPerformedInitialUrlSyncRef.current) {
      hasPerformedInitialUrlSyncRef.current = true;
      lastSyncedRelativeUrlRef.current = targetRelativeUrl;
      window.history.replaceState(null, '', targetRelativeUrl);
      return;
    }

    if (lastSyncedRelativeUrlRef.current !== targetRelativeUrl) {
      lastSyncedRelativeUrlRef.current = targetRelativeUrl;
      window.history.pushState(null, '', targetRelativeUrl);
    }
  }, [
    activeTab,
    reportsSubTab,
    adminSubTab,
    activeOpenModal,
    charityFundInitialTab,
    quranGatheringInitialTab,
    reunionInitialTab,
    selectedMemberId,
    isDetailDrawerOpen,
    members,
    initialSearchQuery,
    activeModalMemberId,
    resemblanceInitialAncestorId,
    resemblanceInitialDescendantId,
    communityAdsInitialAdId,
    initialParsedRoute,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const parsed = parseAppRouteFromLocation();
      isApplyingPopStateRef.current = true;

      setActiveTab(parsed.activeTab);
      setReportsSubTab(parsed.reportsSubTab);
      if (parsed.adminSubTab) {
        setAdminSubTab(parsed.adminSubTab);
      }

      setIsCharityFundOpen(parsed.openModal === 'charity');
      setCharityFundInitialTab(parsed.charityTab);

      setIsCommunityAdsOpen(parsed.openModal === 'ads');
      setCommunityAdsInitialAdId(parsed.openModal === 'ads' ? parsed.adId : null);

      setIsFamilyChatOpen(parsed.openModal === 'chat');

      setIsQuranGatheringOpen(parsed.openModal === 'quran');
      setQuranGatheringInitialTab(parsed.quranTab);

      setIsReunionModalOpen(parsed.openModal === 'reunion');
      setReunionInitialTab(parsed.reunionTab);

      setIsKarianCemeteryOpen(parsed.openModal === 'cemetery');
      setCemeteryInitialMemberId(parsed.openModal === 'cemetery' ? parsed.targetMemberId : null);

      setIsTraditionalLeafTreeOpen(parsed.openModal === 'leaf-tree');
      setTraditionalLeafInitialMemberId(parsed.openModal === 'leaf-tree' ? parsed.targetMemberId : null);

      setIsFacialResemblanceOpen(parsed.openModal === 'resemblance');
      setResemblanceInitialAncestorId(parsed.openModal === 'resemblance' ? parsed.ancestorId : null);
      setResemblanceInitialDescendantId(parsed.openModal === 'resemblance' ? parsed.descendantId : null);

      setIsKinshipModalOpen(parsed.openModal === 'kinship');

      setIsShafiiInheritanceOpen(parsed.openModal === 'inheritance');
      setInheritanceDeceasedMemberId(parsed.openModal === 'inheritance' ? parsed.targetMemberId : null);

      setIsPhotoRestorationOpen(parsed.openModal === 'photo-restore');
      setPhotoRestorationMemberId(parsed.openModal === 'photo-restore' ? parsed.targetMemberId : null);

      setIsGuestContributionOpen(parsed.openModal === 'contribute');
      setContributionInitialMemberId(parsed.openModal === 'contribute' ? parsed.targetMemberId : null);

      setIsHeritageCardModalOpen(parsed.openModal === 'heritage-card');
      setIsAdvancedSearchOpen(parsed.openModal === 'search');
      setInitialSearchQuery(parsed.openModal === 'search' ? parsed.searchQuery : '');
      setIsThemeSettingsOpen(parsed.openModal === 'theme');
      setIsAccessibilityOpen(parsed.openModal === 'accessibility');
      setIsShortcutsModalOpen(parsed.openModal === 'shortcuts');
      setIsWednesdayModalOpen(parsed.openModal === 'wednesday');
      setIsPWAInstallOpen(parsed.openModal === 'install');
      setIsOfflineUpdateModalOpen(parsed.openModal === 'offline-update');

      const resolvedPopMemberId = parsed.memberId
        ? resolveMemberIdFromParam(parsed.memberId, members, (m) =>
            isFemaleMemberLocked(m, members, isGenderPrivacyUnlocked())
          )
        : null;
      if (!parsed.openModal && resolvedPopMemberId && members[resolvedPopMemberId]) {
        pendingDeepLinkMemberIdRef.current = null;
        setSelectedMemberId(resolvedPopMemberId);
        setIsDetailDrawerOpen(true);
      } else if (!parsed.memberId) {
        pendingDeepLinkMemberIdRef.current = null;
        setIsDetailDrawerOpen(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [members]);

  const handleReportsSubTabChange = useCallback(
    (nextSubTab: ReportsSubTab) => {
      setReportsSubTab(nextSubTab);
      setActiveTab((prev) => {
        if ((prev === 'documents' || prev === 'stats' || prev === 'timeline') && nextSubTab !== prev) {
          return 'reports';
        }
        return prev;
      });
    },
    []
  );
  useEffect(() => {
    try {
      const today = new Date();
      // In JS: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
      const isWednesday = today.getDay() === 3;
      const todayStr = today.toISOString().slice(0, 10);
      const dismissed = localStorage.getItem('shajareh_dismissed_wednesday_notice');
      if (isWednesday && dismissed !== todayStr && featuresVisibility.showQuranGathering) {
        const timer = setTimeout(() => {
          setIsWednesdayModalOpen(true);
        }, 1200);
        return () => clearTimeout(timer);
      }
    } catch {}
  }, [featuresVisibility.showQuranGathering]);

  const handleOpenReunionHub = (tab: 'hub' | 'settings' = 'hub') => {
    setReunionInitialTab(tab);
    setIsReunionModalOpen(true);
  };
  const [isFeaturesMenuOpen, setIsFeaturesMenuOpen] = useState(false);
  const featuresMenuRef = useRef<HTMLDivElement>(null);
  const [isDisplayMenuOpen, setIsDisplayMenuOpen] = useState(false);
  const displayMenuRef = useRef<HTMLDivElement>(null);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  // Close header dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (featuresMenuRef.current && !featuresMenuRef.current.contains(target)) {
        setIsFeaturesMenuOpen(false);
      }
      if (displayMenuRef.current && !displayMenuRef.current.contains(target)) {
        setIsDisplayMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(target)) {
        setIsLangMenuOpen(false);
      }
    };
    if (isFeaturesMenuOpen || isDisplayMenuOpen || isLangMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isFeaturesMenuOpen, isDisplayMenuOpen, isLangMenuOpen]);

  // Global Keyboard Shortcuts (K = Kinship, ? = Shortcuts Guide, / = Search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') {
        return;
      }

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        if (featuresVisibility.showThemeAndAccessibilityControls !== false) {
          e.preventDefault();
          setIsShortcutsModalOpen(true);
        }
      } else if (e.key === '/') {
        if (featuresVisibility.showAdvancedSearch !== false) {
          e.preventDefault();
          setIsAdvancedSearchOpen(true);
        }
      } else if (e.key === 'k' || e.key === 'K') {
        if (featuresVisibility.showKinshipCalculator !== false) {
          e.preventDefault();
          openKinshipCalculator(isDetailDrawerOpen && selectedMemberId ? selectedMemberId : null);
        }
      } else if (e.key === 't' || e.key === 'T') {
        if (featuresVisibility.showTraditionalLeafTree !== false) {
          e.preventDefault();
          setTraditionalLeafInitialMemberId(selectedMemberId || null);
          setIsTraditionalLeafTreeOpen(true);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedMemberId, isDetailDrawerOpen, featuresVisibility, openKinshipCalculator]);

  // User Change Proposals State & Realtime Subscription & Audit Log History
  const [pendingProposals, setPendingProposals] = useState<ChangeProposal[]>([]);
  const [proposalsHistory, setProposalsHistory] = useState<ChangeProposal[]>(() => {
    try {
      const saved = localStorage.getItem('shajareh_audit_log');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [userNotice, setUserNotice] = useState<{ title: string; message: string; type?: 'info' | 'success' | 'warning'; whatsappText?: string } | null>(null);

  useEffect(() => {
    if (!isAdminAuthenticated) {
      setIsProposalsListenerReady(true);
      setPendingProposals([]);
      return;
    }
    const unsub = subscribeToProposals((pendingList, historyList) => {
      setIsProposalsListenerReady(true);
      setPendingProposals(pendingList || []);
      if (historyList && historyList.length > 0) {
        setProposalsHistory(historyList);
        try {
          localStorage.setItem('shajareh_audit_log', JSON.stringify(historyList));
        } catch (e) {}
      }
    });
    return () => unsub();
  }, [isAdminAuthenticated]);

  const handleRefreshProposals = async () => {
    if (!isAdminAuthenticated) return;
    await refreshProposalsNow(true);
  };

  useEffect(() => {
    if (isAdminAuthenticated && activeTab === 'management') {
      void refreshProposalsNow(true);
    }
  }, [isAdminAuthenticated, activeTab]);

  const handleApproveProposal = async (proposal: ChangeProposal) => {
    const ok = await approveProposal(proposal);
    if (ok) {
      if (proposal.memberId) {
        setGuestEdits((prev) => {
          const next = { ...prev };
          delete next[proposal.memberId];
          return next;
        });
      }

      // Update local state directly (including batchUpdates)
      if (proposal.type === 'add' || proposal.type === 'edit') {
        const updates: Record<string, FamilyMember> = {};
        if (proposal.batchUpdates && typeof proposal.batchUpdates === 'object') {
          Object.entries(proposal.batchUpdates).forEach(([id, m]) => {
            if (m && (m.id || id)) updates[m.id || id] = { ...m, id: m.id || id };
          });
        }
        if (proposal.proposedData && (proposal.proposedData as FamilyMember).id) {
          const m = proposal.proposedData as FamilyMember;
          updates[m.id] = m;
        }
        const updateIds = Object.keys(updates);
        if (updateIds.length > 0) {
          healDeletedManifestIds(updateIds);
          setGuestEdits((prev) => {
            const next = { ...prev };
            updateIds.forEach((id) => delete next[id]);
            return next;
          });
          setRemoteMembers((prev) => {
            const next = { ...prev, ...updates };
            try {
              localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(next));
            } catch {}
            saveOfflineMembersSnapshot(next, 'local')
              .then((vaultMeta) => setOfflineVaultMeta(vaultMeta))
              .catch(() => {});
            return next;
          });
        }
      } else if (proposal.type === 'delete' && proposal.memberId) {
        setDeletedMemberIds((prev) => {
          const next = new Set(prev);
          next.add(proposal.memberId!);
          try {
            localStorage.setItem(DELETED_MEMBERS_KEY, JSON.stringify(Array.from(next)));
          } catch {}
          return next;
        });
        saveDeletedMemberIdsToFirestore([proposal.memberId]).catch(() => {});
        setRemoteMembers((prev) => {
          const next = { ...prev };
          delete next[proposal.memberId!];
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(next));
          } catch {}
          saveOfflineMembersSnapshot(next, 'local')
            .then((vaultMeta) => setOfflineVaultMeta(vaultMeta))
            .catch(() => {});
          return next;
        });
      }

      void refreshProposalsNow(true);
      const proposalTargetMember =
        (proposal.proposedData as FamilyMember | undefined) ||
        (proposal.previousData as FamilyMember | undefined) ||
        (proposal.memberId ? members[proposal.memberId] : undefined);
      const displayProposalName = proposalTargetMember
        ? getDisplayMemberName(proposalTargetMember, members, isGenderPrivacyUnlocked(), language)
        : proposal.memberName
        ? getLocalizedText(proposal.memberName, language)
        : tr('عضو', 'العضو', 'Member');
      setUserNotice({
        title: tr('تأیید و انتشار تغییرات', 'اعتماد التغييرات ونشرها', 'Changes Approved & Published'),
        message: tr(
          `تغییرات مربوط به ${displayProposalName} با موفقیت تأیید شد و در شجره‌نامه سراسری تمامی کاربران اعمال گردید.`,
          `تم اعتماد التغييرات الخاصة بـ ${displayProposalName} بنجاح وتطبيقها في شجرة العائلة لجميع المستخدمين.`,
          `Changes for ${displayProposalName} were approved and published across the family tree for all users.`
        ),
        type: 'success',
      });
    }
  };

  const handleApproveAllProposals = async () => {
    if (pendingProposals.length === 0) return;
    setSyncToast({
      text: tr(
        'در حال تأیید و انتشار دسته‌جمعی تمامی درخواست‌ها...',
        'جاري اعتماد ونشر جميع الطلبات دفعة واحدة...',
        'Approving and publishing all pending proposals...'
      ),
      type: 'loading',
    });
    try {
      const targetProposals = [...pendingProposals];
      const res = await approveAllProposals(targetProposals);
      if (res.success) {
        const addedOrEdited: Record<string, FamilyMember> = {};
        const newlyDeletedIds: string[] = [];
        for (const prop of targetProposals) {
          if (prop.type === 'add' || prop.type === 'edit') {
            if (prop.batchUpdates && typeof prop.batchUpdates === 'object') {
              Object.entries(prop.batchUpdates).forEach(([id, m]) => {
                if (m && (m.id || id)) addedOrEdited[m.id || id] = { ...m, id: m.id || id };
              });
            }
            if (prop.proposedData && (prop.proposedData as FamilyMember).id) {
              const pm = prop.proposedData as FamilyMember;
              addedOrEdited[pm.id] = pm;
            }
          } else if (prop.type === 'delete' && prop.memberId) {
            newlyDeletedIds.push(prop.memberId);
          }
        }
        const upIds = Object.keys(addedOrEdited);
        if (upIds.length > 0) healDeletedManifestIds(upIds);
        if (newlyDeletedIds.length > 0) {
          setDeletedMemberIds((prev) => {
            const next = new Set(prev);
            newlyDeletedIds.forEach((id) => next.add(id));
            try {
              localStorage.setItem(DELETED_MEMBERS_KEY, JSON.stringify(Array.from(next)));
            } catch {}
            return next;
          });
          saveDeletedMemberIdsToFirestore(newlyDeletedIds).catch(() => {});
        }
        if (upIds.length > 0 || newlyDeletedIds.length > 0) {
          setRemoteMembers((prev) => {
            const next = { ...prev, ...addedOrEdited };
            newlyDeletedIds.forEach((id) => delete next[id]);
            try {
              localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(next));
            } catch {}
            saveOfflineMembersSnapshot(next, 'local')
              .then((vaultMeta) => setOfflineVaultMeta(vaultMeta))
              .catch(() => {});
            return next;
          });
        }
        setGuestEdits({});
        setIsCloudSynced(true);
        void refreshProposalsNow(true);
        setSyncToast({ text: res.message, type: 'success' });
        setUserNotice({
          title: tr('تأیید و انتشار یک‌کلیکی', 'الاعتماد والنشر بنقرة واحدة', 'One-Click Approve & Publish'),
          message: res.message,
          type: 'success',
        });
      } else {
        setSyncToast({ text: res.message, type: 'error' });
      }
    } catch (e: any) {
      console.error('Approve all proposals error:', e);
      setSyncToast({
        text: tr(
          'خطا در انتشار دسته‌جمعی درخواست‌ها.',
          'خطأ أثناء نشر الطلبات دفعة واحدة.',
          'Error publishing proposals in batch.'
        ),
        type: 'error',
      });
    }
    setTimeout(() => {
      setSyncToast(null);
    }, 4500);
  };

  const handleOneClickPublish = async () => {
    setSyncToast({
      text: tr(
        'در حال انتشار یک‌کلیکی تمامی اطلاعات و تغییرات در دیتابیس ابری...',
        'جاري نشر جميع البيانات والتغييرات في السحابة بنقرة واحدة...',
        'Publishing all updates to the cloud database...'
      ),
      type: 'loading',
    });
    try {
      const targetProposals = [...pendingProposals];
      const res = await oneClickPublishAll(members, targetProposals);
      if (res.success) {
        setRemoteMembers((prev) => {
          const next = { ...prev, ...members };
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(next));
          } catch {}
          return next;
        });
        setGuestEdits({});
        setIsCloudSynced(true);
        void refreshProposalsNow(true);
        setSyncToast({ text: res.message, type: 'success' });
        setUserNotice({
          title: tr('انتشار یک‌کلیکی موفق', 'تم النشر بنقرة واحدة بنجاح', 'One-Click Publish Successful'),
          message: res.message,
          type: 'success',
        });
      } else {
        setSyncToast({ text: res.message, type: 'error' });
      }
    } catch (e: any) {
      console.error('One click publish error:', e);
      setSyncToast({
        text: tr(
          'خطا در انتشار یک‌کلیکی.',
          'خطأ أثناء النشر بنقرة واحدة.',
          'Error during one-click publish.'
        ),
        type: 'error',
      });
    }
    setTimeout(() => {
      setSyncToast(null);
    }, 4500);
  };

  const handleRejectProposal = async (proposalId: string) => {
    const ok = await rejectProposal(proposalId);
    if (ok) {
      void refreshProposalsNow(true);
      setUserNotice({
        title: tr('رد درخواست', 'رفض الطلب', 'Proposal Rejected'),
        message: tr(
          'درخواست تغییر پیشنهادی کاربر با موفقیت رد گردید.',
          'تم رفض طلب التعديل المقترح من المستخدم بنجاح.',
          'The proposed change request has been rejected.'
        ),
        type: 'info',
      });
    }
  };

  // Global Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept typing in inputs
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        setIsAdvancedSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsAdvancedSearchOpen(false);
        setIsAccessibilityOpen(false);
        setIsPWAInstallOpen(false);
        setIsDetailDrawerOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Admin Security Guard Modal state
  const [isAdminAuthModalOpen, setIsAdminAuthModalOpen] = useState(false);
  const [adminAuthRequiredRole, setAdminAuthRequiredRole] = useState<'editor' | 'super'>('editor');
  const [pendingAdminAction, setPendingAdminAction] = useState<(() => void) | null>(null);

  const withAdminAuth = (action: () => void, requiredRole: 'editor' | 'super' = 'editor') => {
    const isAuthorized = requiredRole === 'super' ? isSuperAdmin : isAdminAuthenticated;
    if (isAuthorized) {
      action();
    } else if (requiredRole === 'editor' && !isSectionPasscodeRequired('editor')) {
      setAdminRole('editor');
      try {
        localStorage.setItem('shajareh_admin_role', 'editor');
        sessionStorage.setItem('shajareh_admin_role', 'editor');
        localStorage.setItem('shajareh_admin_authenticated', 'true');
        sessionStorage.setItem('shajareh_admin_authenticated', 'true');
      } catch {}
      action();
    } else {
      setAdminAuthRequiredRole(requiredRole);
      setPendingAdminAction(() => action);
      setIsAdminAuthModalOpen(true);
    }
  };

  const handleAdminAuthSuccess = (role: 'super' | 'editor' = 'editor') => {
    setAdminRole(role);
    try {
      localStorage.setItem('shajareh_admin_role', role);
      sessionStorage.setItem('shajareh_admin_role', role);
      localStorage.setItem('shajareh_admin_authenticated', 'true');
      sessionStorage.setItem('shajareh_admin_authenticated', 'true');
    } catch {}
    setIsAdminAuthModalOpen(false);
    if (pendingAdminAction) {
      pendingAdminAction();
      setPendingAdminAction(null);
    }
  };

  const handleOpenManagementTab = () => {
    withAdminAuth(() => {
      setActiveTab('management');
    });
  };

  const handleProtectedAddMember = () => {
    // Both admins (direct save) and regular users (proposal submission) use AddEditMemberModal cleanly
    setEditMember(null);
    setRelativeOf(null);
    setIsAddEditOpen(true);
  };

  const handleProtectedEditMember = (member: FamilyMember) => {
    // Admin edits save directly; regular users submit a pending change proposal for admin approval
    setEditMember(member);
    setRelativeOf(null);
    setIsAddEditOpen(true);
  };

  const handleProtectedDeleteMember = (id: string) => {
    if (isAdminAuthenticated) {
      handleDeleteMember(id);
      return;
    }
    const target = members[id];
    const displayTarget = target
      ? getDisplayMemberName(target, members, isGenderPrivacyUnlocked(), language)
      : tr('این عضو', 'هذا العضو', 'this member');
    setPendingConfirmDialog({
      title: tr('ارسال درخواست حذف عضو به مدیر', 'إرسال طلب حذف العضو إلى المدير', 'Submit Member Deletion Request'),
      message: tr(
        `شما در حالت کاربر هستید؛ با تأیید این گزینه، درخواست حذف «${displayTarget}» به پنل مدیریت ارسال می‌شود و پس از تأیید مدیر در شجره‌نامه اصلی اعمال خواهد شد.`,
        `أنت في وضع المستخدم؛ عند التأكيد سيتم إرسال طلب حذف «${displayTarget}» إلى لوحة الإدارة ولن يُحذف عالمياً حتى يوافق المدير.`,
        `You are submitting a deletion proposal for "${displayTarget}". It will only apply globally after the admin approves it.`
      ),
      confirmLabel: tr('ارسال درخواست حذف به مدیر', 'إرسال طلب الحذف للمدير', 'Send Delete Request'),
      variant: 'danger',
      onConfirm: () => {
        void handleDeleteMember(id);
      },
    });
  };

  const handleProtectedAddRelative = (memberId: string, type: 'father' | 'mother' | 'spouse' | 'child') => {
    // Both admins (direct add) and regular users (pending add proposal) use AddEditMemberModal
    handleAddRelative(memberId, type);
  };

  // Hidden members state (managed across views & synced globally when updated by Admin)
  const [hiddenMemberIds, setHiddenMemberIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('shajareh_hidden_member_ids_v1');
      if (saved) {
        const arr = JSON.parse(saved);
        if (Array.isArray(arr)) return new Set(arr.filter(Boolean).map(String));
      }
    } catch {}
    return new Set();
  });

  const handleToggleHideMember = (id: string) => {
    const next = new Set(hiddenMemberIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setHiddenMemberIds(next);
    const arr = Array.from(next);
    try {
      localStorage.setItem('shajareh_hidden_member_ids_v1', JSON.stringify(arr));
    } catch {}
    if (isAdminAuthenticatedRef.current) {
      void handleUpdateSetting({ hiddenMemberIds: arr });
    }
  };

  const handleUnhideAllMembers = () => {
    setHiddenMemberIds(new Set());
    try {
      localStorage.setItem('shajareh_hidden_member_ids_v1', '[]');
    } catch {}
    if (isAdminAuthenticatedRef.current) {
      void handleUpdateSetting({ hiddenMemberIds: [] });
    }
  };

  const selectedMember = selectedMemberId ? members[selectedMemberId] : null;

  // 4. Save/Update Member Handler (using Map-based isolation for bidirectional marriage links, polyandry/polygyny stability, and zero circular references)
  const handleSaveMember = async (
    savedMember: FamilyMember,
    connection?: { memberId: string; type: 'father' | 'mother' | 'spouse' | 'child' },
    extraMembersToCreate?: FamilyMember[],
    proposalMeta?: { authorName?: string; authorMemberId?: string; clientNote?: string },
    childSeparationUpdates?: Record<string, boolean | string>
  ) => {
    const isEditing = Boolean(editMember || members[savedMember.id]);
    const previousData = editMember || members[savedMember.id] || null;

    // Logical Map for managing all marital states and member updates in complete isolation
    const memberMap = new Map<string, FamilyMember>();

    // Helper: Safely retrieve and clone member from map or current state
    const getMember = (id: string): FamilyMember | null => {
      if (!id) return null;
      if (memberMap.has(id)) {
        return memberMap.get(id)!;
      }
      const existing = members[id];
      if (existing) {
        const cleanExistingSpouseIds = Array.isArray(existing.spouseIds)
          ? existing.spouseIds.filter((sid) => sid && sid !== existing.id)
          : existing.spouseId && existing.spouseId !== existing.id
          ? [existing.spouseId]
          : [];
        const cleanExistingDivorcedIds = Array.isArray(existing.divorcedSpouseIds)
          ? existing.divorcedSpouseIds.filter((sid) => sid && cleanExistingSpouseIds.includes(sid))
          : undefined;
        const preservedPrimarySpouse =
          existing.spouseId && cleanExistingSpouseIds.includes(existing.spouseId)
            ? existing.spouseId
            : cleanExistingSpouseIds.find((sid) => !(cleanExistingDivorcedIds || []).includes(sid)) || cleanExistingSpouseIds[0];
        const clone: FamilyMember = {
          ...existing,
          spouseIds: cleanExistingSpouseIds,
          spouseId: preservedPrimarySpouse || undefined,
          divorcedSpouseIds: cleanExistingDivorcedIds && cleanExistingDivorcedIds.length > 0 ? cleanExistingDivorcedIds : undefined,
        };
        memberMap.set(id, clone);
        return clone;
      }
      return null;
    };

    // Helper: Register/Put a sanitized member into memberMap
    const putMember = (mem: FamilyMember): FamilyMember => {
      const sIds = new Set<string>();
      if (mem.spouseId && mem.spouseId !== mem.id) sIds.add(mem.spouseId);
      if (Array.isArray(mem.spouseIds)) {
        mem.spouseIds.forEach((sid) => {
          if (sid && sid !== mem.id) sIds.add(sid);
        });
      }
      const cleanSpouseIds = Array.from(sIds);
      const primarySpouseId = mem.spouseId && cleanSpouseIds.includes(mem.spouseId)
        ? mem.spouseId
        : cleanSpouseIds[0] || undefined;
      const cleanDivorcedSpouseIds = Array.isArray(mem.divorcedSpouseIds)
        ? mem.divorcedSpouseIds.filter((sid) => sid && cleanSpouseIds.includes(sid))
        : undefined;

      const sanitized: FamilyMember = {
        ...mem,
        spouseIds: cleanSpouseIds,
        spouseId: primarySpouseId,
        divorcedSpouseIds: cleanDivorcedSpouseIds && cleanDivorcedSpouseIds.length > 0 ? cleanDivorcedSpouseIds : undefined,
        fatherId: mem.fatherId === mem.id ? undefined : mem.fatherId,
        motherId: mem.motherId === mem.id ? undefined : mem.motherId,
      };
      memberMap.set(mem.id, sanitized);
      return sanitized;
    };

    // Helper: Bidirectional Symmetrical Marriage Link between two members (Strictly isolates polyandry/polygyny pairs)
    const linkSpousePair = (idA: string, idB: string) => {
      if (!idA || !idB || idA === idB) return; // Prevent self-referential marriages

      const memA = getMember(idA);
      const memB = getMember(idB);

      if (memA) {
        const setA = new Set<string>(memA.spouseIds || []);
        if (memA.spouseId) setA.add(memA.spouseId);
        setA.add(idB);
        setA.delete(idA); // Prevent self-reference
        memA.spouseIds = Array.from(setA);
        if (!memA.spouseId || !setA.has(memA.spouseId)) {
          memA.spouseId = memA.spouseIds[0] || idB;
        }
        memberMap.set(memA.id, memA);
      }

      if (memB) {
        const setB = new Set<string>(memB.spouseIds || []);
        if (memB.spouseId) setB.add(memB.spouseId);
        setB.add(idA);
        setB.delete(idB); // Prevent self-reference
        memB.spouseIds = Array.from(setB);
        if (!memB.spouseId || !setB.has(memB.spouseId)) {
          memB.spouseId = memB.spouseIds[0] || idA;
        }
        memberMap.set(memB.id, memB);
      }
    };

    // Helper: Bidirectional Divorce / Unlink between two members
    const unlinkSpousePair = (idA: string, idB: string) => {
      if (!idA || !idB) return;

      const memA = getMember(idA);
      if (memA) {
        const setA = new Set<string>(memA.spouseIds || []);
        setA.delete(idB);
        setA.delete(idA);
        memA.spouseIds = Array.from(setA);
        if (memA.spouseId === idB || !setA.has(memA.spouseId || '')) {
          memA.spouseId = memA.spouseIds[0] || undefined;
        }
        if (memA.divorcedSpouseIds) {
          memA.divorcedSpouseIds = memA.divorcedSpouseIds.filter((sid) => sid !== idB);
        }
        memberMap.set(memA.id, memA);
      }

      const memB = getMember(idB);
      if (memB) {
        const setB = new Set<string>(memB.spouseIds || []);
        setB.delete(idA);
        setB.delete(idB);
        memB.spouseIds = Array.from(setB);
        if (memB.spouseId === idA || !setB.has(memB.spouseId || '')) {
          memB.spouseId = memB.spouseIds[0] || undefined;
        }
        if (memB.divorcedSpouseIds) {
          memB.divorcedSpouseIds = memB.divorcedSpouseIds.filter((sid) => sid !== idA);
        }
        memberMap.set(memB.id, memB);
      }
    };

    // 1. Seed saved primary member into memberMap
    const primaryMember = putMember(savedMember);

    // 2. Incorporate extra members created in modal (e.g. custom Mother or Spouse)
    if (extraMembersToCreate && extraMembersToCreate.length > 0) {
      for (const extraMem of extraMembersToCreate) {
        putMember(extraMem);
        // If extraMem was designated as a spouse for primaryMember
        const isDesignatedSpouse =
          extraMem.spouseId === primaryMember.id ||
          (Array.isArray(extraMem.spouseIds) && extraMem.spouseIds.includes(primaryMember.id)) ||
          (Array.isArray(savedMember.spouseIds) && savedMember.spouseIds.includes(extraMem.id)) ||
          savedMember.spouseId === extraMem.id;

        if (isDesignatedSpouse) {
          linkSpousePair(primaryMember.id, extraMem.id);
        }
      }
    }

    // 3. Process relationship connection (father, mother, spouse, child)
    if (connection && connection.memberId) {
      const hostId = connection.memberId;
      const host = getMember(hostId);

      if (host) {
        if (connection.type === 'father') {
          host.fatherId = primaryMember.id;
          memberMap.set(host.id, host);
          if (host.motherId) {
            linkSpousePair(primaryMember.id, host.motherId);
          }
          // Auto-link father to other siblings with same mother ONLY when mother does not have multiple spouses and sibling isn't detached
          const hostMother = host.motherId ? getMember(host.motherId) : null;
          const motherSpouseCount = hostMother?.spouseIds?.length || (hostMother?.spouseId ? 1 : 0);
          if (host.motherId && motherSpouseCount <= 1) {
            (Object.values(members) as FamilyMember[]).forEach((m: FamilyMember) => {
              if (m.motherId === host.motherId && !m.fatherId && !m.isNotFromSpouse && m.id !== primaryMember.id) {
                const sibling = getMember(m.id);
                if (sibling) {
                  sibling.fatherId = primaryMember.id;
                  memberMap.set(sibling.id, sibling);
                }
              }
            });
          }
        } else if (connection.type === 'mother') {
          host.motherId = primaryMember.id;
          memberMap.set(host.id, host);
          if (host.fatherId) {
            linkSpousePair(primaryMember.id, host.fatherId);
          }
          // Auto-link mother to other siblings with same father ONLY when father does not have multiple spouses and sibling isn't detached
          const hostFather = host.fatherId ? getMember(host.fatherId) : null;
          const fatherSpouseCount = hostFather?.spouseIds?.length || (hostFather?.spouseId ? 1 : 0);
          if (host.fatherId && fatherSpouseCount <= 1) {
            (Object.values(members) as FamilyMember[]).forEach((m: FamilyMember) => {
              if (m.fatherId === host.fatherId && !m.motherId && !m.isNotFromSpouse && m.id !== primaryMember.id) {
                const sibling = getMember(m.id);
                if (sibling) {
                  sibling.motherId = primaryMember.id;
                  memberMap.set(sibling.id, sibling);
                }
              }
            });
          }
        } else if (connection.type === 'spouse') {
          linkSpousePair(host.id, primaryMember.id);

          // Auto-link children only if host has a single spouse
          const hostSpouseCount = host.spouseIds?.length || (host.spouseId ? 1 : 0);
          if (hostSpouseCount <= 1) {
            (Object.values(members) as FamilyMember[]).forEach((m: FamilyMember) => {
              if (host.gender === 'male' && m.fatherId === hostId && !m.motherId && !m.isNotFromSpouse) {
                const child = getMember(m.id);
                if (child) {
                  child.motherId = primaryMember.id;
                  memberMap.set(child.id, child);
                }
              } else if (host.gender === 'female' && m.motherId === hostId && !m.fatherId && !m.isNotFromSpouse) {
                const child = getMember(m.id);
                if (child) {
                  child.fatherId = primaryMember.id;
                  memberMap.set(child.id, child);
                }
              }
            });
          }
        } else if (connection.type === 'child') {
          const currentTarget = getMember(primaryMember.id)!;
          const hostSpouses = (host.spouseIds && host.spouseIds.length > 0) ? host.spouseIds : (host.spouseId ? [host.spouseId] : []);
          const hostDivorced = host.divorcedSpouseIds || [];
          const activeHostSpouse =
            (host.spouseId && hostSpouses.includes(host.spouseId) && !hostDivorced.includes(host.spouseId) ? host.spouseId : undefined) ||
            hostSpouses.find((sid) => !hostDivorced.includes(sid)) ||
            host.spouseId ||
            hostSpouses[0];

          if (host.gender === 'male') {
            currentTarget.fatherId = hostId;
            if (!currentTarget.motherId && !currentTarget.isNotFromSpouse && !savedMember.isNotFromSpouse && activeHostSpouse) {
              currentTarget.motherId = activeHostSpouse;
            }
          } else if (host.gender === 'female') {
            currentTarget.motherId = hostId;
            if (!currentTarget.fatherId && !currentTarget.isNotFromSpouse && !savedMember.isNotFromSpouse && activeHostSpouse) {
              currentTarget.fatherId = activeHostSpouse;
            }
          }
          memberMap.set(currentTarget.id, currentTarget);
        }
      }
    }

    // 4. Differential Spousal Synchronization (Handles Add, Edit, and Delete of Spouses)
    // Gather all target spouse IDs intended for primaryMember
    const currentMemberState = memberMap.get(primaryMember.id) || primaryMember;
    const targetSpouseIdsSet = new Set<string>();
    if (savedMember.spouseId) targetSpouseIdsSet.add(savedMember.spouseId);
    if (Array.isArray(savedMember.spouseIds)) {
      savedMember.spouseIds.forEach((sid) => { if (sid && sid !== primaryMember.id) targetSpouseIdsSet.add(sid); });
    }
    if (currentMemberState.spouseId) targetSpouseIdsSet.add(currentMemberState.spouseId);
    if (Array.isArray(currentMemberState.spouseIds)) {
      currentMemberState.spouseIds.forEach((sid) => { if (sid && sid !== primaryMember.id) targetSpouseIdsSet.add(sid); });
    }
    targetSpouseIdsSet.delete(primaryMember.id); // Guard against self

    // Gather previously linked spouses from previousData and members database
    const previousSpouseIdsSet = new Set<string>();
    if (previousData?.spouseId) previousSpouseIdsSet.add(previousData.spouseId);
    if (Array.isArray(previousData?.spouseIds)) {
      previousData.spouseIds.forEach((sid) => { if (sid && sid !== primaryMember.id) previousSpouseIdsSet.add(sid); });
    }
    // Also scan existing members database for any historical reverse link to primaryMember
    (Object.values(members) as FamilyMember[]).forEach((m: FamilyMember) => {
      if (m.id === primaryMember.id) return;
      if (m.spouseId === primaryMember.id || (Array.isArray(m.spouseIds) && m.spouseIds.includes(primaryMember.id))) {
        previousSpouseIdsSet.add(m.id);
      }
    });
    previousSpouseIdsSet.delete(primaryMember.id);

    // Unlink any spouses that were removed
    previousSpouseIdsSet.forEach((oldSpouseId) => {
      if (!targetSpouseIdsSet.has(oldSpouseId)) {
        unlinkSpousePair(primaryMember.id, oldSpouseId);
      }
    });

    // Link all intended spouses symmetrically
    targetSpouseIdsSet.forEach((newSpouseId) => {
      linkSpousePair(primaryMember.id, newSpouseId);
    });

    // 5. Child separation updates or auto-link children in multi-spouse / polygyny
    const finalActiveSaved = memberMap.get(primaryMember.id)!;
    const finalSpouses = finalActiveSaved.spouseIds || [];
    const hasMultipleSpouses = finalSpouses.length > 1;

    (Object.values(members) as FamilyMember[]).forEach((m: FamilyMember) => {
      const isChild = m.fatherId === primaryMember.id || m.motherId === primaryMember.id;
      if (!isChild) return;

      const currentChild = getMember(m.id) || { ...m };
      const explicitSeparation = childSeparationUpdates?.[m.id];
      const isExplicitlyDetached = explicitSeparation === true || explicitSeparation === 'detached';
      const isExplicitlyUnassigned = explicitSeparation === 'unassigned';

      if (isExplicitlyDetached) {
        currentChild.isNotFromSpouse = true;
        if (primaryMember.gender === 'male') {
          currentChild.fatherId = primaryMember.id;
          if (currentChild.motherId && (finalSpouses.includes(currentChild.motherId) || previousSpouseIdsSet.has(currentChild.motherId))) {
            currentChild.motherId = undefined;
          }
        } else if (primaryMember.gender === 'female') {
          currentChild.motherId = primaryMember.id;
          if (currentChild.fatherId && (finalSpouses.includes(currentChild.fatherId) || previousSpouseIdsSet.has(currentChild.fatherId))) {
            currentChild.fatherId = undefined;
          }
        }
      } else if (isExplicitlyUnassigned) {
        // User did not attach this child to any spouse (or unchecked a spouse): keep parent-2 unassigned without forcing spouse[0]
        currentChild.isNotFromSpouse = false;
        if (primaryMember.gender === 'male') {
          currentChild.fatherId = primaryMember.id;
          if (currentChild.motherId && (finalSpouses.includes(currentChild.motherId) || previousSpouseIdsSet.has(currentChild.motherId))) {
            currentChild.motherId = undefined;
          }
        } else if (primaryMember.gender === 'female') {
          currentChild.motherId = primaryMember.id;
          if (currentChild.fatherId && (finalSpouses.includes(currentChild.fatherId) || previousSpouseIdsSet.has(currentChild.fatherId))) {
            currentChild.fatherId = undefined;
          }
        }
      } else if (typeof explicitSeparation === 'string' && finalSpouses.includes(explicitSeparation)) {
        currentChild.isNotFromSpouse = false;
        if (primaryMember.gender === 'male') {
          currentChild.fatherId = primaryMember.id;
          currentChild.motherId = explicitSeparation;
        } else if (primaryMember.gender === 'female') {
          currentChild.motherId = primaryMember.id;
          currentChild.fatherId = explicitSeparation;
        }
      } else if (m.isNotFromSpouse && explicitSeparation === undefined) {
        const isChildOfSpouse = Boolean(
          (currentChild.fatherId && currentChild.motherId) &&
          (finalSpouses.includes(currentChild.motherId) || finalSpouses.includes(currentChild.fatherId))
        );
        if (isChildOfSpouse) {
          currentChild.isNotFromSpouse = false;
        } else {
          currentChild.isNotFromSpouse = true;
          if (primaryMember.gender === 'female') {
            currentChild.motherId = primaryMember.id;
          } else if (primaryMember.gender === 'male') {
            currentChild.fatherId = primaryMember.id;
          }
        }
      } else {
        // Preserve existing other-parent link as-is (do NOT force-assign finalSpouses[0] when empty)
        currentChild.isNotFromSpouse = false;
      }
      memberMap.set(currentChild.id, currentChild);
    });

    // If primaryMember itself is directly marked isNotFromSpouse
    if (savedMember.isNotFromSpouse) {
      const activePrimary = memberMap.get(primaryMember.id) || primaryMember;
      activePrimary.isNotFromSpouse = true;
      if (activePrimary.motherId && activePrimary.fatherId) {
        const mMother = getMember(activePrimary.motherId);
        const motherSpouses = mMother ? (mMother.spouseIds || (mMother.spouseId ? [mMother.spouseId] : [])) : [];
        if (motherSpouses.includes(activePrimary.fatherId)) {
          const relativeHost = relativeOf ? getMember(relativeOf.memberId) : null;
          if (relativeHost?.id === activePrimary.motherId) {
            activePrimary.fatherId = undefined;
          } else if (relativeHost?.id === activePrimary.fatherId) {
            activePrimary.motherId = undefined;
          } else if (activePrimary.motherId) {
            activePrimary.fatherId = undefined;
          }
        }
      }
      memberMap.set(activePrimary.id, activePrimary);
    }

    // 6. Complete Integrity Pass: Eliminate any circular references, self-parenting, or cyclic references
    const allToUpdate: Record<string, FamilyMember> = {};

    for (const [id, m] of memberMap.entries()) {
      // 1. Prevent self-parenting and self-marriage
      if (m.fatherId === id) m.fatherId = undefined;
      if (m.motherId === id) m.motherId = undefined;
      if (m.spouseId === id) m.spouseId = undefined;

      // 2. Clean spouseIds
      const cleanSpouseIds = Array.isArray(m.spouseIds)
        ? Array.from(new Set(m.spouseIds.filter((sid) => sid && sid !== id)))
        : [];
      m.spouseIds = cleanSpouseIds;

      // 3. Keep primary spouseId strictly aligned with spouseIds (prefer non-divorced spouse)
      if (cleanSpouseIds.length > 0) {
        const activeSpouse = cleanSpouseIds.find((sid) => !m.divorcedSpouseIds?.includes(sid));
        if (!m.spouseId || !cleanSpouseIds.includes(m.spouseId)) {
          m.spouseId = activeSpouse || cleanSpouseIds[0];
        }
      } else {
        m.spouseId = undefined;
      }

      // 4. Clean divorcedSpouseIds to only include existing valid spouses
      if (Array.isArray(m.divorcedSpouseIds)) {
        const cleanDivorced = m.divorcedSpouseIds.filter((sid) => sid && cleanSpouseIds.includes(sid));
        m.divorcedSpouseIds = cleanDivorced.length > 0 ? cleanDivorced : undefined;
      }

      // 5. Ensure isNotFromSpouse is explicitly boolean if defined
      if (m.isNotFromSpouse !== undefined) {
        m.isNotFromSpouse = Boolean(m.isNotFromSpouse);
      }
    }

    // Bidirectional sync for divorcedSpouseIds across all spouses in memberMap
    for (const [id, m] of memberMap.entries()) {
      (m.spouseIds || []).forEach((sId) => {
        const spouse = memberMap.get(sId);
        if (spouse) {
          const mDivorced = Boolean(m.divorcedSpouseIds?.includes(sId));
          const sDivorced = Boolean(spouse.divorcedSpouseIds?.includes(id));
          if (mDivorced !== sDivorced) {
            if (mDivorced && !sDivorced) {
              if (!spouse.divorcedSpouseIds) spouse.divorcedSpouseIds = [];
              if (!spouse.divorcedSpouseIds.includes(id)) spouse.divorcedSpouseIds.push(id);
            } else if (sDivorced && !mDivorced) {
              if (!m.divorcedSpouseIds) m.divorcedSpouseIds = [];
              if (!m.divorcedSpouseIds.includes(sId)) m.divorcedSpouseIds.push(sId);
            }
          }
        }
      });
      allToUpdate[id] = { ...m };
    }

    // Run full graph validation (prevent introducing parent-child cycles or inconsistent marriage links on save)
    const simulatedMembers: Record<string, FamilyMember> = {};
    Object.entries(members).forEach(([k, v]) => {
      simulatedMembers[k] = { ...v };
    });
    Object.entries(allToUpdate).forEach(([k, v]) => {
      simulatedMembers[k] = { ...v };
    });
    const saveReport = validateAndRepairFamilyTree(simulatedMembers, {
      removeDanglingSpouses: true,
      reportLog: false,
    });
    if (saveReport.repairedCount > 0) {
      saveReport.issues.forEach((iss) => {
        if (simulatedMembers[iss.memberId]) {
          allToUpdate[iss.memberId] = { ...simulatedMembers[iss.memberId] };
        }
        if (iss.relatedId && simulatedMembers[iss.relatedId] && allToUpdate[iss.relatedId]) {
          allToUpdate[iss.relatedId] = { ...simulatedMembers[iss.relatedId] };
        }
      });
    }

    const memberToSave = allToUpdate[primaryMember.id] || primaryMember;

    if (isAdminAuthenticated) {
      // Direct Atomic Batch Push of Admin Changes to Cloud Firestore (prevents mid-loop onSnapshot overwrites)
      try {
        const updatedIds = Object.keys(allToUpdate);
        healDeletedManifestIds(updatedIds);

        // Clear local guest override and update remoteMembers optimistically before awaiting commit
        setGuestEdits((prev) => {
          const next = { ...prev };
          updatedIds.forEach((id) => delete next[id]);
          return next;
        });

        setRemoteMembers((prev) => {
          const next = { ...prev };
          Object.entries(allToUpdate).forEach(([id, m]) => {
            next[id] = sanitizeMemberMediaPlaceholders(m, prev[id]) as FamilyMember;
          });
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(next));
          } catch {}
          saveOfflineMembersSnapshot(next, 'local')
            .then((vaultMeta) => setOfflineVaultMeta(vaultMeta))
            .catch(() => {});
          return next;
        });

        const safeBatch = Object.entries(allToUpdate).map(
          ([id, m]) => sanitizeMemberMediaPlaceholders(m, remoteMembers[id]) as FamilyMember
        );
        const savedCloud = await saveMembersBatchDirect(safeBatch);

        setUserNotice({
          title: savedCloud
            ? tr(
                'ارسال مستقیم و آنی تغییرات مدیر به سرور ابری',
                'حفظ تغييرات المدير مباشرة في الخادم السحابي',
                'Admin Changes Saved Directly to Cloud'
              )
            : tr(
                'ذخیره ایمن محلی (در انتظار همگام‌سازی)',
                'تم الحفظ بأمان محلياً (بانتظار المزامنة)',
                'Saved Safely Locally (Queued for Sync)'
              ),
          message: savedCloud
            ? tr(
                'تغییرات به صورت مستقیم و بدون صف در سرور ابری ثبت گردید و برای تمام کاربران به صورت سراسری منتشر شد.',
                'تم تسجيل التغييرات مباشرة في الخادم السحابي ونشرها فورياً لجميع المستخدمين.',
                'Changes were saved directly to the cloud server and published globally for all users.'
              )
            : tr(
                'تغییرات و تصاویر به صورت ایمن در حافظه داخلی دستگاه ذخیره شد و در صف ارسال خودکار به سرور قرار گرفت.',
                'تم حفظ التغييرات والصور بأمان في الجهاز وإدراجها في قائمة المزامنة التلقائية.',
                'Changes and photos were saved safely in local storage and queued for automatic cloud sync.'
              ),
          type: savedCloud ? 'success' : 'warning',
        });

        if (savedCloud) {
          recordAuditLog({
            type: isEditing ? 'edit' : 'add',
            memberId: memberToSave.id,
            memberName: `${memberToSave.firstName} ${memberToSave.lastName}`,
            previousData,
            proposedData: memberToSave,
            batchUpdates: allToUpdate,
            timestamp: new Date().toISOString(),
            status: 'approved',
            authorName: tr('مدیر سامانه (مستقیم)', 'مدير النظام (مباشر)', 'System Admin (Direct)'),
            approvedAt: new Date().toISOString(),
            approvedBy: tr('مدیر سامانه', 'مدير النظام', 'System Admin'),
          });
        }
      } catch (e) {
        console.error('Firestore direct save error:', e);
      }
    } else {
      // Visitor / Guest mode: save ONLY to local overlay state + submit proposal to Cloud (requires admin approval)
      setGuestEdits((prev) => ({
        ...prev,
        ...allToUpdate,
      }));

      // Immediate UI response without blocking
      setIsAddEditOpen(false);
      setEditMember(null);
      setRelativeOf(null);
      setSelectedMemberId(memberToSave.id);

      const memberFullName = `${memberToSave.firstName} ${memberToSave.lastName}`;
      const displayFullName = getDisplayMemberName(
        memberToSave,
        { ...members, ...allToUpdate },
        isGenderPrivacyUnlocked(),
        language
      );
      const changeTypeLabel = isEditing
        ? tr('ویرایش مشخصات', 'تعديل البيانات', 'Edit Details')
        : tr('افزودن عضو جدید', 'إضافة فرد جديد', 'Add New Member');
      const author = proposalMeta?.authorName?.trim() || tr('کاربر / بستگان', 'مستخدم / قريب', 'User / Relative');
      const clientNote =
        proposalMeta?.clientNote?.trim() ||
        (isEditing
          ? tr('ویرایش اطلاعات توسط بستگان', 'تعديل البيانات بواسطة الأقارب', 'Information edited by relatives')
          : tr('پیشنهاد عضو جدید توسط بستگان', 'اقتراح إضافة فرد جديد بواسطة الأقارب', 'New member suggested by relatives'));
      const msg = tr(
        `سلام جناب مدیر،\nتغییرات شجره‌نامه (${changeTypeLabel}) برای «${memberFullName}» توسط «${author}» ثبت شد.\nیادداشت: ${clientNote}\nلطفاً در پنل مدیریت بررسی فرمایید:\n${window.location.origin}`,
        `مرحباً مدير النظام،\nتم تسجيل تعديل في شجرة العائلة (${changeTypeLabel}) للعضو «${displayFullName}» بواسطة «${author}».\nملاحظة: ${clientNote}\nيرجى المراجعة في لوحة الإدارة:\n${window.location.origin}`,
        `Hello Admin,\nA family tree update (${changeTypeLabel}) for "${displayFullName}" was submitted by "${author}".\nNote: ${clientNote}\nPlease review in the management panel:\n${window.location.origin}`
      );

      submitProposal({
        type: isEditing ? 'edit' : 'add',
        memberId: memberToSave.id,
        memberName: memberFullName,
          previousData,
          proposedData: memberToSave,
          batchUpdates: allToUpdate,
          timestamp: new Date().toISOString(),
          status: 'pending',
          clientNote,
          authorName: author,
          authorMemberId: proposalMeta?.authorMemberId || undefined,
          priority: 'urgent',
        })
          .then((propId) => {
            const queuedOffline = isProposalQueuedOffline(propId);
            if (!queuedOffline) {
              // Instant notification to backend API (fires webhook & telegram directly)
              fetch(resolveBackendApiUrl('/api/notify-admin'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  type: isEditing ? 'edit' : 'add',
                  memberName: memberFullName,
                  message: msg,
                  timestamp: new Date().toISOString(),
                  authorName: author,
                  authorMemberId: proposalMeta?.authorMemberId || undefined,
                  webhookUrl: webhookNotificationUrl,
                  telegramToken: telegramBotToken,
                  telegramChatId: telegramChatId,
                }),
              }).catch((err) => console.warn('Instant notification dispatch warning:', err));
            }

            setUserNotice({
              title: queuedOffline
                ? tr('ذخیره موقت در دستگاه (در انتظار اتصال)', 'تم الحفظ محلياً (بانتظار الاتصال)', 'Saved Locally (Pending Connection)')
                : tr('پیشنهاد با موفقیت ثبت شد', 'تم إرسال الاقتراح بنجاح', 'Proposal Submitted Successfully'),
              message: queuedOffline
                ? tr(
                    `به دلیل عدم دسترسی موقت به سرور ابری، تغییرات «${displayFullName}» فعلاً روی مرورگر شما ذخیره شد و تا زمان برقراری اتصال و همگام‌سازی به مدیر نمی‌رسد.`,
                    `تعذر الاتصال بالخادم حالياً؛ تم حفظ تعديلات «${displayFullName}» محلياً وستُرسل للمدير عند عودة الاتصال.`,
                    `Cloud server was temporarily unreachable; updates for "${displayFullName}" are queued locally in this browser until connectivity resumes.`
                  )
                : tr(
                    `پیشنهاد تغییرات مربوط به «${displayFullName}» با موفقیت ثبت و جهت بازبینی برای مدیر سامانه ارسال گردید. پس از تأیید مدیر، در شجره‌نامه سراسری اعمال خواهد شد.`,
                    `تم تسجيل مقترح التعديل الخاص بـ «${displayFullName}» وإرساله إلى مدير النظام للمراجعة. سيظهر في الشجرة العامة فور الاعتماد.`,
                    `Your proposed update for "${displayFullName}" has been submitted for admin review and will be applied once approved.`
                  ),
              type: queuedOffline ? 'warning' : 'success',
            });
          })
          .catch((err: any) => {
            console.error('Submit proposal error:', err);
            setUserNotice({
              title: tr('خطا در ارسال درخواست تغییر', 'خطأ في إرسال طلب التعديل', 'Error Submitting Proposal'),
              message:
                err?.message ||
                tr(
                  'متأسفانه ارسال درخواست تغییر با خطا مواجه شد. لطفاً اتصال اینترنت یا حجم فایل پیوست را بررسی کرده و دوباره تلاش نمایید.',
                  'تعذر إرسال طلب التعديل. يرجى التحقق من الاتصال أو حجم الملف والمحاولة مرة أخرى.',
                  'Could not submit your change request. Please check your connection or attachment size and try again.'
                ),
              type: 'warning',
            });
          });
      return;
    }

    setIsAddEditOpen(false);
    setEditMember(null);
    setRelativeOf(null);
    // Auto focus the new or edited member
    setSelectedMemberId(memberToSave.id);
  };

  // 4.1 Save Identity Document Handler (for public document submissions & admin uploads)
  const handleSaveMemberDocument = async (memberId: string, doc: IdentityDocument) => {
    const target = members[memberId];
    if (!target) return;
    const updatedDocs = [...(target.documents || []), doc];
    const updatedMember: FamilyMember = { ...target, documents: updatedDocs };

    const localizedTargetName = getDisplayMemberName(target, members, isGenderPrivacyUnlocked(), language);
    if (isAdminAuthenticated) {
      setRemoteMembers((prev) => {
        const next = { ...prev, [memberId]: updatedMember };
        try {
          localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(next));
        } catch {}
        saveOfflineMembersSnapshot(next, 'local')
          .then((vaultMeta) => setOfflineVaultMeta(vaultMeta))
          .catch(() => {});
        return next;
      });
      const savedCloud = await saveMemberToFirestore(updatedMember);
      setUserNotice({
        title: savedCloud
          ? tr('ثبت موفق سند هویتی', 'تم حفظ الوثيقة بنجاح', 'Identity Document Saved')
          : tr('ذخیره ایمن سند در دستگاه (در صف ارسال)', 'تم حفظ الوثيقة محلياً (بانتظار الإرسال)', 'Document Saved Locally (Queued)'),
        message: savedCloud
          ? tr(
              `سند «${doc.title}» برای «${localizedTargetName}» در سرور ابری ثبت گردید.`,
              `تم تسجيل الوثيقة «${doc.title}» للعضو «${localizedTargetName}» في السحابة.`,
              `Document "${doc.title}" for "${localizedTargetName}" has been saved to the cloud.`
            )
          : tr(
              `سند «${doc.title}» برای «${localizedTargetName}» به‌صورت ایمن در دستگاه ذخیره شد و در صف ارسال قرار گرفت.`,
              `تم حفظ الوثيقة «${doc.title}» للعضو «${localizedTargetName}» محلياً وبانتظار المزامنة.`,
              `Document "${doc.title}" for "${localizedTargetName}" is saved safely on this device and queued to sync.`
            ),
        type: savedCloud ? 'success' : 'warning',
      });
    } else {
      // Visitor proposal: saves overlay locally and submits proposal to admin
      setGuestEdits((prev) => ({
        ...prev,
        [memberId]: updatedMember,
      }));
      submitProposal({
        type: 'edit',
        memberId,
        memberName: `${target.firstName} ${target.lastName}`,
        previousData: target,
        proposedData: updatedMember,
        batchUpdates: { [memberId]: updatedMember },
        timestamp: new Date().toISOString(),
        status: 'pending',
        clientNote: tr(
          `پیشنهاد بارگذاری سند هویتی یا تاریخی: ${doc.title}`,
          `مقترح رفع وثيقة هوية أو تاريخية: ${doc.title}`,
          `Suggested identity or historical document upload: ${doc.title}`
        ),
        authorName: tr('بستگان / کاربر مهمان', 'أقارب / مستخدم ضيف', 'Relatives / Guest User'),
        priority: 'urgent',
      })
        .then((propId) => {
          const queuedOffline = isProposalQueuedOffline(propId);
          setUserNotice({
            title: queuedOffline
              ? tr('ذخیره موقت سند در دستگاه (در انتظار اتصال)', 'تم الحفظ محلياً (بانتظار الاتصال)', 'Saved Locally (Pending Connection)')
              : tr('ارسال موفق پیشنهاد سند هویتی', 'تم إرسال مقترح الوثيقة بنجاح', 'Document Proposal Submitted'),
            message: queuedOffline
              ? tr(
                  `اتصال ابری برقرار نشد؛ سند «${doc.title}» موقتاً در حافظه مرورگر شما ذخیره شد و پس از اتصال ارسال می‌شود.`,
                  `تعذر الاتصال بالخادم؛ تم حفظ الوثيقة «${doc.title}» محلياً وستُرسل عند الاتصال.`,
                  `Could not reach the server; document "${doc.title}" is saved locally until connection resumes.`
                )
              : tr(
                  `سند «${doc.title}» جهت بررسی مدیر ارسال شد و پس از تأیید در سامانه ذخیره خواهد شد.`,
                  `تم إرسال الوثيقة «${doc.title}» للمراجعة وسيتّم حفظها في النظام بعد اعتماد المدير.`,
                  `Document "${doc.title}" was submitted for admin review and will be saved once approved.`
                ),
            type: queuedOffline ? 'warning' : 'success',
          });
        })
        .catch((err: any) => {
          console.error('Proposal error:', err);
          setUserNotice({
            title: tr('خطا در ارسال پیشنهاد سند', 'خطأ في إرسال مقترح الوثيقة', 'Document Proposal Error'),
            message:
              err?.message ||
              tr(
                'ارسال سند با خطا مواجه شد. لطفاً حجم فایل را کاهش داده یا دوباره تلاش نمایید.',
                'تعذر إرسال الوثيقة. يرجى تقليل حجم الملف والمحاولة مرة أخرى.',
                'Failed to submit the document proposal. Please reduce file size or try again.'
              ),
            type: 'warning',
          });
        });
    }
  };

  // 4.1B Save Video Memory Handler (for admin direct save & guest video proposals)
  const handleSaveMemberVideo = async (memberId: string, video: VideoMemory) => {
    const target = members[memberId];
    if (!target) return;
    const updatedVideos = [...(target.videoMemories || []), video];
    const updatedMember: FamilyMember = { ...target, videoMemories: updatedVideos };

    const localizedTargetName = getDisplayMemberName(target, members, isGenderPrivacyUnlocked(), language);
    if (isAdminAuthenticated) {
      setRemoteMembers((prev) => {
        const next = { ...prev, [memberId]: updatedMember };
        try {
          localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(next));
        } catch {}
        saveOfflineMembersSnapshot(next, 'local')
          .then((vaultMeta) => setOfflineVaultMeta(vaultMeta))
          .catch(() => {});
        return next;
      });
      const savedCloud = await saveMemberToFirestore(updatedMember);
      setUserNotice({
        title: savedCloud
          ? tr('ثبت موفق خاطره ویدیویی', 'تم حفظ الفيديو بنجاح', 'Video Memory Saved')
          : tr('ذخیره ایمن ویدیو در دستگاه (در صف ارسال)', 'تم حفظ الفيديو محلياً (بانتظار الإرسال)', 'Video Saved Locally (Queued)'),
        message: savedCloud
          ? tr(
              `ویدیو «${video.title}» برای «${localizedTargetName}» ثبت و آماده پخش گردید.`,
              `تم تسجيل الفيديو «${video.title}» للعضو «${localizedTargetName}» وهو جاهز للتشغيل.`,
              `Video "${video.title}" for "${localizedTargetName}" has been saved and is ready to play.`
            )
          : tr(
              `ویدیو «${video.title}» برای «${localizedTargetName}» به‌صورت ایمن در دستگاه ذخیره شد و در صف ارسال قرار گرفت.`,
              `تم حفظ الفيديو «${video.title}» للعضو «${localizedTargetName}» محلياً وبانتظار المزامنة.`,
              `Video "${video.title}" for "${localizedTargetName}" is saved safely on this device and queued to sync.`
            ),
        type: savedCloud ? 'success' : 'warning',
      });
    } else {
      setGuestEdits((prev) => ({
        ...prev,
        [memberId]: updatedMember,
      }));
      submitProposal({
        type: 'edit',
        memberId,
        memberName: `${target.firstName} ${target.lastName}`,
        previousData: target,
        proposedData: updatedMember,
        batchUpdates: { [memberId]: updatedMember },
        timestamp: new Date().toISOString(),
        status: 'pending',
        clientNote: tr(
          `پیشنهاد افزودن ویدیو (${video.format || 'VIDEO'}): ${video.title}`,
          `مقترح إضافة فيديو (${video.format || 'VIDEO'}): ${video.title}`,
          `Suggested video upload (${video.format || 'VIDEO'}): ${video.title}`
        ),
        authorName: tr('بستگان / کاربر مهمان', 'أقارب / مستخدم ضيف', 'Relatives / Guest User'),
        priority: 'normal',
      })
        .then((propId) => {
          const queuedOffline = isProposalQueuedOffline(propId);
          setUserNotice({
            title: queuedOffline
              ? tr('ذخیره موقت ویدیو در دستگاه', 'تم الحفظ محلياً (بانتظار الاتصال)', 'Saved Locally (Pending Connection)')
              : tr('ارسال موفق پیشنهاد ویدیو', 'تم إرسال مقترح الفيديو بنجاح', 'Video Proposal Submitted'),
            message: queuedOffline
              ? tr(
                  `اتصال ابری برقرار نشد؛ ویدیو «${video.title}» موقتاً در مرورگر ذخیره شد و پس از اتصال برای مدیر ارسال می‌شود.`,
                  `تعذر الاتصال بالخادم؛ تم حفظ الفيديو «${video.title}» محلياً بانتظار الاتصال.`,
                  `Could not reach the server; video "${video.title}" is queued locally until connection resumes.`
                )
              : tr(
                  `ویدیو «${video.title}» به‌صورت پیش‌نمایش محلی فعال شد و در صف بررسی مدیر قرار گرفت.`,
                  `تم تفعيل الفيديو «${video.title}» للمعاينة المحلية وإرساله لمراجعة المدير.`,
                  `Video "${video.title}" is available in your local preview and was submitted for admin review.`
                ),
            type: queuedOffline ? 'warning' : 'success',
          });
        })
        .catch((err: any) => {
          console.error('Video proposal error:', err);
          setUserNotice({
            title: tr('خطا در ارسال پیشنهاد ویدیو', 'خطأ في إرسال مقترح الفيديو', 'Video Proposal Error'),
            message:
              err?.message ||
              tr(
                'ارسال پیشنهاد ویدیو با خطا مواجه شد. لطفاً دوباره تلاش فرمایید.',
                'تعذر إرسال مقترح الفيديو. يرجى المحاولة مرة أخرى.',
                'Failed to submit the video proposal. Please try again.'
              ),
            type: 'warning',
          });
        });
    }
  };

  // 4.2 Update Member Avatar Handler (e.g. from Photo Restoration tool)
  const handleUpdateMemberAvatar = async (memberId: string, newAvatarUrl: string) => {
    const target = members[memberId];
    if (!target) return;
    const updatedMember: FamilyMember = { ...target, avatar: newAvatarUrl };
    await handleSaveMember(updatedMember);
  };

  // 4.3 Update Member Grave & Memorial Info Handler (from Karian Cemetery map)
  const handleUpdateMemberGrave = async (
    memberId: string,
    graveData: {
      cemeteryPlot?: string;
      graveInscription?: string;
      gravePhoto?: string;
      burialCoords?: { lat: number; lng: number };
    }
  ) => {
    const target = members[memberId];
    if (!target) return;
    const updatedMember: FamilyMember = {
      ...target,
      cemeteryPlot: graveData.cemeteryPlot ?? target.cemeteryPlot,
      graveInscription: graveData.graveInscription ?? target.graveInscription,
      gravePhoto: graveData.gravePhoto ?? target.gravePhoto,
      burialCoords: graveData.burialCoords ?? target.burialCoords,
    };
    await handleSaveMember(updatedMember);
  };

  // 5. Delete Member Handler (cleaning up any broken references)
  const handleDeleteMember = async (memberId: string) => {
    const affectedMembers: FamilyMember[] = [];
    const targetMember = members[memberId];
    const memberName = targetMember ? `${targetMember.firstName} ${targetMember.lastName}` : tr('عضو فامیل', 'فرد من العائلة', 'Family Member');
    const displayMemberName = targetMember
      ? getDisplayMemberName(targetMember, members, isGenderPrivacyUnlocked(), language)
      : tr('عضو فامیل', 'فرد من العائلة', 'Family Member');

    // Calculate affected relation cleanups
    Object.keys(members).forEach((key) => {
      if (key === memberId) return;
      const m = { ...members[key] };
      let changed = false;

      if (m.fatherId === memberId) {
        m.fatherId = undefined;
        changed = true;
      }
      if (m.motherId === memberId) {
        m.motherId = undefined;
        changed = true;
      }
      if (Array.isArray(m.spouseIds) && m.spouseIds.includes(memberId)) {
        m.spouseIds = m.spouseIds.filter((id) => id !== memberId);
        if (m.spouseId === memberId) {
          const activeSpouse = m.spouseIds.find((sid) => !m.divorcedSpouseIds?.includes(sid));
          m.spouseId = activeSpouse || m.spouseIds[0] || undefined;
        }
        changed = true;
      } else if (m.spouseId === memberId) {
        m.spouseId = undefined;
        changed = true;
      }
      if (Array.isArray(m.divorcedSpouseIds) && m.divorcedSpouseIds.includes(memberId)) {
        const nextDiv = m.divorcedSpouseIds.filter((id) => id !== memberId);
        m.divorcedSpouseIds = nextDiv.length > 0 ? nextDiv : undefined;
        changed = true;
      }

      if (changed) {
        affectedMembers.push(m);
      }
    });

    if (selectedMemberId === memberId) {
      setSelectedMemberId(null);
    }

    if (isAdminAuthenticated) {
      // Immediately record in deletedMemberIds ONLY for authenticated admins
      setDeletedMemberIds((prev) => {
        const next = new Set(prev);
        next.add(memberId);
        try {
          localStorage.setItem(DELETED_MEMBERS_KEY, JSON.stringify(Array.from(next)));
        } catch {}
        return next;
      });
      saveDeletedMemberIdsToFirestore([memberId]).catch(() => {});

      try {
        await deleteMemberFromFirestoreDirect(memberId);
        if (affectedMembers.length > 0) {
          await saveMembersBatchDirect(affectedMembers);
        }
        setGuestEdits((prev) => {
          const next = { ...prev };
          delete next[memberId];
          affectedMembers.forEach((aff) => {
            delete next[aff.id];
          });
          return next;
        });
        setRemoteMembers((prev) => {
          const next = { ...prev };
          delete next[memberId];
          affectedMembers.forEach((aff) => {
            next[aff.id] = aff;
          });
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(next));
          } catch {}
          saveOfflineMembersSnapshot(next, 'local')
            .then((vaultMeta) => setOfflineVaultMeta(vaultMeta))
            .catch(() => {});
          return next;
        });

        setUserNotice({
          title: tr('حذف مستقیم و آنی مدیریتی', 'حذف إداري مباشر وفوري', 'Direct Admin Deletion'),
          message: tr(
            `عضو ${displayMemberName} با موفقیت به صورت مستقیم از سرور ابری حذف شد و در تمامی دستگاه‌ها به‌روزرسانی گردید.`,
            `تم حذف العضو ${displayMemberName} مباشرة من الخادم السحابي وتحديثه عبر جميع الأجهزة.`,
            `Member ${displayMemberName} was deleted directly from the cloud and synced across all devices.`
          ),
          type: 'success',
        });

        recordAuditLog({
          type: 'delete',
          memberId,
          memberName,
          previousData: targetMember || null,
          timestamp: new Date().toISOString(),
          status: 'approved',
          authorName: tr('مدیر سامانه (مستقیم)', 'مدير النظام (مباشر)', 'System Admin (Direct)'),
          approvedAt: new Date().toISOString(),
          approvedBy: tr('مدیر سامانه', 'مدير النظام', 'System Admin'),
        });
      } catch (e) {
        console.error('Firestore direct delete error:', e);
      }
    } else {
      // Guest mode: mark member as deleted ONLY in guest local edits overlay + submit proposal (requires admin approval)
      setGuestEdits((prev) => {
        const next = { ...prev, [memberId]: null };
        affectedMembers.forEach((aff) => {
          next[aff.id] = aff;
        });
        return next;
      });

      const msg = tr(
        `سلام جناب مدیر،\nدرخواست حذف «${memberName}» در شجره‌نامه ثبت شد.\nلطفاً در پنل مدیریت بررسی فرمایید:\n${window.location.origin}`,
        `مرحباً مدير النظام،\nتم تسجيل طلب حذف «${displayMemberName}» من شجرة العائلة.\nيرجى المراجعة في لوحة الإدارة:\n${window.location.origin}`,
        `Hello Admin,\nA request to delete "${displayMemberName}" from the family tree has been submitted.\nPlease review in the management panel:\n${window.location.origin}`
      );

      submitProposal({
        type: 'delete',
        memberId,
        memberName,
        previousData: targetMember || null,
          timestamp: new Date().toISOString(),
          status: 'pending',
          clientNote: tr('درخواست حذف توسط کاربر', 'طلب حذف بواسطة المستخدم', 'Deletion requested by user'),
          authorName: tr('کاربر / بستگان', 'مستخدم / قريب', 'User / Relative'),
          priority: 'urgent',
        })
          .then((propId) => {
            const queuedOffline = isProposalQueuedOffline(propId);
            if (!queuedOffline) {
              // Instant notification to backend API (fires webhook & telegram directly)
              fetch(resolveBackendApiUrl('/api/notify-admin'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  type: 'delete',
                  memberName,
                  message: msg,
                  timestamp: new Date().toISOString(),
                  authorName: tr('کاربر / بستگان', 'مستخدم / قريب', 'User / Relative'),
                  webhookUrl: webhookNotificationUrl,
                  telegramToken: telegramBotToken,
                  telegramChatId: telegramChatId,
                }),
              }).catch((err) => console.warn('Instant notification dispatch warning:', err));
            }

            setUserNotice({
              title: queuedOffline
                ? tr('ذخیره موقت درخواست حذف (در انتظار اتصال)', 'تم الحفظ محلياً (بانتظار الاتصال)', 'Saved Locally (Pending Connection)')
                : tr('درخواست حذف برای بررسی مدیر ارسال شد', 'تم إرسال طلب الحذف لمراجعة المدير', 'Deletion Request Sent for Admin Review'),
              message: queuedOffline
                ? tr(
                    `اتصال ابری برقرار نشد؛ درخواست حذف «${displayMemberName}» موقتاً روی مرورگر شما ذخیره شد و پس از اتصال برای مدیر ارسال می‌شود.`,
                    `تعذر الاتصال بالخادم؛ تم حفظ طلب حذف «${displayMemberName}» محلياً بانتظار الاتصال.`,
                    `Cloud server was unreachable; deletion request for "${displayMemberName}" is queued locally until connection resumes.`
                  )
                : tr(
                    `درخواست حذف «${displayMemberName}» با موفقیت ثبت شد و به مدیر سامانه ارسال گردید. به محض تأیید مدیر اعمال خواهد شد.`,
                    `تم تسجيل طلب حذف «${displayMemberName}» وإرساله إلى مدير النظام. سيُنفذ فور اعتماد المدير.`,
                    `The deletion request for "${displayMemberName}" has been submitted for admin review and will take effect once approved.`
                  ),
              type: queuedOffline ? 'warning' : 'success',
            });
          })
          .catch((err: any) => {
            console.error('Proposal delete error:', err);
            setUserNotice({
              title: tr('خطا در ارسال درخواست حذف', 'خطأ في إرسال طلب الحذف', 'Delete Proposal Error'),
              message:
                err?.message ||
                tr(
                  'ارسال درخواست حذف با خطا مواجه شد. لطفاً دوباره تلاش فرمایید.',
                  'تعذر إرسال طلب الحذف. يرجى المحاولة مرة أخرى.',
                  'Failed to send the deletion request. Please try again.'
                ),
              type: 'warning',
            });
          });
    }
  };


  // 6. Relationship Quick Addition Handler
  const handleAddRelative = (memberId: string, type: 'father' | 'mother' | 'spouse' | 'child') => {
    setRelativeOf({ memberId, type });
    setEditMember(null);
    setIsAddEditOpen(true);
  };

  // 7. General JSON Export Handler
  const exportTreeToJSON = () => {
    try {
      const dataStr = JSON.stringify(members, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
      
      const dateStr = new Date().toISOString().slice(0, 10);
      const exportFileDefaultName = `shajareh-nameh-backup-${dateStr}-${APP_VERSION}.json`;
      
      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
    } catch (e) {
      setSyncToast({
        text: tr('خطا در خروجی گرفتن از فایل شجره‌نامه.', 'حدث خطأ أثناء تصدير ملف شجرة العائلة.', 'Failed to export the family tree file.'),
        type: 'error',
      });
      setTimeout(() => setSyncToast(null), 4000);
    }
  };

  // 8. General File & Object Import Handler (GEDCOM, JSON, CSV, Record)
  const handleImportMembers = async (input: any) => {
    try {
      let parsed: Record<string, FamilyMember> | null = null;
      if (input && typeof input === 'object' && input.target && input.target.files) {
        const file = input.target.files[0];
        if (!file) return;
        const text = await file.text();
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.ged') || lower.endsWith('.gedcom')) {
          parsed = parseGEDCOM(text);
        } else if (lower.endsWith('.csv')) {
          parsed = parseCSV(text);
        } else {
          parsed = normalizeFamilyMembers(text);
        }
      } else if (typeof input === 'string') {
        parsed = normalizeFamilyMembers(input);
      } else if (input && typeof input === 'object') {
        parsed = normalizeFamilyMembers(input);
      }

      if (parsed && typeof parsed === 'object') {
        const normalized = normalizeFamilyMembers(parsed);
        const keys = Object.keys(normalized);
        if (keys.length > 0) {
          const femaleCount = Object.values(normalized).filter((m) => m.gender === 'female').length;
          setRemoteMembers(normalized);
          setGuestEdits({});
          setSelectedMemberId(null);
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(normalized));
          } catch (e) {}
          await saveAllMembersToFirestore(normalized, true);
          await forceProcessSyncQueue();
          setSyncToast({
            text: tr(
              `شجره‌نامه با موفقیت با ${fmtDigits(keys.length)} عضو (${fmtDigits(femaleCount)} بانو/زن) بارگذاری و در تمام دستگاه‌ها همگام شد!`,
              `تم تحميل شجرة العائلة بنجاح بـ ${fmtDigits(keys.length)} فرد (${fmtDigits(femaleCount)} سيدة) ومزامنتها عبر جميع الأجهزة!`,
              `Family tree loaded with ${fmtDigits(keys.length)} members (${fmtDigits(femaleCount)} female) and synced across all devices!`
            ),
            type: 'success',
          });
          setTimeout(() => setSyncToast(null), 4500);
        } else {
          setSyncToast({
            text: tr(
              'فرمت فایل بارگذاری شده اشتباه است یا هیچ عضوی در آن شناسایی نشد.',
              'صيغة الملف المرفوع غير صحيحة أو لم يتم العثور على أي فرد فيه.',
              'Invalid file format or no members found in the uploaded file.'
            ),
            type: 'error',
          });
          setTimeout(() => setSyncToast(null), 4500);
        }
      }
    } catch (error) {
      console.error('Import error:', error);
      setSyncToast({
        text: tr(
          'خطا در خواندن فایل شجره‌نامه. لطفاً از صحت فرمت فایل اطمینان حاصل کنید.',
          'خطأ في قراءة ملف شجرة العائلة. يرجى التأكد من صحة تنسيق الملف.',
          'Error reading the family tree file. Please check that the file format is valid.'
        ),
        type: 'error',
      });
      setTimeout(() => setSyncToast(null), 4500);
    }
  };

  const importTreeFromJSON = handleImportMembers as any;

  // 8.5 Delete All Initial Demo Members Handler (cleans all default sample members while retaining user-added members)
  const handleDeleteAllDemoMembers = async () => {
    withAdminAuth(async () => {
      const fallbackData = await loadFallbackInitialData();
      const demoIdSet = new Set([
        ...Object.keys(fallbackData),
        ...Object.keys(members).filter((id) => id.startsWith('demo_')),
      ]);

      const foundDemoMembers = Object.keys(members).filter((id) => demoIdSet.has(id));
      if (foundDemoMembers.length === 0) {
        setSyncToast({
          text: tr(
            'در حال حاضر هیچ عضو دمو یا اولیه‌ای در شجره‌نامه وجود ندارد.',
            'لا يوجد حالياً أي أعضاء تجريبيين أو افتراضيين في شجرة العائلة.',
            'There are currently no demo or sample members in the family tree.'
          ),
          type: 'info',
        });
        setTimeout(() => setSyncToast(null), 4000);
        return;
      }

      setPendingConfirmDialog({
        title: tr('حذف اعضای دمو و نمونه', 'حذف الأعضاء التجريبيين', 'Delete Demo Members'),
        message: tr(
          `آیا مطمئن هستید که می‌خواهید تمام اعضای دمو و نمونه اولیه (${fmtDigits(foundDemoMembers.length)} نفر) را به طور کامل حذف کنید؟\n\nنکته: اعضای جدیدی که خودتان وارد نموده‌اید حفظ خواهند شد.`,
          `هل أنت متأكد من حذف جميع الأعضاء التجريبيين والافتراضيين (${fmtDigits(foundDemoMembers.length)} فرد) بالكامل؟\n\nملاحظة: سيتم الاحتفاظ بجميع الأعضاء الذين أضفتهم بنفسك.`,
          `Are you sure you want to permanently remove all ${fmtDigits(foundDemoMembers.length)} demo/sample members?\n\nNote: Members you added manually will be preserved.`
        ),
        confirmLabel: tr('بله، حذف اعضای دمو', 'نعم، حذف الأعضاء التجريبيين', 'Yes, Delete Demo Members'),
        variant: 'danger',
        onConfirm: async () => {
          // Track all demo IDs as deleted to prevent resurrection
          const updatedDeleted = new Set([...deletedMemberIds, ...foundDemoMembers]);
          setDeletedMemberIds(updatedDeleted);
          try {
            localStorage.setItem(DELETED_MEMBERS_KEY, JSON.stringify(Array.from(updatedDeleted)));
          } catch {}
          saveDeletedMemberIdsToFirestore(foundDemoMembers).catch(() => {});

          // Batch delete from Firestore
          await deleteMembersBatchDirect(foundDemoMembers);

          // Clean remaining members of any references to demo members
          const remaining: Record<string, FamilyMember> = {};
          const affectedCleanups: FamilyMember[] = [];

          Object.entries(members).forEach(([id, m]) => {
            if (!demoIdSet.has(id)) {
              const cleanM = { ...m };
              let changed = false;
              if (cleanM.fatherId && demoIdSet.has(cleanM.fatherId)) {
                cleanM.fatherId = undefined;
                changed = true;
              }
              if (cleanM.motherId && demoIdSet.has(cleanM.motherId)) {
                cleanM.motherId = undefined;
                changed = true;
              }
              if (cleanM.spouseId && demoIdSet.has(cleanM.spouseId)) {
                cleanM.spouseId = undefined;
                changed = true;
              }
              if (Array.isArray(cleanM.spouseIds)) {
                const nextSpouses = cleanM.spouseIds.filter((spId) => !demoIdSet.has(spId));
                if (nextSpouses.length !== cleanM.spouseIds.length) {
                  cleanM.spouseIds = nextSpouses;
                  if (!cleanM.spouseId) cleanM.spouseId = nextSpouses[0] || undefined;
                  changed = true;
                }
              }
              remaining[id] = cleanM;
              if (changed) {
                affectedCleanups.push(cleanM);
              }
            }
          });

          if (affectedCleanups.length > 0) {
            await saveMembersBatchDirect(affectedCleanups);
          }

          setGuestEdits({});
          setRemoteMembers(remaining);
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(remaining));
          } catch {}

          const nextFocal = Object.keys(remaining)[0] || null;
          setSelectedMemberId(nextFocal);

          setUserNotice({
            title: tr('اعضای دمو با موفقیت حذف شدند', 'تم حذف الأعضاء التجريبيين بنجاح', 'Demo Members Deleted'),
            message: tr(
              `تعداد ${fmtDigits(foundDemoMembers.length)} عضو دمو و نمونه از پایگاه داده ابری و حافظه محلی حذف شدند.`,
              `تم حذف ${fmtDigits(foundDemoMembers.length)} من الأعضاء التجريبيين من السحابة والذاكرة المحلية.`,
              `${fmtDigits(foundDemoMembers.length)} demo/sample members were deleted from the cloud database and local cache.`
            ),
            type: 'success',
          });
        },
      });
    });
  };

  // 9. Reset to Sample / Initial Tree Handler
  const resetToSample = async () => {
    setPendingConfirmDialog({
      title: tr('بازگردانی داده‌های اولیه', 'استعادة البيانات الأولية', 'Restore Initial Dataset'),
      message: tr(
        'آیا مایلید تمام تغییرات حذف شده و شجره‌نامه به اطلاعات فایل initial_data.json بازگردانی شود؟',
        'هل تريد حذف جميع التعديلات واستعادة شجرة العائلة إلى البيانات الأولية؟',
        'Are you sure you want to discard all changes and restore the initial family tree dataset?'
      ),
      confirmLabel: tr('بله، بازگردانی شود', 'نعم، استعادة البيانات', 'Yes, Restore'),
      variant: 'warning',
      onConfirm: async () => {
        const fallbackData = await loadFallbackInitialData();
        try {
          setDeletedMemberIds(new Set());
          try {
            localStorage.removeItem(DELETED_MEMBERS_KEY);
            localStorage.removeItem('shajareh_tree_cleared');
          } catch {}
          clearDeletedMemberIdsInFirestore().catch(() => {});

          const initData = await fetchNormalizedInitialData();
          const targetData = (initData && Object.keys(initData).length > 0) ? initData : fallbackData;
          setRemoteMembers(targetData);
          setGuestEdits({});
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(targetData));
          } catch {}
          const firstId = resolveDefaultFocalMemberId(targetData) || Object.keys(targetData)[0];
          setSelectedMemberId(firstId);
          await saveAllMembersToFirestore(targetData, true);
        } catch (err) {
          setRemoteMembers(fallbackData);
          setGuestEdits({});
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(fallbackData));
          } catch {}
          const firstId = resolveDefaultFocalMemberId(fallbackData) || Object.keys(fallbackData)[0];
          setSelectedMemberId(firstId);
          await saveAllMembersToFirestore(fallbackData, true);
        }
      },
    });
  };

  useEffect(() => {
    return installGlobalPrintFallback();
  }, []);

  // 10. Print Tree / Export PDF Handler (with Print-Friendly configuration modal for A4, orientation, margins, and content scale)
  const handlePrintPDF = () => {
    setIsPrintSetupModalOpen(true);
  };

  const handleExecutePrint = (settings: PrintSettings) => {
    setIsPrintSetupModalOpen(false);
    setActiveTab('tree');
    if (settings.targetMemberId) {
      setSelectedMemberId(settings.targetMemberId);
    }
    setExternalPrintConfig({
      ...settings,
      triggerNonce: Date.now(),
    });
  };

  // 11. Share App Direct Link Handler
  const handleShareApp = async () => {
    const shareData = {
      title: t('app.title'),
      text: tr(
        'شجره‌نامه خانوادگی خاندان صدیقی - مشاهده آنلاین نسب‌نامه و تاریخچه خاندان',
        'شجرة عائلة الصديقي - تصفح النسب وتاريخ العائلة عبر الإنترنت',
        'Seddiqi Family Tree - Explore family lineage and heritage online'
      ),
      url: window.location.href,
    };

    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('Error sharing link:', err);
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setSyncToast({
          text: tr(
            'لینک مستقیم شجره‌نامه با موفقیت در حافظه موقت کپی شد! می‌توانید برای اقوام ارسال کنید.',
            'تم نسخ رابط شجرة العائلة إلى الحافظة بنجاح! يمكنك إرساله للأقارب.',
            'Family tree link copied to clipboard! You can now share it with relatives.'
          ),
          type: 'success',
        });
        setTimeout(() => setSyncToast(null), 4000);
      } catch (clipboardErr) {
        setUserNotice({
          title: tr('لینک مستقیم شجره‌نامه', 'الرابط المباشر لشجرة العائلة', 'Direct Family Tree Link'),
          message: window.location.href,
          type: 'info',
        });
      }
    }
  };

  // 12. Full Manual App & Offline Vault Updater (بخش بروزرسانی آفلاین و همگام‌سازی کامل)
  const [isRefreshingData, setIsRefreshingData] = useState(false);

  const handlePerformFullOfflineUpdate = async (): Promise<OfflineUpdateResult> => {
    const existingCount = Object.keys(remoteMembers).length;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        ok: false,
        offline: true,
        updatedMembersCount: existingCount,
        hasNewAppUpdate: pwaUpdateState.needRefresh,
        message: tr(
          'در حال حاضر به اینترنت متصل نیستید. نسخه آفلاین شما کامل و بدون تغییر روی دستگاه ذخیره است.',
          'أنت غير متصل بالإنترنت حالياً. نسختك الأوفلاين محفوظة بالكامل على الجهاز.',
          'You are currently offline. Your local offline copy remains intact and ready.'
        ),
      };
    }

    setIsRefreshingData(true);
    try {
      // 1. Check Service Worker update cleanly WITHOUT wiping offline precache
      const swStatus = await checkForServiceWorkerUpdate().catch(() => ({
        checked: false,
        hasWaitingUpdate: pwaUpdateState.needRefresh,
        offlineReady: pwaUpdateState.offlineReady,
      }));

      // 2. Check remote build manifest & latest data revision
      let hasVersionManifestUpdate = false;
      let latestManifestDataRev = '';
      try {
        const verData = await fetchSameOriginVersionManifest();
        if (verData) {
          const serverBuild = String(verData.buildTimestamp || '');
          const serverVersion = String(verData.version || '');
          if (serverBuild && (serverVersion !== APP_VERSION || serverBuild !== BUILD_TIMESTAMP)) {
            hasVersionManifestUpdate = true;
            setHasServerUpdate(true);
          }
          if (typeof verData.dataRevision === 'string' && verData.dataRevision.trim()) {
            latestManifestDataRev = verData.dataRevision.trim();
          }
        }
      } catch {}

      const hasNewAppUpdate = Boolean(swStatus.hasWaitingUpdate || pwaUpdateState.needRefresh || hasVersionManifestUpdate);

      // 3. If admin, flush local write queue first
      if (isAdminAuthenticated) {
        try {
          await processSyncQueue();
        } catch {}
      }

      // 4. Pull fresh cloud data via Relay or direct Firestore
      let updatedMembers: Record<string, FamilyMember> | null = null;
      let updateSource: 'relay' | 'cloud' | 'initial' = 'cloud';

      const relaySnap = await fetchCloudSnapshotViaRelay({ force: true, includeProposals: isAdminAuthenticated }).catch(() => null);
      if (relaySnap?.ok && relaySnap.members && Object.keys(relaySnap.members).length > 0) {
        updatedMembers = normalizeFamilyMembers(relaySnap.members, { synthesizeMissingRelatives: false });
        updateSource = 'relay';
      } else if (!relaySnap?.quotaExceeded && !isQuotaLimitExceeded()) {
        const freshMembers = await fetchMembersOnce().catch(() => null);
        if (freshMembers && Object.keys(freshMembers).length > 0 && !isQuotaLimitExceeded()) {
          updatedMembers = normalizeFamilyMembers(freshMembers, { synthesizeMissingRelatives: false });
          updateSource = 'cloud';
        }
      }

      const resolvedRev =
        (typeof relaySnap?.dataRevision === 'string' && relaySnap.dataRevision.trim()) ||
        latestManifestDataRev;

      if (updatedMembers && Object.keys(updatedMembers).length > 0) {
        hasLiveServerMembersRef.current = true;
        const { merged: safeUpdatedMembers, pendingCount } = await overlayPendingQueuedOps(updatedMembers);
        const safeMap: Record<string, FamilyMember> = {};
        Object.entries(safeUpdatedMembers).forEach(([id, m]) => {
          safeMap[id] = sanitizeMemberMediaPlaceholders(m, remoteMembers[id]) as FamilyMember;
        });
        healDeletedManifestIds(Object.keys(safeMap));
        setRemoteMembers(safeMap);
        setIsCloudSynced(pendingCount === 0);
        if (resolvedRev && pendingCount === 0) {
          markLocallySyncedDataRevision(resolvedRev);
          setSyncedDataRevision(resolvedRev);
          setServerDataRevision(resolvedRev);
        }
        try {
          localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(safeMap));
        } catch {}

        const meta = await saveOfflineMembersSnapshot(safeMap, pendingCount > 0 ? 'local' : updateSource);
        setOfflineVaultMeta(meta);
        await precacheMemberAvatars(safeMap).catch(() => 0);

        return {
          ok: true,
          updatedMembersCount: Object.keys(safeMap).length,
          hasNewAppUpdate,
          message: hasNewAppUpdate
            ? tr(
                'اطلاعات شجره‌نامه دریافت و ذخیره شد و نسخه جدید اپلیکیشن نیز آماده اعمال است.',
                'تم جلب بيانات الشجرة وحفظها، وهناك إصدار جديد من التطبيق جاهز للتفعيل.',
                'Latest family records saved offline and a new app build is ready to activate.'
              )
            : tr(
                'شجره‌نامه و حافظه آفلاین با موفقیت به آخرین نسخه سرور بروزرسانی شد.',
                'تم تحديث شجرة العائلة والذاكرة المحلية إلى أحدث إصدار بنجاح.',
                'Family tree and offline vault updated cleanly to the latest server version.'
              ),
        };
      }

      // Fallback: ensure current memory / initial_data is persisted into IndexedDB
      if (existingCount === 0) {
        const initData = await fetchNormalizedInitialData();
        if (initData && Object.keys(initData).length > 0) {
          setRemoteMembers(initData);
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(initData));
          } catch {}
          const meta = await saveOfflineMembersSnapshot(initData, 'initial');
          setOfflineVaultMeta(meta);
        }
      } else {
        const meta = await saveOfflineMembersSnapshot(remoteMembers, 'local');
        setOfflineVaultMeta(meta);
      }

      const quotaHit = Boolean(relaySnap?.quotaExceeded || isQuotaLimitExceeded());
      return {
        ok: hasNewAppUpdate,
        quotaHit,
        updatedMembersCount: existingCount,
        hasNewAppUpdate,
        message: quotaHit
          ? tr(
              'سقف مصرف روزانه سرور ابری تکمیل شده است؛ نسخه آفلاین فعلی شما با تمام اعضا بدون تغییر حفظ شد.',
              'اكتمل الحد اليومي للخادم السحابي؛ تم الحفاظ على نسختك المحلية كما هي.',
              'Daily cloud quota reached; your existing offline snapshot remains safely stored.'
            )
          : tr(
              'سرور ابری موقتاً در دسترس نبود، اما داده‌های فعلی در حافظه آفلاین دستگاه تثبیت شدند.',
              'تعذر الوصول للخادم السحابي مؤقتاً، وتم تأمين البيانات الحالية في الذاكرة المحلية.',
              'Cloud server was temporarily unreachable; existing data remains safely saved offline.'
            ),
      };
    } finally {
      setIsRefreshingData(false);
    }
  };

  const handleClientForceRefresh = async () => {
    const result = await handlePerformFullOfflineUpdate();
    if (result.hasNewAppUpdate && result.ok) {
      await applyPendingAppUpdate();
      return;
    }
    if (result.ok) {
      setSyncToast({
        text: result.message,
        type: 'success',
      });
      setTimeout(() => setSyncToast(null), 4000);
    } else if (result.offline) {
      setIsOfflineUpdateModalOpen(true);
    } else {
      setUserNotice({
        title: result.quotaHit
          ? tr('سهمیه روزانه سرور ابری تکمیل شده است', 'اكتمل الحد اليومي لقاعدة البيانات السحابية', 'Daily Cloud Quota Reached')
          : tr('عدم دسترسی لحظه‌ای به سرور ابری', 'تعذر الوصول المؤقت للخادم السحابي', 'Cloud Server Temporarily Unreachable'),
        message: result.message,
        type: 'warning',
      });
    }
  };

  const handleBatchOptimizeAvatars = async (updatedList: FamilyMember[]): Promise<boolean> => {
    if (!updatedList || updatedList.length === 0) return true;
    const nextMap: Record<string, FamilyMember> = { ...remoteMembers };
    updatedList.forEach((m) => {
      if (m && m.id) {
        nextMap[m.id] = m;
      }
    });
    hasLiveServerMembersRef.current = true;
    setRemoteMembers(nextMap);
    try {
      localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(nextMap));
    } catch {}
    saveOfflineMembersSnapshot(nextMap, 'local')
      .then((meta) => setOfflineVaultMeta(meta))
      .catch(() => {});

    const saved = await saveMembersBatchDirect(updatedList);
    if (saved) {
      setSyncToast({
        text: tr(
          `${fmtDigits(updatedList.length)} تصویر با موفقیت فشرده‌سازی و در سرور ذخیره شد.`,
          `تم ضغط وحفظ ${fmtDigits(updatedList.length)} صورة بنجاح.`,
          `${fmtDigits(updatedList.length)} portraits compressed and saved to cloud.`
        ),
        type: 'success',
      });
      setTimeout(() => setSyncToast(null), 4000);
    }
    return saved;
  };

  return (
    <div
      dir={dir}
      className={`relative w-full h-full flex flex-col bg-natural-bg font-sans ${isRtl ? 'text-right' : 'text-left'} touch-manipulation text-natural-text overflow-hidden`}
      id="app-root"
    >
      
      {/* Dynamic Meta Tags, Canonical URL & Schema.org JSON-LD for SEO Indexing */}
      <SeoManager selectedMember={isDetailDrawerOpen ? selectedMember : null} allMembers={members} activeTab={activeTab} />

      {/* PWA Offline & Firebase Sync Banner */}
      <OfflineSyncBanner
        hasPendingWrites={hasPendingWrites}
        isFromCache={isFromCache}
        isAdmin={isAdminAuthenticated}
        onForceSync={handleForceCloudSync}
        onOpenOfflineHub={() => setIsOfflineUpdateModalOpen(true)}
      />

      {/* Smart Site / Data Update Banner — appears ONLY when new cloud data is saved or a new site build is live */}
      {showUpdateBanner && (
        <div
          id="site-update-available-banner"
          className="print-hide bg-emerald-700 text-white border-b border-emerald-500/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md animate-in fade-in duration-200 z-40"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-100 ${isRefreshingData ? 'animate-spin' : ''}`} />
            </span>
            <p className="font-bold leading-relaxed text-[12px]">
              {tr(
                'نسخه جدیدی از سایت (بخش تازه یا ارتقای امکانات) منتشر شده است؛ لطفاً برای دریافت تغییرات جدید، سایت را به‌روزرسانی کنید.',
                'تم إصدار نسخة جديدة من الموقع (ميزة جديدة أو ترقية)؛ يُرجى تحديث الموقع للحصول على آخر التحسينات.',
                'A new version of the site with updated features is available; please update the site to load the latest improvements.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              id="btn-banner-update-site"
              onClick={handleClientForceRefresh}
              disabled={isRefreshingData}
              className="px-3.5 py-1.5 rounded-lg bg-white text-emerald-800 hover:bg-emerald-50 disabled:opacity-60 font-black text-[11px] flex items-center gap-1.5 shadow-sm cursor-pointer active:scale-95 transition-all whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingData ? 'animate-spin' : ''}`} />
              <span>
                {isRefreshingData
                  ? tr('در حال به‌روزرسانی...', 'جاري التحديث...', 'Updating...')
                  : tr('به‌روزرسانی سایت', 'تحديث الموقع', 'Update Site')}
              </span>
            </button>
            <button
              type="button"
              id="btn-banner-dismiss-update"
              onClick={() => setDismissedUpdateToken(updateBannerToken)}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-800/70 hover:bg-emerald-800 text-emerald-100 font-bold text-[11px] cursor-pointer whitespace-nowrap transition-colors"
            >
              {tr('بعداً', 'لاحقاً', 'Later')}
            </button>
          </div>
        </div>
      )}

      {/* Admin-Only Alert: Long-pending / Stuck IndexedDB Queue Operations */}
      {isAdminAuthenticated && stuckQueueAlert && (
        <div
          className="print-hide bg-amber-500/20 border-b border-amber-500/40 text-amber-950 dark:text-amber-100 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs backdrop-blur-md shadow-xs animate-in fade-in"
          id="admin-stuck-queue-alert"
        >
          <div className="flex items-center gap-2">
            <span className="p-1 bg-amber-500/30 rounded-full shrink-0">
              <Clock className="w-4 h-4 text-amber-700 dark:text-amber-300 animate-spin" />
            </span>
            <span>
              <strong>{tr('توجه مدیر:', 'تنبيه المدير:', 'Admin Notice:')}</strong>{' '}
              {tr(
                `تعداد ${fmtDigits(stuckQueueAlert.pendingCount)} عملیات در صف پایگاه داده محلی (IndexedDB) به مدت ${formatWaitDurationPersian(stuckQueueAlert.stuckDurationSec, language)} در انتظار همگام‌سازی مانده است.`,
                `بقي ${fmtDigits(stuckQueueAlert.pendingCount)} عملية في قائمة انتظار قاعدة البيانات المحلية (IndexedDB) لمدة ${formatWaitDurationPersian(stuckQueueAlert.stuckDurationSec, language)} بانتظار المزامنة.`,
                `${fmtDigits(stuckQueueAlert.pendingCount)} operations in the local IndexedDB queue have been waiting ${formatWaitDurationPersian(stuckQueueAlert.stuckDurationSec, language)} for synchronization.`
              )}
              {stuckQueueAlert.hasFailed &&
                tr(' (برخی عملیات‌ها با خطا مواجه شدند)', ' (فشلت بعض العمليات)', ' (some operations failed)')}
              {' '}
              {tr(
                'می‌توانید ارسال را از مسیر سرور انجام دهید یا رکوردهای قدیمی را پاکسازی کنید.',
                'يمكنك إعادة الإرسال عبر الخادم أو مسح السجلات القديمة.',
                'You can retry syncing via the server or purge old records.'
              )}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={triggerQueueManualSync}
              disabled={isQueueRetrying}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg font-bold flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-transform"
              id="btn-admin-manual-sync-retry"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isQueueRetrying ? 'animate-spin' : ''}`} />
              <span>
                {isQueueRetrying
                  ? tr('در حال همگام‌سازی...', 'جاري المزامنة...', 'Syncing...')
                  : tr('تلاش مجدد و همگام‌سازی دستی', 'إعادة المحاولة والمزامنة اليدوية', 'Retry & Sync Manually')}
              </span>
            </button>
            <button
              onClick={purgeStuckQueue}
              disabled={isQueueRetrying}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg font-bold flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-transform"
              id="btn-admin-purge-stuck-queue"
              title={tr(
                'حذف کامل عملیات‌های معلق قدیمی از حافظه محلی مرورگر',
                'حذف جميع العمليات المعلقة القديمة من ذاكرة المتصفح',
                'Clear all stale pending operations from local browser storage'
              )}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{tr('پاکسازی صف معلق', 'مسح قائمة الانتظار', 'Clear Pending Queue')}</span>
            </button>
            <button
              onClick={dismissStuckAlert}
              className="p-1 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 rounded-lg cursor-pointer"
              title={tr('بستن پیام', 'إغلاق الرسالة', 'Dismiss')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Navbar */}
      <header className="bg-[#FDFBF7]/90 dark:bg-slate-900/90 border-b border-stone-200/90 dark:border-slate-800 backdrop-blur-md shrink-0 relative z-40 pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]" id="main-header">
        <div className="w-full max-w-7xl mx-auto px-2 sm:px-6 lg:px-8 min-h-14 sm:min-h-16 py-1 flex items-center">
          <div 
            className={`w-full h-full flex items-center justify-between gap-1.5 sm:gap-4 xl:gap-8 ${
              isCompactNavLayout ? '' : 'xl:grid xl:grid-cols-[auto_1fr_auto]'
            }`}
          >
          
            {/* 1. Logo */}
            <div className={`flex items-center justify-start gap-1.5 sm:gap-3 min-w-0 ${isCompactNavLayout ? 'w-full' : 'w-full xl:w-auto'}`}>
              <div className={`flex items-center gap-1.5 sm:gap-3 group cursor-pointer min-w-0 justify-start ${isCompactNavLayout ? 'flex-1' : 'flex-1 xl:flex-initial'}`} onClick={() => setActiveTab('tree')}>
                <div className="relative p-1.5 sm:p-2 bg-gradient-to-br from-[#1B4332] to-[#112A1F] rounded-xl text-white shadow-sm border border-[#9A6B2F]/40 group-hover:opacity-95 transition-all duration-200 flex items-center justify-center shrink-0" id="logo-icon">
                  <Trees className="w-4.5 h-4.5 sm:w-5.5 sm:h-5.5 text-amber-200/95" />
                  
                  {/* Calm Online / Offline Status Dot */}
                  <span 
                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 sm:w-3 h-2.5 sm:h-3 rounded-full border-2 border-[#FDFBF7] dark:border-slate-900 transition-colors duration-300 ${
                      isOnline && isCloudSynced && !hasPendingWrites
                        ? 'bg-emerald-500' 
                        : 'bg-amber-500'
                    }`}
                    title={
                      !isOnline
                        ? tr('آفلاین (عدم اتصال به اینترنت)', 'غير متصل (لا يوجد اتصال بالإنترنت)', 'Offline (No internet connection)')
                        : isQuotaExceeded
                        ? tr('حالت محلی (تکمیل سهمیه روزانه سرور ابری)', 'الوضع المحلي (اكتملت الحصة اليومية للسحابة)', 'Local mode (Daily cloud quota reached)')
                        : (hasPendingWrites || !isCloudSynced)
                        ? tr('در حال همگام‌سازی با سرور ابری', 'جاري المزامنة مع السحابة', 'Syncing with cloud server')
                        : tr('آنلاین (برقرار و همگام با دیتابیس ابری)', 'متصل ومتزامن مع قاعدة البيانات السحابية', 'Online (Synced with cloud database)')
                    }
                    id="tree-icon-status-dot"
                  />
                </div>
                <div className={`flex flex-col min-w-0 ${isRtl ? 'text-right' : 'text-left'}`}>
                  <h1 className="text-[11px] sm:text-base xl:text-lg font-black text-emerald-950 dark:text-emerald-300 tracking-tight font-sans leading-tight truncate">
                    {t('app.title')}
                  </h1>
                  <p className="hidden min-[380px]:block text-[8px] sm:text-xs text-emerald-800/80 dark:text-emerald-400/80 font-bold tracking-wide mt-0.5 truncate">
                    {t('app.subtitle')}
                  </p>
                </div>
              </div>

              {/* Mobile & Tablet Header Manual Update Button */}
              <button
                type="button"
                id="btn-mobile-header-update"
                onClick={handleAutoInstallClick}
                title={tr('بررسی و بروزرسانی دستی برنامه', 'فحص وتحديث التطبيق يدوياً', 'Check & update app manually')}
                aria-label={tr('بروزرسانی', 'تحديث', 'Update')}
                className={`${isCompactNavLayout ? 'flex' : 'flex xl:hidden'} relative min-h-[36px] min-w-[36px] px-2.5 sm:px-3 py-1.5 bg-[#FAF4E8] hover:bg-[#F2E7D5] dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-[#7A521E] dark:text-amber-200 border border-[#9A6B2F]/40 dark:border-amber-700/60 rounded-xl text-[11px] sm:text-xs font-black items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer shrink-0 whitespace-nowrap`}
              >
                <RotateCcw className={`w-3.5 h-3.5 text-[#9A6B2F] dark:text-amber-300 shrink-0 ${isRefreshingData ? 'animate-spin' : ''}`} />
                <span className="hidden min-[360px]:inline">
                  {isRefreshingData ? t('nav.refreshing') : tr('بروزرسانی', 'تحديث', 'Update')}
                </span>
                {hasAnyPendingAppUpdate && (
                  <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" />
                )}
              </button>
            </div>

            {/* 2. Middle Tools: Advanced Search, Language Selector, Shortcuts, Accessibility, PWA & Cloud Refresh */}
            <div className={`${isCompactNavLayout ? 'hidden' : 'hidden xl:flex'} items-center justify-between gap-1.5 xl:gap-2 px-3 xl:px-4 w-full`} id="header-search-container" style={{ justifyContent: 'space-between' }}>
              <div className="flex items-center gap-1.5 xl:gap-2">
                {featuresVisibility.showAdvancedSearch !== false && (
                  <button
                    onClick={() => setIsCommandPaletteOpen(true)}
                    className="px-3.5 py-1.5 bg-[#1B4332] hover:bg-[#143326] text-white border border-[#143326] rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95 whitespace-nowrap"
                    id="header-btn-advanced-search"
                    title={t('nav.searchAdvanced')}
                  >
                    <Search className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                    <span className="text-white">{t('nav.searchBtn')}</span>
                  </button>
                )}

                {/* Compact Display Settings Dropdown (Shortcuts, Accessibility, Overview Hub) */}
                <div className="relative shrink-0" ref={displayMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLangMenuOpen(false);
                      setIsDisplayMenuOpen((prev) => !prev);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer active:scale-95 flex items-center gap-1.5 whitespace-nowrap ${
                      isDisplayMenuOpen
                        ? 'bg-[#1B4332] text-white border-[#143326]'
                        : 'bg-stone-100/80 hover:bg-stone-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-700 dark:text-slate-200 border-stone-200 dark:border-slate-700'
                    }`}
                    title={tr('تنظیمات نمایش', 'إعدادات العرض', 'Display Settings')}
                    id="header-btn-display-menu"
                  >
                    <Sliders className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden xl:inline">{tr('تنظیمات نمایش', 'العرض', 'Display')}</span>
                    <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isDisplayMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isDisplayMenuOpen && (
                    <div
                      dir={dir}
                      className={`absolute ${isRtl ? 'right-0 text-right' : 'left-0 text-left'} top-full mt-2 w-56 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-natural-border/90 dark:border-slate-800 p-1.5 z-[9999] animate-in fade-in zoom-in-95 duration-150`}
                      id="dropdown-display-menu"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setIsDisplayMenuOpen(false);
                          setIsOverviewModalOpen(true);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
                        id="header-btn-heritage-overview"
                      >
                        <LayoutGrid className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                        <span>{tr('پیشخوان خاندان', 'لوحة العائلة', 'Heritage Hub')}</span>
                      </button>

                      {featuresVisibility.showThemeAndAccessibilityControls !== false && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setIsDisplayMenuOpen(false);
                              setIsAccessibilityOpen(true);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
                            id="header-btn-accessibility"
                          >
                            <Eye className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                            <span>{t('nav.accessibility')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setIsDisplayMenuOpen(false);
                              setIsShortcutsModalOpen(true);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
                            id="header-btn-shortcuts"
                          >
                            <Keyboard className="w-4 h-4 text-stone-500 dark:text-slate-400 shrink-0" />
                            <span>{t('nav.shortcuts')}</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Compact Language Dropdown (Icon + Selected Language; click reveals other options) */}
                {featuresVisibility.showLanguageSwitcher !== false && (
                  <div className="relative shrink-0" ref={langMenuRef} id="header-language-switcher">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDisplayMenuOpen(false);
                        setIsLangMenuOpen((prev) => !prev);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer active:scale-95 flex items-center gap-1.5 whitespace-nowrap ${
                        isLangMenuOpen
                          ? 'bg-[#1B4332] text-white border-[#143326]'
                          : 'bg-stone-100/80 hover:bg-stone-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-700 dark:text-slate-200 border-stone-200 dark:border-slate-700'
                      }`}
                      aria-label={t('lang.label')}
                      title={t('lang.label')}
                      id="header-btn-language-toggle"
                    >
                      <Globe className={`w-3.5 h-3.5 shrink-0 ${isLangMenuOpen ? 'text-amber-200' : 'text-[#1B4332] dark:text-emerald-400'}`} />
                      <span>{language === 'fa' ? 'فارسی' : language === 'ar' ? 'العربية' : 'EN'}</span>
                    </button>

                    {isLangMenuOpen && (
                      <div
                        dir={dir}
                        className={`absolute ${isRtl ? 'right-0 text-right' : 'left-0 text-left'} top-full mt-2 w-32 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-natural-border/90 dark:border-slate-800 p-1.5 z-[9999] animate-in fade-in zoom-in-95 duration-150`}
                        id="dropdown-language-menu"
                      >
                        {(['fa', 'ar', 'en'] as AppLanguage[])
                          .filter((langCode) => langCode !== language)
                          .map((langCode) => (
                            <button
                              key={`lang_btn_${langCode}`}
                              type="button"
                              onClick={() => {
                                setLanguage(langCode);
                                setIsLangMenuOpen(false);
                              }}
                              className={`w-full px-3 py-2 rounded-xl text-xs font-bold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap ${isRtl ? 'text-right' : 'text-left'}`}
                              id={`btn-lang-${langCode}`}
                            >
                              {langCode === 'fa' ? 'فارسی' : langCode === 'ar' ? 'العربية' : 'EN'}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {(featuresVisibility.showPwaInstallButton !== false || featuresVisibility.showClientRefreshButton !== false) && (
                <button
                  onClick={handleAutoInstallClick}
                  className="relative px-3 py-1.5 bg-[#FAF4E8] hover:bg-[#F2E7D5] dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-[#7A521E] dark:text-amber-200 border border-[#9A6B2F]/40 dark:border-amber-700/60 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                  title={
                    pwaUpdateState.isStandalone
                      ? tr('مرکز بروزرسانی و وضعیت آفلاین', 'مركز التحديث والوضع أوفلاين', 'Offline & Update Hub')
                      : tr('نصب برنامه و بروزرسانی آفلاین', 'تثبيت التطبيق والتحديث أوفلاين', 'Install App & Offline Updates')
                  }
                  id="header-btn-pwa-install"
                >
                  {pwaUpdateState.isStandalone || isRefreshingData ? (
                    <RotateCcw className={`w-3.5 h-3.5 text-[#9A6B2F] dark:text-amber-300 shrink-0 ${isRefreshingData ? 'animate-spin' : ''}`} />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-[#9A6B2F] dark:text-amber-300 shrink-0" />
                  )}
                  <span>
                    {isRefreshingData
                      ? t('nav.refreshing')
                      : pwaUpdateState.isStandalone
                      ? tr('بروزرسانی', 'تحديث', 'Update')
                      : tr('نصب و بروزرسانی', 'تثبيت وتحديث', 'Install & Update')}
                  </span>
                  {hasAnyPendingAppUpdate && (
                    <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" />
                  )}
                </button>
              )}
            </div>

            {/* 3. Views Navigation Tabs & Unified Features Dropdown */}
            <nav className={`${isCompactNavLayout ? 'hidden' : 'hidden xl:flex'} items-center justify-end gap-1 bg-stone-100/80 dark:bg-slate-800/70 p-1 rounded-xl border border-stone-200/90 dark:border-slate-700 shrink-0`} id="desktop-tabs">
              {featuresVisibility.showFamilyTree !== false && (
                <button
                  onClick={() => setActiveTab('tree')}
                  className={`flex items-center gap-1.5 xl:gap-2 px-3 xl:px-4 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'tree'
                      ? 'bg-white dark:bg-slate-900 text-[#1B4332] dark:text-emerald-300 border border-[#9A6B2F]/35 shadow-2xs'
                      : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 hover:bg-white/60 dark:hover:bg-slate-800'
                  }`}
                  id="tab-tree"
                >
                  <Trees className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                  <span>{t('nav.tree')}</span>
                </button>
              )}

              {featuresVisibility.showReportsTab !== false && (
                <button
                  onClick={() => setActiveTab('reports')}
                  className={`flex items-center gap-1.5 xl:gap-2 px-3 xl:px-4 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'reports' || activeTab === 'stats' || activeTab === 'timeline'
                      ? 'bg-white dark:bg-slate-900 text-[#1B4332] dark:text-emerald-300 border border-[#9A6B2F]/35 shadow-2xs'
                      : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 hover:bg-white/60 dark:hover:bg-slate-800'
                  }`}
                  id="tab-reports"
                >
                  <BarChart2 className="w-4 h-4 shrink-0" />
                  <span>{t('nav.reports')}</span>
                </button>
              )}

              {/* بخش امکانات - Unified Features Dropdown */}
              {hasAnyVisibleFeature && (
                <div className="relative min-w-[92px] shrink-0" ref={featuresMenuRef} style={{ minWidth: '92px' }}>
                  <button
                    onClick={() => setIsFeaturesMenuOpen(!isFeaturesMenuOpen)}
                    className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      isFeaturesMenuOpen
                        ? 'bg-[#1B4332] text-white font-black shadow-2xs'
                        : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 hover:bg-white/60 dark:hover:bg-slate-800'
                    }`}
                    title={t('nav.featuresTitle')}
                    id="header-btn-features-menu"
                  >
                    <Sparkles className={`w-3.5 h-3.5 shrink-0 ${isFeaturesMenuOpen ? 'text-amber-300' : 'text-[#9A6B2F] dark:text-amber-400'}`} />
                    <span>{t('nav.features')}</span>
                    <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isFeaturesMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                {/* Dropdown Menu Popover */}
                {isFeaturesMenuOpen && (
                  <div 
                    dir={dir}
                    className={`absolute ${isRtl ? 'right-0 text-right' : 'left-0 text-left'} top-full mt-2 w-72 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-natural-border/90 dark:border-slate-800 p-2 z-[9999] animate-in fade-in zoom-in-95 duration-150`}
                    id="dropdown-features-menu"
                  >
                    <div className="px-2.5 py-1.5 border-b border-natural-border/50 dark:border-slate-800 mb-1">
                      <span className="text-[11px] font-black text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        <span>{t('nav.featuresTitle')}</span>
                      </span>
                    </div>

                    {/* Traditional Leaf Botanical Tree */}
                    {featuresVisibility.showTraditionalLeafTree && (
                      <button
                        onClick={() => {
                          setTraditionalLeafInitialMemberId(selectedMemberId || null);
                          setIsTraditionalLeafTreeOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-traditional-leaf-tree"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 group-hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                          <Trees className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {t('feat.leafTree')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.leafTreeDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* Kinship Calculator */}
                    {featuresVisibility.showKinshipCalculator !== false && (
                      <button
                        onClick={() => {
                          openKinshipCalculator(null);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-kinship-calculator"
                      >
                        <div className="w-8 h-8 rounded-lg bg-amber-500/15 group-hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                          <GitBranch className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                            <span className="truncate">{t('feat.kinship')}</span>
                            <span className="text-[9px] bg-amber-500/20 text-amber-800 dark:text-amber-300 px-1 rounded font-bold shrink-0">K</span>
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.kinshipDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 3. Family Reunion Hub */}
                    {featuresVisibility.showReunionHub !== false && (
                      <button
                        onClick={() => {
                          handleOpenReunionHub('hub');
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-purple-50 dark:hover:bg-purple-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-reunion-hub"
                      >
                        <div className="w-8 h-8 rounded-lg bg-purple-500/15 group-hover:bg-purple-500/25 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                          <Users className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">{t('feat.reunion')}</div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.reunionDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 5. Classical Lineage Scroll */}
                    {featuresVisibility.showLineageScroll !== false && (
                      <button
                        onClick={() => {
                          setReportsSubTab('scroll');
                          setActiveTab('reports');
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-lineage-scroll"
                      >
                        <div className="w-8 h-8 rounded-lg bg-amber-500/15 group-hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                          <Scroll className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">{t('feat.scroll')}</div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.scrollDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 7. Guest Contribution Link / Form */}
                    {featuresVisibility.showGuestContribution !== false && (
                      <button
                        onClick={() => {
                          setContributionInitialMemberId(selectedMemberId || null);
                          setIsGuestContributionOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-guest-contribution"
                      >
                        <div className="w-8 h-8 rounded-lg bg-amber-500/15 group-hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                          <Send className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {t('feat.guestContrib')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.guestContribDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 8. Facial Resemblance & Generational Photo Matrix */}
                    {featuresVisibility.showFacialResemblance && (
                      <button
                        onClick={() => {
                          setResemblanceInitialDescendantId(selectedMemberId || null);
                          setIsFacialResemblanceOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-facial-resemblance"
                      >
                        <div className="w-8 h-8 rounded-lg bg-sky-500/15 group-hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                          <Camera className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {t('feat.facial')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.facialDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 9. Photo Restoration & Colorizer */}
                    {featuresVisibility.showPhotoRestoration && (
                      <button
                        onClick={() => {
                          setPhotoRestorationMemberId(selectedMemberId || null);
                          setIsPhotoRestorationOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-photo-restoration"
                      >
                        <div className="w-8 h-8 rounded-lg bg-teal-500/15 group-hover:bg-teal-500/25 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                          <Wand2 className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {t('feat.photoRestore')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.photoRestoreDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 10. Shafii Inheritance Calculator */}
                    {featuresVisibility.showShafiiInheritance && (
                      <button
                        onClick={() => {
                          setInheritanceDeceasedMemberId(selectedMember?.isDeceased ? selectedMemberId : null);
                          setIsShafiiInheritanceOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-shafii-inheritance"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 group-hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                          <Scale className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {t('feat.inheritance')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.inheritanceDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 11. Karian Historic Cemetery Map */}
                    {featuresVisibility.showKarianCemetery && (
                      <button
                        onClick={() => {
                          setCemeteryInitialMemberId(selectedMember?.isDeceased ? selectedMemberId : null);
                          setIsKarianCemeteryOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-karian-cemetery"
                      >
                        <div className="w-8 h-8 rounded-lg bg-amber-500/15 group-hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {t('feat.cemetery')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.cemeteryDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 12. Weekly Quran Gathering */}
                    {featuresVisibility.showQuranGathering && (
                      <button
                        onClick={() => {
                          setQuranGatheringInitialTab('session');
                          setIsQuranGatheringOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-quran-gathering"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 group-hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                          <BookOpen className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {t('feat.quran')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.quranDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 13. Clan Charity & Qard al-Hasan Fund */}
                    {featuresVisibility.showCharityFund !== false && (
                      <button
                        onClick={() => {
                          setCharityFundInitialTab('overview');
                          setIsCharityFundOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-charity-fund"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 group-hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                          <HeartHandshake className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {t('feat.charityFund')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.charityFundDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 14. Your Ads ("تبلیغات شما") */}
                    {featuresVisibility.showCommunityAds !== false && (
                      <button
                        onClick={() => {
                          setCommunityAdsInitialAdId(null);
                          setIsCommunityAdsOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-community-ads"
                      >
                        <div className="w-8 h-8 rounded-lg bg-amber-500/15 group-hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                          <Megaphone className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {t('feat.communityAds')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">{t('feat.communityAdsDesc')}</div>
                        </div>
                      </button>
                    )}

                    {/* 15. Family Chat & Group Messaging */}
                    {featuresVisibility.showFamilyChat !== false && (
                      <button
                        onClick={() => {
                          setIsFamilyChatOpen(true);
                          setIsFeaturesMenuOpen(false);
                        }}
                        className={`w-full p-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl ${isRtl ? 'text-right' : 'text-left'} flex items-center gap-2.5 transition-all cursor-pointer group`}
                        id="menu-item-family-chat"
                      >
                        <div className="w-8 h-8 rounded-lg bg-[#1B4332]/15 group-hover:bg-[#1B4332]/25 text-[#1B4332] dark:text-emerald-300 flex items-center justify-center shrink-0 relative">
                          <MessageCircle className="w-4 h-4" />
                          {unreadChatCount > 0 && (
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 absolute -top-0.5 -end-0.5 border border-white" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                            {tr('چت خانوادگی و گروه‌ها', 'الدردشة العائلية', 'Family Chat')}
                          </div>
                          <div className="text-[10px] text-natural-sub dark:text-slate-400 truncate">
                            {tr('گفتگوی مستقیم و گروهی اعضای خاندان', 'محادثات فردية وجماعية', 'Direct & group messaging')}
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                )}
                </div>
              )}
              <button
                onClick={handleOpenManagementTab}
                className={`flex items-center gap-1.5 xl:gap-2 px-3 xl:px-4 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'management' || activeTab === 'list'
                    ? 'bg-white dark:bg-slate-900 text-[#1B4332] dark:text-emerald-300 border border-[#9A6B2F]/35 shadow-2xs'
                    : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 hover:bg-white/60 dark:hover:bg-slate-800'
                }`}
                id="tab-management"
              >
                <Sliders className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                <span>{t('nav.management')}</span>
              </button>
              {featuresVisibility.showAboutTab !== false && (
                <button
                  onClick={() => setActiveTab('about')}
                  className={`flex items-center gap-1.5 xl:gap-2 px-3 xl:px-4 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === 'about'
                      ? 'bg-white dark:bg-slate-900 text-[#1B4332] dark:text-emerald-300 border border-[#9A6B2F]/35 shadow-2xs'
                      : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 hover:bg-white/60 dark:hover:bg-slate-800'
                  }`}
                  id="tab-about"
                >
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>{t('nav.about')}</span>
                </button>
              )}
            </nav>

          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          dir={dir}
          className={`${isCompactNavLayout ? 'flex' : 'xl:hidden flex'} fixed inset-0 z-50 bg-natural-dark/50 backdrop-blur-xs ${isRtl ? 'text-right' : 'text-left'}`}
          id="mobile-menu-overlay"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-76 max-w-[85vw] bg-white dark:bg-slate-900 dark:text-slate-100 h-full shadow-2xl p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] flex flex-col space-y-5 overflow-y-auto overscroll-contain"
            id="mobile-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center border-b border-natural-border dark:border-slate-800 pb-3">
              <span className="font-black text-natural-dark dark:text-slate-100 text-sm flex items-center gap-2">
                <Menu className="w-4 h-4 text-primary" />
                <span>{t('nav.menuTitle')}</span>
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-[36px] min-h-[36px] p-1.5 flex items-center justify-center hover:bg-natural-footer/50 dark:hover:bg-slate-800 rounded-lg text-natural-sub dark:text-slate-300 cursor-pointer"
                id="btn-close-mobile-menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile Drawer Language Switcher */}
            {featuresVisibility.showLanguageSwitcher !== false && (
              <div className="flex items-center justify-between gap-2 bg-emerald-50/70 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl p-2" id="mobile-language-switcher">
                <span className="text-[11px] font-black text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>{t('lang.label')}</span>
                </span>
                <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
                  {(['fa', 'ar', 'en'] as AppLanguage[]).map((langCode) => (
                    <button
                      key={`mob_lang_${langCode}`}
                      type="button"
                      onClick={() => setLanguage(langCode)}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-black transition-all cursor-pointer ${
                        language === langCode
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {langCode === 'fa' ? 'فارسی' : langCode === 'ar' ? 'العربية' : 'English'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Actions inside Mobile Drawer */}
            <div className="space-y-2 bg-natural-footer/30 p-3 rounded-2xl border border-natural-border/60">
              {featuresVisibility.showClientRefreshButton !== false && (
                <button
                  onClick={() => {
                    handleClientForceRefresh();
                    setMobileMenuOpen(false);
                  }}
                  disabled={isRefreshingData}
                  className="w-full p-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-xs border border-emerald-500/50"
                  id="btn-mobile-drawer-force-refresh"
                >
                  <RotateCcw className={`w-4 h-4 ${isRefreshingData ? 'animate-spin text-amber-300' : ''}`} />
                  <span>{isRefreshingData ? t('nav.refreshing') : t('nav.refresh')}</span>
                </button>
              )}

              {featuresVisibility.showThemeAndAccessibilityControls !== false && (
                <>
                  <button
                    onClick={() => {
                      setIsThemeSettingsOpen(true);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full p-2.5 bg-white dark:bg-slate-800 text-natural-dark dark:text-slate-100 hover:bg-natural-footer rounded-xl text-xs font-black flex items-center justify-between px-3 cursor-pointer shadow-xs border border-natural-border dark:border-slate-700"
                    id="btn-mobile-drawer-theme"
                  >
                    <div className="flex items-center gap-2">
                      <Palette className="w-4 h-4 text-primary" />
                      <span>{t('nav.themeSettings')}</span>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                      autoTheme.isDarkMode ? 'bg-indigo-950 text-indigo-300 border-indigo-700' : 'bg-amber-100 text-amber-900 border-amber-300'
                    }`}>
                      {autoTheme.isDarkMode ? '🌙' : '☀️'}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setIsAccessibilityOpen(true);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full p-2.5 bg-white dark:bg-slate-800 text-natural-dark dark:text-slate-100 hover:bg-natural-footer rounded-xl text-xs font-black flex items-center justify-between px-3 cursor-pointer shadow-xs border border-natural-border dark:border-slate-700"
                    id="btn-mobile-drawer-accessibility"
                  >
                    <div className="flex items-center gap-2">
                      <Eye className="w-4 h-4 text-emerald-600" />
                      <span>{t('nav.accessibility')}</span>
                    </div>
                  </button>
                </>
              )}

              {featuresVisibility.showPwaInstallButton !== false && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setIsOfflineUpdateModalOpen(true);
                  }}
                  className="w-full min-h-[44px] p-2.5 bg-[#FAF4E8] hover:bg-[#F2E7D5] dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-[#7A521E] dark:text-amber-200 font-black rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs border border-[#9A6B2F]/40"
                  id="btn-mobile-drawer-pwa"
                >
                  {pwaUpdateState.isStandalone ? (
                    <RotateCcw className="w-4 h-4 text-[#9A6B2F] dark:text-amber-300" />
                  ) : (
                    <Download className="w-4 h-4 text-[#9A6B2F] dark:text-amber-300" />
                  )}
                  <span>
                    {pwaUpdateState.isStandalone
                      ? tr('مرکز آپدیت و نسخه آفلاین', 'مركز التحديث والوضع أوفلاين', 'Offline Hub & Manual Update')
                      : tr('نصب اپلیکیشن مستقل و آپدیت آفلاین', 'تثبيت التطبيق المستقل والتحديث أوفلاين', 'Install Standalone App & Offline Updates')}
                  </span>
                </button>
              )}

              {/* Direct WhatsApp Contact Button in Mobile Drawer */}
              {featuresVisibility.showWhatsappAdminContact !== false && (
                <a
                  href={`https://api.whatsapp.com/send?phone=${formatWhatsAppNumber(adminWhatsApp)}&text=${encodeURIComponent(tr('سلام جناب مدیر، پیام مستقیم از برنامه شجره‌نامه خانوادگی صدیقی.', 'مرحباً مدير النظام، رسالة مباشرة من تطبيق شجرة عائلة الصديقي.', 'Hello Admin, direct message from the Seddiqi Family Tree app.'))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full p-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-95"
                  id="btn-mobile-drawer-whatsapp"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-100" />
                  <span>{t('nav.whatsappAdmin')}</span>
                </a>
              )}

              {/* Special Features Grid for Mobile Drawer - Complete Parity with Desktop */}
              {hasAnyVisibleFeature && (
                <div className="pt-2 border-t border-natural-border/60">
                  <span className="text-[11px] font-extrabold text-natural-sub px-1 pb-1.5 block">{t('nav.featuresTitle')}</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {/* 1. Traditional Leaf Botanical Tree */}
                    {featuresVisibility.showTraditionalLeafTree && (
                      <button
                        onClick={() => {
                          setTraditionalLeafInitialMemberId(selectedMemberId || null);
                          setIsTraditionalLeafTreeOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 rounded-xl border border-emerald-300/80 text-[11px] font-black flex items-center gap-2 cursor-pointer shadow-2xs col-span-2 justify-center"
                        id="btn-mobile-drawer-traditional-leaf-tree"
                      >
                        <Trees className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span className="truncate">{t('feat.leafTree')}</span>
                      </button>
                    )}

                    {/* 2. Kinship Calculator */}
                    {featuresVisibility.showKinshipCalculator !== false && (
                      <button
                        onClick={() => {
                          openKinshipCalculator(null);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2.5 bg-amber-50 hover:bg-amber-100 text-amber-950 rounded-xl border border-amber-300/80 text-[11px] font-black flex items-center gap-2 cursor-pointer shadow-2xs col-span-2 justify-center"
                        id="btn-mobile-drawer-kinship"
                      >
                        <GitBranch className="w-4 h-4 text-amber-700 shrink-0" />
                        <span className="truncate">{t('feat.kinship')}</span>
                      </button>
                    )}

                    {/* 3. Family Reunion Hub */}
                    {featuresVisibility.showReunionHub !== false && (
                      <button
                        onClick={() => {
                          handleOpenReunionHub('hub');
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-purple-50 hover:bg-purple-100 text-purple-950 rounded-xl border border-purple-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Users className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                        <span className="truncate">{t('feat.reunion')}</span>
                      </button>
                    )}

                    {/* 4. Classical Lineage Scroll */}
                    {featuresVisibility.showLineageScroll !== false && (
                      <button
                        onClick={() => {
                          setReportsSubTab('scroll');
                          setActiveTab('reports');
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-amber-50 hover:bg-amber-100 text-amber-950 rounded-xl border border-amber-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Scroll className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span className="truncate">{t('feat.scroll')}</span>
                      </button>
                    )}

                    {/* 5. Guest Contribution Link / Form */}
                    {featuresVisibility.showGuestContribution !== false && (
                      <button
                        onClick={() => {
                          setContributionInitialMemberId(selectedMemberId || null);
                          setIsGuestContributionOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-amber-50 hover:bg-amber-100 text-amber-950 rounded-xl border border-amber-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs col-span-2 justify-center"
                      >
                        <Send className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="truncate">{t('feat.guestContrib')}</span>
                      </button>
                    )}

                    {/* 6. Facial Resemblance & Generational Photo Matrix */}
                    {featuresVisibility.showFacialResemblance && (
                      <button
                        onClick={() => {
                          setResemblanceInitialDescendantId(selectedMemberId || null);
                          setIsFacialResemblanceOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-sky-50 hover:bg-sky-100 text-sky-950 rounded-xl border border-sky-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Camera className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span className="truncate">{t('feat.facial')}</span>
                      </button>
                    )}

                    {/* 7. Photo Restoration & Colorizer */}
                    {featuresVisibility.showPhotoRestoration && (
                      <button
                        onClick={() => {
                          setPhotoRestorationMemberId(selectedMemberId || null);
                          setIsPhotoRestorationOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-teal-50 hover:bg-teal-100 text-teal-950 rounded-xl border border-teal-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Wand2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span className="truncate">{t('feat.photoRestore')}</span>
                      </button>
                    )}

                    {/* 8. Shafii Inheritance Calculator */}
                    {featuresVisibility.showShafiiInheritance && (
                      <button
                        onClick={() => {
                          setInheritanceDeceasedMemberId(selectedMember?.isDeceased ? selectedMemberId : null);
                          setIsShafiiInheritanceOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 rounded-xl border border-emerald-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs col-span-2 justify-center"
                      >
                        <Scale className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{t('feat.inheritance')}</span>
                      </button>
                    )}

                    {/* 9. Karian Historic Cemetery Map */}
                    {featuresVisibility.showKarianCemetery && (
                      <button
                        onClick={() => {
                          setCemeteryInitialMemberId(selectedMember?.isDeceased ? selectedMemberId : null);
                          setIsKarianCemeteryOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-amber-50 hover:bg-amber-100 text-amber-950 rounded-xl border border-amber-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs col-span-2 justify-center"
                      >
                        <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="truncate">{t('feat.cemetery')}</span>
                      </button>
                    )}

                    {/* 10. Weekly Quran Gathering */}
                    {featuresVisibility.showQuranGathering && (
                      <button
                        onClick={() => {
                          setQuranGatheringInitialTab('session');
                          setIsQuranGatheringOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 rounded-xl border border-emerald-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs col-span-2 justify-center"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{t('feat.quran')}</span>
                      </button>
                    )}

                    {/* 11. Clan Charity & Qard al-Hasan Fund */}
                    {featuresVisibility.showCharityFund !== false && (
                      <button
                        onClick={() => {
                          setCharityFundInitialTab('overview');
                          setIsCharityFundOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 rounded-xl border border-emerald-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs col-span-2 justify-center"
                        id="btn-mobile-drawer-charity-fund"
                      >
                        <HeartHandshake className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="truncate">{t('feat.charityFund')}</span>
                      </button>
                    )}

                    {/* 12. Your Ads ("تبلیغات شما") */}
                    {featuresVisibility.showCommunityAds !== false && (
                      <button
                        onClick={() => {
                          setCommunityAdsInitialAdId(null);
                          setIsCommunityAdsOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-amber-50 hover:bg-amber-100 text-amber-950 rounded-xl border border-amber-300/80 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs col-span-2 justify-center"
                        id="btn-mobile-drawer-community-ads"
                      >
                        <Megaphone className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span className="truncate">{t('feat.communityAds')}</span>
                      </button>
                    )}

                    {/* 13. Family Chat */}
                    {featuresVisibility.showFamilyChat !== false && (
                      <button
                        onClick={() => {
                          setIsFamilyChatOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        className="p-2 bg-[#1B4332] hover:bg-[#143527] text-white rounded-xl border border-amber-300/60 text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-2xs col-span-2 justify-center"
                        id="btn-mobile-drawer-family-chat"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span className="truncate">{tr('چت خانوادگی و گروه‌ها', 'الدردشة العائلية', 'Family Chat')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
            
            <div className="flex flex-col gap-1" id="mobile-tabs-list">
              <span className="text-[11px] font-extrabold text-natural-sub px-2 pt-1">{t('nav.sections')}</span>
              {featuresVisibility.showReportsTab !== false && (
                <button
                  onClick={() => {
                    setActiveTab('reports');
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-3 px-3.5 py-2.5 text-xs font-black rounded-xl ${isRtl ? 'text-right' : 'text-left'} ${
                    activeTab === 'reports' || activeTab === 'stats' || activeTab === 'timeline' ? 'bg-primary text-white shadow-xs' : 'text-natural-text hover:bg-natural-footer/40'
                  }`}
                  id="btn-mobile-drawer-reports"
                >
                  <BarChart2 className="w-4.5 h-4.5" />
                  <span>{t('nav.reports')}</span>
                </button>
              )}
              {featuresVisibility.showReportsTab !== false && featuresVisibility.showDocumentsTab !== false && (
                <button
                  onClick={() => {
                    setReportsSubTab('documents');
                    setActiveTab('documents');
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-3 px-3.5 py-2.5 text-xs font-black rounded-xl ${isRtl ? 'text-right' : 'text-left'} ${
                    activeTab === 'documents' ? 'bg-primary text-white shadow-xs' : 'text-natural-text hover:bg-natural-footer/40'
                  }`}
                >
                  <FileText className="w-4.5 h-4.5 text-emerald-600" />
                  <span>{t('nav.documentsFull')}</span>
                </button>
              )}
              <button
                onClick={() => {
                  handleOpenManagementTab();
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center justify-between px-3.5 py-2.5 text-xs font-black rounded-xl ${isRtl ? 'text-right' : 'text-left'} ${
                  activeTab === 'management' || activeTab === 'list' ? 'bg-primary text-white shadow-xs' : 'text-natural-text hover:bg-natural-footer/40'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Sliders className="w-4.5 h-4.5" />
                  <span>{t('nav.managementFull')}</span>
                </div>
              </button>
              {featuresVisibility.showAboutTab !== false && (
                <button
                  onClick={() => {
                    setActiveTab('about');
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-3 px-3.5 py-2.5 text-xs font-black rounded-xl ${isRtl ? 'text-right' : 'text-left'} ${
                    activeTab === 'about' ? 'bg-primary text-white shadow-xs' : 'text-natural-text hover:bg-natural-footer/40'
                  }`}
                >
                  <HelpCircle className="w-4.5 h-4.5" />
                  <span>{t('nav.about')}</span>
                </button>
              )}
            </div>
          </div>
          {/* Dismiss background */}
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Workspace Workspace Layout */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative" id="workspace-layout">
        
        {/* Core Workspace Screens switching based on activeTab */}
        <div className={`flex-1 h-full min-h-0 flex flex-col relative overflow-hidden ${isCompactNavLayout ? 'pb-[calc(56px+env(safe-area-inset-bottom,0px))]' : 'pb-[calc(56px+env(safe-area-inset-bottom,0px))] xl:pb-0'}`} id="tab-workspace-wrapper">
          {/* Firestore Quota Limit Exceeded Graceful Banner (مخصوص مدیر سامانه) */}
          {isAdminAuthenticated && isQuotaExceeded && !isHostDbLocked && !isQuotaBannerDismissed && (
            <div className="print-hide bg-gradient-to-r from-amber-950 via-amber-900 to-amber-950 text-amber-50 px-4 py-2.5 border-b border-amber-600/60 shadow-lg flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm z-50 animate-in fade-in slide-in-from-top-1 duration-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 bg-amber-700/80 rounded-lg text-amber-200 shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className={`${isRtl ? 'text-right' : 'text-left'} leading-relaxed`}>
                  <span className="font-bold text-amber-200">
                    {tr('اطلاعیه سهمیه پایگاه داده ابری (Firestore Free Tier): ', 'إشعار حصة قاعدة البيانات السحابية (Firestore Free Tier): ', 'Cloud Database Quota Notice (Firestore Free Tier): ')}
                  </span>
                  <span className="text-amber-100">
                    {tr(
                      'سقف مصرف روزانه رایگان پایگاه داده ابری تکمیل شده است. سامانه به‌صورت هوشمند روی حافظه محلی فعال است و کلیه اطلاعات و امکانات شجره‌نامه بدون اختلال در دسترس شماست. سهمیه فردا مجدداً ریست خواهد شد.',
                      'تم استهلاك الحد اليومي المجاني لقاعدة البيانات السحابية. يعمل النظام بذكاء على الذاكرة المحلية وجميع بيانات وميزات شجرة العائلة متاحة دون انقطاع. ستتجدد الحصة غداً.',
                      'The daily free cloud database quota has been reached. The app continues seamlessly using local storage with all features intact. The quota resets tomorrow.'
                    )}
                  </span>
                </div>
              </div>
              <div className={`flex items-center gap-2 ${isRtl ? 'mr-auto' : 'ml-auto'} shrink-0`}>
                <a
                  href="https://console.firebase.google.com/project/scenic-skyline-nx4wp/firestore/databases/ai-studio-remix-03dd66ca-422f-434f-aadd-f5a4993552f4/data?openUpgradeDialog=true"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs rounded-lg transition-all flex items-center gap-1.5 shadow-sm border border-amber-400/40"
                  title={tr('باز کردن کنسول فایربیس و ارتقای سهمیه', 'فتح وحدة تحكم Firebase وترقية الحصة', 'Open Firebase Console to upgrade quota')}
                >
                  <span>{tr('ارتقای سهمیه یا بررسی دیتابیس', 'ترقية الحصة أو فحص قاعدة البيانات', 'Upgrade Quota / Check DB')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setIsQuotaBannerDismissed(true)}
                  className="p-1 hover:bg-amber-700/60 rounded-lg text-amber-200 hover:text-white transition-all cursor-pointer"
                  title={tr('بستن این پیام', 'إغلاق هذه الرسالة', 'Dismiss message')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* User Notice Floating Banner */}
          {userNotice && (
            <div className="print-hide bg-emerald-950 text-amber-100 px-4 py-3 border-b border-emerald-700 shadow-xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300 z-50">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-emerald-800 text-amber-300 rounded-lg shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className={isRtl ? 'text-right' : 'text-left'}>
                  <h5 className="text-xs font-black text-amber-200">{userNotice.title}</h5>
                  <p className="text-[11px] text-emerald-100 mt-0.5 leading-relaxed">{userNotice.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {userNotice.whatsappText && (
                  <a
                    href={`https://wa.me/${formatWhatsAppNumber(adminWhatsApp || DEFAULT_ADMIN_WHATSAPP)}?text=${userNotice.whatsappText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                    id="btn-banner-notify-whatsapp"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{tr('پیام به مدیر در واتساپ', 'مراسلة المدير عبر واتساب', 'Message Admin on WhatsApp')}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setUserNotice(null)}
                  className="p-1 hover:bg-emerald-800 rounded-lg text-emerald-200 hover:text-white transition-all cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className={activeTab === 'tree' ? 'flex-1 h-full flex flex-col' : 'hidden'} id="tree-container-wrapper">
            <Suspense fallback={<TreeWorkspaceSkeleton />}>
              <FamilyTreeCanvas
                members={members}
                isLoading={isInitialLoading && Object.keys(members).length === 0}
                onSelectMember={handleSelectMember}
                onAddRelative={handleProtectedAddRelative}
                selectedMemberId={selectedMemberId}
                focalMemberId={focalMemberId}
                isCloudSynced={isCloudSynced}
                bgPattern={bgPattern}
                onSelectBgPattern={(val) => isAdminAuthenticated ? void handleUpdateSetting({ bgPattern: val }) : setBgPattern(val)}
                theme={theme}
                onSelectTheme={(val) => isAdminAuthenticated ? void handleUpdateSetting({ theme: val }) : setTheme(val)}
                connectorStyle={connectorStyle}
                onSelectConnectorStyle={(val) => isAdminAuthenticated ? void handleUpdateSetting({ connectorStyle: val }) : setConnectorStyle(val)}
                showGrid={showGrid}
                onToggleShowGrid={(val) => isAdminAuthenticated ? void handleUpdateSetting({ showGrid: val }) : setShowGrid(val)}
                genderBorders={genderBorders}
                onToggleGenderBorders={(val) => isAdminAuthenticated ? void handleUpdateSetting({ genderBorders: val }) : setGenderBorders(val)}
                cardScale={cardScale}
                onSelectCardScale={(val) => isAdminAuthenticated ? void handleUpdateSetting({ cardScale: val }) : setCardScale(val)}
                animatedFlow={animatedFlow}
                onToggleAnimatedFlow={(val) => isAdminAuthenticated ? void handleUpdateSetting({ animatedFlow: val }) : setAnimatedFlow(val)}
                treeOrientation={treeOrientation}
                onSelectTreeOrientation={(val) => isAdminAuthenticated ? void handleUpdateSetting({ treeOrientation: val }) : setTreeOrientation(val)}
                nodeHorizontalSpacing={nodeHorizontalSpacing}
                nodeVerticalSpacing={nodeVerticalSpacing}
                nodeIcon={nodeIcon}
                onSelectNodeIcon={(val) => isAdminAuthenticated ? void handleUpdateSetting({ nodeIcon: val }) : setNodeIcon(val)}
                initialZoomLevel={initialZoomLevel}
                onAddFirstMember={handleProtectedAddMember}
                customHiddenMemberIds={hiddenMemberIds}
                onToggleHideMember={handleToggleHideMember}
                onUnhideAllMembers={handleUnhideAllMembers}
                onOpenThemeSettings={() => setIsThemeSettingsOpen(true)}
                branchColorConfig={branchColorConfig}
                onUpdateBranchColorConfig={handleUpdateBranchColorConfig}
                adminWhatsApp={adminWhatsApp}
                onOpenHeritageCard={(mId) => {
                  if (mId) setSelectedMemberId(mId);
                  setIsHeritageCardModalOpen(true);
                }}
                onOpenTraditionalLeafTree={(mId) => {
                  setTraditionalLeafInitialMemberId(mId || selectedMemberId || null);
                  setIsTraditionalLeafTreeOpen(true);
                }}
                onOpenReunionHub={() => setIsReunionModalOpen(true)}
                onOpenContribution={(mId) => {
                  setContributionInitialMemberId(mId || selectedMemberId || null);
                  setIsGuestContributionOpen(true);
                }}
                onOpenFacialResemblance={(mId) => {
                  setResemblanceInitialDescendantId(mId || selectedMemberId || null);
                  setIsFacialResemblanceOpen(true);
                }}
                cardDisplayConfig={cardDisplayConfig}
                onUpdateCardDisplayConfig={(patch) => {
                  handleUpdateSetting({
                    cardDisplayConfig: {
                      ...cardDisplayConfig,
                      ...patch,
                    },
                  });
                }}
                isLiteMode={isLiteMode}
                onToggleLiteMode={() => {
                  if (isAdminAuthenticated) {
                    void handleUpdateSetting({ liteMode: !isLiteMode });
                  } else {
                    handleToggleLiteMode();
                  }
                }}
                featuresVisibility={featuresVisibility}
                highlightedKinshipPath={highlightedKinshipPath}
                onClearHighlightedKinshipPath={() => setHighlightedKinshipPath(null)}
                externalPrintConfig={externalPrintConfig}
                onOpenKinshipFinder={() => {
                  openKinshipCalculator(
                    highlightedKinshipPath?.personBId || null,
                    highlightedKinshipPath
                      ? {
                          personAId: highlightedKinshipPath.personAId,
                          personBId: highlightedKinshipPath.personBId,
                        }
                      : null
                  );
                }}
              />
            </Suspense>
          </div>

          {activeTab === 'list' && (
            <Suspense fallback={<ListWorkspaceSkeleton />}>
              <ListView
                members={members}
                onSelectMember={(id) => {
                  handleSelectMember(id);
                  setActiveTab('tree');
                }}
                onEditMember={handleProtectedEditMember}
                onDeleteMember={handleProtectedDeleteMember}
                onAddMember={handleProtectedAddMember}
              />
            </Suspense>
          )}

          {(activeTab === 'reports' || activeTab === 'stats' || activeTab === 'timeline' || activeTab === 'documents') && (
            <ErrorBoundary fallbackTitle={tr('خطا در بارگذاری بخش گزارش‌ها و آمار', 'خطأ في تحميل قسم التقارير والإحصاءات', 'Error loading Reports & Statistics')}>
              <Suspense fallback={<ReportsWorkspaceSkeleton />}>
                <ReportsView
                  members={members}
                  defaultSubTab={activeTab === 'timeline' ? 'timeline' : activeTab === 'documents' ? 'documents' : reportsSubTab}
                  onSubTabChange={handleReportsSubTabChange}
                  onSelectMember={(id) => {
                    handleSelectMember(id);
                    setActiveTab('tree');
                  }}
                  onPrintPDF={handlePrintPDF}
                  isAuthenticated={isAdminAuthenticated}
                  onRequestAdminAuth={() => setIsAdminAuthModalOpen(true)}
                  onOpenHeritageCard={() => setIsHeritageCardModalOpen(true)}
                  onOpenReunionHub={() => setIsReunionModalOpen(true)}
                  onSaveMemberDocument={handleSaveMemberDocument}
                  featuresVisibility={featuresVisibility}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTab === 'about' && featuresVisibility.showAboutTab !== false && (
            <Suspense fallback={<PanelContentSkeleton label={tr('در حال دریافت اطلاعات...', 'جاري جلب المعلومات...', 'Loading information...')} />}>
              <AboutView />
            </Suspense>
          )}

          {activeTab === 'management' && (
            <ErrorBoundary
              fallbackTitle={tr('خطای موقت در پنل مدیریت', 'خطأ مؤقت في لوحة الإدارة', 'Temporary error in Management Panel')}
              onReset={() => setActiveTab('tree')}
            >
              {!isManagementDataReady ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 bg-natural-bg text-center space-y-4" id="management-initializing-state">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shadow-xs">
                    <RotateCcw className="w-7 h-7 animate-spin" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-black text-natural-dark dark:text-slate-100">
                      {tr('در حال آماده‌سازی و همگام‌سازی پنل مدیریت...', 'جاري تجهيز ومزامنة لوحة الإدارة...', 'Preparing and syncing Management Panel...')}
                    </h3>
                    <p className="text-xs text-natural-sub dark:text-slate-400 max-w-sm">
                      {tr(
                        'سامانه در حال فراخوانی پایدار داده‌های شجره‌نامه، تنظیمات ابری و درخواست‌های کاربران است.',
                        'يقوم النظام بجلب بيانات شجرة العائلة والإعدادات السحابية وطلبات المستخدمين.',
                        'Loading family tree data, cloud settings, and user proposals...'
                      )}
                    </p>
                  </div>
                </div>
              ) : (
                <Suspense fallback={<div className="p-12 text-center text-xs font-bold text-natural-sub animate-pulse">{tr('در حال بارگذاری پنل مدیریت شجره‌نامه...', 'جاري تحميل لوحة إدارة شجرة العائلة...', 'Loading Management Panel...')}</div>}>
                  <ManagementView
                    members={members || {}}
                    onSelectMember={(id) => {
                      handleSelectMember(id);
                      setActiveTab('tree');
                    }}
                    onAddMember={handleProtectedAddMember}
                    onEditMember={handleProtectedEditMember}
                    onSaveMemberDirect={handleSaveMember}
                    onDeleteMember={handleProtectedDeleteMember}
                    onClearAll={() => {
                      setPendingConfirmDialog({
                        title: tr('حذف کامل تمام اعضای شجره‌نامه', 'حذف جميع أفراد الشجرة بالكامل', 'Clear Entire Family Tree'),
                        message: tr(
                          '⚠️ توجه: آیا از حذف کامل اطلاعات و خالی کردن شجره‌نامه اطمینان دارید؟ تمام اعضای شجره‌نامه حذف خواهند شد.',
                          '⚠️ تنبيه: هل أنت متأكد من حذف جميع البيانات وإفراغ شجرة العائلة؟ سيتم حذف جميع الأعضاء.',
                          '⚠️ Warning: Are you sure you want to completely clear all data? Every member in the family tree will be deleted.'
                        ),
                        confirmLabel: tr('بله، حذف کامل شجره‌نامه', 'نعم، حذف الشجرة بالكامل', 'Yes, Clear Everything'),
                        variant: 'danger',
                        onConfirm: async () => {
                          const allIds = Object.keys(members);
                          const fallbackData = await loadFallbackInitialData();
                          const updatedDeleted = new Set([...deletedMemberIds, ...allIds, ...Object.keys(fallbackData)]);
                          setDeletedMemberIds(updatedDeleted);
                          try {
                            localStorage.setItem(DELETED_MEMBERS_KEY, JSON.stringify(Array.from(updatedDeleted)));
                            localStorage.setItem('shajareh_tree_cleared', 'true');
                            localStorage.removeItem(MEMBERS_CACHE_KEY);
                          } catch {}
                          saveDeletedMemberIdsToFirestore(Array.from(updatedDeleted)).catch(() => {});

                          setRemoteMembers({});
                          setGuestEdits({});
                          setSelectedMemberId(null);
                          await clearAllMembersDirectly();
                        },
                      });
                    }}
                    onReset={resetToSample}
                    onDeleteDemoMembers={handleDeleteAllDemoMembers}
                    onImport={handleImportMembers}
                    onImportMembers={handleImportMembers}
                    onExport={exportTreeToJSON}
                    isAuthenticated={isAdminAuthenticated}
                    adminRole={adminRole}
                    isSuperAdmin={isSuperAdmin}
                    onAuthenticate={setIsAdminAuthenticated}
                    onPrintPDF={handlePrintPDF}
                    hiddenMemberIds={hiddenMemberIds || new Set()}
                    onToggleHideMember={handleToggleHideMember}
                    onUnhideAllMembers={handleUnhideAllMembers}
                    isCloudSynced={isCloudSynced}
                    isQuotaExceeded={isQuotaExceeded}
                    onForceCloudSync={handleForceCloudSync}
                    bgPattern={bgPattern}
                    onSelectBgPattern={(p) => handleUpdateSetting({ bgPattern: p })}
                    theme={theme}
                    onSelectTheme={(t) => handleUpdateSetting({ theme: t })}
                    connectorStyle={connectorStyle}
                    onSelectConnectorStyle={(s) => handleUpdateSetting({ connectorStyle: s })}
                    showGrid={showGrid}
                    onToggleShowGrid={(g) => handleUpdateSetting({ showGrid: g })}
                    genderBorders={genderBorders}
                    onToggleGenderBorders={(gb) => handleUpdateSetting({ genderBorders: gb })}
                    cardScale={cardScale}
                    onSelectCardScale={(s) => handleUpdateSetting({ cardScale: s })}
                    treeOrientation={treeOrientation}
                    onSelectTreeOrientation={(o) => handleUpdateSetting({ treeOrientation: o })}
                    nodeHorizontalSpacing={nodeHorizontalSpacing}
                    onSelectNodeHorizontalSpacing={(val) => handleUpdateSetting({ nodeHorizontalSpacing: val })}
                    nodeVerticalSpacing={nodeVerticalSpacing}
                    onSelectNodeVerticalSpacing={(val) => handleUpdateSetting({ nodeVerticalSpacing: val })}
                    animatedFlow={animatedFlow}
                    onToggleAnimatedFlow={(af) => handleUpdateSetting({ animatedFlow: af })}
                    nodeIcon={nodeIcon}
                    onSelectNodeIcon={(ni) => handleUpdateSetting({ nodeIcon: ni })}
                    focalMemberId={focalMemberId || ''}
                    onSelectFocalMemberId={(id) => handleUpdateSetting({ defaultRootMemberId: id })}
                    initialZoomLevel={initialZoomLevel}
                    onSelectInitialZoomLevel={(zoom) => handleUpdateSetting({ defaultInitialZoom: zoom })}
                    selectedMemberId={selectedMemberId}
                    pendingProposals={pendingProposals || []}
                    onApproveProposal={handleApproveProposal}
                    onRejectProposal={handleRejectProposal}
                    onOneClickPublish={handleOneClickPublish}
                    onApproveAllProposals={handleApproveAllProposals}
                    onRefreshProposals={handleRefreshProposals}
                    instantSyncMode={instantSyncMode}
                    onToggleInstantSyncMode={(enabled) => handleUpdateSetting({ instantSyncMode: enabled })}
                    adminWhatsApp={adminWhatsApp}
                    onSetAdminWhatsApp={(phone) => handleUpdateSetting({ adminWhatsApp: phone })}
                    proposalsHistory={proposalsHistory || []}
                    webhookNotificationUrl={webhookNotificationUrl}
                    onSetWebhookNotificationUrl={(url) => handleUpdateSetting({ webhookNotificationUrl: url })}
                    telegramBotToken={telegramBotToken}
                    onSetTelegramBotToken={(token) => handleUpdateSetting({ telegramBotToken: token })}
                    telegramChatId={telegramChatId}
                    onSetTelegramChatId={(chatId) => handleUpdateSetting({ telegramChatId: chatId })}
                    privacyShieldEnabled={privacyShieldEnabled}
                    onTogglePrivacyShield={(val) => handleUpdateSetting({ privacyShieldEnabled: val })}
                    twaPackageName={twaPackageName}
                    twaSha256Fingerprints={twaSha256Fingerprints}
                    onSaveTwaConfig={(packageName, sha256Fingerprints) =>
                      handleUpdateSetting({
                        twaPackageName: packageName,
                        twaSha256Fingerprints,
                      })
                    }
                    onOpenReunionHub={handleOpenReunionHub}
                    onOpenCharityFund={(tab = 'manager') => {
                      setCharityFundInitialTab(tab);
                      setIsCharityFundOpen(true);
                    }}
                    onOpenCommunityAds={(adId = null) => {
                      setCommunityAdsInitialAdId(adId);
                      setIsCommunityAdsOpen(true);
                    }}
                    onOpenFamilyChat={() => {
                      setIsFamilyChatOpen(true);
                    }}
                    initialSettingsSectionTab={settingsTabJumpTarget}
                    cardDisplayConfig={cardDisplayConfig}
                    onUpdateCardDisplayConfig={(newCardConfig) => {
                      handleUpdateSetting({
                        cardDisplayConfig: {
                          ...cardDisplayConfig,
                          ...newCardConfig,
                        },
                      });
                    }}
                    memberDetailDisplayConfig={memberDetailDisplayConfig}
                    onUpdateMemberDetailDisplayConfig={(newMemberDetailConfig) => {
                      handleUpdateSetting({
                        memberDetailDisplayConfig: {
                          ...memberDetailDisplayConfig,
                          ...newMemberDetailConfig,
                        },
                      });
                    }}
                    isLiteMode={isLiteMode}
                    onToggleLiteMode={() => void handleUpdateSetting({ liteMode: !isLiteMode })}
                    currentFont={autoTheme.currentFont}
                    onSelectFont={(f) => void handleUpdateSetting({ appFont: f })}
                    themeMode={autoTheme.themeMode}
                    onSelectThemeMode={(m) => void handleUpdateSetting({ themeMode: m })}
                    nightStartHour={autoTheme.nightStartHour}
                    onSetNightStartHour={(h) => void handleUpdateSetting({ nightStartHour: h })}
                    nightEndHour={autoTheme.nightEndHour}
                    onSetNightEndHour={(h) => void handleUpdateSetting({ nightEndHour: h })}
                    featuresVisibility={featuresVisibility}
                    onUpdateFeaturesVisibility={(cfg) => {
                      setFeaturesVisibility((prev) => ({ ...prev, ...cfg }));
                      setSyncToast({
                        text: tr(
                          'تنظیمات نمایش سامانه در فضای ابری ثبت و برای همه کاربران اعمال شد.',
                          'تم حفظ إعدادات العرض في السحابة وتطبيقها لجميع المستخدمين.',
                          'Visibility settings saved to cloud and applied for everyone.'
                        ),
                        type: 'success',
                      });
                      setTimeout(() => setSyncToast(null), 3000);
                    }}
                    onOpenQuranGathering={() => {
                      setQuranGatheringInitialTab('session');
                      setIsQuranGatheringOpen(true);
                    }}
                    onOpenWednesdayNoticePreview={() => setIsWednesdayModalOpen(true)}
                    onOpenCemeteryMap={() => setIsKarianCemeteryOpen(true)}
                    onBatchOptimizeMembers={handleBatchOptimizeAvatars}
                    initialSubTab={adminSubTab}
                    onSubTabChange={setAdminSubTab}
                  />
                </Suspense>
              )}
            </ErrorBoundary>
          )}

          {/* Sync status alert toast */}
          {syncToast && (
            <div className="fixed bottom-6 right-6 z-[99999] animate-in fade-in slide-in-from-bottom-4 duration-300">
              <div className={`px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-3 text-xs font-black ${
                syncToast.type === 'success' 
                  ? 'bg-emerald-900 text-white border-emerald-500 shadow-emerald-900/30' 
                  : syncToast.type === 'error'
                  ? 'bg-rose-900 text-white border-rose-500 shadow-rose-900/30'
                  : 'bg-slate-900 text-white border-slate-700 shadow-slate-900/40'
              }`}>
                {syncToast.type === 'loading' && <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />}
                {syncToast.type === 'success' && <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />}
                {syncToast.type === 'error' && <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />}
                <span>{syncToast.text}</span>
              </div>
            </div>
          )}
        </div>

        {/* Global Outcome & Confirmation Modal Dialog (userNotice) */}
        {userNotice && (
          <div className="print-hide fixed inset-0 z-[99999] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white border border-natural-border/80 rounded-3xl p-6 shadow-2xl max-w-md w-full text-center space-y-4 animate-in zoom-in-95 duration-200" id="modal-user-notice">
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto shadow-sm ${
                userNotice.type === 'success' 
                  ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' 
                  : userNotice.type === 'warning'
                  ? 'bg-amber-100 text-amber-700 border border-amber-200'
                  : 'bg-sky-100 text-sky-700 border border-sky-200'
              }`}>
                {userNotice.type === 'success' ? (
                  <Check className="w-8 h-8" />
                ) : userNotice.type === 'warning' ? (
                  <AlertTriangle className="w-8 h-8" />
                ) : (
                  <Info className="w-8 h-8" />
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-base font-black text-natural-dark">{userNotice.title}</h3>
                <p className="text-xs text-natural-sub leading-relaxed">{userNotice.message}</p>
              </div>

              {userNotice.whatsappText && (
                <a
                  href={`https://wa.me/${formatWhatsAppNumber(adminWhatsApp || DEFAULT_ADMIN_WHATSAPP)}?text=${userNotice.whatsappText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  id="btn-whatsapp-notify-admin-dialog"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{tr('ارسال پیام سریع به واتساپ مدیر (جهت تأیید آنی)', 'إرسال رسالة سريعة إلى واتساب المدير (للاعتماد الفوري)', 'Send Quick WhatsApp Message to Admin (Instant Review)')}</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => setUserNotice(null)}
                className="w-full py-2.5 bg-primary hover:bg-primary-hover text-white font-black text-xs rounded-xl shadow-md transition-all active:scale-95 cursor-pointer"
                id="btn-close-user-notice"
              >
                {tr('متوجه شدم', 'حسناً، فهمت', 'Got it')}
              </button>
            </div>
          </div>
        )}

        {/* Sidebar Member Detail Drawer (RTL: slides out from left / fits side-by-side on desktop) */}
        {selectedMember && isDetailDrawerOpen && (
          <Suspense fallback={null}>
            <MemberDetailModal
              member={selectedMember}
              allMembers={members}
              onClose={() => {
                pendingDeepLinkMemberIdRef.current = null;
                setIsDetailDrawerOpen(false);
              }}
              onEdit={handleProtectedEditMember}
              onDelete={handleProtectedDeleteMember}
              onSelectMember={(id) => handleSelectMember(id)}
              onAddRelative={handleProtectedAddRelative}
              isAuthenticated={isAdminAuthenticated}
              onRequestAdminAuth={() => setIsAdminAuthModalOpen(true)}
              onSaveVideo={handleSaveMemberVideo}
              privacyShieldEnabled={privacyShieldEnabled}
              memberDetailDisplayConfig={memberDetailDisplayConfig}
              featuresVisibility={featuresVisibility}
              onOpenContribution={(mId) => {
                setContributionInitialMemberId(mId || selectedMemberId || null);
                setIsGuestContributionOpen(true);
              }}
              onOpenFacialResemblance={(mId) => {
                setResemblanceInitialDescendantId(mId || selectedMemberId || null);
                setIsFacialResemblanceOpen(true);
              }}
              onOpenKinship={(mId) => {
                openKinshipCalculator(mId || selectedMemberId || null);
              }}
              onOpenPhotoRestoration={(mId) => {
                setPhotoRestorationMemberId(mId || selectedMemberId || null);
                setIsPhotoRestorationOpen(true);
              }}
              onOpenInheritanceCalculator={(mId) => {
                setInheritanceDeceasedMemberId(mId || selectedMemberId || null);
                setIsShafiiInheritanceOpen(true);
              }}
              onOpenCemeteryMap={(mId) => {
                setCemeteryInitialMemberId(mId || selectedMemberId || null);
                setIsKarianCemeteryOpen(true);
              }}
              onOpenTraditionalLeafTree={(mId) => {
                setTraditionalLeafInitialMemberId(mId || selectedMemberId || null);
                setIsTraditionalLeafTreeOpen(true);
              }}
              onOpenLineageStory={(mId) => setLineageStoryMemberId(mId || selectedMemberId || null)}
              hasRegisteredChat={Boolean(selectedMember && chatProfileByTreeMemberId.has(selectedMember.id))}
              onStartDirectChat={(mId) => {
                const target = chatProfileByTreeMemberId.get(mId);
                if (!target) return;
                setPendingChatTargetProfileId(target.id);
                setIsFamilyChatOpen(true);
              }}
            />
          </Suspense>
        )}
      </main>

      <Suspense fallback={null}>
        {/* Standalone Offline App & Manual Update Hub */}
        {isOfflineUpdateModalOpen && (
          <OfflineUpdateModal
            isOpen={isOfflineUpdateModalOpen}
            onClose={() => setIsOfflineUpdateModalOpen(false)}
            currentMemberCount={Object.keys(members).length}
            offlineVaultMeta={offlineVaultMeta}
            onPerformFullUpdate={handlePerformFullOfflineUpdate}
          />
        )}

        {/* PWA Install Modal Dialog */}
        {isPWAInstallOpen && (
          <PWAInstallModal
            isOpen={isPWAInstallOpen}
            onClose={() => setIsPWAInstallOpen(false)}
          />
        )}

        {/* Add / Edit Member Modal Overlay Dialog */}
        {isAddEditOpen && (
          <AddEditMemberModal
            isOpen={isAddEditOpen}
            onClose={() => {
              setIsAddEditOpen(false);
              setEditMember(null);
              setRelativeOf(null);
            }}
            onSave={handleSaveMember}
            allMembers={members}
            editMember={editMember}
            relativeOf={relativeOf}
            isAuthenticated={isAdminAuthenticated}
          />
        )}

        {/* Admin Password Authentication Guard Modal */}
        {isAdminAuthModalOpen && (
          <AdminAuthModal
            isOpen={isAdminAuthModalOpen}
            requiredRole={adminAuthRequiredRole}
            onClose={() => {
              setIsAdminAuthModalOpen(false);
              setPendingAdminAction(null);
            }}
            onSuccess={handleAdminAuthSuccess}
          />
        )}

        {/* Accessibility & Reading Mode Modal */}
        {isAccessibilityOpen && (
          <AccessibilityModal
            isOpen={isAccessibilityOpen}
            onClose={() => setIsAccessibilityOpen(false)}
            themeMode={autoTheme.themeMode}
            onSelectThemeMode={autoTheme.setThemeMode}
            nightStartHour={autoTheme.nightStartHour}
            onSetNightStartHour={autoTheme.setNightStartHour}
            nightEndHour={autoTheme.nightEndHour}
            onSetNightEndHour={autoTheme.setNightEndHour}
            isDarkMode={autoTheme.isDarkMode}
            statusDescription={autoTheme.statusDescription}
          />
        )}

        {/* Dedicated Smart Theme Settings Modal */}
        {isThemeSettingsOpen && (
          <ThemeSettingsModal
            isOpen={isThemeSettingsOpen}
            onClose={() => setIsThemeSettingsOpen(false)}
            themeMode={autoTheme.themeMode}
            onSelectThemeMode={(m) => isAdminAuthenticated ? void handleUpdateSetting({ themeMode: m }) : autoTheme.setThemeMode(m)}
            nightStartHour={autoTheme.nightStartHour}
            onSetNightStartHour={(h) => isAdminAuthenticated ? void handleUpdateSetting({ nightStartHour: h }) : autoTheme.setNightStartHour(h)}
            nightEndHour={autoTheme.nightEndHour}
            onSetNightEndHour={(h) => isAdminAuthenticated ? void handleUpdateSetting({ nightEndHour: h }) : autoTheme.setNightEndHour(h)}
            currentColorTheme={theme}
            onSelectColorTheme={(tId) => handleUpdateSetting({ theme: tId })}
            isDarkMode={autoTheme.isDarkMode}
            statusDescription={autoTheme.statusDescription}
            branchColorConfig={branchColorConfig}
            onUpdateBranchColorConfig={handleUpdateBranchColorConfig}
            currentFont={autoTheme.currentFont}
            onSelectFont={(f) => isAdminAuthenticated ? void handleUpdateSetting({ appFont: f }) : autoTheme.setFont(f)}
            isLiteMode={isLiteMode}
            onToggleLiteMode={() => isAdminAuthenticated ? void handleUpdateSetting({ liteMode: !isLiteMode }) : handleToggleLiteMode()}
            cardDisplayConfig={cardDisplayConfig}
            onUpdateCardDisplayConfig={(patch) => {
              handleUpdateSetting({
                cardDisplayConfig: {
                  ...cardDisplayConfig,
                  ...patch,
                },
              });
            }}
            connectorStyle={connectorStyle}
            onSelectConnectorStyle={(style) => {
              if (isAdminAuthenticated) {
                handleUpdateSetting({ connectorStyle: style });
              } else {
                setConnectorStyle(style);
              }
            }}
          />
        )}

        {/* Advanced Search Modal */}
        {isAdvancedSearchOpen && (
          <AdvancedSearchModal
            isOpen={isAdvancedSearchOpen}
            onClose={() => {
              setIsAdvancedSearchOpen(false);
              setInitialSearchQuery('');
            }}
            members={members}
            initialQuery={initialSearchQuery}
            onSelectResult={(memberId) => {
              handleSelectMember(memberId);
              setActiveTab('tree');
            }}
          />
        )}

        {/* Quick Shortcuts & Navigation Modal */}
        {isShortcutsModalOpen && (
          <QuickShortcutsModal
            isOpen={isShortcutsModalOpen}
            onClose={() => setIsShortcutsModalOpen(false)}
            onOpenSearch={() => setIsAdvancedSearchOpen(true)}
            onOpenTheme={() => setIsThemeSettingsOpen(true)}
            onOpenAccessibility={() => setIsAccessibilityOpen(true)}
            onOpenKinship={() => {
              openKinshipCalculator(null);
            }}
          />
        )}

        {/* Digital Heritage Card & QR Memorial Plaque Modal */}
        {isHeritageCardModalOpen && (
          <DigitalHeritageCardModal
            isOpen={isHeritageCardModalOpen}
            onClose={() => setIsHeritageCardModalOpen(false)}
            members={members}
            initialMemberId={selectedMemberId || undefined}
          />
        )}

        {/* Annual Family Reunion & Gathering Hub Modal */}
        {isReunionModalOpen && (
          <FamilyReunionModal
            isOpen={isReunionModalOpen}
            onClose={() => setIsReunionModalOpen(false)}
            members={members}
            initialTab={reunionInitialTab}
            onTabChange={setReunionInitialTab}
          />
        )}

        {/* Print-Friendly Setup Modal */}
        {isPrintSetupModalOpen && (
          <PrintSetupModal
            isOpen={isPrintSetupModalOpen}
            onClose={() => setIsPrintSetupModalOpen(false)}
            members={members}
            selectedMemberId={selectedMemberId}
            onConfirmPrint={handleExecutePrint}
          />
        )}

        {/* Guest Contribution Proposal Modal (Feature 1) */}
        {isGuestContributionOpen && (
          <GuestContributionModal
            isOpen={isGuestContributionOpen}
            onClose={() => {
              setIsGuestContributionOpen(false);
              setContributionInitialMemberId(null);
            }}
            members={members}
            initialMemberId={contributionInitialMemberId || undefined}
            onProposalSubmitted={(noticeOrId) => {
              if (isAdminAuthenticated) {
                void refreshProposalsNow(true, true);
              }
              if (noticeOrId && typeof noticeOrId === 'object' && 'title' in noticeOrId && 'message' in noticeOrId) {
                setUserNotice(noticeOrId);
              } else if (typeof noticeOrId === 'string' && noticeOrId.trim()) {
                const queuedOffline = isProposalQueuedOffline(noticeOrId);
                setUserNotice({
                  title: queuedOffline
                    ? tr('ذخیره موقت در دستگاه (در انتظار اتصال)', 'تم الحفظ محلياً (بانتظار الاتصال)', 'Saved Locally (Pending Connection)')
                    : tr('پیشنهاد با موفقیت ثبت شد', 'تم إرسال الاقتراح بنجاح', 'Proposal Submitted Successfully'),
                  message: queuedOffline
                    ? tr(
                        'اتصال ابری موقتاً برقرار نشد؛ درخواست شما روی مرورگر شما ذخیره شده و به محض اتصال به مدیر ارسال می‌شود.',
                        'تعذر الوصول للخادم مؤقتاً؛ تم حفظ طلبك محلياً وسيُرسل عند عودة الاتصال.',
                        'Cloud server was temporarily unreachable; your proposal is saved locally until connection resumes.'
                      )
                    : tr(
                        'اطلاعات و تصویر پیشنهادی شما با موفقیت ثبت شد و به بخش «درخواست‌های تغییر کاربران» در پنل مدیریت ارسال گردید.',
                        'تم إرسال مقترحك بنجاح إلى قسم طلبات التعديل في لوحة الإدارة.',
                        'Your contribution was submitted and sent to the Admin Review queue.'
                      ),
                  type: queuedOffline ? 'warning' : 'success',
                });
              }
            }}
          />
        )}

        {/* Facial Resemblance & Generational Photo Matrix Modal (Feature 2) */}
        {isFacialResemblanceOpen && (
          <FacialResemblanceModal
            isOpen={isFacialResemblanceOpen}
            onClose={() => {
              setIsFacialResemblanceOpen(false);
              setResemblanceInitialAncestorId(null);
              setResemblanceInitialDescendantId(null);
            }}
            members={members}
            initialAncestorId={resemblanceInitialAncestorId || undefined}
            initialDescendantId={resemblanceInitialDescendantId || undefined}
            onSelectMemberOnTree={(mId) => {
              handleSelectMember(mId);
              setActiveTab('tree');
            }}
          />
        )}

        {/* Kinship Privacy Passcode Prompt Modal (when arriving from a female member while locked) */}
        {isKinshipPrivacyModalOpen && (
          <div
            className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
            dir={dir}
            id="kinship-privacy-passcode-modal-overlay"
          >
            <div className={`bg-white dark:bg-slate-900 border border-amber-500/40 rounded-3xl shadow-2xl max-w-md w-full overflow-hidden p-6 relative ${isRtl ? 'text-right' : 'text-left'} font-vazir`}>
              <button
                type="button"
                onClick={() => {
                  setIsKinshipPrivacyModalOpen(false);
                  setPendingKinshipOpenArgs(null);
                  setKinshipPrivacyPasscode('');
                  setKinshipPrivacyError('');
                }}
                className={`absolute top-4 ${isRtl ? 'left-4' : 'right-4'} p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer`}
                title={tr('بستن', 'إغلاق', 'Close')}
                id="btn-close-kinship-passcode-modal"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex flex-col items-center text-center">
                <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/70 border border-amber-400/50 flex items-center justify-center mb-4 text-amber-700 dark:text-amber-400 shadow-md">
                  <Lock className="w-7 h-7" />
                </div>

                <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 mb-1.5">
                  {tr('ورود رمز حریم بانوان', 'إدخال رمز خصوصية السيدات', 'Female Privacy Passcode Required')}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-5 max-w-xs">
                  {tr(
                    'شخص انتخاب‌شده جهت ورود به محاسبه‌گر هوشمند نسبت‌های فامیلی خانم است. لطفاً برای محاسبه نسبت و نمایش مشخصات، رمز عبور را وارد فرمایید:',
                    'الشخص المختار لدخول حاسبة القرابة سيدة. يرجى إدخال رمز المرور لحساب القرابة وعرض التفاصيل:',
                    'The selected person is female. Please enter the family privacy passcode to calculate kinship and reveal details:'
                  )}
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await verifyGenderPasscodeAsync(kinshipPrivacyPasscode);
                    if (ok) {
                      setGenderPrivacyUnlocked(true);
                      const pending = pendingKinshipOpenArgs;
                      setIsKinshipPrivacyModalOpen(false);
                      setPendingKinshipOpenArgs(null);
                      setKinshipPrivacyPasscode('');
                      setKinshipPrivacyError('');
                      if (pending) {
                        setKinshipViaMemberId(pending.viaMemberId);
                        setKinshipInitialPair(pending.pair);
                        setIsKinshipModalOpen(true);
                      }
                    } else {
                      setKinshipPrivacyError(
                        tr(
                          'رمز عبور وارد شده نادرست است. لطفاً دوباره تلاش نمایید.',
                          'رمز المرور الذي تم إدخاله غير صحيح. يرجى المحاولة مرة أخرى.',
                          'Incorrect passcode. Please try again.'
                        )
                      );
                    }
                  }}
                  className="w-full space-y-4"
                >
                  <div className="relative">
                    <input
                      type="password"
                      maxLength={10}
                      autoFocus
                      placeholder="••••"
                      value={kinshipPrivacyPasscode}
                      onChange={(e) => {
                        setKinshipPrivacyPasscode(e.target.value);
                        if (kinshipPrivacyError) setKinshipPrivacyError('');
                      }}
                      className={`w-full text-center tracking-[0.4em] text-2xl font-black py-2.5 px-4 bg-slate-50 dark:bg-slate-800 border rounded-xl focus:outline-none transition-all ${
                        kinshipPrivacyError
                          ? 'border-rose-500 ring-2 ring-rose-300 dark:ring-rose-900'
                          : 'border-amber-400/60 focus:border-amber-600 focus:ring-2 focus:ring-amber-400/30'
                      }`}
                      id="input-app-kinship-privacy-passcode"
                    />
                    {kinshipPrivacyError && (
                      <p className="text-[11px] text-rose-600 font-bold mt-1.5 animate-in fade-in">
                        {kinshipPrivacyError}
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      className="flex-1 py-2.5 px-4 bg-gradient-to-r from-emerald-700 to-emerald-800 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-xs"
                      id="btn-submit-app-kinship-privacy-passcode"
                    >
                      <Check className="w-4 h-4" />
                      <span>{tr('تأیید و ورود به محاسبه‌گر', 'تأكيد وفتح الحاسبة', 'Verify & Open Calculator')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsKinshipPrivacyModalOpen(false);
                        setPendingKinshipOpenArgs(null);
                        setKinshipPrivacyPasscode('');
                        setKinshipPrivacyError('');
                      }}
                      className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl transition-colors cursor-pointer text-xs"
                    >
                      {tr('انصراف', 'إلغاء', 'Cancel')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Kinship Calculator Modal (محاسبه هوشمند نسبت‌های فامیلی) */}
        {isKinshipModalOpen && (
          <ErrorBoundary fallbackTitle={tr('خطا در محاسبه‌گر نسبت فامیلی', 'خطأ في حاسبة القرابة', 'Error in Kinship Calculator')}>
            <KinshipCalculatorModal
              isOpen={isKinshipModalOpen}
              onClose={() => {
                setIsKinshipModalOpen(false);
                setKinshipViaMemberId(null);
                setKinshipInitialPair(null);
              }}
              members={members}
              viaMemberId={kinshipViaMemberId}
              initialPersonAId={kinshipInitialPair?.personAId}
              initialPersonBId={kinshipInitialPair?.personBId}
              onSelectMember={(id) => {
                handleSelectMember(id);
                setActiveTab('tree');
              }}
              onShowPathOnTree={(pathData) => {
                setHighlightedKinshipPath(pathData);
                setActiveTab('tree');
                setIsDetailDrawerOpen(false);
              }}
            />
          </ErrorBoundary>
        )}

        {/* Photo Restoration Modal (احیاگر و رنگی‌ساز هوشمند پرتره‌های کهن) */}
        {isPhotoRestorationOpen && (
          <ErrorBoundary fallbackTitle={tr('خطا در احیاگر عکس‌های قدیمی', 'خطأ في مرمم الصور القديمة', 'Error in Photo Restoration')}>
            <PhotoRestorationModal
              isOpen={isPhotoRestorationOpen}
              onClose={() => {
                setIsPhotoRestorationOpen(false);
                setPhotoRestorationMemberId(null);
              }}
              members={members}
              initialMemberId={photoRestorationMemberId || selectedMemberId || undefined}
              onUpdateMemberAvatar={handleUpdateMemberAvatar}
            />
          </ErrorBoundary>
        )}

        {/* Shafii Inheritance Modal (ماشین‌حساب احکام ارث و انحصار وراثت شرعی شافعی) */}
        {isShafiiInheritanceOpen && (
          <ErrorBoundary fallbackTitle={tr('خطا در ماشین‌حساب ارث شافعی', 'خطأ في حاسبة المواريث الشافعية', 'Error in Shafi’i Inheritance Calculator')}>
            <ShafiiInheritanceModal
              isOpen={isShafiiInheritanceOpen}
              onClose={() => {
                setIsShafiiInheritanceOpen(false);
                setInheritanceDeceasedMemberId(null);
              }}
              members={members}
              initialDeceasedMemberId={inheritanceDeceasedMemberId || (selectedMember?.isDeceased ? selectedMemberId : undefined) || undefined}
            />
          </ErrorBoundary>
        )}

        {/* Karian Cemetery Modal (نقشه هوشمند مزار درگذشتگان کاریان کهن) */}
        {isKarianCemeteryOpen && (
          <ErrorBoundary fallbackTitle={tr('خطا در نقشه مزار کاریان', 'خطأ في خريطة مقبرة كاريان', 'Error in Karian Cemetery Map')}>
            <KarianCemeteryModal
              isOpen={isKarianCemeteryOpen}
              onClose={() => {
                setIsKarianCemeteryOpen(false);
                setCemeteryInitialMemberId(null);
              }}
              members={members}
              initialMemberId={cemeteryInitialMemberId || (selectedMember?.isDeceased ? selectedMemberId : undefined) || undefined}
              customCemeteryMapUrl={featuresVisibility.customCemeteryMapUrl}
              defaultMinGeneration={featuresVisibility.cemeteryMinGeneration}
              onOpenSettings={() => {
                setIsKarianCemeteryOpen(false);
                setActiveTab('management');
              }}
              onUpdateMemberGrave={handleUpdateMemberGrave}
            />
          </ErrorBoundary>
        )}

        {/* Weekly Quran Gathering Modal (محفل هفتگی قرآن‌خوانی خاندان) */}
        {isQuranGatheringOpen && (
          <ErrorBoundary fallbackTitle={tr('خطا در محفل قرآن‌خوانی', 'خطأ في مجلس القرآن', 'Error in Quran Gathering')}>
            <QuranGatheringModal
              isOpen={isQuranGatheringOpen}
              onClose={() => setIsQuranGatheringOpen(false)}
              members={members}
              initialTab={quranGatheringInitialTab}
              onTabChange={setQuranGatheringInitialTab}
              isAdmin={isAdminAuthenticated}
              onOpenManagement={() => {
                setIsQuranGatheringOpen(false);
                setActiveTab('management');
              }}
            />
          </ErrorBoundary>
        )}

        {/* Clan Charity & Qard al-Hasan Fund Modal (صندوق خیریه و قرض‌الحسنه طایفه) */}
        {isCharityFundOpen && (
          <ErrorBoundary fallbackTitle={tr('خطا در صندوق خیریه و قرض‌الحسنه', 'خطأ في صندوق الخيرات', 'Error in Charity Fund')}>
            <Suspense
              fallback={
                <div className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-5 flex items-center gap-3 shadow-xl">
                    <div className="w-5 h-5 rounded-full border-2 border-emerald-600/30 border-t-emerald-600 animate-spin" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {tr('در حال باز کردن صندوق خیریه...', 'جارٍ فتح صندوق الخيرات...', 'Loading Charity Fund...')}
                    </span>
                  </div>
                </div>
              }
            >
              <CharityFundModal
                isOpen={isCharityFundOpen}
                onClose={() => {
                  setIsCharityFundOpen(false);
                  if (charityFundInitialTab === 'manager') {
                    setCharityFundInitialTab('overview');
                  }
                }}
                members={members}
                initialTab={charityFundInitialTab}
                onTabChange={setCharityFundInitialTab}
                isSuperAdmin={isSuperAdmin}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* Community Ads Modal ("تبلیغات شما") */}
        {isCommunityAdsOpen && (
          <ErrorBoundary fallbackTitle={tr('خطا در بخش تبلیغات شما', 'خطأ في إعلاناتكم', 'Error in Your Ads')}>
            <Suspense
              fallback={
                <div className="fixed inset-0 z-[1050] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-5 flex items-center gap-3 shadow-xl">
                    <div className="w-5 h-5 rounded-full border-2 border-amber-500/30 border-t-amber-600 animate-spin" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {tr('در حال باز کردن تبلیغات شما...', 'جارٍ فتح إعلاناتكم...', 'Loading Your Ads...')}
                    </span>
                  </div>
                </div>
              }
            >
              <CommunityAdsModal
                isOpen={isCommunityAdsOpen}
                onClose={() => {
                  setIsCommunityAdsOpen(false);
                  setCommunityAdsInitialAdId(null);
                }}
                members={members}
                initialAdId={communityAdsInitialAdId}
                onOpenAdminAdsSettings={() => {
                  setIsCommunityAdsOpen(false);
                  setCommunityAdsInitialAdId(null);
                  setSettingsTabJumpTarget('ads');
                  setAdminSubTab('settings');
                  setActiveTab('management');
                }}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* Family Chat & Group Messaging Modal */}
        {isFamilyChatOpen && (
          <ErrorBoundary fallbackTitle={tr('خطا در بخش چت خانوادگی', 'خطأ في الدردشة العائلية', 'Error in Family Chat')}>
            <Suspense
              fallback={
                <div className="fixed inset-0 z-[1060] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-5 flex items-center gap-3 shadow-xl">
                    <div className="w-5 h-5 rounded-full border-2 border-emerald-600/30 border-t-emerald-600 animate-spin" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {tr('در حال باز کردن چت خانوادگی...', 'جارٍ فتح الدردشة...', 'Loading Family Chat...')}
                    </span>
                  </div>
                </div>
              }
            >
              <FamilyChatModal
                isOpen={isFamilyChatOpen}
                onClose={() => {
                  setIsFamilyChatOpen(false);
                  setPendingChatTargetProfileId(null);
                }}
                members={members}
                isSuperAdmin={isSuperAdmin}
                chatSession={chatSession}
                onSessionChange={setChatSession}
                initialTargetProfileId={pendingChatTargetProfileId}
                onClearInitialTarget={() => setPendingChatTargetProfileId(null)}
                onOpenAdminChatSettings={() => {
                  setIsFamilyChatOpen(false);
                  setPendingChatTargetProfileId(null);
                  setSettingsTabJumpTarget('chat');
                  setAdminSubTab('settings');
                  setActiveTab('management');
                }}
                onStartCall={(req) => setOutgoingCallRequest(req)}
                activeGroupCalls={activeGroupCalls}
                onStartGroupCall={(req) => setGroupCallRequest(req)}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* Global 1-on-1 Voice & Video Call Overlay (WebRTC + E2EE Domestic Host Relay) */}
        <ChatCallOverlay
          myProfile={chatSession?.profile || null}
          outgoingRequest={outgoingCallRequest}
          onClearOutgoingRequest={() => setOutgoingCallRequest(null)}
          pendingCallAction={pendingCallAction}
          onClearPendingCallAction={() => setPendingCallAction(null)}
        />

        {/* Global Group Voice & Video Call Overlay (WebRTC Mesh + E2EE Domestic Host Relay) */}
        <GroupCallOverlay
          myProfile={chatSession?.profile || null}
          request={groupCallRequest}
          onClearRequest={() => setGroupCallRequest(null)}
          onActiveGroupCallsChange={setActiveGroupCalls}
        />

        {/* Wednesday Floating Gathering Reminder Modal (ماژول شناور یادآوری و میزبانی روز چهارشنبه) */}
        {isWednesdayModalOpen && (
          <Suspense fallback={null}>
            <WednesdayGatheringModal
              isOpen={isWednesdayModalOpen}
              onClose={() => setIsWednesdayModalOpen(false)}
              session={activeQuranSession}
              members={members}
              reportsArchive={quranReportsArchive}
              onOpenSessionRSVP={() => {
                setQuranGatheringInitialTab('session');
                setIsQuranGatheringOpen(true);
              }}
              onOpenVolunteerHost={() => {
                setQuranGatheringInitialTab('volunteer');
                setIsQuranGatheringOpen(true);
              }}
              onOpenProgress={() => {
                setQuranGatheringInitialTab('progress');
                setIsQuranGatheringOpen(true);
              }}
            />
          </Suspense>
        )}

        {/* Traditional Leaf & Botanical Tree Modal (بوستان نیاکان و شجره‌نامه برگی سنتی) */}
        {isTraditionalLeafTreeOpen && (
          <ErrorBoundary fallbackTitle={tr('خطا در شجره‌نامه برگی سنتی', 'خطأ في شجرة الأوراق التراثية', 'Error in Traditional Leaf Tree')}>
            <TraditionalLeafTreeModal
              isOpen={isTraditionalLeafTreeOpen}
              onClose={() => {
                setIsTraditionalLeafTreeOpen(false);
                setTraditionalLeafInitialMemberId(null);
              }}
              members={members}
              initialMemberId={traditionalLeafInitialMemberId || selectedMemberId || undefined}
              onSelectMemberDetails={(mId) => {
                handleSelectMember(mId);
                setIsTraditionalLeafTreeOpen(false);
              }}
            />
          </ErrorBoundary>
        )}
      </Suspense>

      {pendingConfirmDialog && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setPendingConfirmDialog(null)}
          id="app-confirm-dialog-overlay"
        >
          <div
            dir={dir}
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className={`bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-700 rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 ${isRtl ? 'text-right' : 'text-left'}`}
            id="app-confirm-dialog"
          >
            <div className="flex items-start justify-between gap-2 border-b border-natural-border/60 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  pendingConfirmDialog.variant === 'danger' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                }`}>
                  <AlertCircle className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-black text-natural-dark dark:text-slate-100">
                  {pendingConfirmDialog.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirmDialog(null)}
                className="p-1.5 text-natural-sub hover:text-natural-dark rounded-lg transition-colors cursor-pointer"
                title={tr('بستن', 'إغلاق', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-natural-sub dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {pendingConfirmDialog.message}
            </p>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  const fn = pendingConfirmDialog.onConfirm;
                  setPendingConfirmDialog(null);
                  await fn();
                }}
                className={`flex-1 py-2.5 px-3 text-white rounded-xl text-xs font-black shadow-sm transition-all active:scale-95 cursor-pointer ${
                  pendingConfirmDialog.variant === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
                id="btn-confirm-dialog-proceed"
              >
                {pendingConfirmDialog.confirmLabel}
              </button>
              <button
                type="button"
                onClick={() => setPendingConfirmDialog(null)}
                className="px-4 py-2.5 bg-natural-footer/50 hover:bg-natural-footer dark:bg-slate-800 dark:hover:bg-slate-700 text-natural-dark dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                id="btn-confirm-dialog-cancel"
              >
                {tr('انصراف', 'إلغاء', 'Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sleek Mobile Thumb-Zone Bottom Navigation Bar */}
      <MobileBottomNav
        forceShow={isCompactNavLayout}
        activeTab={activeTab}
        showReportsTab={featuresVisibility.showReportsTab !== false}
        showChatTab={featuresVisibility.showFamilyChat !== false}
        isOverviewOpen={isOverviewModalOpen}
        isSearchOpen={isCommandPaletteOpen}
        isChatOpen={isFamilyChatOpen}
        isMoreOpen={mobileMenuOpen}
        unreadChatCount={unreadChatCount}
        onSelectTree={() => {
          setIsOverviewModalOpen(false);
          setMobileMenuOpen(false);
          setIsFamilyChatOpen(false);
          setActiveTab('tree');
        }}
        onSelectReports={() => {
          setIsOverviewModalOpen(false);
          setMobileMenuOpen(false);
          setIsFamilyChatOpen(false);
          setActiveTab('reports');
        }}
        onOpenSearch={() => {
          setIsOverviewModalOpen(false);
          setMobileMenuOpen(false);
          setIsFamilyChatOpen(false);
          setIsCommandPaletteOpen(true);
        }}
        onOpenChat={() => {
          setIsOverviewModalOpen(false);
          setMobileMenuOpen(false);
          setIsCommandPaletteOpen(false);
          setIsFamilyChatOpen(true);
        }}
        onOpenOverview={() => {
          setMobileMenuOpen(false);
          setIsFamilyChatOpen(false);
          setIsOverviewModalOpen(true);
        }}
        onOpenMore={() => {
          setIsOverviewModalOpen(false);
          setIsFamilyChatOpen(false);
          setMobileMenuOpen((prev) => !prev);
        }}
      />

      {/* Global Command Palette (Ctrl+K) */}
      {isCommandPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            members={members}
            featuresVisibility={featuresVisibility}
            isAuthenticated={isAdminAuthenticated}
            quranSession={activeQuranSession}
            quranReportsArchive={quranReportsArchive}
            onSelectMember={(memberId) => {
              handleSelectMember(memberId);
              setActiveTab('tree');
            }}
            onOpenAd={(adId) => {
              setCommunityAdsInitialAdId(adId);
              setIsCommunityAdsOpen(true);
            }}
            onOpenCemeteryMember={(memberId) => {
              setCemeteryInitialMemberId(memberId);
              setIsKarianCemeteryOpen(true);
            }}
            onExecuteAction={handleCommandAction}
            onOpenAdvancedSearch={
              featuresVisibility.showAdvancedSearch !== false
                ? () => {
                    setIsCommandPaletteOpen(false);
                    setIsAdvancedSearchOpen(true);
                  }
                : undefined
            }
          />
        </Suspense>
      )}

      {/* Heritage Overview Hub Modal */}
      {isOverviewModalOpen && (
        <Suspense fallback={null}>
          <HeritageOverviewModal
            isOpen={isOverviewModalOpen}
            onClose={() => setIsOverviewModalOpen(false)}
            members={members}
            featuresVisibility={featuresVisibility}
            onSelectMember={(memberId) => {
              handleSelectMember(memberId);
              setActiveTab('tree');
            }}
            onExecuteAction={handleCommandAction}
            onOpenAd={(adId) => {
              setCommunityAdsInitialAdId(adId);
              setIsCommunityAdsOpen(true);
            }}
            onOpenQuickSearch={() => setIsCommandPaletteOpen(true)}
          />
        </Suspense>
      )}

      {/* Lineage Story Slideshow Reel */}
      {lineageStoryMemberId && (
        <Suspense fallback={null}>
          <LineageStoryModal
            isOpen={Boolean(lineageStoryMemberId)}
            memberId={lineageStoryMemberId}
            members={members}
            onClose={() => setLineageStoryMemberId(null)}
            onSelectMember={(memberId) => {
              handleSelectMember(memberId);
              setActiveTab('tree');
            }}
          />
        </Suspense>
      )}

    </div>
  );
}
