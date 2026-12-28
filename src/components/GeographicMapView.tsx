/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { FamilyMember } from '../types';
import {
  MapPin,
  Compass,
  ZoomIn,
  ZoomOut,
  ExternalLink,
  Globe,
  Search,
  ArrowLeft,
  ArrowRight,
  Building,
  Sparkles
} from 'lucide-react';
import { getAvatarConfig } from '../utils/layout';
import {
  lookupCoordinatesSync,
  fetchLiveCoordinates,
  GeoLocationResult
} from '../utils/geoCoordinates';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedMemberFullName, getLocalizedText, matchesMemberLocalizedQuery } from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName } from '../utils/genderPrivacy';

interface GeographicMapViewProps {
  members: Record<string, FamilyMember>;
  onSelectMember?: (id: string) => void;
}

type MapLayerType = 'street' | 'satellite' | 'dark';
type RegionFilterType = 'all' | 'iran' | 'international';
type MapEngineType = 'leaflet' | 'svg';

// Configure Leaflet default icons safely to avoid broken 404 images
try {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  });
} catch {
  // divIcons are primarily used for markers
}

export default function GeographicMapView({ members, onSelectMember }: GeographicMapViewProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const memberList = useMemo(() => Object.values(members), [members]);

  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<RegionFilterType>('all');
  const [mapLayer, setMapLayer] = useState<MapLayerType>('street');
  const [mapEngine, setMapEngine] = useState<MapEngineType>('leaflet');
  const [asyncResolvedCoords, setAsyncResolvedCoords] = useState<Record<string, GeoLocationResult>>({});
  const [leafletReady, setLeafletReady] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const linesGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  // Compute city and migration statistics
  const { cityData, allCities, migrationPairs } = useMemo(() => {
    const cityMap: Record<string, { birthCount: number; residenceCount: number; members: FamilyMember[] }> = {};
    const migrations: { member: FamilyMember; from: string; to: string }[] = [];

    memberList.forEach((m) => {
      const bCity = m.birthPlace?.trim();
      const rCity = m.currentResidence?.trim();

      if (bCity) {
        if (!cityMap[bCity]) cityMap[bCity] = { birthCount: 0, residenceCount: 0, members: [] };
        cityMap[bCity].birthCount++;
        if (!cityMap[bCity].members.some((item) => item.id === m.id)) {
          cityMap[bCity].members.push(m);
        }
      }

      if (rCity) {
        if (!cityMap[rCity]) cityMap[rCity] = { birthCount: 0, residenceCount: 0, members: [] };
        cityMap[rCity].residenceCount++;
        if (!cityMap[rCity].members.some((item) => item.id === m.id)) {
          cityMap[rCity].members.push(m);
        }
      }

      if (bCity && rCity && bCity !== rCity) {
        migrations.push({ member: m, from: bCity, to: rCity });
      }
    });

    const sortedCities = Object.keys(cityMap).sort(
      (a, b) => cityMap[b].birthCount + cityMap[b].residenceCount - (cityMap[a].birthCount + cityMap[a].residenceCount)
    );

    return { cityData: cityMap, allCities: sortedCities, migrationPairs: migrations };
  }, [memberList]);

  // Coordinate resolution resolver
  const getCityLocation = useCallback(
    (cityName: string): GeoLocationResult => {
      if (asyncResolvedCoords[cityName]) {
        return asyncResolvedCoords[cityName];
      }
      const syncResult = lookupCoordinatesSync(cityName);
      if (syncResult) {
        return syncResult;
      }
      // Clean fallback near Fars/Karyan origin
      return {
        lat: 28.1497,
        lng: 53.5397,
        province: 'فارس (منطقه کاریان)',
        country: 'ایران',
        isInternational: false,
      };
    },
    [asyncResolvedCoords]
  );

  // Trigger background geocoding for unknown locations
  useEffect(() => {
    let isMounted = true;
    allCities.forEach((city) => {
      if (!lookupCoordinatesSync(city) && !asyncResolvedCoords[city]) {
        fetchLiveCoordinates(city).then((res) => {
          if (res && isMounted) {
            setAsyncResolvedCoords((prev) => ({ ...prev, [city]: res }));
          }
        });
      }
    });
    return () => {
      isMounted = false;
    };
  }, [allCities, asyncResolvedCoords]);

  // Determine which cities are international
  const { iranCities, internationalCities } = useMemo(() => {
    const iran: string[] = [];
    const intl: string[] = [];
    allCities.forEach((city) => {
      const loc = getCityLocation(city);
      if (loc.isInternational) {
        intl.push(city);
      } else {
        iran.push(city);
      }
    });
    return { iranCities: iran, internationalCities: intl };
  }, [allCities, getCityLocation]);

  // Filtered cities according to tab
  const displayedCities = useMemo(() => {
    if (regionFilter === 'iran') return iranCities;
    if (regionFilter === 'international') return internationalCities;
    return allCities;
  }, [regionFilter, iranCities, internationalCities, allCities]);

  // Selected city members
  const activeCityMembers = useMemo(() => {
    try {
      if (!selectedCity || !cityData[selectedCity]) return [];
      let list = cityData[selectedCity].members || [];
      if (searchQuery) {
        const q = searchQuery.trim().toLowerCase();
        list = list.filter((m) => {
          if (!m || isFemaleMemberLocked(m, members, privacyUnlocked)) return false;
          const full = `${m.firstName || ''} ${m.lastName || ''}`.trim().toLowerCase();
          const father = m.fatherId && members ? members[m.fatherId] : null;
          const fatherFirst = (father?.firstName || '').toLowerCase();
          const fatherFull = father ? `${father.firstName || ''} ${father.lastName || ''}`.trim().toLowerCase() : '';
          const fatherSon = fatherFirst ? `فرزند ${fatherFirst}` : '';
          return full.includes(q) || fatherFirst.includes(q) || fatherFull.includes(q) || fatherSon.includes(q) || matchesMemberLocalizedQuery(m, q, members);
        });
      }
      return list;
    } catch {
      return [];
    }
  }, [selectedCity, cityData, searchQuery, members, privacyUnlocked]);

  // Tile layer configuration definitions
  const getTileConfig = (layer: MapLayerType) => {
    switch (layer) {
      case 'satellite':
        return {
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          options: { maxZoom: 18 },
        };
      case 'dark':
        return {
          url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
          options: { maxZoom: 19, subdomains: 'abcd' },
        };
      case 'street':
      default:
        return {
          url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          options: { maxZoom: 19, subdomains: 'abc' },
        };
    }
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (mapEngine !== 'leaflet' || !mapContainerRef.current) return;

    let disposed = false;
    let invalidateTimer: ReturnType<typeof setTimeout> | null = null;

    // Clean up previous instance if any
    if (leafletMapRef.current) {
      try {
        leafletMapRef.current.remove();
      } catch {}
      leafletMapRef.current = null;
    }

    try {
      const containerEl = mapContainerRef.current;
      const map = L.map(containerEl, {
        center: [28.0, 53.8],
        zoom: 6,
        zoomControl: false,
        attributionControl: false, // Prevents raw English links from cluttering UI
      });

      const config = getTileConfig(mapLayer);
      const tileLayer = L.tileLayer(config.url, config.options).addTo(map);

      // Handle tile error gracefully
      tileLayer.on('tileerror', () => {
        // Tile server issue; silent fallback keep dark container
      });

      tileLayerRef.current = tileLayer;
      markersGroupRef.current = L.layerGroup().addTo(map);
      linesGroupRef.current = L.layerGroup().addTo(map);

      map.on('click', (e: any) => {
        if (!e.originalEvent?.target?.closest('.custom-city-marker-icon')) {
          setSelectedCity(null);
        }
      });

      leafletMapRef.current = map;
      setLeafletReady(true);

      // Force recalculation of container size after mounting (guarded against unmount/StrictMode cleanup)
      invalidateTimer = setTimeout(() => {
        if (
          disposed ||
          leafletMapRef.current !== map ||
          !containerEl.isConnected ||
          !(map as any)._mapPane
        ) {
          return;
        }
        try {
          map.invalidateSize({ animate: false });
        } catch {}
      }, 200);
    } catch (err) {
      console.warn('Leaflet map init failed, switching to vector SVG mode:', err);
      setMapEngine('svg');
    }

    return () => {
      disposed = true;
      if (invalidateTimer) {
        clearTimeout(invalidateTimer);
        invalidateTimer = null;
      }
      tileLayerRef.current = null;
      markersGroupRef.current = null;
      linesGroupRef.current = null;
      if (leafletMapRef.current) {
        try {
          leafletMapRef.current.remove();
        } catch {}
        leafletMapRef.current = null;
      }
      setLeafletReady(false);
    };
  }, [mapEngine]);

  // Update Tile Layer when layer type changes
  useEffect(() => {
    if (!leafletMapRef.current || !tileLayerRef.current) return;
    const config = getTileConfig(mapLayer);
    tileLayerRef.current.setUrl(config.url);
  }, [mapLayer]);

  // Render City Markers and Migration Lines on Leaflet Map
  useEffect(() => {
    if (!leafletMapRef.current || !markersGroupRef.current || !linesGroupRef.current || !leafletReady) return;

    markersGroupRef.current.clearLayers();
    linesGroupRef.current.clearLayers();

    // 1. Migration Polyline Lines
    migrationPairs.forEach((pair) => {
      const fromLoc = getCityLocation(pair.from);
      const toLoc = getCityLocation(pair.to);

      const isHighlighted = selectedCity === pair.from || selectedCity === pair.to;
      const isCrossBorder = fromLoc.isInternational !== toLoc.isInternational;

      const line = L.polyline(
        [
          [fromLoc.lat, fromLoc.lng],
          [toLoc.lat, toLoc.lng],
        ],
        {
          color: isHighlighted ? '#f59e0b' : isCrossBorder ? '#ec4899' : '#38bdf8',
          weight: isHighlighted ? 3.5 : isCrossBorder ? 2 : 1.5,
          opacity: isHighlighted ? 0.95 : 0.45,
          dashArray: isHighlighted ? undefined : '5, 6',
        }
      );

      linesGroupRef.current?.addLayer(line);
    });

    // 2. City Markers
    allCities.forEach((cityName) => {
      const loc = getCityLocation(cityName);
      const data = cityData[cityName];
      const isSelected = selectedCity === cityName;
      const count = data.members.length;
      const isIntl = loc.isInternational;

      const displayCity = getLocalizedText(cityName, language);
      const countText = formatLocalizedDigits(count, language);

      const customHtml = `
        <div class="relative group cursor-pointer ${isSelected ? 'z-50' : 'z-10'}">
          ${isSelected ? '<div class="absolute -inset-2 bg-amber-400/40 rounded-full animate-ping"></div>' : ''}
          <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-full border shadow-md transition-transform transform ${
            isSelected
              ? 'bg-amber-400 text-slate-950 border-amber-300 font-black scale-125 ring-2 ring-amber-300/60'
              : isIntl
              ? 'bg-emerald-950 text-emerald-100 border-emerald-500/80 hover:scale-110 hover:border-emerald-300'
              : 'bg-slate-900/90 text-white border-slate-700 hover:scale-110 hover:border-amber-400'
          }">
            ${
              isIntl
                ? '<span class="text-xs">🌍</span>'
                : '<svg class="w-3.5 h-3.5 ' + (isSelected ? 'text-slate-950' : 'text-amber-400') + '" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-2.5 2.5z"/></svg>'
            }
            <span class="text-[11px] font-extrabold whitespace-nowrap" dir="${dir}">${displayCity}</span>
            <span class="px-1.5 py-0.2 text-[9px] font-mono font-bold rounded-full ${
              isSelected
                ? 'bg-slate-950 text-amber-300'
                : isIntl
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-amber-500 text-slate-950'
            }">${countText}</span>
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        html: customHtml,
        className: 'custom-city-marker-icon',
        iconSize: [115, 32],
        iconAnchor: [57, 16],
      });

      const marker = L.marker([loc.lat, loc.lng], { icon: customIcon });
      marker.on('click', () => {
        setSelectedCity(cityName);
      });

      markersGroupRef.current?.addLayer(marker);
    });
  }, [allCities, cityData, migrationPairs, selectedCity, getCityLocation, leafletReady, language, dir]);

  // Zoom & Pan Map when selected city changes
  useEffect(() => {
    if (!leafletMapRef.current || !leafletReady) return;

    if (selectedCity) {
      const loc = getCityLocation(selectedCity);
      leafletMapRef.current.flyTo([loc.lat, loc.lng], 11, {
        duration: 1.2,
        easeLinearity: 0.25,
      });
    }
  }, [selectedCity, getCityLocation, leafletReady]);

  // Zoom controls helper functions
  const handleZoomIn = () => {
    if (leafletMapRef.current) leafletMapRef.current.zoomIn();
  };

  const handleZoomOut = () => {
    if (leafletMapRef.current) leafletMapRef.current.zoomOut();
  };

  // View presets
  const handleFitWorld = () => {
    setSelectedCity(null);
    if (!leafletMapRef.current) return;

    const coords = allCities.map((c) => {
      const loc = getCityLocation(c);
      return [loc.lat, loc.lng] as [number, number];
    });

    if (coords.length > 0) {
      const bounds = L.latLngBounds(coords);
      leafletMapRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 12, duration: 1.2 });
    } else {
      leafletMapRef.current.flyTo([25.0, 50.0], 4, { duration: 1.2 });
    }
  };

  const handleResetIran = () => {
    setSelectedCity(null);
    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo([28.0, 53.8], 6, { duration: 1.2 });
    }
  };

  const handleFocusKaryan = () => {
    setSelectedCity('کاریان');
    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo([28.1497, 53.5397], 11, { duration: 1.2 });
    }
  };

  // SVG coordinate projection helper (for the lightweight vector map mode)
  // Maps Iran/Middle East coordinates (lng: ~43 to 64, lat: ~24 to 40) into SVG viewport (1000 x 600)
  const projectToSvg = useCallback((lat: number, lng: number) => {
    const minLng = 43.0;
    const maxLng = 64.0;
    const minLat = 24.0;
    const maxLat = 40.0;

    // Clamped normalization
    const clampLng = Math.max(minLng - 10, Math.min(maxLng + 10, lng));
    const clampLat = Math.max(minLat - 5, Math.min(maxLat + 5, lat));

    const x = ((clampLng - minLng) / (maxLng - minLng)) * 880 + 60;
    const y = ((maxLat - clampLat) / (maxLat - minLat)) * 500 + 50;
    return { x, y };
  }, []);

  return (
    <div
      className={`flex flex-col lg:flex-row gap-4 h-full min-h-[600px] bg-white rounded-3xl border border-natural-border p-4 shadow-xs ${isRtl ? 'text-right' : 'text-left'}`}
      id="geographic-map-root"
      dir={dir}
    >
      {/* Map Interactive Container */}
      <div
        className="flex-1 flex flex-col bg-slate-950 rounded-2xl relative overflow-hidden border border-slate-800 p-2 min-h-[440px] shadow-inner"
        id="map-interactive-container"
      >
        {/* Top Floating Control Bar */}
        <div className="absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2 bg-slate-900/95 backdrop-blur-md px-3.5 py-2.5 rounded-2xl border border-slate-700/80 shadow-lg">
          <div className="flex items-center gap-2 text-amber-400">
            <Compass className="w-5 h-5 shrink-0" />
            <div>
              <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                <span>{tr('نقشه جغرافیایی و پراکندگی خاندان', 'الخريطة الجغرافية وتوزيع العائلة', 'Geographic Family Distribution Map')}</span>
                {internationalCities.length > 0 && (
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] px-2 py-0.5 rounded-full font-bold">
                    {formatLocalizedDigits(internationalCities.length, language)} {tr('منطقه بین‌المللی', 'مناطق دولية', 'international regions')}
                  </span>
                )}
              </h3>
              <p className="text-[10px] text-slate-300/80 hidden sm:block">
                {tr('موقعیت دقیق شهرها و خاستگاه اصلی خاندان با نمایش پیوندهای مهاجرتی', 'مواقع المدن والأصل التاريخي للعائلة مع خطوط الانتقال', 'Exact cities, ancestral homeland, and family migration routes')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Map Engine Toggle */}
            <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setMapEngine('leaflet')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                  mapEngine === 'leaflet'
                    ? 'bg-amber-500 text-slate-950 font-black'
                    : 'text-slate-300 hover:text-white'
                }`}
                title={tr('نمایش نقشه ماهواره‌ای و جغرافیایی پویا', 'خريطة الأقمار الصناعية والجغرافية التفاعلية', 'Interactive World Map')}
              >
                <Globe className="w-3 h-3" />
                <span>{tr('نقشه جهانی', 'خريطة العالم', 'World Map')}</span>
              </button>
              <button
                type="button"
                onClick={() => setMapEngine('svg')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                  mapEngine === 'svg'
                    ? 'bg-amber-500 text-slate-950 font-black'
                    : 'text-slate-300 hover:text-white'
                }`}
                title={tr('نمایش نقشه برداری سبک و آفلاین', 'خريطة متجهة خفيفة دون اتصال', 'Lightweight Vector Map')}
              >
                <Sparkles className="w-3 h-3 text-amber-400" />
                <span>{tr('نقشه برداری سبک', 'خريطة متجهة خفيفة', 'Vector Map')}</span>
              </button>
            </div>

            {/* Layer Selector */}
            {mapEngine === 'leaflet' && (
              <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setMapLayer('street')}
                  className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${
                    mapLayer === 'street' ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                  }`}
                  title={tr('نمای خیابانی استاندارد', 'عرض الشوارع', 'Standard Street View')}
                >
                  {tr('خیابان', 'شوارع', 'Street')}
                </button>
                <button
                  type="button"
                  onClick={() => setMapLayer('satellite')}
                  className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${
                    mapLayer === 'satellite' ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                  }`}
                  title={tr('نمای ماهواره‌ای (Satellite)', 'عرض القمر الصناعي', 'Satellite View')}
                >
                  {tr('ماهواره', 'قمر صناعي', 'Satellite')}
                </button>
                <button
                  type="button"
                  onClick={() => setMapLayer('dark')}
                  className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${
                    mapLayer === 'dark' ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                  }`}
                  title={tr('نمای تیره شب', 'الوضع الليلي', 'Dark Night View')}
                >
                  {tr('تیره', 'داكن', 'Dark')}
                </button>
              </div>
            )}

            {/* Presets */}
            <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700 text-[10px] font-bold">
              <button
                type="button"
                onClick={handleFitWorld}
                className="px-2 py-1 text-slate-200 hover:bg-slate-700 rounded-lg transition-all cursor-pointer flex items-center gap-1"
                title={tr('نمایش کل اعضا در جهان', 'عرض جميع الأعضاء حول العالم', 'Fit All Global Locations')}
              >
                <span>{tr('کل جهان', 'العالم كله', 'All World')}</span>
              </button>
              <button
                type="button"
                onClick={handleResetIran}
                className="px-2 py-1 text-slate-200 hover:bg-slate-700 rounded-lg transition-all cursor-pointer flex items-center gap-1"
                title={tr('نمای ایران و خلیج فارس', 'عرض إيران والخليج العربي', 'Iran & Gulf Region')}
              >
                <span>{tr('ایران و خلیج', 'إيران والخليج', 'Iran & Gulf')}</span>
              </button>
              <button
                type="button"
                onClick={handleFocusKaryan}
                className="px-2 py-1 text-amber-300 hover:bg-slate-700 rounded-lg transition-all cursor-pointer font-black"
                title={tr('خاستگاه اصلی خاندان (کاریان کهن)', 'الموطن الأصلي للعائلة (كاريان التاريخية)', 'Ancestral Homeland (Historic Karyan)')}
              >
                🕌 {tr('کاریان', 'كاريان', 'Karyan')}
              </button>
            </div>
          </div>
        </div>

        {/* Map Canvas / Display Container */}
        <div className="flex-1 relative w-full h-full rounded-xl overflow-hidden mt-16 sm:mt-14 bg-slate-950" id="map-view-canvas-area">
          {mapEngine === 'leaflet' ? (
            /* Leaflet Map DOM Element */
            <div
              ref={mapContainerRef}
              className="w-full h-full min-h-[380px] bg-slate-950 z-0"
              id="leaflet-map-element"
            />
          ) : (
            /* Lightweight High-Performance Vector SVG Map */
            <div className="w-full h-full min-h-[380px] bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-4 relative overflow-hidden select-none">
              <svg
                viewBox="0 0 1000 600"
                className="w-full h-full max-h-[550px] drop-shadow-2xl"
                preserveAspectRatio="xMidYMid meet"
              >
                <defs>
                  <radialGradient id="iranGlow" cx="55%" cy="55%" r="50%">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.12" />
                    <stop offset="100%" stopColor="#020617" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.8" />
                  </linearGradient>
                </defs>

                {/* Background Grid */}
                <rect width="1000" height="600" fill="#030712" rx="16" />
                <circle cx="500" cy="320" r="260" fill="url(#iranGlow)" />

                {/* Stylized Grid Lines */}
                {[100, 200, 300, 400, 500].map((y) => (
                  <line key={`h_${y}`} x1="50" y1={y} x2="950" y2={y} stroke="#1e293b" strokeDasharray="3 6" strokeWidth="0.8" />
                ))}
                {[200, 400, 600, 800].map((x) => (
                  <line key={`v_${x}`} x1={x} y1="50" x2={x} y2="550" stroke="#1e293b" strokeDasharray="3 6" strokeWidth="0.8" />
                ))}

                {/* Persian Gulf Schematic Contour */}
                <path
                  d="M 320 480 Q 420 510 520 460 T 680 430 Q 720 450 780 490"
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="2.5"
                  strokeDasharray="4 4"
                  opacity="0.6"
                />
                <text x="440" y="525" fill="#38bdf8" fontSize="11" fontWeight="bold" opacity="0.7">
                  {tr('خلیج فارس (Persian Gulf)', 'الخليج العربي / الفارسي', 'Persian Gulf')}
                </text>

                {/* Caspian Sea Schematic */}
                <path
                  d="M 280 110 Q 360 80 450 110 T 520 160"
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  opacity="0.5"
                />
                <text x="360" y="100" fill="#38bdf8" fontSize="10" fontWeight="bold" opacity="0.6">
                  {tr('دریای خزر', 'بحر قزوين', 'Caspian Sea')}
                </text>

                {/* Migration Curved Lines */}
                {migrationPairs.map((pair, idx) => {
                  const fromLoc = getCityLocation(pair.from);
                  const toLoc = getCityLocation(pair.to);
                  const p1 = projectToSvg(fromLoc.lat, fromLoc.lng);
                  const p2 = projectToSvg(toLoc.lat, toLoc.lng);

                  const isHigh = selectedCity === pair.from || selectedCity === pair.to;
                  const dx = p2.x - p1.x;
                  const dy = p2.y - p1.y;
                  const cx = (p1.x + p2.x) / 2 - dy * 0.2;
                  const cy = (p1.y + p2.y) / 2 + dx * 0.2;

                  return (
                    <path
                      key={`mig_svg_${idx}`}
                      d={`M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`}
                      fill="none"
                      stroke={isHigh ? '#f59e0b' : 'url(#lineGrad)'}
                      strokeWidth={isHigh ? 3 : 1.5}
                      strokeDasharray={isHigh ? undefined : '4 4'}
                      opacity={isHigh ? 0.95 : 0.5}
                    />
                  );
                })}

                {/* City Pins & Labels */}
                {allCities.map((cityName) => {
                  const loc = getCityLocation(cityName);
                  const data = cityData[cityName];
                  const { x, y } = projectToSvg(loc.lat, loc.lng);
                  const isSelected = selectedCity === cityName;
                  const isKaryan = cityName.includes('کاریان');
                  const count = data.members.length;

                  return (
                    <g
                      key={`city_svg_${cityName}`}
                      transform={`translate(${x}, ${y})`}
                      className="cursor-pointer transition-transform"
                      onClick={() => setSelectedCity(cityName)}
                    >
                      {isSelected && (
                        <circle r="22" fill="#f59e0b" opacity="0.3" className="animate-ping" />
                      )}
                      <circle
                        r={isSelected ? 10 : isKaryan ? 9 : 7}
                        fill={isSelected ? '#f59e0b' : isKaryan ? '#fbbf24' : loc.isInternational ? '#10b981' : '#38bdf8'}
                        stroke="#0f172a"
                        strokeWidth="2.5"
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fill="#020617"
                        fontSize="9"
                        fontWeight="900"
                      >
                        {formatLocalizedDigits(count, language)}
                      </text>
                      <text
                        x="0"
                        y={isSelected ? -16 : -12}
                        textAnchor="middle"
                        fill={isSelected ? '#fbbf24' : '#e2e8f0'}
                        fontSize={isSelected ? '12' : '10'}
                        fontWeight={isSelected ? '900' : 'bold'}
                        className="drop-shadow-md select-none"
                      >
                        {getLocalizedText(cityName, language)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Map Controls (+ / - Zoom Buttons for Leaflet mode) */}
          {mapEngine === 'leaflet' && (
            <div className={`absolute bottom-5 ${isRtl ? 'right-4' : 'left-4'} z-20 flex flex-col gap-1.5`}>
              <button
                type="button"
                onClick={handleZoomIn}
                className="p-2 bg-slate-900/90 hover:bg-slate-800 text-white rounded-xl border border-slate-700 shadow-lg cursor-pointer active:scale-95 transition-all"
                title={tr('بزرگ‌نمایی (+)', 'تكبير (+)', 'Zoom In (+)')}
              >
                <ZoomIn className="w-4 h-4 text-amber-400" />
              </button>
              <button
                type="button"
                onClick={handleZoomOut}
                className="p-2 bg-slate-900/90 hover:bg-slate-800 text-white rounded-xl border border-slate-700 shadow-lg cursor-pointer active:scale-95 transition-all"
                title={tr('کوچک‌نمایی (-)', 'تصغير (-)', 'Zoom Out (-)')}
              >
                <ZoomOut className="w-4 h-4 text-amber-400" />
              </button>
            </div>
          )}

          {/* Selected City Info Overlay Card */}
          {selectedCity && (
            <div className={`absolute bottom-5 ${isRtl ? 'left-4' : 'right-4'} z-20 bg-slate-900/95 border border-amber-500/50 p-3.5 rounded-2xl text-white shadow-2xl max-w-xs backdrop-blur-md`}>
              <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-amber-500 text-slate-950 rounded-lg font-black">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                      <span>{getLocalizedText(selectedCity, language)}</span>
                      {getCityLocation(selectedCity).isInternational && (
                        <span className="text-[9px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.2 rounded font-bold border border-emerald-500/40">
                          {tr('بین‌الملل', 'دولي', 'Intl')}
                        </span>
                      )}
                    </h4>
                    <p className="text-[10px] text-slate-400">
                      {getLocalizedText(getCityLocation(selectedCity).province, language)}
                      {getCityLocation(selectedCity).country ? ` • ${getLocalizedText(getCityLocation(selectedCity).country, language)}` : ''}
                    </p>
                  </div>
                </div>

                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${getCityLocation(selectedCity).lat},${getCityLocation(selectedCity).lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded-lg text-[10px] font-bold border border-amber-500/40 flex items-center gap-1 transition-all"
                  title={tr('باز کردن مستقیم در گوگل مپ', 'فتح في خرائط جوجل', 'Open in Google Maps')}
                >
                  <span>{tr('گوگل مپ', 'خرائط جوجل', 'Google Maps')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex items-center justify-between gap-2 mt-2.5 text-[11px] font-bold">
                <span className="text-slate-300">
                  {tr('تعداد اعضای مرتبط:', 'الأعضاء المرتبطون:', 'Related members:')}{' '}
                  <strong className="text-amber-400">{formatLocalizedDigits(cityData[selectedCity]?.members.length || 0, language)} {tr('نفر', 'فرد', '')}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCity(null)}
                  className="text-amber-400 hover:underline text-[10px] cursor-pointer"
                >
                  {tr('خروج از زوم', 'إغلاق التركيز', 'Reset zoom')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Legend */}
        <div className="flex flex-wrap items-center justify-between text-[11px] font-bold text-slate-400 border-t border-slate-800/80 pt-2 px-3 bg-slate-900/60 rounded-b-xl mt-1">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span>{tr('زادگاه اعضا', 'مسقط رأس الأعضاء', 'Birthplaces')}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
              <span>{tr('محل سکونت فعلی', 'محل الإقامة الحالي', 'Current Residence')}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span>{tr('مناطق بین‌المللی (خارج از کشور)', 'مناطق دولية (الخارج)', 'International / Diaspora')}</span>
            </span>
            <span className="flex items-center gap-1.5 text-slate-500 hidden sm:inline-flex">
              <span className="w-4 h-0.5 border-t border-dashed border-sky-400" />
              <span>{tr('خطوط پیوند و مهاجرت', 'خطوط الهجرة والروابط', 'Migration Paths')}</span>
            </span>
          </div>
          <span className="text-amber-400 font-extrabold text-[10px]">
            {tr('خاستگاه تاریخی خاندان: کاریان کهن (استان فارس)', 'الموطن التاريخي للعائلة: كاريان (محافظة فارس)', 'Ancestral Origin: Historic Karyan, Fars')}
          </span>
        </div>
      </div>

      {/* Sidebar */}
      <div className="w-full lg:w-80 flex flex-col space-y-3 shrink-0" id="city-sidebar">
        {selectedCity ? (
          <div className="bg-natural-footer/30 p-4 rounded-2xl border border-natural-border flex flex-col h-full shadow-2xs">
            <div className="flex items-center justify-between border-b border-natural-border pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-500 text-slate-950 rounded-xl font-black">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-natural-dark flex items-center gap-1.5">
                    <span>{getLocalizedText(selectedCity, language)}</span>
                    {getCityLocation(selectedCity).isInternational && (
                      <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">
                        {tr('خارج از ایران', 'خارج إيران', 'Abroad')}
                      </span>
                    )}
                  </h3>
                  <p className="text-[10px] text-natural-sub">
                    {getLocalizedText(getCityLocation(selectedCity).province, language)}
                    {getCityLocation(selectedCity).country ? ` • ${getLocalizedText(getCityLocation(selectedCity).country, language)}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCity(null)}
                className="text-[11px] font-bold text-primary hover:underline cursor-pointer bg-white px-2.5 py-1 rounded-lg border border-natural-border"
              >
                {tr('نمایش همه', 'عرض الكل', 'Show All')}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 my-3">
              <div className="p-2.5 bg-white rounded-xl border border-natural-border/60 text-center shadow-2xs">
                <span className="text-[10px] font-bold text-natural-sub block mb-0.5">{tr('زادگاه', 'الميلاد', 'Born Here')}</span>
                <span className="text-sm font-black text-amber-600">
                  {formatLocalizedDigits(cityData[selectedCity]?.birthCount || 0, language)} {tr('نفر', 'فرد', '')}
                </span>
              </div>
              <div className="p-2.5 bg-white rounded-xl border border-natural-border/60 text-center shadow-2xs">
                <span className="text-[10px] font-bold text-natural-sub block mb-0.5">{tr('محل سکونت', 'الإقامة', 'Residing')}</span>
                <span className="text-sm font-black text-sky-600">
                  {formatLocalizedDigits(cityData[selectedCity]?.residenceCount || 0, language)} {tr('نفر', 'فرد', '')}
                </span>
              </div>
            </div>

            <a
              href={`https://www.google.com/maps/search/?api=1&query=${getCityLocation(selectedCity).lat},${getCityLocation(selectedCity).lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 px-3 bg-white hover:bg-amber-50 border border-amber-300 rounded-xl text-xs font-black text-amber-900 flex items-center justify-center gap-2 mb-3 shadow-2xs transition-all cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-amber-700" />
              <span>{tr('مشاهده موقعیت در گوگل مپ', 'عرض الموقع على خرائط جوجل', 'View on Google Maps')}</span>
            </a>

            <div className="relative mb-2">
              <Search className={`w-3.5 h-3.5 text-natural-sub absolute ${isRtl ? 'right-3' : 'left-3'} top-2.5`} />
              <input
                type="text"
                placeholder={tr('جستجوی نام شخص در این شهر...', 'ابحث عن شخص في هذه المدينة...', 'Search person in this city...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full ${isRtl ? 'pr-8 pl-3' : 'pl-8 pr-3'} py-1.5 bg-white border border-natural-border rounded-xl text-xs font-bold text-natural-dark outline-none focus:border-primary focus:ring-1 focus:ring-primary`}
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 max-h-[320px] pr-1" id="city-members-list">
              {activeCityMembers.length > 0 ? (
                activeCityMembers.map((m) => {
                  const isMaskedFemale = isFemaleMemberLocked(m, members, privacyUnlocked);
                  const avatar = isMaskedFemale ? null : getAvatarConfig(m.firstName, m.lastName, m.gender);
                  const displayName = getDisplayMemberName(m, members, privacyUnlocked, language);
                  return (
                    <div
                      key={m.id}
                      onClick={() => onSelectMember && onSelectMember(m.id)}
                      className="p-2.5 bg-white hover:bg-amber-50/70 border border-natural-border/60 rounded-xl flex items-center justify-between cursor-pointer transition-all hover:border-amber-400 group shadow-2xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-primary/10 text-primary text-[10px] font-black flex items-center justify-center shrink-0">
                          {isMaskedFemale || !avatar ? '🔒' : avatar.initials}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-natural-dark group-hover:text-primary transition-colors flex items-center gap-1.5 flex-wrap">
                            <span>{displayName}</span>
                            {(() => {
                              const father = m.fatherId && members ? members[m.fatherId] : null;
                              if (father && father.firstName && !isFemaleMemberLocked(father, members, privacyUnlocked)) {
                                return (
                                  <span className="text-[9.5px] font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                    {tr('فرزند', 'نجل/بنت', 'Child of')} {getLocalizedText(language === 'en' && father.firstNameEn ? father.firstNameEn : language === 'ar' && father.firstNameAr ? father.firstNameAr : father.firstName, language)}
                                  </span>
                                );
                              }
                              return (
                                <span className="text-[9.5px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                  {tr('ریشه تبار', 'أصل النسب', 'Lineage Root')}
                                </span>
                              );
                            })()}
                          </p>
                          {!isMaskedFemale && (
                            <p className="text-[9px] text-natural-sub mt-0.5">
                              {m.birthPlace ? `${tr('زادگاه:', 'الميلاد:', 'Born:')} ${getLocalizedText(m.birthPlace, language)}` : ''}
                              {m.birthPlace && m.currentResidence ? ' | ' : ''}
                              {m.currentResidence ? `${tr('سکونت:', 'الإقامة:', 'Resides:')} ${getLocalizedText(m.currentResidence, language)}` : ''}
                            </p>
                          )}
                        </div>
                      </div>
                      {isRtl ? <ArrowLeft className="w-3.5 h-3.5 text-natural-sub group-hover:-translate-x-1 transition-transform" /> : <ArrowRight className="w-3.5 h-3.5 text-natural-sub group-hover:translate-x-1 transition-transform" />}
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-natural-sub text-center py-6">{tr('عضوی با این مشخصات در این شهر یافت نشد.', 'لم يتم العثور على أعضاء في هذه المدينة.', 'No members found in this city.')}</p>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-natural-footer/30 p-4 rounded-2xl border border-natural-border space-y-3">
            <div className="flex items-center justify-between border-b border-natural-border pb-2">
              <h3 className="text-xs font-black text-natural-dark flex items-center gap-1.5">
                <Building className="w-4 h-4 text-primary" />
                <span>{tr('پراکندگی جغرافیایی خاندان', 'التوزيع الجغرافي للعائلة', 'Geographic Distribution')}</span>
              </h3>
              <span className="text-[10px] font-bold text-natural-sub">
                {formatLocalizedDigits(allCities.length, language)} {tr('شهر و منطقه', 'مدينة ومنطقة', 'locations')}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1 bg-white p-1 rounded-xl border border-natural-border text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setRegionFilter('all')}
                className={`py-1 rounded-lg transition-all cursor-pointer text-center ${
                  regionFilter === 'all' ? 'bg-primary text-white font-black' : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                {tr('همه', 'الكل', 'All')} ({formatLocalizedDigits(allCities.length, language)})
              </button>
              <button
                type="button"
                onClick={() => setRegionFilter('iran')}
                className={`py-1 rounded-lg transition-all cursor-pointer text-center ${
                  regionFilter === 'iran' ? 'bg-primary text-white font-black' : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                {tr('ایران', 'إيران', 'Iran')} ({formatLocalizedDigits(iranCities.length, language)})
              </button>
              <button
                type="button"
                onClick={() => setRegionFilter('international')}
                className={`py-1 rounded-lg transition-all cursor-pointer text-center ${
                  regionFilter === 'international' ? 'bg-primary text-white font-black' : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                {tr('خارج', 'دولي', 'Abroad')} ({formatLocalizedDigits(internationalCities.length, language)})
              </button>
            </div>

            <p className="text-[11px] text-natural-sub leading-relaxed">
              {tr('با انتخاب هر شهر، نقشه بر روی موقعیت آن متمرکز شده و مشخصات اعضای ساکن نمایش داده می‌شود:', 'باختيار أي مدينة، تتركز الخريطة على موقعها وتُعرض قائمة أفراد العائلة المقيمين بها:', 'Select any city to focus the map and view associated family members:')}
            </p>

            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1" id="list-all-cities">
              {displayedCities.map((cityName) => {
                const data = cityData[cityName];
                const loc = getCityLocation(cityName);
                return (
                  <button
                    key={cityName}
                    onClick={() => setSelectedCity(cityName)}
                    className={`w-full p-2.5 bg-white hover:bg-amber-500/10 border border-natural-border/60 hover:border-amber-400 rounded-xl flex items-center justify-between cursor-pointer transition-all ${isRtl ? 'text-right' : 'text-left'} group shadow-2xs`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`p-1.5 rounded-lg transition-colors ${
                        loc.isInternational
                          ? 'bg-emerald-100 text-emerald-800 group-hover:bg-emerald-600 group-hover:text-white'
                          : 'bg-amber-100 text-amber-800 group-hover:bg-amber-500 group-hover:text-slate-950'
                      }`}>
                        {loc.isInternational ? <Globe className="w-3.5 h-3.5" /> : <MapPin className="w-3.5 h-3.5" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-natural-dark block">{getLocalizedText(cityName, language)}</span>
                          {loc.isInternational && (
                            <span className="text-[9px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-1 rounded font-bold">
                              {tr('خارج', 'دولي', 'Abroad')}
                            </span>
                          )}
                        </div>
                        <span className="text-[9px] text-natural-sub">
                          {getLocalizedText(loc.province, language)}
                          {loc.country && loc.isInternational ? ` (${getLocalizedText(loc.country, language)})` : ''}
                        </span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 bg-natural-footer text-primary rounded-lg text-[10px] font-black group-hover:bg-amber-500 group-hover:text-slate-950 transition-colors">
                      {formatLocalizedDigits(data.members.length, language)} {tr('نفر', 'فرد', '')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
