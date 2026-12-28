/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_FEATURES_VISIBILITY,
  FamilyMember,
  FeaturesVisibilityConfig,
  IdentityDocument,
} from '../types';
import { useLanguage } from '../utils/i18n';
import StatsView from './StatsView';
import TimelineView from './TimelineView';
import GeographicMapView from './GeographicMapView';
import LineageScrollView from './LineageScrollView';
import DocumentsArchiveView from './DocumentsArchiveView';
import { BarChart2, Calendar, PieChart, MapPin, Scroll, FileText, EyeOff } from 'lucide-react';

interface ReportsViewProps {
  members: Record<string, FamilyMember>;
  onSelectMember?: (id: string) => void;
  defaultSubTab?: 'stats' | 'documents' | 'map' | 'timeline' | 'scroll';
  onSubTabChange?: (tab: 'stats' | 'documents' | 'scroll' | 'map' | 'timeline') => void;
  onPrintPDF?: () => void;
  isAuthenticated?: boolean;
  onRequestAdminAuth?: () => void;
  onOpenHeritageCard?: () => void;
  onOpenReunionHub?: () => void;
  onSaveMemberDocument?: (memberId: string, doc: IdentityDocument) => void;
  featuresVisibility?: FeaturesVisibilityConfig;
}

export default function ReportsView({
  members,
  onSelectMember,
  defaultSubTab = 'stats',
  onSubTabChange,
  onPrintPDF,
  isAuthenticated = false,
  onRequestAdminAuth,
  onOpenHeritageCard,
  onOpenReunionHub,
  onSaveMemberDocument,
  featuresVisibility = DEFAULT_FEATURES_VISIBILITY,
}: ReportsViewProps) {
  const { dir, isRtl, tr } = useLanguage();

  const availableTabs = useMemo(() => {
    const tabs: Array<'stats' | 'documents' | 'scroll' | 'map' | 'timeline'> = [];
    if (featuresVisibility.showStatsSubTab !== false) tabs.push('stats');
    if (featuresVisibility.showDocumentsTab !== false) tabs.push('documents');
    if (featuresVisibility.showLineageScroll !== false) tabs.push('scroll');
    if (featuresVisibility.showGeoMapSubTab !== false) tabs.push('map');
    if (featuresVisibility.showTimelineSubTab !== false) tabs.push('timeline');
    return tabs;
  }, [
    featuresVisibility.showStatsSubTab,
    featuresVisibility.showDocumentsTab,
    featuresVisibility.showLineageScroll,
    featuresVisibility.showGeoMapSubTab,
    featuresVisibility.showTimelineSubTab,
  ]);

  const [subTab, setSubTab] = useState<'stats' | 'documents' | 'map' | 'timeline' | 'scroll'>(() =>
    availableTabs.includes(defaultSubTab) ? defaultSubTab : availableTabs[0] || 'stats'
  );
  const prevDefaultSubTabRef = useRef(defaultSubTab);

  useEffect(() => {
    if (prevDefaultSubTabRef.current !== defaultSubTab) {
      prevDefaultSubTabRef.current = defaultSubTab;
      if (availableTabs.includes(defaultSubTab)) {
        setSubTab(defaultSubTab);
        return;
      }
    }
    if (availableTabs.length > 0 && !availableTabs.includes(subTab)) {
      setSubTab(availableTabs.includes(defaultSubTab) ? defaultSubTab : availableTabs[0]);
    }
  }, [defaultSubTab, availableTabs, subTab]);

  useEffect(() => {
    onSubTabChange?.(subTab);
  }, [subTab, onSubTabChange]);

  return (
    <div dir={dir} className="flex-1 flex flex-col h-full bg-natural-footer/20 overflow-hidden" id="reports-view-container">
      {/* Top Sub-Navigation Header */}
      <div id="reports-nav-header" className="print-hide bg-white border-b border-natural-border px-4 py-3 shrink-0 shadow-2xs">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-3">
          
          {/* Section Title */}
          <div className={`flex items-center gap-2.5 ${isRtl ? 'text-right' : 'text-left'} w-full lg:w-auto`}>
            <div className="w-9 h-9 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0">
              <PieChart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-natural-dark">
                {tr('آمار، نقشه، طومار و تحلیل خاندان', 'الإحصاءات والخريطة وسجل النسب والتحليل', 'Statistics, Map, Lineage Scroll & Analytics')}
              </h2>
              <p className="text-[10px] text-natural-sub">
                {tr('گزارشات جمعیتی، طومار کهن، نقشه جغرافیایی، گاه‌شمار و ابزارهای فاخر', 'التقارير السكانية، السجل التاريخي، الخريطة الجغرافية والتقويم', 'Demographics, ancient scroll, geographic distribution, timeline & heritage archives')}
              </p>
            </div>
          </div>

          {availableTabs.length > 0 && (
            <div className="flex items-center gap-2 w-full lg:w-auto justify-between lg:justify-end flex-wrap">
              {/* Sub-Tab Navigation Buttons */}
              <div className="flex items-center gap-1 bg-natural-footer/60 p-1 rounded-xl border border-natural-border/70 overflow-x-auto justify-start lg:justify-center">
                {featuresVisibility.showStatsSubTab !== false && (
                  <button
                    onClick={() => setSubTab('stats')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      subTab === 'stats'
                        ? 'bg-white text-primary shadow-xs border border-natural-border/40 font-black'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="subtab-stats"
                  >
                    <BarChart2 className="w-4 h-4 text-emerald-600" />
                    <span>{tr('خلاصه و تحلیل', 'الملخص والتحليل', 'Summary & Analytics')}</span>
                  </button>
                )}

                {featuresVisibility.showDocumentsTab !== false && (
                  <button
                    onClick={() => setSubTab('documents')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      subTab === 'documents'
                        ? 'bg-white text-primary shadow-xs border border-natural-border/40 font-black'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="subtab-documents"
                  >
                    <FileText className="w-4 h-4 text-emerald-700" />
                    <span>{tr('اسناد و مدارک کهن', 'الوثائق والمخطوطات', 'Historical Documents')}</span>
                  </button>
                )}

                {featuresVisibility.showLineageScroll !== false && (
                  <button
                    onClick={() => setSubTab('scroll')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      subTab === 'scroll'
                        ? 'bg-white text-primary shadow-xs border border-natural-border/40 font-black'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="subtab-scroll"
                  >
                    <Scroll className="w-4 h-4 text-amber-600" />
                    <span>{tr('طومار کهن', 'سجل النسب', 'Lineage Scroll')}</span>
                  </button>
                )}

                {featuresVisibility.showGeoMapSubTab !== false && (
                  <button
                    onClick={() => setSubTab('map')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      subTab === 'map'
                        ? 'bg-white text-primary shadow-xs border border-natural-border/40 font-black'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="subtab-map"
                  >
                    <MapPin className="w-4 h-4 text-amber-600" />
                    <span>{tr('نقشه', 'الخريطة', 'Map')}</span>
                  </button>
                )}

                {featuresVisibility.showTimelineSubTab !== false && (
                  <button
                    onClick={() => setSubTab('timeline')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      subTab === 'timeline'
                        ? 'bg-white text-primary shadow-xs border border-natural-border/40 font-black'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="subtab-timeline"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>{tr('گاه‌شمار', 'الخط الزمني', 'Timeline')}</span>
                  </button>
                )}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Sub-View Content */}
      <div id="reports-scroll-body" className="flex-1 overflow-y-auto p-2.5 sm:p-4">
        <div className={`${subTab === 'scroll' ? 'max-w-[1440px]' : 'max-w-7xl'} mx-auto h-full print:h-auto print:max-w-none`}>
          {availableTabs.length === 0 ? (
            <div className="bg-white border border-natural-border rounded-2xl p-10 text-center space-y-2 shadow-xs">
              <EyeOff className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-black text-natural-dark">
                {tr('زیربخش‌های گزارش و آمار توسط مدیریت مخفی شده‌اند.', 'تم إخفاء أقسام التقارير والإحصاءات من قِبل الإدارة.', 'Report sub-sections are currently hidden by administrator settings.')}
              </p>
            </div>
          ) : (
            <>
              {subTab === 'stats' && featuresVisibility.showStatsSubTab !== false && (
                <StatsView
                  members={members}
                  onSelectMember={onSelectMember}
                  onPrintPDF={onPrintPDF}
                  isAuthenticated={isAuthenticated}
                  onRequestAdminAuth={onRequestAdminAuth}
                />
              )}

              {subTab === 'documents' && featuresVisibility.showDocumentsTab !== false && (
                <DocumentsArchiveView
                  members={members}
                  onSelectMember={onSelectMember}
                  onSaveMemberDocument={onSaveMemberDocument}
                  isAuthenticated={isAuthenticated}
                  onRequestAdminAuth={onRequestAdminAuth}
                />
              )}

              {subTab === 'scroll' && featuresVisibility.showLineageScroll !== false && (
                <LineageScrollView
                  members={members}
                  onSelectMember={onSelectMember}
                />
              )}

              {subTab === 'map' && featuresVisibility.showGeoMapSubTab !== false && (
                <GeographicMapView members={members} onSelectMember={onSelectMember} />
              )}

              {subTab === 'timeline' && featuresVisibility.showTimelineSubTab !== false && (
                <TimelineView
                  members={members}
                  onSelectMember={onSelectMember || (() => {})}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}


