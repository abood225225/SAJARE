import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Download,
  ExternalLink,
  FileText,
  ImageIcon,
  Lock,
  MapPin,
  Navigation,
  Plus,
  Search,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  RegionalBranch,
  RegionalBranchCemeteryMeta,
  RegionalBranchCemeteryPin,
} from '../types';
import { RegionalBranchBar } from './RegionalBranchBar';
import PdfCanvasViewer from './PdfCanvasViewer';
import {
  deleteBranchDataItem,
  fetchBranchData,
  getBranchManagerToken,
  getLocalizedBranchTitle,
  saveBranchCemeteryPins,
  saveBranchDataItem,
  setBranchManagerToken,
  uploadBranchCemeteryMap,
  verifyBranchManagerPasscode,
} from '../utils/regionalBranches';
import { useLanguage } from '../utils/i18n';

interface CustomBranchCemeteryViewProps {
  branch: RegionalBranch;
  branches: RegionalBranch[];
  onSelectBranch: (branch: RegionalBranch) => void;
  onClose: () => void;
}

export const CustomBranchCemeteryView: React.FC<CustomBranchCemeteryViewProps> = ({
  branch,
  branches,
  onSelectBranch,
  onClose,
}) => {
  const { language, dir, isRtl, tr } = useLanguage();
  const [viewMode, setViewMode] = useState<'map' | 'geo'>('map');
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<RegionalBranchCemeteryMeta | null>(null);
  const [mapDataUrl, setMapDataUrl] = useState('');
  const [pins, setPins] = useState<RegionalBranchCemeteryPin[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isManager, setIsManager] = useState<boolean>(() =>
    Boolean(getBranchManagerToken('cemetery', branch.id))
  );
  const [showAuth, setShowAuth] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [busyMsg, setBusyMsg] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add pin form
  const [newName, setNewName] = useState('');
  const [newFather, setNewFather] = useState('');
  const [newDeathYear, setNewDeathYear] = useState('');
  const [newSection, setNewSection] = useState('');
  const [newRow, setNewRow] = useState('');
  const [newPlot, setNewPlot] = useState('');
  const [newNote, setNewNote] = useState('');

  // Coords edit
  const [latInput, setLatInput] = useState(branch.coords ? String(branch.coords.lat) : '');
  const [lngInput, setLngInput] = useState(branch.coords ? String(branch.coords.lng) : '');

  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletInstanceRef = useRef<L.Map | null>(null);

  const effectiveCoords = useMemo(() => {
    const c = meta?.coords || branch.coords;
    if (c && Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng))) {
      return { lat: Number(c.lat), lng: Number(c.lng) };
    }
    return null;
  }, [meta?.coords, branch.coords]);

  const loadData = async () => {
    setLoading(true);
    const res = await fetchBranchData<any>('cemetery', branch.id, { includeMap: true });
    setLoading(false);
    if (res.ok && res.data) {
      if (res.data.meta) {
        setMeta(res.data.meta);
        if (res.data.meta.coords) {
          setLatInput(String(res.data.meta.coords.lat));
          setLngInput(String(res.data.meta.coords.lng));
        }
      }
      if (Array.isArray(res.data.pins)) setPins(res.data.pins);
      if (typeof res.data.mapDataUrl === 'string') setMapDataUrl(res.data.mapDataUrl);
      if (res.isManager) setIsManager(true);
    }
  };

  useEffect(() => {
    void loadData();
  }, [branch.id]);

  useEffect(() => {
    if (viewMode !== 'geo' || !mapRef.current || !effectiveCoords) return;
    if (leafletInstanceRef.current) {
      leafletInstanceRef.current.remove();
      leafletInstanceRef.current = null;
    }
    const map = L.map(mapRef.current).setView([effectiveCoords.lat, effectiveCoords.lng], 17);
    L.tileLayer('https://{s}.google.com/vt/lyrs=s,h&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    }).addTo(map);
    L.marker([effectiveCoords.lat, effectiveCoords.lng])
      .addTo(map)
      .bindPopup(getLocalizedBranchTitle(branch, language))
      .openPopup();
    leafletInstanceRef.current = map;
    return () => {
      map.remove();
      leafletInstanceRef.current = null;
    };
  }, [viewMode, effectiveCoords, branch, language]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError('');
    const res = await verifyBranchManagerPasscode('cemetery', branch.id, passcode.trim());
    setAuthBusy(false);
    if (!res.ok) {
      setAuthError(res.error || tr('رمز عبور نادرست است.', 'كلمة المرور غير صحيحة.', 'Incorrect passcode.'));
      return;
    }
    setIsManager(true);
    setPasscode('');
    setShowAuth(false);
    setNotice({ type: 'ok', text: tr('مدیریت نقشه و مزارهای این شعبه فعال شد.', 'تم تفعيل وضع إدارة هذا الفرع.', 'Branch manager mode unlocked.') });
  };

  const handleMapUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setNotice({ type: 'err', text: tr('حداکثر حجم فایل نقشه ۶ مگابایت است.', 'الحد الأقصى 6 ميجابايت.', 'Max map file size is 6MB.') });
      return;
    }
    setBusyMsg(tr('در حال آپلود نقشه آرامستان...', 'جارٍ رفع خريطة المقبرة...', 'Uploading cemetery map...'));
    setNotice(null);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const res = await uploadBranchCemeteryMap(
        branch.id,
        file.name,
        file.type || 'image/jpeg',
        dataUrl,
        effectiveCoords || undefined
      );
      setBusyMsg('');
      if (res.ok && res.meta) {
        setMeta(res.meta);
        setMapDataUrl(dataUrl);
        setNotice({ type: 'ok', text: tr('نقشه آرامستان این شعبه با موفقیت ذخیره شد.', 'تم حفظ الخريطة بنجاح.', 'Cemetery map uploaded.') });
      } else {
        setNotice({ type: 'err', text: res.error || tr('خطا در ذخیره نقشه.', 'فشل حفظ الخريطة.', 'Failed to upload map.') });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDeleteMap = async () => {
    setBusyMsg(tr('در حال حذف نقشه...', 'جارٍ حذف الخريطة...', 'Removing map...'));
    const res = await deleteBranchDataItem('cemetery', branch.id, 'map');
    setBusyMsg('');
    if (res.ok) {
      setMapDataUrl('');
      setMeta((prev) => (prev ? { ...prev, fileName: '', totalChunks: 0, totalSize: 0 } : prev));
      setNotice({ type: 'ok', text: tr('نقشه حذف شد.', 'تم حذف الخريطة.', 'Map removed.') });
    } else {
      setNotice({ type: 'err', text: res.error || tr('خطا در حذف نقشه.', 'فشل حذف الخريطة.', 'Failed to remove map.') });
    }
  };

  const handleSaveCoords = async () => {
    const lat = Number(latInput.trim());
    const lng = Number(lngInput.trim());
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setNotice({ type: 'err', text: tr('مختصات جغرافیایی نامعتبر است.', 'الإحداثيات غير صالحة.', 'Invalid GPS coordinates.') });
      return;
    }
    const nextCoords = { lat, lng };
    const r = await saveBranchDataItem('cemetery', branch.id, 'meta', { coords: nextCoords });
    if (r.ok) {
      setMeta((prev) => ({ ...(prev || { fileName: '', fileType: '', totalSize: 0, totalChunks: 0 }), coords: nextCoords }));
      setNotice({ type: 'ok', text: tr('مختصات ماهواره‌ای این آرامستان ذخیره شد.', 'تم حفظ الإحداثيات بنجاح.', 'Coordinates saved.') });
    } else {
      setNotice({ type: 'err', text: r.error || tr('خطا در ذخیره مختصات.', 'فشل حفظ الإحداثيات.', 'Failed to save coordinates.') });
    }
  };

  const handleAddPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const item: RegionalBranchCemeteryPin = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fullName: newName.trim(),
      fatherName: newFather.trim() || undefined,
      deathYear: newDeathYear.trim() || undefined,
      section: newSection.trim() || undefined,
      row: newRow.trim() || undefined,
      plotNumber: newPlot.trim() || undefined,
      note: newNote.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };
    const nextPins = [item, ...pins];
    const r = await saveBranchCemeteryPins(branch.id, nextPins);
    if (r.ok) {
      setPins(nextPins);
      setNewName('');
      setNewFather('');
      setNewDeathYear('');
      setNewSection('');
      setNewRow('');
      setNewPlot('');
      setNewNote('');
      setNotice({ type: 'ok', text: tr('مشخصات مزار ثبت شد.', 'تمت إضافة القبر بنجاح.', 'Grave entry saved.') });
    } else {
      setNotice({ type: 'err', text: r.error || tr('خطا در ثبت مزار.', 'فشل حفظ القبر.', 'Failed to save grave entry.') });
    }
  };

  const handleDeletePin = async (pinId: string) => {
    const nextPins = pins.filter((p) => p.id !== pinId);
    const r = await saveBranchCemeteryPins(branch.id, nextPins);
    if (r.ok) setPins(nextPins);
    else setNotice({ type: 'err', text: r.error || tr('خطا در حذف مزار.', 'فشل حذف القبر.', 'Failed to delete entry.') });
  };

  const filteredPins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pins;
    return pins.filter((p) =>
      `${p.fullName} ${p.fatherName || ''} ${p.section || ''} ${p.row || ''} ${p.plotNumber || ''} ${p.deathYear || ''} ${p.note || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [pins, searchQuery]);

  const isPdfMap = Boolean(
    meta?.fileType?.toLowerCase().includes('pdf') || mapDataUrl.startsWith('data:application/pdf')
  );

  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200"
      dir={dir}
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-emerald-600/30 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-l from-emerald-800/20 via-emerald-700/10 to-transparent flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-950 text-white flex items-center justify-center shadow-md shrink-0">
              <MapPin className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {getLocalizedBranchTitle(branch, language)}
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-semibold">
                {branch.regionLabel ? `${branch.cityName} • ${branch.regionLabel}` : branch.cityName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (isManager) {
                  setBranchManagerToken('cemetery', branch.id, '');
                  setIsManager(false);
                } else {
                  setShowAuth((v) => !v);
                  setAuthError('');
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isManager
                  ? 'bg-amber-400 text-emerald-950 border-amber-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
            >
              {isManager ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isManager ? tr('خروج مدیر', 'خروج المدير', 'Lock Manager') : tr('ورود مدیر شعبه', 'دخول مدير الفرع', 'Branch Manager')}</span>
            </button>

            <div className="flex rounded-xl border border-slate-300 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer flex items-center gap-1 ${
                  viewMode === 'map' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                {tr('نقشه آرامستان', 'خريطة المقبرة', 'Map')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('geo')}
                className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer flex items-center gap-1 ${
                  viewMode === 'geo' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                {tr('ماهواره', 'قمر صناعي', 'Satellite')}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Multi-Branch Selector Bar */}
        <div className="bg-slate-900 px-3 sm:px-5 py-2 border-b border-slate-800 shrink-0 space-y-2">
          <RegionalBranchBar
            module="cemetery"
            branches={branches}
            activeBranch={branch}
            onSelectBranch={onSelectBranch}
            language={language}
            accent="slate"
            compact
          />
          {showAuth && !isManager && (
            <form onSubmit={handleUnlock} className="flex flex-wrap items-center gap-2 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2">
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={tr('رمز مدیر این آرامستان یا رمز مدیر ارشد...', 'كلمة مرور مدير الفرع...', 'Branch or Super Admin passcode...')}
                className="flex-1 min-w-[160px] rounded-lg bg-white text-slate-900 px-3 py-1.5 text-xs outline-none"
              />
              <button
                type="submit"
                disabled={authBusy}
                className="px-3.5 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                {authBusy ? '...' : tr('ورود', 'دخول', 'Unlock')}
              </button>
              {authError && <span className="w-full text-[11px] text-amber-300 font-semibold">{authError}</span>}
            </form>
          )}
        </div>

        {(notice || busyMsg) && (
          <div className={`px-5 py-2 text-xs font-bold flex items-center justify-between border-b shrink-0 ${
            busyMsg
              ? 'bg-sky-50 text-sky-900 border-sky-200'
              : notice?.type === 'ok'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}>
            <span>{busyMsg || notice?.text}</span>
            {notice && !busyMsg && (
              <button type="button" onClick={() => setNotice(null)} className="p-0.5 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Main Body */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
          {/* Map Area */}
          <div className="lg:col-span-7 flex flex-col bg-slate-100 dark:bg-slate-950 border-b lg:border-b-0 lg:border-l border-slate-200 dark:border-slate-800 overflow-auto p-4 gap-3">
            {isManager && viewMode === 'map' && (
              <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-2.5">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{tr('آپلود / تغییر نقشه (تصویر یا PDF)', 'رفع خريطة المقبرة', 'Upload Map (Image/PDF)')}</span>
                  <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleMapUpload} />
                </label>
                {mapDataUrl && (
                  <button
                    type="button"
                    onClick={handleDeleteMap}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {tr('حذف نقشه', 'حذف الخريطة', 'Delete Map')}
                  </button>
                )}
              </div>
            )}

            {viewMode === 'map' ? (
              loading ? (
                <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                  {tr('در حال بارگذاری نقشه...', 'جارٍ تحميل الخريطة...', 'Loading map...')}
                </div>
              ) : mapDataUrl ? (
                <div className="flex-1 flex flex-col gap-2 min-h-[280px]">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1 font-bold">
                      {isPdfMap ? <FileText className="w-4 h-4 text-rose-600" /> : <ImageIcon className="w-4 h-4 text-emerald-600" />}
                      {meta?.fileName || getLocalizedBranchTitle(branch, language)}
                    </span>
                    <a
                      href={mapDataUrl}
                      download={meta?.fileName || `cemetery-${branch.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {tr('دانلود', 'تنزيل', 'Download')}
                    </a>
                  </div>
                  {isPdfMap ? (
                    <div className="flex-1 rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-white min-h-[340px]">
                      <PdfCanvasViewer url={mapDataUrl} fileName={meta?.fileName || undefined} />
                    </div>
                  ) : (
                    <div className="flex-1 rounded-2xl overflow-auto border border-slate-300 dark:border-slate-700 bg-white p-2 flex items-center justify-center">
                      <img src={mapDataUrl} alt={branch.title} className="max-w-full max-h-[60vh] object-contain rounded-lg" />
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50">
                  <MapPin className="w-10 h-10 text-emerald-600/70 mb-3" />
                  <h3 className="text-sm font-black text-slate-800 dark:text-white">
                    {tr('هنوز نقشه‌ای برای این آرامستان بارگذاری نشده است', 'لم يتم رفع خريطة لهذه المقبرة بعد', 'No cemetery map uploaded yet')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm leading-relaxed">
                    {isManager
                      ? tr('از دکمه بالا می‌توانید تصویر یا فایل PDF نقشه مزارهای این شهر را بارگذاری کنید.', 'يمكنك رفع صورة أو PDF من الزر أعلاه.', 'Use the Upload button above to add an image or PDF map.')
                      : tr('مدیر این شعبه می‌تواند با ورود به پنل مدیریت شعبه، نقشه اختصاصی آرامستان این شهر را بارگذاری کند.', 'يمكن لمدير هذا الفرع رفع الخريطة بعد تسجيل الدخول.', 'The branch manager can unlock manager mode to upload this town’s cemetery map.')}
                  </p>
                </div>
              )
            ) : (
              <div className="flex-1 flex flex-col gap-2 min-h-[320px]">
                {isManager && (
                  <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2">
                    <input
                      dir="ltr"
                      value={latInput}
                      onChange={(e) => setLatInput(e.target.value)}
                      placeholder="Lat (e.g. 28.0558)"
                      className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-mono bg-white dark:bg-slate-800"
                    />
                    <input
                      dir="ltr"
                      value={lngInput}
                      onChange={(e) => setLngInput(e.target.value)}
                      placeholder="Lng (e.g. 53.7024)"
                      className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-mono bg-white dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCoords}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {tr('ذخیره مختصات', 'حفظ الإحداثيات', 'Save GPS')}
                    </button>
                  </div>
                )}
                {effectiveCoords ? (
                  <>
                    <div ref={mapRef} className="flex-1 rounded-2xl overflow-hidden border border-slate-300 min-h-[300px]" />
                    <a
                      href={`https://www.google.com/maps?q=${effectiveCoords.lat},${effectiveCoords.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {tr('مسیریابی در گوگل مپ', 'فتح في خرائط جوجل', 'Open in Google Maps')}
                    </a>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-center p-8 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
                    {tr('مختصات جغرافیایی هنوز ثبت نشده است.', 'لم يتم تعيين الإحداثيات بعد.', 'No GPS coordinates set yet.')}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Grave Directory Panel */}
          <div className={`lg:col-span-5 flex flex-col overflow-hidden bg-white dark:bg-slate-900 ${isRtl ? 'text-right' : 'text-left'}`}>
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-slate-800 dark:text-white">
                  {tr('فهرست مزارهای ثبت‌شده این آرامستان', 'سجل المدافن المسجلة', 'Recorded Graves Directory')} ({pins.length})
                </h3>
              </div>
              <div className="relative">
                <Search className={`w-4 h-4 text-slate-400 absolute top-2.5 ${isRtl ? 'right-3' : 'left-3'}`} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr('جستجوی نام مرحوم، نام پدر، قطعه یا ردیف...', 'ابحث بالاسم أو القسم أو الصف...', 'Search name, father, section, or plot...')}
                  className={`w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 py-2 text-xs outline-none focus:border-emerald-500 ${
                    isRtl ? 'pr-9 pl-3' : 'pl-9 pr-3'
                  }`}
                />
              </div>
            </div>

            {isManager && (
              <form onSubmit={handleAddPin} className="p-3 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2">
                <div className="text-[11px] font-black text-emerald-900 dark:text-emerald-200 flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" />
                  {tr('ثبت مزار جدید در این آرامستان', 'إضافة قبر جديد', 'Add New Grave Entry')}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={tr('نام و نام خانوادگی مرحوم *', 'الاسم الكامل *', 'Full name *')}
                    className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    value={newFather}
                    onChange={(e) => setNewFather(e.target.value)}
                    placeholder={tr('نام پدر', 'اسم الأب', 'Father name')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    value={newDeathYear}
                    onChange={(e) => setNewDeathYear(e.target.value)}
                    placeholder={tr('سال وفات', 'سنة الوفاة', 'Year')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    value={newSection}
                    onChange={(e) => setNewSection(e.target.value)}
                    placeholder={tr('قطعه', 'القسم', 'Section')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    value={newRow}
                    onChange={(e) => setNewRow(e.target.value)}
                    placeholder={tr('ردیف', 'الصف', 'Row')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    value={newPlot}
                    onChange={(e) => setNewPlot(e.target.value)}
                    placeholder={tr('شماره مزار', 'رقم القبر', 'Plot #')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder={tr('نشانی / یادداشت', 'ملاحظة', 'Note')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  {tr('ثبت در فهرست مزارها', 'حفظ في السجل', 'Save Grave')}
                </button>
              </form>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredPins.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  {tr('موردی برای نمایش وجود ندارد.', 'لا توجد نتائج.', 'No graves recorded yet.')}
                </div>
              ) : (
                filteredPins.map((pin) => (
                  <div
                    key={pin.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-white">
                        {pin.fullName}
                        {pin.fatherName ? ` (${tr('فرزند', 'بن', 'son/daughter of')} ${pin.fatherName})` : ''}
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                        {pin.section && <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950">{tr('قطعه', 'قسم', 'Sec')}: {pin.section}</span>}
                        {pin.row && <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950">{tr('ردیف', 'صف', 'Row')}: {pin.row}</span>}
                        {pin.plotNumber && <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950">{tr('مزار', 'قبر', 'Plot')}: {pin.plotNumber}</span>}
                        {pin.deathYear && <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">{pin.deathYear}</span>}
                      </div>
                      {pin.note && <p className="text-[11px] text-slate-500 mt-1">{pin.note}</p>}
                    </div>
                    {isManager && (
                      <button
                        type="button"
                        onClick={() => handleDeletePin(pin.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
