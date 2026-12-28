/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Download, Upload, RotateCcw, AlertCircle, FileSpreadsheet, FileJson, CheckCircle2, Trash2, FileText } from 'lucide-react';
import { FamilyMember } from '../types';
import { exportToCSV, parseCSV } from '../utils/csvHelper';
import { exportToGEDCOM, parseGEDCOM } from '../utils/gedcomHelper';
import { normalizeFamilyMembers, fetchNormalizedInitialData } from '../utils/memberDataNormalizer';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';
import { APP_VERSION } from '../version';

interface BackupManagerProps {
  members: Record<string, FamilyMember>;
  onImport: (newMembers: Record<string, FamilyMember>) => void;
  onReset: () => void;
  onClearAll: () => void;
  onDeleteDemoMembers?: () => void;
}

export default function BackupManager({ members, onImport, onReset, onClearAll, onDeleteDemoMembers }: BackupManagerProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number | undefined | null) => formatLocalizedDigits(val, language);

  const [isOpen, setIsOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | null; message: string }>({ type: null, message: '' });
  const [confirmAction, setConfirmAction] = useState<'reset' | 'clear' | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setConfirmAction(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (status.type) {
      const timer = setTimeout(() => {
        setStatus({ type: null, message: '' });
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [status.type]);

  const handleExportJSON = async () => {
    try {
      const dataStr = JSON.stringify(members, null, 2);
      const dateStr = new Date().toISOString().slice(0, 10);
      const fileName = `shajareh-nameh-backup-${dateStr}-${APP_VERSION}.json`;

      if ('showSaveFilePicker' in window && typeof (window as any).showSaveFilePicker === 'function') {
        try {
          const fileHandle = await (window as any).showSaveFilePicker({
            suggestedName: fileName,
            types: [
              {
                description: tr('فایل پشتیبان JSON شجره‌نامه', 'ملف النسخ الاحتياطي JSON لشجرة العائلة', 'Family Tree JSON Backup'),
                accept: { 'application/json': ['.json'] },
              },
            ],
          });
          const writableStream = await fileHandle.createWritable();
          await writableStream.write(dataStr);
          await writableStream.close();
          setStatus({
            type: 'success',
            message: tr('فایل پشتیبان JSON در آدرس انتخابی شما ذخیره شد!', 'تم حفظ ملف JSON الاحتياطي بنجاح!', 'JSON backup file saved!'),
          });
          return;
        } catch (pickerErr: any) {
          if (pickerErr.name === 'AbortError') return;
        }
      }

      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
      const link = document.createElement('a');
      link.setAttribute('href', dataUri);
      link.setAttribute('download', fileName);
      link.click();
      setStatus({
        type: 'success',
        message: tr('فایل پشتیبان JSON با موفقیت ذخیره شد!', 'تم حفظ ملف JSON بنجاح!', 'JSON backup downloaded successfully!'),
      });
    } catch {
      setStatus({
        type: 'error',
        message: tr('خطا در صدور پشتیبان JSON.', 'خطأ في تصدير ملف JSON.', 'Failed to export JSON backup.'),
      });
    }
  };

  const handleExportInitialDataJSON = async () => {
    try {
      const dataStr = JSON.stringify(members, null, 2);
      const fileName = 'initial_data.json';

      if ('showSaveFilePicker' in window && typeof (window as any).showSaveFilePicker === 'function') {
        try {
          const fileHandle = await (window as any).showSaveFilePicker({
            suggestedName: fileName,
            types: [
              {
                description: tr('فایل پایه initial_data.json', 'ملف الأساس initial_data.json', 'Base initial_data.json file'),
                accept: { 'application/json': ['.json'] },
              },
            ],
          });
          const writableStream = await fileHandle.createWritable();
          await writableStream.write(dataStr);
          await writableStream.close();
          setStatus({
            type: 'success',
            message: tr(
              'فایل initial_data.json در آدرس انتخابی شما ذخیره شد!',
              'تم حفظ ملف initial_data.json بنجاح!',
              'initial_data.json saved successfully!'
            ),
          });
          return;
        } catch (pickerErr: any) {
          if (pickerErr.name === 'AbortError') return;
        }
      }

      const blob = new Blob([dataStr], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', fileName);
      link.click();
      setStatus({
        type: 'success',
        message: tr(
          'فایل initial_data.json دانلود شد! این فایل را در پوشه public پروژه قرار دهید.',
          'تم تنزيل initial_data.json! ضعه في مجلد public للمشروع.',
          'initial_data.json downloaded! Place it inside the public folder of your host.'
        ),
      });
    } catch {
      setStatus({
        type: 'error',
        message: tr('خطا در ایجاد فایل initial_data.json', 'خطأ في إنشاء initial_data.json', 'Failed to create initial_data.json.'),
      });
    }
  };

  const handleExportCSV = async () => {
    try {
      const csvContent = exportToCSV(members, language);
      const BOM = '\uFEFF';
      const dateStr = new Date().toISOString().slice(0, 10);
      const fileName = `shajareh-nameh-${dateStr}-${APP_VERSION}.csv`;
      const fullContent = BOM + csvContent;

      if ('showSaveFilePicker' in window && typeof (window as any).showSaveFilePicker === 'function') {
        try {
          const fileHandle = await (window as any).showSaveFilePicker({
            suggestedName: fileName,
            types: [
              {
                description: tr('جدول اکسل شجره‌نامه (CSV)', 'جدول إكسل شجرة العائلة (CSV)', 'Family Tree Excel Table (CSV)'),
                accept: { 'text/csv': ['.csv'] },
              },
            ],
          });
          const writableStream = await fileHandle.createWritable();
          await writableStream.write(fullContent);
          await writableStream.close();
          setStatus({
            type: 'success',
            message: tr('جدول اکسل (CSV) در آدرس انتخابی شما ذخیره شد!', 'تم حفظ جدول CSV بنجاح!', 'CSV spreadsheet saved successfully!'),
          });
          return;
        } catch (pickerErr: any) {
          if (pickerErr.name === 'AbortError') return;
        }
      }

      const blob = new Blob([fullContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', fileName);
      link.click();
      setStatus({
        type: 'success',
        message: tr('جدول اکسل (CSV) با موفقیت ذخیره شد!', 'تم حفظ جدول CSV بنجاح!', 'CSV spreadsheet downloaded successfully!'),
      });
    } catch {
      setStatus({
        type: 'error',
        message: tr('خطا در صدور جدول اکسل (CSV).', 'خطأ في تصدير جدول CSV.', 'Failed to export CSV spreadsheet.'),
      });
    }
  };

  const handleExportGEDCOM = async () => {
    try {
      const gedcomContent = exportToGEDCOM(members);
      const dateStr = new Date().toISOString().slice(0, 10);
      const fileName = `shajareh-nameh-${dateStr}-${APP_VERSION}.ged`;

      if ('showSaveFilePicker' in window && typeof (window as any).showSaveFilePicker === 'function') {
        try {
          const fileHandle = await (window as any).showSaveFilePicker({
            suggestedName: fileName,
            types: [
              {
                description: tr('فایل استاندارد شجره‌نامه (GEDCOM)', 'ملف الأنساب القياسي (GEDCOM)', 'Standard GEDCOM File'),
                accept: { 'text/plain': ['.ged', '.gedcom'] },
              },
            ],
          });
          const writableStream = await fileHandle.createWritable();
          await writableStream.write(gedcomContent);
          await writableStream.close();
          setStatus({
            type: 'success',
            message: tr('فایل GEDCOM با موفقیت ذخیره شد!', 'تم حفظ ملف GEDCOM بنجاح!', 'GEDCOM file saved successfully!'),
          });
          return;
        } catch (pickerErr: any) {
          if (pickerErr.name === 'AbortError') return;
        }
      }

      const blob = new Blob([gedcomContent], { type: 'text/plain;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', fileName);
      link.click();
      setStatus({
        type: 'success',
        message: tr('فایل استاندارد GEDCOM با موفقیت دانلود شد!', 'تم تنزيل ملف GEDCOM بنجاح!', 'GEDCOM file downloaded successfully!'),
      });
    } catch {
      setStatus({
        type: 'error',
        message: tr('خطا در صدور فایل GEDCOM.', 'خطأ في تصدير ملف GEDCOM.', 'Failed to export GEDCOM file.'),
      });
    }
  };

  const processFile = (file: File) => {
    const reader = new FileReader();
    const fileNameLower = file.name.toLowerCase();
    const isJSON = fileNameLower.endsWith('.json');
    const isCSV = fileNameLower.endsWith('.csv');
    const isGEDCOM = fileNameLower.endsWith('.ged') || fileNameLower.endsWith('.gedcom');

    if (!isJSON && !isCSV && !isGEDCOM) {
      setStatus({
        type: 'error',
        message: tr(
          'فرمت فایل ناپذیرفته است. لطفاً فایل GEDCOM (.ged)، اکسل (.csv) یا JSON انتخاب کنید.',
          'صيغة الملف غير مدعومة. يرجى اختيار ملف GEDCOM (.ged) أو CSV أو JSON.',
          'Unsupported file format. Please choose a GEDCOM (.ged), CSV, or JSON file.'
        ),
      });
      return;
    }

    reader.onload = (e) => {
      const text = e.target?.result as string;
      try {
        if (isJSON) {
          const normalized = normalizeFamilyMembers(text);
          const count = Object.keys(normalized).length;
          if (count > 0) {
            const femaleCount = Object.values(normalized).filter((m) => m.gender === 'female').length;
            onImport(normalized);
            setStatus({
              type: 'success',
              message: tr(
                `شجره‌نامه با موفقیت با ${fmt(count)} عضو (${fmt(femaleCount)} بانو) از فایل JSON بازیابی شد!`,
                `تمت استعادة الشجرة بنجاح بـ ${fmt(count)} عضو (${fmt(femaleCount)} أنثى) من ملف JSON!`,
                `Restored ${count} members (${femaleCount} female) from JSON!`
              ),
            });
            setIsOpen(false);
          } else {
            setStatus({
              type: 'error',
              message: tr(
                'فرمت اطلاعات فایل JSON شجره‌نامه معتبر نیست یا هیچ عضوی در آن یافت نشد.',
                'ملف JSON غير صالح أو لا يحتوي على أعضاء.',
                'Invalid JSON tree format or no members found.'
              ),
            });
          }
        } else if (isCSV) {
          const parsed = parseCSV(text);
          if (parsed && Object.keys(parsed).length > 0) {
            const count = Object.keys(parsed).length;
            const femaleCount = Object.values(parsed).filter((m) => m.gender === 'female').length;
            onImport(parsed);
            setStatus({
              type: 'success',
              message: tr(
                `شجره‌نامه با موفقیت با ${fmt(count)} عضو (${fmt(femaleCount)} بانو) از جدول اکسل (CSV) بازیابی شد!`,
                `تمت استعادة الشجرة بـ ${fmt(count)} عضو (${fmt(femaleCount)} أنثى) من ملف CSV!`,
                `Restored ${count} members (${femaleCount} female) from CSV!`
              ),
            });
            setIsOpen(false);
          } else {
            setStatus({
              type: 'error',
              message: tr('فرمت جدول اکسل نامعتبر است یا ستون‌ها نادرست هستند.', 'تنسيق جدول CSV غير صالح.', 'Invalid CSV format or mismatched columns.'),
            });
          }
        } else if (isGEDCOM) {
          const parsed = parseGEDCOM(text);
          if (parsed && Object.keys(parsed).length > 0) {
            const count = Object.keys(parsed).length;
            const femaleCount = Object.values(parsed).filter((m) => m.gender === 'female').length;
            onImport(parsed);
            setStatus({
              type: 'success',
              message: tr(
                `شجره‌نامه با موفقیت با ${fmt(count)} عضو (${fmt(femaleCount)} بانو) از فایل GEDCOM بارگذاری شد!`,
                `تم تحميل الشجرة بـ ${fmt(count)} عضو (${fmt(femaleCount)} أنثى) من ملف GEDCOM!`,
                `Loaded ${count} members (${femaleCount} female) from GEDCOM!`
              ),
            });
            setIsOpen(false);
          } else {
            setStatus({
              type: 'error',
              message: tr('فرمت فایل GEDCOM معتبر نیست یا هیچ عضوی در آن یافت نشد.', 'ملف GEDCOM غير صالح أو فارغ.', 'Invalid GEDCOM file or no members found.'),
            });
          }
        }
      } catch {
        setStatus({
          type: 'error',
          message: tr('خطا در پردازش فایل بارگذاری شده.', 'خطأ في معالجة الملف المرفوع.', 'Error processing the uploaded file.'),
        });
      }
    };

    reader.readAsText(file, 'UTF-8');
  };

  const handleLoadInitialDataDirectly = async () => {
    try {
      setStatus({
        type: null,
        message: tr('در حال خواندن فایل initial_data.json...', 'جارٍ قراءة ملف initial_data.json...', 'Reading initial_data.json...'),
      });
      const data = await fetchNormalizedInitialData();
      if (data && Object.keys(data).length > 0) {
        const count = Object.keys(data).length;
        onImport(data);
        setStatus({
          type: 'success',
          message: tr(
            `تمام ${fmt(count)} عضو از فایل initial_data.json با موفقیت بارگذاری شدند!`,
            `تم تحميل جميع الأعضاء (${fmt(count)}) من initial_data.json بنجاح!`,
            `Successfully loaded all ${count} members from initial_data.json!`
          ),
        });
      } else {
        setStatus({
          type: 'error',
          message: tr(
            'فایل initial_data.json در سرور یافت نشد یا داده معتبری نداشت.',
            'لم يتم العثور على ملف initial_data.json في الخادم.',
            'initial_data.json not found on server or contains no valid data.'
          ),
        });
      }
    } catch {
      setStatus({
        type: 'error',
        message: tr('خطا در بارگذاری initial_data.json', 'خطأ في تحميل initial_data.json', 'Error loading initial_data.json.'),
      });
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  return (
    <div className="relative" ref={containerRef} dir={dir} id="backup-manager-container">
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setIsOpen(!isOpen);
          setConfirmAction(null);
        }}
        className={`p-2 rounded-xl border transition-all flex items-center gap-1.5 px-3 cursor-pointer select-none ${
          isOpen
            ? 'bg-primary text-white border-primary shadow-sm'
            : 'bg-white/80 hover:bg-natural-footer/50 text-natural-text hover:text-natural-dark border-natural-card-border/70'
        }`}
        id="btn-trigger-backup-center"
      >
        <FileSpreadsheet className="w-4.5 h-4.5" />
        <span className="text-xs font-bold hidden md:inline">
          {tr('مرکز پشتیبان‌گیری', 'مركز النسخ الاحتياطي', 'Backup Center')}
        </span>
      </button>

      {/* Dropdown Card */}
      {isOpen && (
        <div
          className={`absolute ${isRtl ? 'left-0 text-right' : 'right-0 text-left'} mt-2 w-80 bg-white border border-natural-border rounded-2xl shadow-xl z-50 p-4 animate-in fade-in slide-in-from-top-2 duration-200`}
          id="backup-dropdown-panel"
        >
          <div className="flex items-center gap-2 border-b border-natural-border pb-3 mb-3">
            <FileSpreadsheet className="w-5 h-5 text-primary shrink-0" />
            <div>
              <h3 className="text-xs font-black text-natural-dark">
                {tr('مرکز یکپارچه پشتیبانی داده', 'مركز النسخ الاحتياطي الموحد', 'Unified Data Backup Center')}
              </h3>
              <p className="text-[10px] text-natural-sub mt-0.5">
                {tr('انتقال شجره‌نامه با قالب‌های متنی و صفحه‌گسترده', 'نقل الشجرة بصيغ قياسية وجداول', 'Import & export tree data in standard formats')}
              </p>
            </div>
          </div>

          {/* Feedback message */}
          {status.type && (
            <div
              className={`p-2.5 rounded-xl text-xs flex items-center gap-2 mb-3 font-medium border ${
                status.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-100'
                  : 'bg-rose-50 text-rose-800 border-rose-100'
              }`}
              id="backup-status-msg"
            >
              {status.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{status.message}</span>
            </div>
          )}

          {/* Export section */}
          <div className="space-y-2" id="backup-export-section">
            <p className="text-[10px] font-bold text-natural-sub">
              {tr('خروجی و ذخیره‌سازی پشتیبان:', 'تصدير وحفظ النسخة الاحتياطية:', 'Export & Save Backup:')}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={handleExportGEDCOM}
                className="py-2 px-1.5 bg-primary/10 hover:bg-primary/20 border border-primary/30 rounded-xl text-[10px] font-black text-primary flex items-center justify-center gap-1 transition-all cursor-pointer shadow-xs"
                id="btn-backup-export-gedcom"
                title={tr('خروجی استاندارد بین‌المللی GEDCOM', 'تصدير صيغة GEDCOM القياسية', 'Export standard GEDCOM')}
              >
                <FileText className="w-3.5 h-3.5 text-primary" />
                <span>{tr('فرمت GEDCOM', 'صيغة GEDCOM', 'GEDCOM')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportJSON}
                className="py-2 px-1.5 bg-natural-footer/50 hover:bg-natural-footer border border-natural-border rounded-xl text-[10px] font-bold text-natural-dark flex items-center justify-center gap-1 transition-all cursor-pointer"
                id="btn-backup-export-json"
              >
                <FileJson className="w-3.5 h-3.5 text-primary" />
                <span>{tr('خروجی JSON', 'تصدير JSON', 'JSON')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportCSV}
                className="py-2 px-1.5 bg-natural-footer/50 hover:bg-natural-footer border border-natural-border rounded-xl text-[10px] font-bold text-natural-dark flex items-center justify-center gap-1 transition-all cursor-pointer"
                id="btn-backup-export-csv"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>{tr('خروجی اکسل', 'تصدير CSV', 'Excel CSV')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportInitialDataJSON}
              className="w-full py-2 px-2.5 bg-amber-50 hover:bg-amber-100/80 border border-amber-200 rounded-xl text-[11px] font-black text-amber-900 flex items-center justify-center gap-1.5 transition-all cursor-pointer mt-2 shadow-xs"
              id="btn-backup-export-initial-data"
            >
              <Download className="w-3.5 h-3.5 text-amber-700" />
              <span>{tr('ذخیره فایل initial_data.json (پایه هاست)', 'حفظ initial_data.json (للخادم)', 'Save initial_data.json (Host Base)')}</span>
            </button>
          </div>

          {/* Import section */}
          <div className="mt-4" id="backup-import-section">
            <p className="text-[10px] font-bold text-natural-sub mb-2">
              {tr('بازیابی و انتقال (GEDCOM / JSON / Excel):', 'استعادة واستيراد (GEDCOM / JSON / CSV):', 'Restore & Import (GEDCOM / JSON / CSV):')}
            </p>

            <label
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                dragActive ? 'border-primary bg-primary/5' : 'border-natural-border hover:border-primary/50 hover:bg-natural-footer/30'
              }`}
              id="dropzone-backup-file"
            >
              <Upload className="w-6 h-6 text-natural-sub/60 mb-2" />
              <p className="text-[11px] font-bold text-natural-dark mb-1">
                {tr('کلیک کنید یا فایل را بکشید اینجا', 'انقر أو اسحب الملف هنا', 'Click or drag & drop file here')}
              </p>
              <p className="text-[9px] text-natural-sub">
                {tr('پشتیبانی از GEDCOM (.ged)، اکسل (CSV) یا JSON', 'يدعم GEDCOM (.ged) و CSV و JSON', 'Supports GEDCOM (.ged), CSV & JSON')}
              </p>
              <input
                type="file"
                accept=".json,.csv,.ged,.gedcom"
                onChange={handleFileInput}
                className="hidden"
                id="input-backup-file"
              />
            </label>

            <button
              type="button"
              onClick={handleLoadInitialDataDirectly}
              className="w-full mt-2 py-2 px-2.5 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 rounded-xl text-[11px] font-black text-emerald-800 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
              id="btn-backup-load-direct-initial"
              title={tr('بارگذاری و بازیابی تمام اعضای ثبت شده در initial_data.json', 'تحميل جميع الأعضاء من initial_data.json', 'Load all members from initial_data.json')}
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-700" />
              <span>{tr('بارگذاری اعضا از فایل initial_data.json سرور', 'تحميل الأعضاء من initial_data.json', 'Load from server initial_data.json')}</span>
            </button>
          </div>

          {/* Reset and Delete section */}
          <div className="mt-4 pt-3 border-t border-natural-border space-y-2" id="backup-footer">
            <div className="flex justify-between items-center text-[10px]">
              <span className="font-bold text-natural-sub">{tr('مدیریت اعضا:', 'إدارة الأعضاء:', 'Members:')}</span>
              <span className="text-natural-sub">
                {tr('تعداد اعضا:', 'عدد الأعضاء:', 'Count:')} {fmt(Object.keys(members).length)} {tr('نفر', 'عضو', 'members')}
              </span>
            </div>

            {onDeleteDemoMembers && (
              <button
                type="button"
                onClick={() => {
                  onDeleteDemoMembers();
                  setIsOpen(false);
                }}
                className="w-full py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
                id="btn-backup-delete-demo"
                title={tr('حذف کلیه اعضای پیش‌فرض و نمونه از شجره‌نامه', 'حذف جميع الأعضاء التجريبيين من الشجرة', 'Remove sample/demo members from the tree')}
              >
                <Trash2 className="w-3.5 h-3.5 text-amber-600" />
                <span>{tr('حذف اعضای دمو و نمونه اولیه', 'حذف الأعضاء التجريبيين', 'Clear Demo Members')}</span>
              </button>
            )}

            {confirmAction ? (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                <p className="text-[10.5px] font-bold text-rose-900 leading-relaxed">
                  {confirmAction === 'reset'
                    ? tr(
                        'تمام تغییرات فعلی پاک شده و به شجره‌نامه فرضی اولیه بازگردانی می‌شود. ادامه می‌دهید؟',
                        'سيتم إلغاء التعديلات الحالية واستعادة الشجرة الافتراضية الأولية. هل تريد المتابعة؟',
                        'Current changes will be replaced with the default starter tree. Continue?'
                      )
                    : tr(
                        '⚠️ آیا مطمئن هستید که می‌خواهید تمام اعضای شجره‌نامه را به‌طور کامل پاک کنید؟ این عمل غیرقابل بازگشت است.',
                        '⚠️ هل أنت متأكد من مسح جميع أعضاء الشجرة نهائياً؟ لا يمكن التراجع عن هذا الإجراء.',
                        '⚠️ Permanently clear all tree members? This action cannot be undone.'
                      )}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="flex-1 py-1.5 bg-white border border-natural-border text-natural-dark rounded-lg text-[10px] font-bold cursor-pointer"
                  >
                    {tr('انصراف', 'إلغاء', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmAction === 'reset') onReset();
                      else onClearAll();
                      setConfirmAction(null);
                      setIsOpen(false);
                    }}
                    className="flex-1 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-black cursor-pointer"
                  >
                    {tr('تأیید و اجرا', 'تأكيد التنفيذ', 'Confirm')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction('reset')}
                  className="py-1.5 px-2 bg-natural-footer/40 hover:bg-natural-footer border border-natural-border rounded-xl text-[10px] font-bold text-natural-dark flex items-center justify-center gap-1 transition-all cursor-pointer"
                  id="btn-backup-reset"
                >
                  <RotateCcw className="w-3 h-3 text-primary" />
                  <span>{tr('شجره‌نامه اولیه', 'الشجرة الأولية', 'Reset Sample')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('clear')}
                  className="py-1.5 px-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[10px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer shadow-sm"
                  id="btn-backup-clear-all"
                >
                  <Trash2 className="w-3 h-3 text-rose-600" />
                  <span>{tr('پاکسازی کامل', 'مسح الكل', 'Clear All')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
