/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { isCapacitorNativeApp } from './platformApi';

export type AppMainTab =
  | 'tree'
  | 'list'
  | 'reports'
  | 'stats'
  | 'timeline'
  | 'about'
  | 'management'
  | 'documents';

export type ReportsSubTab = 'stats' | 'documents' | 'scroll' | 'map' | 'timeline';

export type AdminSubTab =
  | 'health'
  | 'proposals'
  | 'audit'
  | 'live_tree'
  | 'members'
  | 'documents'
  | 'cemetery_map'
  | 'hidden'
  | 'visits'
  | 'seo'
  | 'settings';

export type CharityTab = 'overview' | 'member' | 'manager';
export type QuranTab = 'session' | 'report' | 'volunteer' | 'progress';
export type ReunionTab = 'hub' | 'settings';

export type FeatureModalRoute =
  | 'charity'
  | 'ads'
  | 'chat'
  | 'quran'
  | 'reunion'
  | 'cemetery'
  | 'leaf-tree'
  | 'resemblance'
  | 'kinship'
  | 'inheritance'
  | 'photo-restore'
  | 'contribute'
  | 'heritage-card'
  | 'search'
  | 'theme'
  | 'accessibility'
  | 'shortcuts'
  | 'wednesday'
  | 'install'
  | 'offline-update';

export interface ParsedAppRoute {
  activeTab: AppMainTab;
  reportsSubTab: ReportsSubTab;
  adminSubTab?: AdminSubTab;
  openModal: FeatureModalRoute | null;
  charityTab: CharityTab;
  quranTab: QuranTab;
  reunionTab: ReunionTab;
  memberId: string | null;
  targetMemberId: string | null;
  ancestorId: string | null;
  descendantId: string | null;
  adId: string | null;
  searchQuery: string;
}

export interface AppRouteState {
  activeTab: AppMainTab;
  reportsSubTab: ReportsSubTab;
  adminSubTab: AdminSubTab;
  openModal: FeatureModalRoute | null;
  charityTab: CharityTab;
  quranTab: QuranTab;
  reunionTab: ReunionTab;
  selectedMemberId: string | null;
  selectedMemberSlug?: string | null;
  isDetailDrawerOpen: boolean;
  hasValidSelectedMember: boolean;
  searchQuery?: string;
  modalMemberId?: string | null;
  resemblanceAncestorId?: string | null;
  resemblanceDescendantId?: string | null;
  adId?: string | null;
}

export interface SlugMemberLike {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  clan?: string | null;
  gender?: string | null;
  fatherId?: string | null;
}

export type MemberPrivacyPredicate = (member: any) => boolean;

function cleanSlugSegment(value: string | null | undefined): string {
  if (!value) return '';
  return String(value)
    .trim()
    .replace(/[\u200f\u200e]/g, '')
    .replace(/[\s/\\?#&=%+'"`<>[\]{}|()،,;:!؟.*]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeMemberSlugKey(value: string | null | undefined): string {
  if (!value) return '';
  let decoded = String(value);
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // keep raw string if malformed encoding
  }
  return decoded
    .replace(/ي|ى|ئ/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u065F\u0670\u0640\u200e\u200f]/g, '')
    .replace(/[\u200c\u200d]+/g, '-')
    .replace(/[\s_/\\?#&=%+'"`<>[\]{}|()،,;:!؟.*-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function getBaseMemberSlug(member: SlugMemberLike): string {
  const clan = cleanSlugSegment(member.clan);
  const first = cleanSlugSegment(member.firstName);
  const last = cleanSlugSegment(member.lastName);
  const parts: string[] = [];

  if (clan && first) {
    const normClan = normalizeMemberSlugKey(clan);
    const normFirst = normalizeMemberSlugKey(first);
    if (normFirst !== normClan && !normFirst.startsWith(`${normClan}-`)) {
      parts.push(clan);
    }
  } else if (clan && !first) {
    parts.push(clan);
  }

  if (first) parts.push(first);
  if (last) {
    const normLast = normalizeMemberSlugKey(last);
    const existing = normalizeMemberSlugKey(parts.join('-'));
    if (!existing.endsWith(normLast)) {
      parts.push(last);
    }
  }

  return cleanSlugSegment(parts.join('-'));
}

function getShortMemberIdSuffix(id: string): string {
  const cleaned = String(id || '').replace(/[^a-zA-Z0-9]/g, '');
  return cleaned.length > 4 ? cleaned.slice(-4) : cleaned;
}

/**
 * Builds a clean, human-readable URL slug from a member's name (e.g. شیخ-عبدالخالق-صدیقی).
 * Strictly falls back to member.id when the member is privacy-protected.
 * Deterministically disambiguates duplicate names using father's first name or short ID suffix.
 */
function buildMemberSlugWithPeers(
  member: SlugMemberLike,
  allMembers: Record<string, SlugMemberLike>,
  peers: SlugMemberLike[],
  base: string,
  isLocked?: MemberPrivacyPredicate
): string {
  if (peers.length <= 1) return base;

  const getFatherSlugCandidate = (m: SlugMemberLike): string => {
    const father = m.fatherId ? allMembers[m.fatherId] : undefined;
    if (!father || (isLocked && isLocked(father))) return '';
    const fFirst = cleanSlugSegment(father.firstName);
    if (!fFirst) return '';
    return cleanSlugSegment(`${base}-فرزند-${fFirst}`);
  };

  const withFather = getFatherSlugCandidate(member);
  if (withFather) {
    const normWithFather = normalizeMemberSlugKey(withFather);
    const sameFatherPeers = peers.filter(
      (p) => normalizeMemberSlugKey(getFatherSlugCandidate(p)) === normWithFather
    );
    if (sameFatherPeers.length === 1) {
      return withFather;
    }
    const shortSuffix = getShortMemberIdSuffix(member.id);
    if (shortSuffix) {
      const candidate = `${withFather}-${shortSuffix}`;
      const normCandidate = normalizeMemberSlugKey(candidate);
      const stillCollides = sameFatherPeers.some(
        (p) =>
          p.id !== member.id &&
          normalizeMemberSlugKey(`${getFatherSlugCandidate(p)}-${getShortMemberIdSuffix(p.id)}`) === normCandidate
      );
      if (!stillCollides) return candidate;
    }
    return `${withFather}-${cleanSlugSegment(member.id)}`;
  }

  const shortSuffix = getShortMemberIdSuffix(member.id);
  if (shortSuffix) {
    const candidate = `${base}-${shortSuffix}`;
    const normCandidate = normalizeMemberSlugKey(candidate);
    const stillCollides = peers.some(
      (p) =>
        p.id !== member.id &&
        normalizeMemberSlugKey(`${base}-${getShortMemberIdSuffix(p.id)}`) === normCandidate
    );
    if (!stillCollides) return candidate;
  }

  return `${base}-${cleanSlugSegment(member.id)}`;
}

export function buildMemberSlug(
  member: SlugMemberLike | null | undefined,
  allMembers: Record<string, SlugMemberLike> | undefined,
  isLocked?: MemberPrivacyPredicate
): string {
  if (!member || !member.id) return '';
  if (isLocked && isLocked(member)) return member.id;

  const base = getBaseMemberSlug(member);
  if (!base) return member.id;
  if (!allMembers) return base;

  const normBase = normalizeMemberSlugKey(base);
  const peers = Object.values(allMembers).filter((m) => {
    if (!m || !m.id) return false;
    if (isLocked && isLocked(m)) return false;
    return normalizeMemberSlugKey(getBaseMemberSlug(m)) === normBase;
  });

  return buildMemberSlugWithPeers(member, allMembers, peers, base, isLocked);
}

/**
 * Builds a shareable URL containing the member's readable name slug (e.g. https://.../?member=شیخ-عبدالخالق-صدیقی).
 * Uses raw UTF-8 slug separated by hyphens so links stay readable when pasted in chat apps.
 */
export function buildMemberShareUrl(
  member: SlugMemberLike | null | undefined,
  allMembers: Record<string, SlugMemberLike> | undefined,
  options?: {
    origin?: string;
    extraParams?: Record<string, string>;
    isLocked?: MemberPrivacyPredicate;
  }
): string {
  const origin =
    options?.origin ??
    (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'https://mashayekhkarian.ir');
  const slug = buildMemberSlug(member, allMembers, options?.isLocked);
  if (!slug) return `${origin}/`;

  const extras: string[] = [];
  if (options?.extraParams) {
    for (const [k, v] of Object.entries(options.extraParams)) {
      if (v) extras.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
    }
  }
  return `${origin}/?member=${slug}${extras.length > 0 ? `&${extras.join('&')}` : ''}`;
}

/**
 * Resolves a member ID from either a legacy raw ID (?member=m_...) or a readable name slug (?member=شیخ-عبدالخالق-صدیقی).
 * Strictly ignores locked female members during name-based matching.
 * Runs in O(N) time by grouping base slugs in a single pass.
 */
export function resolveMemberIdFromParam(
  rawParam: string | null | undefined,
  allMembers: Record<string, SlugMemberLike> | undefined,
  isLocked?: MemberPrivacyPredicate
): string | null {
  if (!rawParam || !allMembers) return null;
  const trimmed = String(rawParam).trim();
  if (!trimmed) return null;

  // 1. Exact ID match (100% backward compatible with old ?member=m_... links & protected females)
  if (allMembers[trimmed]) return trimmed;

  // Decode in case caller passed a percent-encoded value
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    // keep raw
  }
  if (allMembers[decoded]) return decoded;

  const targetKey = normalizeMemberSlugKey(decoded);
  if (!targetKey) return null;

  const membersList = Object.values(allMembers);
  const publicMembers: Array<{ m: SlugMemberLike; base: string; normBase: string }> = [];
  const peersByBase = new Map<string, SlugMemberLike[]>();

  for (const m of membersList) {
    if (!m || !m.id || (isLocked && isLocked(m))) continue;
    const base = getBaseMemberSlug(m);
    const normBase = normalizeMemberSlugKey(base);
    publicMembers.push({ m, base, normBase });
    if (normBase) {
      const list = peersByBase.get(normBase);
      if (list) list.push(m);
      else peersByBase.set(normBase, [m]);
    }
  }

  // 2. Exact match against full base name (fast path for unique names)
  const exactBasePeers = peersByBase.get(targetKey);
  if (exactBasePeers && exactBasePeers.length > 0) {
    return exactBasePeers[0].id;
  }

  // 3. Exact match against canonical disambiguated slug (only check entries whose base is a prefix of targetKey)
  for (const entry of publicMembers) {
    if (!entry.normBase || !targetKey.startsWith(entry.normBase)) continue;
    const peers = peersByBase.get(entry.normBase) || [entry.m];
    const canonical = buildMemberSlugWithPeers(entry.m, allMembers, peers, entry.base, isLocked);
    if (normalizeMemberSlugKey(canonical) === targetKey) {
      return entry.m.id;
    }
  }

  // 4. Match against first + last without clan prefix (e.g. عبدالخالق-صدیقی)
  for (const entry of publicMembers) {
    const fl = cleanSlugSegment(`${cleanSlugSegment(entry.m.firstName)}-${cleanSlugSegment(entry.m.lastName)}`);
    if (fl && normalizeMemberSlugKey(fl) === targetKey) {
      return entry.m.id;
    }
  }

  // 5. Fallback if URL ends with full member id after hyphen
  for (const entry of publicMembers) {
    const normId = normalizeMemberSlugKey(entry.m.id);
    if (normId && (targetKey === normId || targetKey.endsWith(`-${normId}`))) {
      return entry.m.id;
    }
  }

  return null;
}

const VALID_REPORTS_SUBTABS = new Set<ReportsSubTab>([
  'stats',
  'documents',
  'scroll',
  'map',
  'timeline',
]);

const VALID_ADMIN_SUBTABS = new Set<AdminSubTab>([
  'health',
  'proposals',
  'audit',
  'live_tree',
  'members',
  'documents',
  'cemetery_map',
  'hidden',
  'visits',
  'seo',
  'settings',
]);

const VALID_CHARITY_TABS = new Set<CharityTab>(['overview', 'member', 'manager']);
const VALID_QURAN_TABS = new Set<QuranTab>(['session', 'report', 'volunteer', 'progress']);
const VALID_REUNION_TABS = new Set<ReunionTab>(['hub', 'settings']);

const CONSUMED_LEGACY_PARAMS = [
  'tab',
  'section',
  'quran',
  'gathering',
  'charity',
  'reunion',
  'cemetery',
  'mazar',
  'resemblance',
  'action',
  'restore',
  'photo',
  'inheritance',
  'erth',
  'contribute',
  'kinship',
  'leaf-tree',
  'ads',
  'ad',
  'chat',
];

function isValidReportsSubTab(val?: string | null): val is ReportsSubTab {
  return Boolean(val && VALID_REPORTS_SUBTABS.has(val as ReportsSubTab));
}

function isValidAdminSubTab(val?: string | null): val is AdminSubTab {
  return Boolean(val && VALID_ADMIN_SUBTABS.has(val as AdminSubTab));
}

function isValidCharityTab(val?: string | null): val is CharityTab {
  return Boolean(val && VALID_CHARITY_TABS.has(val as CharityTab));
}

function isValidQuranTab(val?: string | null): val is QuranTab {
  return Boolean(val && VALID_QURAN_TABS.has(val as QuranTab));
}

function isValidReunionTab(val?: string | null): val is ReunionTab {
  return Boolean(val && VALID_REUNION_TABS.has(val as ReunionTab));
}

function getSafeUrl(hrefOrRelative?: string): URL {
  const fallbackBase =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'https://mashayekhkarian.ir';

  if (hrefOrRelative) {
    return new URL(hrefOrRelative, fallbackBase);
  }
  if (typeof window !== 'undefined' && window.location?.href) {
    return new URL(window.location.href, fallbackBase);
  }
  return new URL('/', fallbackBase);
}

/**
 * Parses clean pathnames, `?section=...` fallback, and legacy query parameters
 * into a unified route state for tabs, sub-tabs, modals, and selected members.
 */
export function parseAppRouteFromLocation(hrefOrRelative?: string): ParsedAppRoute {
  const url = getSafeUrl(hrefOrRelative);
  const params = url.searchParams;

  const sectionParam = params.get('section')?.trim() || '';
  const rawRoutePath = sectionParam || url.pathname || '/';
  const segments = rawRoutePath
    .split('/')
    .map((s) => {
      try {
        return decodeURIComponent(s).trim().toLowerCase();
      } catch {
        return s.trim().toLowerCase();
      }
    })
    .filter(Boolean);

  const memberParam = params.get('member') || params.get('id') || null;
  const targetMemberId = params.get('memberId') || memberParam || null;
  const ancestorId = params.get('ancestorId') || null;
  const descendantId = params.get('descendantId') || targetMemberId || null;
  const searchQuery = (params.get('q') || '').trim();
  const urlTabParam = (params.get('tab') || '').trim().toLowerCase();

  let activeTab: AppMainTab = 'tree';
  let reportsSubTab: ReportsSubTab = 'stats';
  let adminSubTab: AdminSubTab | undefined = undefined;
  let openModal: FeatureModalRoute | null = null;
  let charityTab: CharityTab = 'overview';
  let quranTab: QuranTab = 'session';
  let reunionTab: ReunionTab = 'hub';
  let adId: string | null = params.get('ad') || null;

  const firstSeg = segments[0] || '';
  const secondSeg = segments[1] || '';

  // 1. Parse clean semantic paths first
  if (firstSeg === 'list') {
    activeTab = 'list';
  } else if (firstSeg === 'about') {
    activeTab = 'about';
  } else if (firstSeg === 'documents') {
    activeTab = 'documents';
    reportsSubTab = 'documents';
  } else if (firstSeg === 'stats') {
    activeTab = 'stats';
    reportsSubTab = 'stats';
  } else if (firstSeg === 'timeline') {
    activeTab = 'timeline';
    reportsSubTab = 'timeline';
  } else if (firstSeg === 'scroll') {
    activeTab = 'reports';
    reportsSubTab = 'scroll';
  } else if (firstSeg === 'map') {
    activeTab = 'reports';
    reportsSubTab = 'map';
  } else if (firstSeg === 'reports') {
    activeTab = 'reports';
    reportsSubTab = isValidReportsSubTab(secondSeg) ? secondSeg : 'stats';
  } else if (firstSeg === 'management' || firstSeg === 'admin') {
    activeTab = 'management';
    if (isValidAdminSubTab(secondSeg)) {
      adminSubTab = secondSeg;
    }
  } else if (firstSeg === 'charity') {
    openModal = 'charity';
    charityTab = isValidCharityTab(secondSeg) ? secondSeg : 'overview';
  } else if (firstSeg === 'ads') {
    openModal = 'ads';
    if (secondSeg) adId = secondSeg;
  } else if (firstSeg === 'chat') {
    openModal = 'chat';
  } else if (firstSeg === 'quran') {
    openModal = 'quran';
    quranTab = isValidQuranTab(secondSeg) ? secondSeg : 'session';
  } else if (firstSeg === 'reunion') {
    openModal = 'reunion';
    reunionTab = isValidReunionTab(secondSeg) ? secondSeg : 'hub';
  } else if (firstSeg === 'cemetery' || firstSeg === 'mazar') {
    openModal = 'cemetery';
  } else if (firstSeg === 'leaf-tree' || firstSeg === 'bustan') {
    openModal = 'leaf-tree';
  } else if (firstSeg === 'resemblance') {
    openModal = 'resemblance';
  } else if (firstSeg === 'kinship') {
    openModal = 'kinship';
  } else if (firstSeg === 'inheritance' || firstSeg === 'erth') {
    openModal = 'inheritance';
  } else if (firstSeg === 'photo-restore' || firstSeg === 'restore') {
    openModal = 'photo-restore';
  } else if (firstSeg === 'contribute') {
    openModal = 'contribute';
  } else if (firstSeg === 'heritage-card') {
    openModal = 'heritage-card';
  } else if (firstSeg === 'search') {
    openModal = 'search';
  } else if (firstSeg === 'theme') {
    openModal = 'theme';
  } else if (firstSeg === 'accessibility') {
    openModal = 'accessibility';
  } else if (firstSeg === 'shortcuts') {
    openModal = 'shortcuts';
  } else if (firstSeg === 'wednesday') {
    openModal = 'wednesday';
  } else if (firstSeg === 'install') {
    openModal = 'install';
  } else if (firstSeg === 'offline-update') {
    openModal = 'offline-update';
  }

  // 2. Fallback / backward-compatible legacy query-param routing
  if (!openModal) {
    if (params.get('contribute') === 'true' || params.get('action') === 'contribute') {
      openModal = 'contribute';
    } else if (params.get('resemblance') === 'true' || params.get('action') === 'resemblance') {
      openModal = 'resemblance';
    } else if (params.get('restore') === 'true' || params.get('photo') === 'restore') {
      openModal = 'photo-restore';
    } else if (params.get('inheritance') === 'true' || params.get('erth') === 'true') {
      openModal = 'inheritance';
    } else if (params.get('cemetery') === 'true' || params.get('mazar') === 'true') {
      openModal = 'cemetery';
    } else if (params.get('quran') === 'true' || params.get('gathering') === 'quran') {
      openModal = 'quran';
      if (isValidQuranTab(urlTabParam)) quranTab = urlTabParam;
    } else if (params.get('charity') === 'true') {
      openModal = 'charity';
      if (isValidCharityTab(urlTabParam)) charityTab = urlTabParam;
    } else if (params.get('ads') === 'true' || params.get('ad')) {
      openModal = 'ads';
      if (params.get('ad')) adId = params.get('ad');
    } else if (params.get('chat') === 'true') {
      openModal = 'chat';
    } else if (params.get('reunion') === 'true') {
      openModal = 'reunion';
      if (isValidReunionTab(urlTabParam)) reunionTab = urlTabParam;
    } else if (params.get('kinship') === 'true') {
      openModal = 'kinship';
    } else if (params.get('leaf-tree') === 'true') {
      openModal = 'leaf-tree';
    } else if (searchQuery && (!firstSeg || firstSeg === 'search')) {
      openModal = 'search';
    }
  }

  if (!firstSeg && !openModal && urlTabParam) {
    if (urlTabParam === 'about') {
      activeTab = 'about';
    } else if (urlTabParam === 'reports') {
      activeTab = 'reports';
      reportsSubTab = 'stats';
    } else if (urlTabParam === 'stats') {
      activeTab = 'stats';
      reportsSubTab = 'stats';
    } else if (urlTabParam === 'timeline') {
      activeTab = 'timeline';
      reportsSubTab = 'timeline';
    } else if (urlTabParam === 'documents') {
      activeTab = 'documents';
      reportsSubTab = 'documents';
    } else if (urlTabParam === 'list') {
      activeTab = 'list';
    } else if (urlTabParam === 'management') {
      activeTab = 'management';
    }
  }

  return {
    activeTab,
    reportsSubTab,
    adminSubTab,
    openModal,
    charityTab,
    quranTab,
    reunionTab,
    memberId: memberParam,
    targetMemberId,
    ancestorId,
    descendantId,
    adId,
    searchQuery,
  };
}

/**
 * Builds the canonical URL string (pathname + search + hash) matching the current app UI state.
 */
export function buildAppRouteUrl(
  state: AppRouteState,
  currentHref?: string,
  options?: { nativeMode?: boolean }
): string {
  const url = getSafeUrl(currentHref);
  const nativeMode = options?.nativeMode ?? isCapacitorNativeApp();

  for (const key of CONSUMED_LEGACY_PARAMS) {
    url.searchParams.delete(key);
  }
  url.searchParams.delete('member');
  url.searchParams.delete('id');
  url.searchParams.delete('memberId');
  url.searchParams.delete('ancestorId');
  url.searchParams.delete('descendantId');
  url.searchParams.delete('q');

  let semanticPath = '/';

  if (state.openModal) {
    switch (state.openModal) {
      case 'charity':
        semanticPath = `/charity/${state.charityTab}`;
        break;
      case 'ads':
        semanticPath = state.adId ? `/ads/${encodeURIComponent(state.adId)}` : '/ads';
        break;
      case 'chat':
        semanticPath = '/chat';
        break;
      case 'quran':
        semanticPath = `/quran/${state.quranTab}`;
        break;
      case 'reunion':
        semanticPath = `/reunion/${state.reunionTab}`;
        break;
      case 'cemetery':
        semanticPath = '/cemetery';
        if (state.modalMemberId) {
          url.searchParams.set('memberId', state.modalMemberId);
        }
        break;
      case 'leaf-tree':
        semanticPath = '/leaf-tree';
        if (state.modalMemberId) {
          url.searchParams.set('memberId', state.modalMemberId);
        }
        break;
      case 'resemblance':
        semanticPath = '/resemblance';
        if (state.resemblanceAncestorId) {
          url.searchParams.set('ancestorId', state.resemblanceAncestorId);
        }
        if (state.resemblanceDescendantId) {
          url.searchParams.set('descendantId', state.resemblanceDescendantId);
        }
        break;
      case 'kinship':
        semanticPath = '/kinship';
        break;
      case 'inheritance':
        semanticPath = '/inheritance';
        if (state.modalMemberId) {
          url.searchParams.set('memberId', state.modalMemberId);
        }
        break;
      case 'photo-restore':
        semanticPath = '/photo-restore';
        if (state.modalMemberId) {
          url.searchParams.set('memberId', state.modalMemberId);
        }
        break;
      case 'contribute':
        semanticPath = '/contribute';
        if (state.modalMemberId) {
          url.searchParams.set('memberId', state.modalMemberId);
        }
        break;
      case 'heritage-card':
        semanticPath = '/heritage-card';
        break;
      case 'search':
        semanticPath = '/search';
        if (state.searchQuery && state.searchQuery.trim()) {
          url.searchParams.set('q', state.searchQuery.trim());
        }
        break;
      case 'theme':
        semanticPath = '/theme';
        break;
      case 'accessibility':
        semanticPath = '/accessibility';
        break;
      case 'shortcuts':
        semanticPath = '/shortcuts';
        break;
      case 'wednesday':
        semanticPath = '/wednesday';
        break;
      case 'install':
        semanticPath = '/install';
        break;
      case 'offline-update':
        semanticPath = '/offline-update';
        break;
    }
  } else {
    switch (state.activeTab) {
      case 'tree':
        semanticPath = '/';
        break;
      case 'list':
        semanticPath = '/list';
        break;
      case 'about':
        semanticPath = '/about';
        break;
      case 'documents':
        semanticPath = '/documents';
        break;
      case 'stats':
        semanticPath = '/reports/stats';
        break;
      case 'timeline':
        semanticPath = '/reports/timeline';
        break;
      case 'reports':
        semanticPath = `/reports/${state.reportsSubTab || 'stats'}`;
        break;
      case 'management':
        semanticPath = `/management/${state.adminSubTab || 'health'}`;
        break;
    }

    if (state.isDetailDrawerOpen && state.hasValidSelectedMember && state.selectedMemberId) {
      url.searchParams.set('member', state.selectedMemberSlug || state.selectedMemberId);
    }
  }

  if (nativeMode) {
    const cleanSection = semanticPath.replace(/^\/+/, '');
    if (cleanSection) {
      url.searchParams.set('section', cleanSection);
    }
  } else {
    url.pathname = semanticPath;
  }

  const search = url.searchParams.toString();
  return `${url.pathname}${search ? `?${search}` : ''}${url.hash || ''}`;
}
