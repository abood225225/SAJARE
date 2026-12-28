/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  X,
  MapPin,
  Search,
  Compass,
  Layers,
  Navigation,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Edit3,
  Check,
  Maximize2,
  Minimize2,
  ImageIcon,
  Settings,
  FileText,
  ExternalLink,
  Download,
  Filter
} from 'lucide-react';
import { DEFAULT_REGIONAL_BRANCHES, FamilyMember, RegionalBranch } from '../types';
import { RegionalBranchBar } from './RegionalBranchBar';
import { CustomBranchCemeteryView } from './CustomBranchCemeteryView';
import {
  getActiveBranchId,
  getBranchesForModule,
  setActiveBranchId,
  subscribeRegionalBranches,
} from '../utils/regionalBranches';
import {
  loadCemeteryMapFromStorage,
  saveCemeteryMapToStorage,
  isPdf,
  isSentinelMapRef,
  openPdfInNewTab,
  downloadCemeteryFile,
  CemeteryMapRecord
} from '../utils/cemeteryMapStorage';
import { loadCemeteryMapFromCloud } from '../firebase';
import PdfCanvasViewer from './PdfCanvasViewer';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
  matchesMemberLocalizedQuery,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName } from '../utils/genderPrivacy';

// Exact Center Coordinates of Karian Historic Cemetery (کاریان کهن، فارس)
const KARIAN_CEMETERY_COORDS = { lat: 28.146725, lng: 53.543495 };

// Generational depth calculation (1-indexed starting from ancestral root)
const calculateMemberGeneration = (
  id: string,
  membersMap: Record<string, FamilyMember>,
  memo: Record<string, number> = {}
): number => {
  if (memo[id] !== undefined) return memo[id];
  const m = membersMap[id];
  if (!m) return 0;

  let fatherGen = 0;
  let motherGen = 0;
  if (m.fatherId && membersMap[m.fatherId]) {
    fatherGen = calculateMemberGeneration(m.fatherId, membersMap, memo);
  }
  if (m.motherId && membersMap[m.motherId]) {
    motherGen = calculateMemberGeneration(m.motherId, membersMap, memo);
  }

  const gen = 1 + Math.max(fatherGen, motherGen);
  memo[id] = gen;
  return gen;
};

interface KarianCemeteryModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialMemberId?: string | null;
  customCemeteryMapUrl?: string;
  defaultMinGeneration?: number;
  onOpenSettings?: () => void;
  onUpdateMemberGrave?: (
    memberId: string,
    graveData: {
      cemeteryPlot?: string;
      gravePhoto?: string;
      burialCoords?: { lat: number; lng: number };
    }
  ) => void;
}

interface KarianCemeteryInnerProps extends KarianCemeteryModalProps {
  branch: RegionalBranch;
  branches: RegionalBranch[];
  onSelectBranch: (branch: RegionalBranch) => void;
}

export default function KarianCemeteryModal(props: KarianCemeteryModalProps) {
  const [allBranches, setAllBranches] = useState<RegionalBranch[]>([DEFAULT_REGIONAL_BRANCHES.cemetery]);
  const [selectedId, setSelectedId] = useState<string>(() => getActiveBranchId('cemetery'));

  useEffect(() => {
    if (!props.isOpen) return;
    return subscribeRegionalBranches((list) => setAllBranches(list));
  }, [props.isOpen]);

  const moduleBranches = useMemo(() => getBranchesForModule(allBranches, 'cemetery'), [allBranches]);
  const activeBranch = useMemo(
    () => moduleBranches.find((b) => b.id === selectedId) || moduleBranches[0] || DEFAULT_REGIONAL_BRANCHES.cemetery,
    [moduleBranches, selectedId]
  );

  const handleSelectBranch = (next: RegionalBranch) => {
    setSelectedId(next.id);
    setActiveBranchId('cemetery', next.id);
  };

  if (!props.isOpen) return null;

  if (activeBranch.id !== 'karian') {
    return (
      <CustomBranchCemeteryView
        key={activeBranch.id}
        branch={activeBranch}
        branches={moduleBranches}
        onSelectBranch={handleSelectBranch}
        onClose={props.onClose}
      />
    );
  }

  return (
    <KarianCemeteryModalContent
      key="karian"
      {...props}
      branch={activeBranch}
      branches={moduleBranches}
      onSelectBranch={handleSelectBranch}
    />
  );
}

function KarianCemeteryModalContent({
  isOpen,
  onClose,
  members,
  branch,
  branches,
  onSelectBranch,
  initialMemberId,
  customCemeteryMapUrl: propCustomMapUrl,
  defaultMinGeneration,
  onOpenSettings,
  onUpdateMemberGrave,
}: KarianCemeteryInnerProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmtDigits = (str: string | number) => formatLocalizedDigits(str, language);
  const textAlign = isRtl ? 'text-right' : 'text-left';
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const getMemberName = (m: FamilyMember) =>
    getDisplayMemberName(m, members, privacyUnlocked, language);
  const getMemberFirst = (m: FamilyMember) => {
    const isMasked = isFemaleMemberLocked(m, members, privacyUnlocked);
    if (isMasked) return getDisplayMemberName(m, members, privacyUnlocked, language);
    return getLocalizedMemberFirstLast(m, language, {
      isProtectedFemale: false,
      isMaternalOutsideMother: false,
    }).firstName;
  };

  // Pre-calculate generations for all members
  const memberGenerations = useMemo(() => {
    const memo: Record<string, number> = {};
    Object.keys(members).forEach((id) => {
      calculateMemberGeneration(id, members, memo);
    });
    return memo;
  }, [members]);

  // Determine tree maximum generation
  const maxTreeGen = useMemo(() => {
    const values = Object.values(memberGenerations);
    return values.length > 0 ? Math.max(...values) : 1;
  }, [memberGenerations]);

  // Configurable starting generation filter (persisted default from admin, adjustable on the fly by any user)
  const resolvedDefaultMinGen = useMemo(() => {
    const fallback = maxTreeGen >= 50 ? 50 : 1;
    const base =
      typeof defaultMinGeneration === 'number' && Number.isFinite(defaultMinGeneration) && defaultMinGeneration >= 1
        ? Math.floor(defaultMinGeneration)
        : fallback;
    return Math.min(Math.max(1, base), Math.max(1, maxTreeGen));
  }, [defaultMinGeneration, maxTreeGen]);

  const [minGeneration, setMinGeneration] = useState<number>(() => resolvedDefaultMinGen);
  const hasUserCustomizedGenRef = useRef<boolean>(false);

  useEffect(() => {
    if (!hasUserCustomizedGenRef.current) {
      setMinGeneration(resolvedDefaultMinGen);
    }
  }, [resolvedDefaultMinGen]);

  const updateMinGeneration = (nextGen: number) => {
    hasUserCustomizedGenRef.current = true;
    const clamped = Math.min(Math.max(1, Math.floor(nextGen || 1)), Math.max(1, maxTreeGen));
    setMinGeneration(clamped);
  };

  // Deceased members list filtered from selected minimum generation onwards
  const deceasedMembers = useMemo(() => {
    const allDeceased = Object.values(members).filter(
      (m) => m.isDeceased && !isFemaleMemberLocked(m, members, privacyUnlocked)
    );
    if (minGeneration <= 1) {
      return allDeceased;
    }
    return allDeceased.filter((m) => {
      const gen = memberGenerations[m.id] || 0;
      return gen >= minGeneration;
    });
  }, [members, minGeneration, memberGenerations, privacyUnlocked]);

  // Custom cemetery map state (Image or PDF) — never store sentinel marker strings as actual URLs
  const [customMapRecord, setCustomMapRecord] = useState<CemeteryMapRecord | null>(null);
  const [isLoadingMap, setIsLoadingMap] = useState<boolean>(true);
  const [customMapUrl, setCustomMapUrl] = useState<string>(() => {
    if (propCustomMapUrl && !isSentinelMapRef(propCustomMapUrl)) return propCustomMapUrl;
    try {
      const saved = localStorage.getItem('shajareh_custom_cemetery_map_url');
      if (saved && !isSentinelMapRef(saved)) return saved;
      const fSaved = localStorage.getItem('shajareh_features_visibility_v1');
      if (fSaved) {
        const parsed = JSON.parse(fSaved);
        if (parsed.customCemeteryMapUrl && !isSentinelMapRef(parsed.customCemeteryMapUrl)) {
          return parsed.customCemeteryMapUrl;
        }
      }
    } catch {}
    return '';
  });

  const hasRemoteSentinelOnly = isSentinelMapRef(propCustomMapUrl) && !customMapUrl;

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const resolveMap = async () => {
      if (propCustomMapUrl && !isSentinelMapRef(propCustomMapUrl)) {
        setCustomMapUrl(propCustomMapUrl);
        setIsLoadingMap(false);
        return;
      }

      setIsLoadingMap(true);
      const localRec = await loadCemeteryMapFromStorage().catch(() => null);
      if (!cancelled && localRec?.url && !isSentinelMapRef(localRec.url)) {
        setCustomMapRecord(localRec);
        setCustomMapUrl(localRec.url);
        setIsLoadingMap(false);
      }

      // Check cloud record in background / when local is missing or outdated
      const cloudRec = await loadCemeteryMapFromCloud().catch(() => null);
      if (cancelled) return;

      if (cloudRec && cloudRec.url && !isSentinelMapRef(cloudRec.url)) {
        const localTime = localRec?.updatedAt ? new Date(localRec.updatedAt).getTime() : 0;
        const cloudTime = cloudRec.updatedAt ? new Date(cloudRec.updatedAt).getTime() : 0;
        if (!localRec || !localRec.url || cloudTime >= localTime) {
          setCustomMapRecord(cloudRec);
          setCustomMapUrl(cloudRec.url);
          await saveCemeteryMapToStorage(cloudRec, language).catch(() => {});
        }
      }
      if (!cancelled) {
        setIsLoadingMap(false);
      }
    };

    resolveMap();
    return () => {
      cancelled = true;
    };
  }, [isOpen, propCustomMapUrl, language]);

  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    initialMemberId || deceasedMembers[0]?.id || ''
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeViewMode, setActiveViewMode] = useState<'custom_map' | 'geo_map'>('custom_map');
  const [mapLayer, setMapLayer] = useState<'satellite' | 'street'>('satellite');
  const [isEditingGrave, setIsEditingGrave] = useState<boolean>(false);
  const [editPlot, setEditPlot] = useState<string>('');

  // Zoom / Pan state for custom cemetery map image
  const [imageZoom, setImageZoom] = useState<number>(1);
  const [imagePan, setImagePan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingImage, setIsDraggingImage] = useState<boolean>(false);
  const [imageDragStart, setImageDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isFullscreenImage, setIsFullscreenImage] = useState<boolean>(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const cemeteryMarkerRef = useRef<L.Marker | null>(null);

  // Synchronize initial member selection (and auto-widen generation filter if clicked ancestor is earlier)
  useEffect(() => {
    if (
      initialMemberId &&
      members[initialMemberId]?.isDeceased &&
      !isFemaleMemberLocked(members[initialMemberId], members, privacyUnlocked)
    ) {
      setSelectedMemberId(initialMemberId);
      const initGen = memberGenerations[initialMemberId];
      if (initGen && initGen < minGeneration) {
        setMinGeneration(initGen);
      }
    } else if (
      (!selectedMemberId ||
        (members[selectedMemberId] && isFemaleMemberLocked(members[selectedMemberId], members, privacyUnlocked))) &&
      deceasedMembers.length > 0
    ) {
      setSelectedMemberId(deceasedMembers[0].id);
    }
  }, [initialMemberId, deceasedMembers, memberGenerations, members, privacyUnlocked]);

  const activeMember =
    (selectedMemberId &&
      members[selectedMemberId] &&
      !isFemaleMemberLocked(members[selectedMemberId], members, privacyUnlocked)
      ? members[selectedMemberId]
      : null) ||
    deceasedMembers[0] ||
    null;

  // Sync edit form with selected member
  useEffect(() => {
    if (activeMember) {
      setEditPlot(activeMember.cemeteryPlot || tr('آرامستان کاریان کهن', 'مقبرة كاريان القديمة', 'Historic Karyan Cemetery'));
      setIsEditingGrave(false);
    }
  }, [activeMember, language]);

  // Filtered deceased list with localized search
  const filteredDeceased = useMemo(() => {
    if (!searchQuery.trim()) return deceasedMembers;
    const q = searchQuery.trim().toLowerCase();
    return deceasedMembers.filter((m) => {
      const genNum = String(memberGenerations[m.id] || '');
      return (
        matchesMemberLocalizedQuery(m, q, members) ||
        genNum.includes(q) ||
        (m.deathDate && m.deathDate.includes(q)) ||
        (m.cemeteryPlot && m.cemeteryPlot.toLowerCase().includes(q))
      );
    });
  }, [deceasedMembers, searchQuery, members, memberGenerations]);

  // Leaflet Map Initialization & localized marker update
  useEffect(() => {
    if (!isOpen || activeViewMode !== 'geo_map' || !mapContainerRef.current) return;

    const pinTitle = tr('آرامستان تاریخی کاریان کهن', 'مقبرة كاريان التاريخية القديمة', 'Historic Karyan Cemetery');
    const popupTitle = tr('آرامستان کهن کاریان', 'مقبرة كاريان القديمة', 'Historic Karyan Cemetery');
    const popupCoords = tr(
      `مختصات: ${fmtDigits('28.146725')}, ${fmtDigits('53.543495')}`,
      `الإحداثيات: ${fmtDigits('28.146725')}, ${fmtDigits('53.543495')}`,
      'Coords: 28.146725, 53.543495'
    );
    const popupDesc = tr(
      'مزار نیاکان و درگذشتگان خاندان صدیقی کاریان',
      'مدفن أجداد ومتوفي عائلة صديقي كاريان',
      'Resting place of Seddiqi family ancestors in Karyan'
    );

    const buildPinIcon = () =>
      L.divIcon({
        className: 'cemetery-main-pin',
        html: `
          <div style="
            display: flex;
            flex-direction: column;
            align-items: center;
            transform: translate(-50%, -100%);
            pointer-events: auto;
          ">
            <div style="
              background: linear-gradient(135deg, #059669, #064e3b);
              color: white;
              padding: 7px 14px;
              border-radius: 14px;
              font-family: 'Vazirmatn', ui-sans-serif, sans-serif;
              font-size: 11px;
              font-weight: 900;
              white-space: nowrap;
              border: 2px solid #FBBF24;
              box-shadow: 0 6px 16px rgba(0,0,0,0.6);
              display: flex;
              align-items: center;
              gap: 5px;
            ">
              <span>🏛️</span>
              <span>${pinTitle}</span>
            </div>
            <div style="
              width: 0;
              height: 0;
              border-left: 7px solid transparent;
              border-right: 7px solid transparent;
              border-top: 9px solid #059669;
            "></div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

    const popupHtml = `
      <div style="text-align: ${isRtl ? 'right' : 'left'}; direction: ${dir}; font-family: 'Vazirmatn', sans-serif; font-size: 12px; padding: 4px;">
        <strong style="color: #064e3b; display: block; font-size: 13px; margin-bottom: 4px;">${popupTitle}</strong>
        <div style="font-weight: bold;">${popupCoords}</div>
        <div style="color: #64748b; font-size: 11px; margin-top: 4px;">${popupDesc}</div>
      </div>
    `;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [KARIAN_CEMETERY_COORDS.lat, KARIAN_CEMETERY_COORDS.lng],
        zoom: 17,
        zoomControl: false,
      });

      L.control.zoom({ position: 'bottomleft' }).addTo(map);

      const tileUrl =
        mapLayer === 'satellite'
          ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

      const tileLayer = L.tileLayer(tileUrl, {
        maxZoom: 19,
        attribution: '© Esri, OpenStreetMap',
      }).addTo(map);

      (map as any)._tileLayer = tileLayer;

      const marker = L.marker([KARIAN_CEMETERY_COORDS.lat, KARIAN_CEMETERY_COORDS.lng], {
        icon: buildPinIcon(),
      })
        .addTo(map)
        .bindPopup(popupHtml);

      cemeteryMarkerRef.current = marker;
      mapInstanceRef.current = map;
    } else if (cemeteryMarkerRef.current) {
      cemeteryMarkerRef.current.setIcon(buildPinIcon());
      cemeteryMarkerRef.current.setPopupContent(popupHtml);
    }

    const map = mapInstanceRef.current;
    if (!map) return;

    let disposed = false;
    const resizeTimer = setTimeout(() => {
      if (
        disposed ||
        mapInstanceRef.current !== map ||
        !mapContainerRef.current?.isConnected ||
        !(map as any)._mapPane
      ) {
        return;
      }
      try {
        map.invalidateSize({ animate: false });
      } catch {}
    }, 200);

    try {
      if ((map as any)._mapPane) {
        map.panTo([KARIAN_CEMETERY_COORDS.lat, KARIAN_CEMETERY_COORDS.lng]);
      }
    } catch {}

    return () => {
      disposed = true;
      clearTimeout(resizeTimer);
    };
  }, [isOpen, activeViewMode, mapLayer, language, dir, isRtl]);

  const toggleMapLayer = () => {
    const next = mapLayer === 'satellite' ? 'street' : 'satellite';
    setMapLayer(next);
    const map = mapInstanceRef.current;
    if (map && (map as any)._tileLayer) {
      map.removeLayer((map as any)._tileLayer);
      const newUrl =
        next === 'satellite'
          ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
      (map as any)._tileLayer = L.tileLayer(newUrl, { maxZoom: 19 }).addTo(map);
    }
  };

  // Image pan & zoom controls for custom cemetery map
  const handleZoomIn = () => setImageZoom((prev) => Math.min(prev + 0.25, 4));
  const handleZoomOut = () => setImageZoom((prev) => Math.max(prev - 0.25, 0.6));
  const handleResetZoom = () => {
    setImageZoom(1);
    setImagePan({ x: 0, y: 0 });
  };

  const handleImageMouseDown = (e: React.MouseEvent) => {
    setIsDraggingImage(true);
    setImageDragStart({ x: e.clientX - imagePan.x, y: e.clientY - imagePan.y });
  };

  const handleImageMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingImage) return;
    setImagePan({
      x: e.clientX - imageDragStart.x,
      y: e.clientY - imageDragStart.y,
    });
  };

  const handleImageMouseUp = () => setIsDraggingImage(false);

  // Save grave details
  const handleSaveGrave = () => {
    if (!activeMember || !onUpdateMemberGrave) return;
    onUpdateMemberGrave(activeMember.id, {
      cemeteryPlot: editPlot,
    });
    setIsEditingGrave(false);
  };

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200 ${textAlign} font-vazirmatn`}
      id="karian-cemetery-modal-overlay"
      dir={dir}
      onClick={onClose}
    >
      <div
        className={`bg-white dark:bg-slate-900 border border-emerald-600/30 rounded-3xl shadow-2xl w-full flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 text-slate-800 dark:text-slate-100 ${
          isFullscreenImage ? 'fixed inset-2 z-[10000] max-w-none max-h-none h-[calc(100vh-16px)]' : 'max-w-5xl max-h-[92vh] h-[90vh] sm:h-auto'
        }`}
        onClick={(e) => e.stopPropagation()}
        id="karian-cemetery-card"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-natural-border/70 dark:border-slate-800 bg-gradient-to-l from-emerald-800/20 via-emerald-700/10 to-transparent flex items-center justify-between shrink-0 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-950 text-white flex items-center justify-center shadow-md shadow-emerald-800/20 shrink-0">
              <MapPin className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  {tr('آرامستان و مزار درگذشتگان کاریان', 'مقبرة وأضرحة المتوفين – كاريان', 'Karian Cemetery & Graves Map')}
                </h2>
                <span className="text-[10px] bg-emerald-600/20 text-emerald-900 dark:text-emerald-300 border border-emerald-600/30 px-2 py-0.5 rounded-full font-black">
                  {tr('آرامستان کهن کاریان', 'مقبرة كاريان القديمة', 'Historic Karian Cemetery')}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-bold">
                {minGeneration <= 1
                  ? tr(
                      'نقشه مزار و اسامی درگذشتگان خاندان (تمام نسل‌ها)',
                      'خريطة المقبرة وأسماء المتوفين من العائلة (جميع الأجيال)',
                      'Cemetery map and directory of deceased family members (All Generations)'
                    )
                  : tr(
                      `نقشه مزار و اسامی درگذشتگان خاندان (از نسل ${fmtDigits(minGeneration)} به بعد)`,
                      `خريطة المقبرة وأسماء المتوفين من العائلة (من الجيل ${fmtDigits(minGeneration)} فصاعداً)`,
                      `Cemetery map and directory of deceased family members (Generation ${minGeneration}+)`
                    )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Mode Toggle Buttons */}
            <div className="flex rounded-xl border border-slate-300 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setActiveViewMode('custom_map')}
                className={`px-3 py-1.5 rounded-lg font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeViewMode === 'custom_map'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{tr('نقشه آرامستان', 'خريطة المقبرة', 'Cemetery Map')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveViewMode('geo_map')}
                className={`px-3 py-1.5 rounded-lg font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeViewMode === 'geo_map'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{tr('نقشه ماهواره‌ای', 'خريطة الأقمار الصناعية', 'Satellite Map')}</span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              id="btn-close-cemetery-modal"
              aria-label={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Multi-Branch / City Selector Bar */}
        <div className="bg-slate-900 px-3 sm:px-5 py-2 border-b border-slate-800 shrink-0">
          <RegionalBranchBar
            module="cemetery"
            branches={branches}
            activeBranch={branch}
            onSelectBranch={onSelectBranch}
            language={language}
            accent="slate"
            compact
          />
        </div>

        {/* Modal Body: Split Map & Member Info Drawer */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row min-h-0">
          {/* Map Area */}
          <div className="flex-1 relative min-h-[380px] sm:min-h-[420px] md:min-h-0 md:h-auto bg-slate-950 flex flex-col overflow-hidden">
            {activeViewMode === 'custom_map' ? (
              <div className="relative w-full h-full flex-1 flex flex-col bg-slate-950 overflow-hidden">
                {customMapUrl && !isSentinelMapRef(customMapUrl) ? (
                  isPdf(customMapUrl, customMapRecord?.fileType || customMapRecord?.fileName) ? (
                    <div className="w-full h-full flex flex-col p-2 sm:p-3 bg-slate-950 overflow-hidden">
                      <div className="flex items-center justify-between px-3 py-2 bg-slate-900 border border-slate-800 rounded-t-2xl shrink-0 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-rose-400 shrink-0" />
                          <span className="text-xs font-black text-white truncate">
                            {tr('نقشه مزار آرامستان کاریان (فایل PDF)', 'خريطة مقبرة كاريان (ملف PDF)', 'Karyan Cemetery Map (PDF)')}
                          </span>
                          {customMapRecord?.fileName && (
                            <span className="text-[11px] text-slate-400 font-mono hidden md:inline truncate max-w-[200px]" dir="ltr">
                              {customMapRecord.fileName}
                            </span>
                          )}
                          {customMapRecord?.fileSize && (
                            <span className="text-[10px] bg-slate-800 text-amber-300 border border-amber-500/20 px-2 py-0.5 rounded-full font-bold shrink-0">
                              {customMapRecord.fileSize}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openPdfInNewTab(customMapUrl, customMapRecord?.fileName || tr('نقشه آرامستان کاریان کهن', 'خريطة مقبرة كاريان', 'Karyan Cemetery Map'))}
                            className="px-3 py-1.5 bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-800 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all shadow-sm active:scale-95"
                            title={tr('باز کردن فایل PDF در یک تب جدید به صورت بزرگ و کامل', 'فتح ملف PDF في علامة تبويب جديدة', 'Open full PDF in new tab')}
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-white" />
                            <span>{tr('مشاهده بزرگ و کامل در تب جدید', 'فتح كامل في تبويب جديد', 'Open Full View')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadCemeteryFile(customMapUrl, customMapRecord?.fileName || "karian-cemetery-map.pdf")}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                            title={tr('دانلود فایل PDF نقشه مزار', 'تنزيل ملف PDF للخريطة', 'Download Map PDF')}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">{tr('دانلود', 'تنزيل', 'Download')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsFullscreenImage(!isFullscreenImage)}
                            title={isFullscreenImage ? tr('خروج از تمام‌صفحه', 'خروج من ملء الشاشة', 'Exit Fullscreen') : tr('تمام‌صفحه', 'ملء الشاشة', 'Fullscreen')}
                            className="p-1.5 hover:bg-white/15 text-slate-300 hover:text-white rounded-xl cursor-pointer transition-colors border border-slate-700"
                          >
                            {isFullscreenImage ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 w-full bg-slate-900 rounded-b-2xl border-x border-b border-slate-800 overflow-hidden relative min-h-[320px]">
                        <PdfCanvasViewer
                          url={customMapUrl}
                          fileName={customMapRecord?.fileName}
                          onOpenNewTab={() =>
                            openPdfInNewTab(
                              customMapUrl,
                              customMapRecord?.fileName || tr('نقشه آرامستان کاریان کهن', 'خريطة مقبرة كاريان', 'Karyan Cemetery Map'),
                              language
                            )
                          }
                          onDownload={() =>
                            downloadCemeteryFile(
                              customMapUrl,
                              customMapRecord?.fileName || 'karian-cemetery-map.pdf',
                              language
                            )
                          }
                          minHeightClassName="h-full"
                        />
                      </div>
                    </div>
                  ) : (
                    /* Image Map Viewer with Zoom & Pan */
                    <div
                      className="relative w-full h-full flex-1 flex items-center justify-center overflow-hidden bg-slate-950 select-none cursor-grab active:cursor-grabbing"
                      onMouseDown={handleImageMouseDown}
                      onMouseMove={handleImageMouseMove}
                      onMouseUp={handleImageMouseUp}
                      onMouseLeave={handleImageMouseUp}
                    >
                      <div
                        style={{
                          transform: `translate(${imagePan.x}px, ${imagePan.y}px) scale(${imageZoom})`,
                          transition: isDraggingImage ? 'none' : 'transform 0.15s ease-out',
                        }}
                        className="max-w-none flex items-center justify-center pointer-events-none"
                      >
                        <img
                          src={customMapUrl}
                          alt={tr('نقشه رسمی آرامستان کاریان کهن', 'الخريطة الرسمية لمقبرة كاريان', 'Official Historic Karyan Cemetery Map')}
                          className="max-w-[95%] max-h-[85vh] object-contain rounded-2xl shadow-2xl border-2 border-emerald-500/40"
                        />
                      </div>

                      {/* Floating Map Zoom / Fullscreen Toolbar */}
                      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-2xl border border-white/20 shadow-xl">
                        <button
                          type="button"
                          onClick={handleZoomIn}
                          title={tr('بزرگنمایی', 'تكبير', 'Zoom In')}
                          className="p-1.5 hover:bg-white/15 text-white rounded-xl cursor-pointer transition-colors"
                        >
                          <ZoomIn className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleZoomOut}
                          title={tr('کوچک‌نمایی', 'تصغير', 'Zoom Out')}
                          className="p-1.5 hover:bg-white/15 text-white rounded-xl cursor-pointer transition-colors"
                        >
                          <ZoomOut className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleResetZoom}
                          title={tr('بازنشانی اندازه', 'إعادة ضبط الحجم', 'Reset Zoom')}
                          className="p-1.5 hover:bg-white/15 text-white rounded-xl cursor-pointer transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsFullscreenImage(!isFullscreenImage)}
                          title={isFullscreenImage ? tr('خروج از تمام‌صفحه', 'خروج من ملء الشاشة', 'Exit Fullscreen') : tr('تمام‌صفحه', 'ملء الشاشة', 'Fullscreen')}
                          className="p-1.5 hover:bg-white/15 text-white rounded-xl cursor-pointer transition-colors"
                        >
                          {isFullscreenImage ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                        </button>
                      </div>

                      <div className="absolute bottom-3 right-3 z-20 bg-slate-900/90 backdrop-blur-md text-amber-300 px-3 py-1.5 rounded-xl text-[11px] font-bold border border-white/15 shadow-md flex items-center gap-2">
                        <span>{tr('نقشه رسمی آرامستان کاریان', 'خريطة مقبرة كاريان الرسمية', 'Official Karyan Cemetery Map')}</span>
                        <span className="text-[10px] text-slate-300">({fmtDigits(Math.round(imageZoom * 100))}%)</span>
                      </div>
                    </div>
                  )
                ) : isLoadingMap ? (
                  <div className="text-center p-6 max-w-md mx-auto my-auto space-y-3">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-950/80 border border-emerald-500/40 flex items-center justify-center mx-auto animate-pulse">
                      <FileText className="w-7 h-7 text-amber-300" />
                    </div>
                    <p className="text-xs font-bold text-slate-300">
                      {tr('در حال بارگذاری فایل نقشه آرامستان...', 'جارٍ تحميل ملف خريطة المقبرة...', 'Loading cemetery map file...')}
                    </p>
                  </div>
                ) : (
                  /* Placeholder schematic when no image uploaded yet */
                  <div className="text-center p-6 max-w-md mx-auto my-auto space-y-4">
                    <div className="w-16 h-16 rounded-3xl bg-emerald-950/80 border-2 border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto shadow-xl">
                      <FileText className="w-8 h-8 text-amber-300" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-white">
                        {tr('نقشه و مدارک آرامستان کاریان کهن', 'خريطة ووثائق مقبرة كاريان القديمة', 'Historic Karyan Cemetery Map & Records')}
                      </h4>
                      <p className="text-xs text-slate-300 mt-1.5 leading-relaxed font-bold">
                        {hasRemoteSentinelOnly
                          ? tr(
                              'فایل PDF قبلی فقط در حافظه مرورگر همان مدیر ذخیره شده بود و به سرور همگام‌سازی نشده است. لطفاً مدیر سامانه یک‌بار وارد بخش «مدیریت ← نقشه آرامستان» شود تا فایل برای همه دستگاه‌ها منتشر گردد.',
                              'تم حفظ ملف PDF السابق محلياً فقط في متصفح المشرف ولم تتم مزامنته للسحابة. يرجى من المشرف إعادة رفعه في «الإدارة ← خريطة المقبرة».',
                              'The previous PDF was stored only in the uploader browser cache. Please ask an admin to re-upload/sync it in Management → Cemetery Map.'
                            )
                          : tr(
                              'فایل نقشه رسمی آرامستان از طریق بخش مدیریت بارگذاری می‌گردد. همچنین می‌توانید نمای ماهواره‌ای واقعی آرامستان را مشاهده فرمایید.',
                              'يتم رفع ملف الخريطة الرسمية للمقبرة عبر لوحة الإدارة. يمكنك أيضاً عرض الخريطة الفضائية الحقيقية للمقبرة.',
                              'The official cemetery map can be uploaded in the Management panel. You can also switch to the live satellite view.'
                            )}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveViewMode('geo_map')}
                        className="w-full sm:w-auto px-4 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-black shadow-md cursor-pointer transition-all flex items-center justify-center gap-1.5"
                      >
                        <Compass className="w-4 h-4 text-amber-300" />
                        <span>{tr('مشاهده نقشه ماهواره‌ای کاریان', 'عرض الخريطة الفضائية لكاريان', 'View Satellite Map')}</span>
                      </button>

                      {onOpenSettings && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenSettings();
                          }}
                          className="w-full sm:w-auto px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center justify-center gap-1.5"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>{tr('بارگذاری نقشه در مدیریت', 'رفع الخريطة في الإدارة', 'Upload Map in Admin')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* MODE 2: Geographic Leaflet Map */
              <div className="relative w-full h-full flex-1">
                <div ref={mapContainerRef} className="w-full h-full z-10" />

                {/* Map Layer Switcher Floating Button */}
                <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMapLayer}
                    className="px-3 py-1.5 bg-slate-900/90 hover:bg-slate-800 text-white rounded-xl text-xs font-bold border border-white/20 shadow-lg flex items-center gap-1.5 cursor-pointer backdrop-blur-md"
                  >
                    <Layers className="w-3.5 h-3.5 text-amber-400" />
                    <span>{mapLayer === 'satellite' ? tr('نمای خیابان و نقشه', 'خريطة الشوارع', 'Street Map View') : tr('نمای ماهواره‌ای', 'صورة الأقمار الصناعية', 'Satellite View')}</span>
                  </button>

                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${KARIAN_CEMETERY_COORDS.lat},${KARIAN_CEMETERY_COORDS.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-emerald-800/90 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold border border-emerald-400/30 shadow-lg flex items-center gap-1.5 cursor-pointer backdrop-blur-md"
                    title={tr('مسیریابی حضوری در گوگل مپ', 'الاتجاهات عبر خرائط غوغل', 'Directions in Google Maps')}
                  >
                    <Navigation className="w-3.5 h-3.5 text-emerald-200" />
                    <span>{tr('مسیریابی در نقشه', 'الاتجاهات على الخريطة', 'Directions')}</span>
                  </a>
                </div>

                {/* Accurate Coordinates Badge */}
                <div className="absolute bottom-3 right-3 z-20 bg-black/80 backdrop-blur-md text-white px-3 py-1.5 rounded-xl text-[10px] font-mono border border-white/15 flex items-center gap-1.5 shadow-md">
                  <MapPin className="w-3 h-3 text-amber-400" />
                  <span>{tr(`موقعیت دقیق آرامستان: ${fmtDigits('28.146725')}°N, ${fmtDigits('53.543495')}°E`, `الموقع الدقيق للمقبرة: ${fmtDigits('28.146725')}°N, ${fmtDigits('53.543495')}°E`, 'Exact Location: 28.146725°N, 53.543495°E')}</span>
                </div>
              </div>
            )}
          </div>

          {/* Deceased Directory */}
          <div className="w-full md:w-96 flex flex-col border-t md:border-t-0 md:border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 overflow-hidden">
            {/* Search and Generation Filter Info */}
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 shrink-0 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <span>{tr('جستجوی مزارات درگذشتگان:', 'البحث في قبور المتوفين:', 'Search Deceased Graves:')}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-black">
                    {fmtDigits(filteredDeceased.length)} {tr('نفر', 'شخص', '')}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => updateMinGeneration(minGeneration <= 1 ? (resolvedDefaultMinGen > 1 ? resolvedDefaultMinGen : Math.min(50, maxTreeGen)) : 1)}
                  className={`text-[10px] font-black px-2 py-0.5 rounded-lg border transition-colors flex items-center gap-1 cursor-pointer ${
                    minGeneration <= 1
                      ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-emerald-100 dark:hover:bg-emerald-950'
                  }`}
                  title={tr('نمایش تمام نسل‌ها یا بازگشت به نسل پیش‌فرض', 'عرض جميع الأجيال أو العودة للافتراضي', 'Toggle All Generations')}
                  id="btn-cemetery-toggle-all-gens"
                >
                  <Filter className="w-3 h-3" />
                  <span>{minGeneration <= 1 ? tr('تمام نسل‌ها فعال است', 'جميع الأجيال مفعلة', 'All Gens Active') : tr('نمایش تمام نسل‌ها', 'عرض جميع الأجيال', 'Show All Gens')}</span>
                </button>
              </div>

              {/* Configurable Generation Threshold Selector */}
              <div
                className="flex items-center justify-between gap-1.5 bg-white dark:bg-slate-800/90 border border-emerald-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-[11px]"
                id="cemetery-generation-filter-bar"
              >
                <span className="font-bold text-slate-600 dark:text-slate-300 shrink-0">
                  {tr('محدوده نسل:', 'نطاق الجيل:', 'Generation:')}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateMinGeneration(minGeneration - 1)}
                    disabled={minGeneration <= 1}
                    className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-emerald-100 dark:hover:bg-emerald-900 text-slate-800 dark:text-white font-black flex items-center justify-center disabled:opacity-35 cursor-pointer transition-colors"
                    title={tr('کاهش شماره نسل شروع', 'تقليل رقم جيل البداية', 'Decrease min generation')}
                    id="btn-cemetery-min-gen-minus"
                  >
                    −
                  </button>
                  <div className="flex items-center gap-1 px-1">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      {tr('از نسل', 'من جيل', 'From Gen')}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, maxTreeGen)}
                      value={minGeneration}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        if (!Number.isNaN(parsed)) {
                          updateMinGeneration(parsed);
                        }
                      }}
                      dir="ltr"
                      className="w-12 py-0.5 px-1 text-center font-black text-xs bg-emerald-50 dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 rounded-lg text-emerald-900 dark:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      id="input-cemetery-min-generation"
                    />
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      {tr('به بعد', 'فصاعداً', '+')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateMinGeneration(minGeneration + 1)}
                    disabled={minGeneration >= maxTreeGen}
                    className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-emerald-100 dark:hover:bg-emerald-900 text-slate-800 dark:text-white font-black flex items-center justify-center disabled:opacity-35 cursor-pointer transition-colors"
                    title={tr('افزایش شماره نسل شروع', 'زيادة رقم جيل البداية', 'Increase min generation')}
                    id="btn-cemetery-min-gen-plus"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="relative">
                <input
                  type="text"
                  placeholder={tr('نام، نام پدر، شماره نسل یا قطعه...', 'الاسم، اسم الأب، الجيل أو القطعة...', 'Name, father, generation or plot...')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 font-bold"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
              </div>

              {/* View switch on mobile */}
              <div className="flex sm:hidden rounded-xl border border-slate-300 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-800 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setActiveViewMode('custom_map')}
                  className={`flex-1 py-1 rounded-lg text-center cursor-pointer ${
                    activeViewMode === 'custom_map' ? 'bg-emerald-600 text-white font-black' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tr('نقشه آرامستان', 'خريطة المقبرة', 'Cemetery Map')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveViewMode('geo_map')}
                  className={`flex-1 py-1 rounded-lg text-center cursor-pointer ${
                    activeViewMode === 'geo_map' ? 'bg-emerald-600 text-white font-black' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tr('ماهواره‌ای', 'فضائية', 'Satellite')}
                </button>
              </div>
            </div>

            {/* Scrollable List of Deceased & Details */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-3 pb-24 touch-pan-y">
              {/* Selected Member Memorial Card */}
              {activeMember && (() => {
                const activeFather = activeMember.fatherId && members[activeMember.fatherId] ? members[activeMember.fatherId] : null;
                return (
                  <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border-2 border-emerald-500/40 shadow-xs space-y-3 animate-in fade-in">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center text-lg font-black text-emerald-800 dark:text-emerald-300 shrink-0">
                        {getMemberFirst(activeMember)[0] || '🕊️'}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                            {tr('شادروان', 'المرحوم/ة', 'Late')} {getMemberName(activeMember)}
                          </h3>
                          {memberGenerations[activeMember.id] && (
                            <span className="text-[10px] bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 px-1.5 py-0.5 rounded-md font-black">
                              {tr('نسل', 'الجيل', 'Gen')} {fmtDigits(memberGenerations[activeMember.id])}
                            </span>
                          )}
                        </div>
                        {activeFather && (
                          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-bold mt-0.5">
                            {tr('فرزند:', 'ابن/ابنة:', 'Child of:')} {getMemberName(activeFather)}
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-1.5 text-[10px] text-emerald-900 dark:text-emerald-300 font-bold">
                          <span className="bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                            {tr('وفات:', 'الوفاة:', 'Died:')} {activeMember.deathDate ? fmtDigits(activeMember.deathDate) : tr('کاریان', 'كاريان', 'Karyan')}
                          </span>
                          {activeMember.birthDate && (
                            <span className="bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded-md">
                              {tr('تولد:', 'الميلاد:', 'Born:')} {fmtDigits(activeMember.birthDate)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Grave Location Badge */}
                    <div className="p-2.5 rounded-xl bg-emerald-50/80 dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 text-xs flex items-center justify-between">
                      <span className="font-bold text-slate-700 dark:text-slate-300">{tr('محل مزار در آرامستان:', 'موقع القبر في المقبرة:', 'Grave Plot Location:')}</span>
                      <span className="font-black text-emerald-800 dark:text-emerald-300">
                        {activeMember.cemeteryPlot ? getLocalizedText(activeMember.cemeteryPlot, language) : tr('آرامستان کهن کاریان', 'مقبرة كاريان القديمة', 'Historic Karyan Cemetery')}
                      </span>
                    </div>

                    {/* Edit Grave Plot */}
                    {!isEditingGrave ? (
                      <button
                        type="button"
                        onClick={() => setIsEditingGrave(true)}
                        className="w-full py-1 text-center text-xs font-bold text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{tr('ویرایش مشخصات قطعه و ردیف مزار', 'تعديل تفاصيل القطعة والصف للقبر', 'Edit Plot & Row Details')}</span>
                      </button>
                    ) : (
                      <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                        <div>
                          <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                            {tr('مشخصات قطعه یا ردیف مزار:', 'تفاصيل القطعة أو صف القبر:', 'Plot or Row Details:')}
                          </label>
                          <input
                            type="text"
                            value={editPlot}
                            onChange={(e) => setEditPlot(e.target.value)}
                            placeholder={tr('مثلاً: قطعه مشایخ - ردیف ۲ - مزار شماره ۵', 'مثال: قطاع المشايخ - صف ٢ - قبر رقم ٥', 'e.g. Elders Section - Row 2 - Plot 5')}
                            className="w-full p-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSaveGrave}
                            className="flex-1 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{tr('ذخیره مشخصات', 'حفظ البيانات', 'Save Details')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsEditingGrave(false)}
                            className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                          >
                            {tr('انصراف', 'إلغاء', 'Cancel')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Deceased Directory List */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] font-black text-slate-700 dark:text-slate-300 pb-1">
                  <span>{tr(`فهرست درگذشتگان (${fmtDigits(filteredDeceased.length)} مزار):`, `قائمة المتوفين (${fmtDigits(filteredDeceased.length)} قبر):`, `Deceased Directory (${fmtDigits(filteredDeceased.length)}):`)}</span>
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">
                    {minGeneration <= 1
                      ? tr('(تمام نسل‌ها)', '(جميع الأجيال)', '(All Gens)')
                      : tr(`(نسل ${fmtDigits(minGeneration)} به بعد)`, `(الجيل ${fmtDigits(minGeneration)} فصاعداً)`, `(Gen ${minGeneration}+)`)}
                  </span>
                </div>

                {filteredDeceased.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs font-bold bg-white dark:bg-slate-800 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-4">
                    {tr('موردی با این مشخصات یافت نشد.', 'لم يتم العثور على نتائج مطابقة.', 'No matching records found.')}
                  </div>
                ) : (
                  filteredDeceased.map((m) => {
                    const isSelected = selectedMemberId === m.id;
                    const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
                    const gen = memberGenerations[m.id];
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMemberId(m.id)}
                        className={`w-full p-2.5 rounded-xl ${textAlign} transition-all cursor-pointer flex items-center justify-between text-xs border ${
                          isSelected
                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs font-black'
                            : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700/80 hover:bg-emerald-50/50 dark:hover:bg-slate-750'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="block truncate font-black">
                              {getMemberName(m)}
                            </span>
                            {gen && (
                              <span
                                className={`text-[9px] px-1 py-0.2 rounded font-mono font-bold shrink-0 ${
                                  isSelected
                                    ? 'bg-amber-400 text-emerald-950'
                                    : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300/40'
                                }`}
                              >
                                {tr('نسل', 'جيل', 'Gen')} {fmtDigits(gen)}
                              </span>
                            )}
                          </div>
                          {father && (
                            <span className={`text-[10px] block truncate mt-0.5 ${isSelected ? 'text-amber-200' : 'text-slate-500 dark:text-slate-400'}`}>
                              {tr('فرزند', 'ابن/ابنة', 'Child of')} {getMemberFirst(father)}
                            </span>
                          )}
                        </div>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono shrink-0 ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                          {m.cemeteryPlot ? getLocalizedText(m.cemeteryPlot, language) : tr('آرامستان کاریان', 'مقبرة كاريان', 'Karyan Cemetery')}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 sm:p-4 border-t border-natural-border/70 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 shrink-0 font-bold">
          <div>
            {tr(
              `مجموع مزارات شناسایی‌شده کاریان کهن${minGeneration > 1 ? ` (نسل ${fmtDigits(minGeneration)} به بعد)` : ''}: ${fmtDigits(deceasedMembers.length)} مزار`,
              `إجمالي القبور المسجلة في كاريان القديمة${minGeneration > 1 ? ` (الجيل ${fmtDigits(minGeneration)} فصاعداً)` : ''}: ${fmtDigits(deceasedMembers.length)} قبر`,
              `Total Historic Karyan Graves${minGeneration > 1 ? ` (Gen ${minGeneration}+)` : ''}: ${fmtDigits(deceasedMembers.length)}`
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-black transition-all cursor-pointer"
          >
            {tr('بستن نقشه', 'إغلاق الخريطة', 'Close Map')}
          </button>
        </div>
      </div>
    </div>
  );
}
