/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Trees, Search, MessageCircle, LayoutGrid, Menu } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';

interface MobileBottomNavProps {
  activeTab: string;
  showReportsTab?: boolean;
  showChatTab?: boolean;
  isOverviewOpen: boolean;
  isSearchOpen: boolean;
  isChatOpen?: boolean;
  isMoreOpen: boolean;
  unreadChatCount?: number;
  onSelectTree: () => void;
  onSelectReports?: () => void;
  onOpenSearch: () => void;
  onOpenChat?: () => void;
  onOpenOverview: () => void;
  onOpenMore: () => void;
  forceShow?: boolean;
}

export default function MobileBottomNav({
  activeTab,
  showChatTab = true,
  isOverviewOpen,
  isSearchOpen,
  isChatOpen = false,
  isMoreOpen,
  unreadChatCount = 0,
  onSelectTree,
  onOpenSearch,
  onOpenChat,
  onOpenOverview,
  onOpenMore,
  forceShow = false,
}: MobileBottomNavProps) {
  const { language, dir, tr } = useLanguage();
  const toDigits = (val: number | string) => formatLocalizedDigits(val, language);

  const items = [
    {
      id: 'mobile-bottom-tab-tree',
      label: tr('شجره', 'الشجرة', 'Tree'),
      icon: Trees,
      active: activeTab === 'tree' && !isOverviewOpen && !isSearchOpen && !isChatOpen && !isMoreOpen,
      onClick: onSelectTree,
      isCenter: false,
    },
    {
      id: 'mobile-bottom-tab-search',
      label: tr('جستجو', 'بحث', 'Search'),
      icon: Search,
      active: isSearchOpen,
      onClick: onOpenSearch,
      isCenter: false,
    },
    ...(showChatTab && onOpenChat
      ? [
          {
            id: 'mobile-bottom-tab-chat',
            label: tr('چت', 'الدردشة', 'Chat'),
            icon: MessageCircle,
            active: isChatOpen,
            onClick: onOpenChat,
            isCenter: true,
          },
        ]
      : []),
    {
      id: 'mobile-bottom-tab-overview',
      label: tr('پیشخوان', 'الرئيسية', 'Hub'),
      icon: LayoutGrid,
      active: isOverviewOpen,
      onClick: onOpenOverview,
      isCenter: false,
    },
    {
      id: 'mobile-bottom-tab-more',
      label: tr('بیشتر', 'المزيد', 'More'),
      icon: Menu,
      active: isMoreOpen,
      onClick: onOpenMore,
      isCenter: false,
    },
  ];

  const gridColsClass = items.length === 5 ? 'grid-cols-5' : 'grid-cols-4';

  return (
    <nav
      dir={dir}
      aria-label={tr('ناوبری موبایل', 'تنقل الجوال', 'Mobile Navigation')}
      id="mobile-bottom-nav"
      className={`${forceShow ? 'block' : 'xl:hidden'} print-hide fixed bottom-0 inset-x-0 z-[60] glass-bottom-bar pb-[env(safe-area-inset-bottom,0px)]`}
    >
      <div className={`grid ${gridColsClass} items-center h-[58px] max-w-lg mx-auto px-1 relative`}>
        {items.map((item) => {
          const Icon = item.icon;
          if (item.isCenter) {
            return (
              <button
                key={item.id}
                id={item.id}
                type="button"
                onClick={item.onClick}
                aria-label={tr('چت خانوادگی', 'الدردشة العائلية', 'Family Chat')}
                className="flex flex-col items-center justify-center -mt-4 cursor-pointer active:scale-95 transition-transform relative group"
              >
                <span
                  className={`relative w-[48px] h-[48px] rounded-full flex items-center justify-center shadow-lg border-2 transition-colors ${
                    item.active
                      ? 'bg-amber-500 border-white dark:border-slate-900 text-[#1B4332]'
                      : 'bg-[#1B4332] border-amber-300/90 dark:border-amber-400/80 text-white group-hover:bg-[#143527]'
                  }`}
                >
                  <Icon className="w-[22px] h-[22px]" strokeWidth={2.2} />
                  {unreadChatCount > 0 && (
                    <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-xs">
                      {unreadChatCount > 99 ? '99+' : toDigits(unreadChatCount)}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[10px] leading-tight mt-0.5 whitespace-nowrap ${
                    item.active
                      ? 'font-black text-[#1B4332] dark:text-amber-300'
                      : 'font-bold text-stone-700 dark:text-slate-200'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              id={item.id}
              type="button"
              onClick={item.onClick}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer active:scale-95 ${
                item.active
                  ? 'text-[#1B4332] dark:text-amber-300'
                  : 'text-stone-500 dark:text-slate-400 hover:text-stone-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-[20px] h-[20px] shrink-0" strokeWidth={item.active ? 2.4 : 1.85} />
              <span className={`text-[10px] leading-tight whitespace-nowrap ${item.active ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

