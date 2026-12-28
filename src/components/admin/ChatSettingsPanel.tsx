/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  MessageCircle,
  Save,
  Users,
  Trash2,
  Archive,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  Share2,
  VolumeX,
  Ban,
  UserCheck,
  ExternalLink,
} from 'lucide-react';
import {
  ChatMemberCredentialEntry,
  ChatProfile,
  ChatRoom,
  DEFAULT_FAMILY_CHAT_SETTINGS,
  FamilyChatSettings,
  FeaturesVisibilityConfig,
} from '../../types';
import {
  archiveChatRoom,
  deleteChatRoomAsSuperAdmin,
  fetchChatMemberCredentialsAsSuperAdmin,
  resetChatMemberPasswordAsSuperAdmin,
  saveChatSettingsAsSuperAdmin,
  subscribeToAllChatRoomsAdmin,
  subscribeToChatProfiles,
  subscribeToChatSettings,
  updateChatMemberStatusAsSuperAdmin,
} from '../../utils/chatService';
import { useLanguage } from '../../utils/i18n';
import { formatLocalizedDigits } from '../../utils/nameTransliteration';

interface ChatSettingsPanelProps {
  featuresVisibility: FeaturesVisibilityConfig;
  onToggleShowFamilyChat: () => void;
  onOpenChatModal?: () => void;
}

export default function ChatSettingsPanel({
  featuresVisibility,
  onToggleShowFamilyChat,
  onOpenChatModal,
}: ChatSettingsPanelProps) {
  const { language, tr } = useLanguage();
  const toDigits = (val: number | string) => formatLocalizedDigits(val, language);

  const [settings, setSettings] = useState<FamilyChatSettings>(DEFAULT_FAMILY_CHAT_SETTINGS);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const hasUnsavedRef = React.useRef(false);
  hasUnsavedRef.current = hasUnsavedChanges;
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [profiles, setProfiles] = useState<ChatProfile[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [subTab, setSubTab] = useState<'config' | 'rooms' | 'members'>('config');
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [credentialsMap, setCredentialsMap] = useState<Record<string, ChatMemberCredentialEntry>>({});
  const [loadingCredentials, setLoadingCredentials] = useState(false);
  const [hiddenPasswordIds, setHiddenPasswordIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  useEffect(() => {
    const unsubSettings = subscribeToChatSettings((next) => {
      if (!hasUnsavedRef.current) {
        setSettings(next);
      }
    });
    const unsubRooms = subscribeToAllChatRoomsAdmin(setRooms);
    const unsubProfiles = subscribeToChatProfiles(setProfiles);
    return () => {
      unsubSettings();
      unsubRooms();
      unsubProfiles();
    };
  }, []);

  const loadMemberCredentials = React.useCallback(async () => {
    setLoadingCredentials(true);
    try {
      const res = await fetchChatMemberCredentialsAsSuperAdmin();
      if (res.ok && res.credentials) {
        const map: Record<string, ChatMemberCredentialEntry> = {};
        for (const entry of res.credentials) {
          map[entry.id] = entry;
        }
        setCredentialsMap(map);
      } else if (res.error) {
        showFeedback('err', res.error);
      }
    } finally {
      setLoadingCredentials(false);
    }
  }, []);

  useEffect(() => {
    if (subTab !== 'members') return;
    void loadMemberCredentials();
  }, [subTab, profiles.length, loadMemberCredentials]);

  const updateDraft = (updater: (prev: FamilyChatSettings) => FamilyChatSettings) => {
    setHasUnsavedChanges(true);
    setSettings(updater);
  };

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveChatSettingsAsSuperAdmin(settings);
      if (res.ok && res.settings) {
        setSettings(res.settings);
        setHasUnsavedChanges(false);
        showFeedback('ok', tr('تنظیمات چت با موفقیت ذخیره شد.', 'تم حفظ إعدادات الدردشة بنجاح.', 'Chat settings saved successfully.'));
      } else {
        showFeedback('err', res.error || tr('خطا در ذخیره تنظیمات.', 'تعذر الحفظ.', 'Failed to save settings.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    setBusyId(roomId);
    try {
      const res = await deleteChatRoomAsSuperAdmin(roomId);
      if (res.ok) {
        setConfirmDeleteRoomId(null);
        showFeedback('ok', tr('گفتگو و پیام‌های آن حذف شد.', 'تم حذف المحادثة.', 'Conversation deleted.'));
      } else {
        showFeedback('err', res.error || tr('حذف گفتگو ناموفق بود.', 'تعذر الحذف.', 'Failed to delete room.'));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleArchiveRoom = async (room: ChatRoom) => {
    setBusyId(room.id);
    try {
      await archiveChatRoom(room.id, !room.isArchived);
      showFeedback(
        'ok',
        !room.isArchived
          ? tr('گفتگو بایگانی شد.', 'تمت الأرشفة.', 'Room archived.')
          : tr('گفتگو بازگشایی شد.', 'تمت الاستعادة.', 'Room restored.')
      );
    } catch {
      showFeedback('err', tr('تغییر وضعیت ناموفق بود.', 'تعذر التعديل.', 'Update failed.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleMemberStatus = async (profileId: string, status: 'active' | 'muted' | 'suspended') => {
    setBusyId(profileId);
    try {
      const res = await updateChatMemberStatusAsSuperAdmin(profileId, status);
      if (res.ok) {
        showFeedback('ok', tr('وضعیت عضو به‌روزرسانی شد.', 'تم تحديث حالة العضو.', 'Member status updated.'));
      } else {
        showFeedback('err', res.error || tr('تغییر وضعیت ناموفق بود.', 'تعذر التعديل.', 'Failed to update status.'));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyPassword = (profileId: string, pw: string) => {
    try {
      navigator.clipboard?.writeText(pw);
      setCopiedId(profileId);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === profileId ? null : curr));
      }, 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyCredentialsMessage = (profile: ChatProfile, pw: string) => {
    const msg = tr(
      `سلام ${profile.displayName} عزیز\nاطلاعات ورود شما به چت خانوادگی شجره‌نامه:\nنام کاربری: ${profile.username}\nرمز عبور: ${pw}`,
      `مرحباً ${profile.displayName}\nبيانات دخولك إلى الدردشة العائلية:\nاسم المستخدم: ${profile.username}\nكلمة المرور: ${pw}`,
      `Hello ${profile.displayName},\nYour Family Chat login details:\nUsername: ${profile.username}\nPassword: ${pw}`
    );
    try {
      navigator.clipboard?.writeText(msg);
      setCopiedMsgId(profile.id);
      showFeedback('ok', tr('پیام نام کاربری و رمز کپی شد؛ آماده ارسال برای شخص است.', 'تم نسخ الرسالة الكاملة.', 'Login message copied.'));
      window.setTimeout(() => {
        setCopiedMsgId((curr) => (curr === profile.id ? null : curr));
      }, 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleResetPassword = async (profile: ChatProfile) => {
    const trimmed = resetPasswordValue;
    if (trimmed.length < 6 || trimmed.length > 64) {
      showFeedback('err', tr('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.', 'يجب أن تكون كلمة المرور ٦ أحرف على الأقل.', 'Password must be at least 6 characters.'));
      return;
    }
    setBusyId(profile.id);
    try {
      const res = await resetChatMemberPasswordAsSuperAdmin(profile.id, trimmed);
      if (res.ok && res.recoveredPassword) {
        setCredentialsMap((prev) => ({
          ...prev,
          [profile.id]: {
            id: profile.id,
            username: profile.username,
            displayName: profile.displayName,
            recoveredPassword: res.recoveredPassword || trimmed,
            passwordUpdatedAt: res.passwordUpdatedAt,
          },
        }));
        setHiddenPasswordIds((prev) => ({ ...prev, [profile.id]: false }));
        setResetTargetId(null);
        setResetPasswordValue('');
        showFeedback('ok', tr('رمز عبور جدید ثبت شد و اکنون نمایش داده می‌شود.', 'تم تعيين كلمة المرور الجديدة بنجاح.', 'New password saved.'));
      } else {
        showFeedback('err', res.error || tr('بازنشانی رمز ناموفق بود.', 'تعذر التغيير.', 'Failed to reset password.'));
      }
    } finally {
      setBusyId(null);
    }
  };

  const isNavVisible = featuresVisibility.showFamilyChat !== false;

  const toggleItems: Array<{
    key: keyof FamilyChatSettings;
    label: string;
    desc: string;
  }> = [
    {
      key: 'enabled',
      label: tr('فعال‌سازی سرور چت', 'تفعيل خدمة الدردشة', 'Enable Chat Service'),
      desc: tr('با خاموش کردن این گزینه، ارسال پیام و ورود کاربران عادی متوقف می‌شود.', 'إيقاف الخدمة للمستخدمين.', 'Stops messaging for regular users.'),
    },
    {
      key: 'allowDirectChats',
      label: tr('گفتگوهای خصوصی (دونفره)', 'المحادثات الخاصة', 'Allow Direct Chats'),
      desc: tr('اعضا بتوانند با یکدیگر گفتگوی دونفره ایجاد کنند.', 'السماح ببدء محادثات خاصة.', 'Let members start 1-to-1 chats.'),
    },
    {
      key: 'allowGroupCreation',
      label: tr('ایجاد گروه جدید', 'إنشاء المجموعات', 'Allow Group Creation'),
      desc: tr('اعضا بتوانند گروه خانوادگی جدید تشکیل دهند.', 'السماح بإنشاء مجموعات جديدة.', 'Let members create group chats.'),
    },
    {
      key: 'allowReplies',
      label: tr('پاسخ روی پیام‌ها (Reply)', 'الرد على الرسائل', 'Allow Replies'),
      desc: tr('امکان نقل‌قول و پاسخ مستقیم به یک پیام.', 'إمكانية الاقتباس والرد.', 'Allow quoting and replying to messages.'),
    },
    {
      key: 'allowMessageDeletion',
      label: tr('اجازه حذف پیام توسط اعضا', 'حذف الرسائل من الأعضاء', 'Allow Member Message Deletion'),
      desc: tr('هر عضو بتواند پیام خودش و مدیر گروه پیام‌های گروه را حذف کند.', 'السماح بحذف الرسائل.', 'Let senders and room admins delete messages.'),
    },
    {
      key: 'allowCalls',
      label: tr('تماس صوتی و تصویری دونفره', 'المكالمات الصوتية والمرئية', '1-on-1 Voice & Video Calls'),
      desc: tr('اجازه برقراری تماس صوتی و تصویری در گفتگوهای خصوصی.', 'السماح بالمكالمات الخاصة.', 'Allow WebRTC voice and video calls in direct chats.'),
    },
    {
      key: 'readOnlyMode',
      label: tr('حالت فقط‌خواندنی (نگهداری)', 'وضع القراءة فقط', 'Read-Only Mode'),
      desc: tr('پیام‌های قبلی قابل مشاهده باشند اما کسی پیام جدید ارسال نکند.', 'تصفح فقط دون إرسال جديد.', 'View history without allowing new messages.'),
    },
    {
      key: 'requireTreeMemberLink',
      label: tr('الزام اتصال به عضو شجره‌نامه', 'إلزام الربط بالشجرة', 'Require Tree Member Link'),
      desc: tr('اعضای جدید هنگام ثبت‌نام باید به یک نام از شجره‌نامه متصل شوند.', 'ربط الحساب بعضو من الشجرة.', 'Require linking a tree record on registration.'),
    },
    {
      key: 'hideProtectedFemalesWhenLocked',
      label: tr('مخفی‌سازی کامل بانوان در حالت فقط آقایان', 'إخفاء النساء بالكامل عند القفل', 'Hide Locked Female Members Completely'),
      desc: tr('وقتی رمز بانوان قفل است، نام و گفتگوی خصوصی بانوان در چت اصلاً نمایش داده نشود (در صورت خاموش بودن، با نام محفوظ نمایش داده می‌شوند).', 'عند قفل رمز النساء، تُخفى أسماؤهن ومحادثاتهن الخاصة تماماً.', 'Completely hide locked female profiles and direct chats instead of showing masked labels.'),
    },
  ];

  return (
    <div id="admin-chat-settings-panel" className="space-y-4 sm:space-y-5">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-stone-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#1B4332]/10 dark:bg-emerald-950/60 text-[#1B4332] dark:text-emerald-300 flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-stone-900 dark:text-white">
                {tr('تنظیمات چت خانوادگی و گروه‌ها', 'إعدادات الدردشة والمجموعات', 'Family Chat & Group Settings')}
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10px] font-black flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                {tr('مختص مدیر ارشد', 'للمدير الأعلى فقط', 'Super Admin Only')}
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
              {tr(
                `${toDigits(profiles.length)} عضو ثبت‌نام‌شده • ${toDigits(rooms.length)} گفتگو و گروه فعال`,
                `${toDigits(profiles.length)} عضو • ${toDigits(rooms.length)} محادثة`,
                `${toDigits(profiles.length)} members • ${toDigits(rooms.length)} rooms`
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            id="btn-admin-toggle-chat-visibility"
            onClick={onToggleShowFamilyChat}
            className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
              isNavVisible
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                : 'bg-stone-100 border-stone-300 text-stone-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>
              {isNavVisible
                ? tr('نمایش در منو: فعال', 'ظاهر في القائمة', 'Visible in Nav')
                : tr('نمایش در منو: مخفی', 'مخفي من القائمة', 'Hidden in Nav')}
            </span>
          </button>
          {onOpenChatModal && (
            <button
              type="button"
              onClick={onOpenChatModal}
              className="min-h-[40px] px-3 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{tr('باز کردن چت', 'فتح الدردشة', 'Open Chat')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`p-3 rounded-2xl text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-slate-900 rounded-2xl border border-stone-200 dark:border-slate-800 w-fit">
        {([
          ['config', tr('پیکربندی عمومی', 'الإعدادات', 'Configuration')],
          ['rooms', `${tr('گفتگوها', 'المحادثات', 'Rooms')} (${toDigits(rooms.length)})`],
          ['members', `${tr('اعضا', 'الأعضاء', 'Members')} (${toDigits(profiles.length)})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-colors cursor-pointer ${
              subTab === key
                ? 'bg-[#1B4332] text-white'
                : 'text-stone-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Config Tab */}
      {subTab === 'config' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-stone-200 dark:border-slate-800 p-4 sm:p-5 space-y-5 shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {toggleItems.map((item) => {
              const checked = Boolean(settings[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => updateDraft((prev) => ({ ...prev, [item.key]: !checked }))}
                  className={`p-3.5 rounded-2xl border text-start flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    checked
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300/80 dark:border-emerald-800'
                      : 'bg-stone-50 dark:bg-slate-800/50 border-stone-200 dark:border-slate-700'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-black text-stone-900 dark:text-white">{item.label}</div>
                    <div className="text-[11px] text-stone-500 dark:text-slate-400">{item.desc}</div>
                  </div>
                  <div
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                      checked ? 'bg-emerald-600' : 'bg-stone-300 dark:bg-slate-600'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                        checked ? 'translate-x-[-16px] ltr:translate-x-[16px]' : ''
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                {tr('حداکثر اعضای هر گروه (۲ تا ۵۰)', 'الحد الأقصى لأعضاء المجموعة', 'Max Members per Group (2–50)')}
              </label>
              <input
                type="number"
                min={2}
                max={50}
                value={settings.maxGroupMembers}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    maxGroupMembers: Math.min(50, Math.max(2, Number(e.target.value) || 2)),
                  }))
                }
                className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                {tr('حداکثر طول هر پیام (۱۰۰ تا ۲۰۰۰ حرف)', 'الحد الأقصى لطول الرسالة', 'Max Message Length (100–2000)')}
              </label>
              <input
                type="number"
                min={100}
                max={2000}
                step={50}
                value={settings.maxMessageLength}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    maxMessageLength: Math.min(2000, Math.max(100, Number(e.target.value) || 100)),
                  }))
                }
                className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                {tr('پیام خوش‌آمدگویی صفحه ورود چت', 'رسالة الترحيب', 'Welcome Notice')}
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={settings.welcomeNotice}
                onChange={(e) => updateDraft((prev) => ({ ...prev, welcomeNotice: e.target.value }))}
                className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-slate-200 block">
                {tr('اطلاعیه سنجاق‌شده بالای چت (اختیاری)', 'إعلان مثبت أعلى الدردشة', 'Pinned Announcement (optional)')}
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={settings.pinnedAnnouncement}
                onChange={(e) => updateDraft((prev) => ({ ...prev, pinnedAnnouncement: e.target.value }))}
                placeholder={tr('مثلاً: زمان برگزاری گردهمایی خانوادگی این هفته...', 'مثال: موعد اللقاء العائلي...', 'Optional pinned notice...')}
                className="w-full px-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700"
              />
            </div>
          </div>

          {/* Voice & Video Call Connection Mode (Iran / No-VPN Domestic Host Relay) */}
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
            <div className="space-y-0.5">
              <h4 className="text-xs font-black text-emerald-950 dark:text-emerald-100">
                {tr(
                  'حالت ارتباط تماس صوتی و تصویری (ویژه ایران / بدون فیلترشکن)',
                  'وضع اتصال المكالمات الصوتية والمرئية',
                  'Voice & Video Call Relay Mode'
                )}
              </h4>
              <p className="text-[11px] text-emerald-900/80 dark:text-emerald-200/80 leading-relaxed">
                {tr(
                  'روی اینترنت ایران بدون فیلترشکن ممکن است اتصال مستقیم مسدود باشد. با انتخاب حالت هوشمند یا هاست داخلی، صدا و تصویر به‌صورت رمزگذاری‌شده از روی همین هاست داخلی شما (HTTPS پورت ۴۴۳) منتقل می‌شود.',
                  'عند ضعف أو حجب الاتصال المباشر، يتم نقل الصوت والفيديو مشفراً عبر استضافتك المحلية.',
                  'When direct P2P is blocked on mobile/domestic networks, calls relay end-to-end encrypted over HTTPS on your own host.'
                )}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'auto' as const,
                    title: tr('هوشمند (توصیه‌شده)', 'ذكي (موصى به)', 'Auto (Recommended)'),
                    desc: tr(
                      'اول اتصال مستقیم، و در صورت مسدود بودن سوییچ خودکار به هاست داخلی',
                      'اتصال مباشر أولاً ثم تحويل تلقائي إلى الاستضافة',
                      'Direct P2P first, auto-switch to host relay if blocked'
                    ),
                  },
                  {
                    id: 'domestic_host' as const,
                    title: tr('هاست داخلی ایران (بدون VPN)', 'الاستضافة المحلية (بدون VPN)', 'Domestic Host (No VPN)'),
                    desc: tr(
                      'انتقال رمزگذاری‌شده مستقیم از طریق همین هاست از لحظه اول تماس',
                      'نقل مشفر مباشرة عبر هذه الاستضافة من بداية المكالمة',
                      'Always relay E2EE audio/video directly through this PHP host'
                    ),
                  },
                  {
                    id: 'webrtc' as const,
                    title: tr('فقط مستقیم (WebRTC / TURN)', 'مباشر فقط (WebRTC)', 'Direct Only (WebRTC)'),
                    desc: tr(
                      'فقط اتصال P2P یا سرور TURN اختصاصی زیر',
                      'اتصال مباشر أو عبر خادم TURN فقط',
                      'Only peer-to-peer WebRTC or custom TURN below'
                    ),
                  },
                ]
              ).map((opt) => {
                const active = (settings.callRelayMode || 'auto') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, callRelayMode: opt.id }))}
                    className={`p-3 rounded-xl border text-start transition-colors cursor-pointer space-y-1 ${
                      active
                        ? 'bg-[#1B4332] border-[#1B4332] text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-slate-700 text-stone-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-[11px] font-black">{opt.title}</div>
                    <div className={`text-[10px] leading-relaxed ${active ? 'text-emerald-100' : 'text-stone-500 dark:text-slate-400'}`}>
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional TURN Relay Server for Voice/Video Calls */}
          <div className="rounded-2xl border border-stone-200 dark:border-slate-700 bg-stone-50/80 dark:bg-slate-800/50 p-4 space-y-3">
            <div className="space-y-0.5">
              <h4 className="text-xs font-black text-stone-900 dark:text-white">
                {tr('سرور واسط تماس (TURN) — اختیاری', 'خادم TURN للمكالمات (اختياري)', 'Call TURN Relay Server (Optional)')}
              </h4>
              <p className="text-[11px] text-stone-500 dark:text-slate-400 leading-relaxed">
                {tr(
                  'اگر در برخی اینترنت‌های موبایل اتصال مستقیم تماس صوتی/تصویری برقرار نشد، مشخصات سرور TURN خود (یا سرویس‌هایی مثل Metered/Cloudflare) را وارد کنید تا تماس‌ها با پایداری بیشتری وصل شوند. در صورت خالی بودن، از سرورهای STUN عمومی رایگان استفاده می‌شود.',
                  'إذا تعذّر الاتصال المباشر في بعض شبكات الجوال، أدخل بيانات خادم TURN لتحسين استقرار المكالمات.',
                  'Only needed if strict mobile networks block direct peer-to-peer calls. Supports comma-separated turn:/turns: URLs.'
                )}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1 md:col-span-3">
                <label className="text-[11px] font-bold text-stone-700 dark:text-slate-200 block">
                  {tr('آدرس سرور TURN (قابل جدا کردن با کاما)', 'عنوان خادم TURN', 'TURN Server URL(s)')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={400}
                  value={settings.customTurnUrl || ''}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, customTurnUrl: e.target.value }))
                  }
                  placeholder="turn:global.relay.metered.ca:80, turns:global.relay.metered.ca:443"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-stone-700 dark:text-slate-200 block">
                  {tr('نام کاربری TURN', 'اسم مستخدم TURN', 'TURN Username')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={200}
                  autoComplete="off"
                  value={settings.customTurnUsername || ''}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, customTurnUsername: e.target.value }))
                  }
                  placeholder="username"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 font-mono"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-[11px] font-bold text-stone-700 dark:text-slate-200 block">
                  {tr('رمز / کلید TURN', 'كلمة مرور / مفتاح TURN', 'TURN Credential / Password')}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  maxLength={300}
                  autoComplete="new-password"
                  value={settings.customTurnCredential || ''}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, customTurnCredential: e.target.value }))
                  }
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 font-mono"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            {hasUnsavedChanges && (
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                {tr('تغییرات ذخیره نشده است', 'تغييرات غير محفوظة', 'Unsaved changes')}
              </span>
            )}
            <button
              type="button"
              id="btn-save-chat-settings"
              onClick={handleSave}
              disabled={saving}
              className={`min-h-[44px] px-5 rounded-2xl text-white text-xs font-black flex items-center gap-2 disabled:opacity-60 cursor-pointer transition-colors ${
                hasUnsavedChanges
                  ? 'bg-amber-600 hover:bg-amber-700 shadow-md'
                  : 'bg-[#1B4332] hover:bg-[#143527]'
              }`}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{tr('ذخیره تنظیمات چت', 'حفظ الإعدادات', 'Save Chat Settings')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Rooms Moderation Tab */}
      {subTab === 'rooms' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-stone-200 dark:border-slate-800 divide-y divide-stone-100 dark:divide-slate-800 overflow-hidden shadow-xs">
          {rooms.length === 0 ? (
            <div className="p-8 text-center text-xs text-stone-400">
              {tr('هنوز هیچ گفتگو یا گروهی ایجاد نشده است.', 'لا توجد محادثات بعد.', 'No chat rooms yet.')}
            </div>
          ) : (
            rooms.map((room) => (
              <div key={room.id} className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black text-stone-900 dark:text-white truncate">
                      {room.title}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300">
                      {room.type === 'group' ? tr('گروه', 'مجموعة', 'Group') : tr('خصوصی', 'خاصة', 'Direct')} • {toDigits(room.memberCount)} {tr('عضو', 'عضو', 'members')}
                    </span>
                    {room.isArchived && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                        {tr('بایگانی', 'مؤرشفة', 'Archived')}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                    {room.lastMessageText || tr('بدون پیام', 'لا توجد رسائل', 'No messages')}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === room.id}
                    onClick={() => handleArchiveRoom(room)}
                    className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>{room.isArchived ? tr('بازگشایی', 'استعادة', 'Restore') : tr('بایگانی', 'أرشفة', 'Archive')}</span>
                  </button>
                  {confirmDeleteRoomId === room.id ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === room.id}
                        onClick={() => handleDeleteRoom(room.id)}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {tr('تایید حذف', 'تأكيد الحذف', 'Confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRoomId(null)}
                        className="px-2.5 py-1.5 rounded-xl bg-stone-200 dark:bg-slate-700 text-stone-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                      >
                        {tr('لغو', 'إلغاء', 'Cancel')}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRoomId(room.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{tr('حذف', 'حذف', 'Delete')}</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Members Moderation Tab */}
      {subTab === 'members' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-stone-200 dark:border-slate-800 divide-y divide-stone-100 dark:divide-slate-800 overflow-hidden shadow-xs">
          {loadingCredentials && (
            <div className="px-4 py-2 bg-stone-50 dark:bg-slate-800/60 text-[11px] font-bold text-stone-500 dark:text-slate-300 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{tr('در حال بارگذاری اطلاعات بازیابی رمز...', 'جارٍ تحميل بيانات استعادة كلمات المرور...', 'Loading password recovery details...')}</span>
            </div>
          )}
          <div className="px-4 py-2.5 bg-emerald-50/60 dark:bg-emerald-950/20 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-emerald-900 dark:text-emerald-200">
              {tr(
                'نام کاربری و رمز عبور اعضا برای اعلام مستقیم به آن‌ها (فقط قابل مشاهده توسط مدیر ارشد)',
                'أسماء المستخدمين وكلمات المرور لإرسالها للأعضاء (للمدير الأعلى فقط)',
                'Member usernames & passwords for Super Admin recovery'
              )}
            </span>
            <button
              type="button"
              onClick={() => void loadMemberCredentials()}
              disabled={loadingCredentials}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 font-bold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${loadingCredentials ? 'animate-spin' : ''}`} />
              <span>{tr('تازه‌سازی', 'تحديث', 'Refresh')}</span>
            </button>
          </div>
          {profiles.length === 0 ? (
            <div className="p-8 text-center text-xs text-stone-400">
              {tr('هنوز عضوی در چت ثبت‌نام نکرده است.', 'لا يوجد أعضاء بعد.', 'No chat members yet.')}
            </div>
          ) : (
            profiles.map((p) => {
              const cred = credentialsMap[p.id];
              const recoveredPw = cred?.recoveredPassword || null;
              const isRevealed = !hiddenPasswordIds[p.id];
              const isResetting = resetTargetId === p.id;
              return (
                <div key={p.id} className="p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-[#1B4332] dark:text-emerald-200 flex items-center justify-center shrink-0 font-black">
                        <Users className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-stone-900 dark:text-white truncate">
                            {p.displayName}
                          </span>
                          <span className="text-[10px] text-stone-400" dir="ltr">@{p.username}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                                : p.status === 'muted'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                            }`}
                          >
                            {p.status === 'active'
                              ? tr('فعال', 'نشط', 'Active')
                              : p.status === 'muted'
                              ? tr('سایلنت (فقط‌خواندنی)', 'مكتوم', 'Muted')
                              : tr('مسدود', 'محظور', 'Suspended')}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap mt-1.5">
                          {recoveredPw ? (
                            <>
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px]">
                                <span className="text-amber-900 dark:text-amber-200 font-bold">
                                  {tr('رمز عبور:', 'كلمة المرور:', 'Password:')}
                                </span>
                                <span className="font-mono font-black text-stone-900 dark:text-white select-all" dir="ltr">
                                  {isRevealed ? recoveredPw : '••••••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setHiddenPasswordIds((prev) => ({ ...prev, [p.id]: isRevealed }))
                                  }
                                  className="text-stone-600 hover:text-stone-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
                                  title={isRevealed ? tr('مخفی کردن رمز', 'إخفاء', 'Hide') : tr('نمایش رمز', 'إظهار', 'Show')}
                                >
                                  {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyPassword(p.id, recoveredPw)}
                                  className="text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 cursor-pointer"
                                  title={tr('کپی رمز', 'نسخ', 'Copy')}
                                >
                                  {copiedId === p.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopyCredentialsMessage(p, recoveredPw)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold cursor-pointer"
                              >
                                {copiedMsgId === p.id ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
                                <span>{tr('کپی متن برای ارسال', 'نسخ رسالة الإرسال', 'Copy message')}</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                              {tr('حساب قدیمی: به‌محض ورود عضو یا تعیین رمز جدید، رمز اینجا نمایش داده می‌شود.', 'حساب قديم: بمجرد دخول العضو أو تعيين رمز جديد سيظهر هنا.', 'Legacy account: password appears once member logs in or you set a new one.')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetId(isResetting ? null : p.id);
                          setResetPasswordValue('');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{tr('بازنشانی رمز', 'تغيير كلمة المرور', 'Reset Password')}</span>
                      </button>
                      {p.status !== 'active' && (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => handleMemberStatus(p.id, 'active')}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>{tr('فعال‌سازی', 'تفعيل', 'Activate')}</span>
                        </button>
                      )}
                      {p.status !== 'muted' && (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => handleMemberStatus(p.id, 'muted')}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <VolumeX className="w-3.5 h-3.5" />
                          <span>{tr('بی‌صدا کردن', 'كتم', 'Mute')}</span>
                        </button>
                      )}
                      {p.status !== 'suspended' && (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => handleMemberStatus(p.id, 'suspended')}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{tr('مسدود کردن', 'حظر', 'Suspend')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {isResetting && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-stone-100 dark:border-slate-800">
                      <input
                        type="text"
                        dir="ltr"
                        value={resetPasswordValue}
                        onChange={(e) => setResetPasswordValue(e.target.value)}
                        placeholder={tr('رمز عبور جدید (حداقل ۶ کاراکتر)', 'كلمة مرور جديدة (٦ أحرف على الأقل)', 'New password (min 6 chars)')}
                        className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 font-mono"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => handleResetPassword(p)}
                          className="px-3 py-1.5 rounded-xl bg-[#1B4332] hover:bg-[#143527] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          {busyId === p.id ? tr('در حال ثبت...', 'جارٍ الحفظ...', 'Saving...') : tr('ثبت رمز جدید', 'حفظ', 'Save')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(null);
                            setResetPasswordValue('');
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-stone-200 dark:bg-slate-700 text-stone-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                        >
                          {tr('لغو', 'إلغاء', 'Cancel')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
