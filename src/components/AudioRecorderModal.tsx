/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Mic,
  Square,
  Play,
  Pause,
  Upload,
  Check,
  RotateCcw,
  Music,
  Calendar,
  FileText,
  AlertCircle,
  Radio,
} from 'lucide-react';
import { AudioMemory } from '../types';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedText } from '../utils/nameTransliteration';
import { convertDateToAllCalendars, getCalendarFormattedDate } from '../utils/dateHelper';

interface AudioRecorderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (audio: AudioMemory) => void;
  memberName?: string;
}

export default function AudioRecorderModal({
  isOpen,
  onClose,
  onSave,
  memberName,
}: AudioRecorderModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const localizedMemberName = memberName ? getLocalizedText(memberName, language) : '';

  const [activeTab, setActiveTab] = useState<'upload' | 'record'>('record');

  // Audio state
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [title, setTitle] = useState<string>('');
  const [recordedDate, setRecordedDate] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [fileSize, setFileSize] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);

  // Preview Player state
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle(
        localizedMemberName
          ? tr(`صدای ${localizedMemberName}`, `صوت ${localizedMemberName}`, `Voice of ${localizedMemberName}`)
          : tr('خاطره صوتی', 'ذكرى صوتية', 'Voice Memory')
      );
      const nowIso = new Date().toISOString().split('T')[0];
      const targetCal = language === 'fa' ? 'shamsi' : language === 'ar' ? 'qamari' : 'gregorian';
      const conv = convertDateToAllCalendars('gregorian', nowIso);
      const formattedNow =
        getCalendarFormattedDate(
          targetCal,
          conv[targetCal],
          conv.shamsi,
          conv.qamari,
          conv.gregorian,
          language
        ).formatted ||
        new Date().toLocaleDateString(language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR');
      setRecordedDate(formattedNow);
      setErrorMsg('');
    } else {
      stopRecordingCleanup();
      setAudioUrl('');
      setAudioDuration(0);
      setDescription('');
    }
  }, [isOpen, localizedMemberName, language]);

  useEffect(() => {
    const el = previewAudioRef.current;
    if (!el) return;
    const onTime = () => setPreviewTime(el.currentTime);
    const onEnd = () => {
      setIsPreviewPlaying(false);
      setPreviewTime(0);
    };
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnd);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnd);
    };
  }, [audioUrl]);

  const startRecording = async () => {
    setErrorMsg('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          tr(
            'دستگاه شما از ضبط صدا پشتیبانی نمی‌کند یا دسترسی میکروفون مسدود است.',
            'جهازك لا يدعم تسجيل الصوت أو أن الوصول إلى الميكروفون محظور.',
            'Your device does not support audio recording or microphone access is blocked.'
          )
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

      const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4', ''];
      const supportedMime = mimeTypes.find((m) => m === '' || MediaRecorder.isTypeSupported(m)) || '';

      const recorder = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });

        const sizeInKB = Math.round(blob.size / 1024);
        setFileSize(`${sizeInKB} KB`);

        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          setAudioUrl(base64);
        };
        reader.readAsDataURL(blob);

        setAudioDuration(recordingSeconds);
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      console.warn('Microphone access unavailable or denied:', err?.message || err);
      const isDenied =
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError' ||
        (typeof err?.message === 'string' &&
          (err.message.toLowerCase().includes('permission') || err.message.toLowerCase().includes('denied')));

      if (isDenied) {
        setErrorMsg(
          tr(
            'دسترسی به میکروفون توسط کاربر یا مرورگر مجاز نشد. لطفاً اجازه دسترسی را در نوار آدرس صادر فرمایید یا فایل صوتی بارگذاری کنید.',
            'لم يتم السماح بالوصول إلى الميكروفون. يرجى تفعيل الإذن من شريط العنوان أو رفع ملف صوتي.',
            'Microphone permission was denied. Please allow access in your browser bar or upload an audio file.'
          )
        );
      } else {
        setErrorMsg(
          err?.message ||
            tr(
              'امکان دسترسی به میکروفون وجود ندارد.',
              'يتعذر الوصول إلى الميكروفون.',
              'Unable to access the microphone.'
            )
        );
      }
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const stopRecordingCleanup = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('audio/') && !file.name.match(/\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i)) {
      setErrorMsg(
        tr(
          'لطفاً یک فایل صوتی معتبر (MP3، WAV، M4A، OGG یا AAC) انتخاب کنید.',
          'يرجى اختيار ملف صوتي صالح (MP3 أو WAV أو M4A أو OGG أو AAC).',
          'Please select a valid audio file (MP3, WAV, M4A, OGG, or AAC).'
        )
      );
      return;
    }

    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
    setFileSize(`${sizeMB} MB`);

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setAudioUrl(dataUrl);

      const tempAudio = new Audio(dataUrl);
      tempAudio.onloadedmetadata = () => {
        setAudioDuration(Math.round(tempAudio.duration));
      };

      if (!title) {
        setTitle(file.name.replace(/\.[^/.]+$/, ''));
      }
    };
    reader.onerror = () => {
      setErrorMsg(
        tr('خطا در بارگذاری فایل صوتی.', 'حدث خطأ أثناء تحميل الملف الصوتي.', 'Error loading audio file.')
      );
    };
    reader.readAsDataURL(file);
  };

  const togglePreviewPlay = () => {
    if (!previewAudioRef.current) return;
    if (isPreviewPlaying) {
      previewAudioRef.current.pause();
      setIsPreviewPlaying(false);
    } else {
      previewAudioRef.current.play();
      setIsPreviewPlaying(true);
    }
  };

  const handleSave = () => {
    if (!audioUrl) {
      setErrorMsg(
        tr(
          'لطفاً ابتدا یک صدا ضبط کرده یا فایل صوتی بارگذاری کنید.',
          'يرجى تسجيل صوت أو رفع ملف صوتي أولاً.',
          'Please record audio or upload an audio file first.'
        )
      );
      return;
    }

    const fallbackTitle = localizedMemberName
      ? tr(`صدای ${localizedMemberName}`, `صوت ${localizedMemberName}`, `Voice of ${localizedMemberName}`)
      : tr('خاطره صوتی', 'ذكرى صوتية', 'Voice Memory');
    const finalTitle = title.trim() || fallbackTitle;

    const newAudio: AudioMemory = {
      id: `audio_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title: finalTitle,
      url: audioUrl,
      duration: audioDuration,
      recordedDate: recordedDate.trim() || undefined,
      description: description.trim() || undefined,
      fileSize: fileSize || undefined,
    };

    onSave(newAudio);
    onClose();
  };

  const formatTimer = (totalSecs: number) => {
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    return formatLocalizedDigits(`${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`, language);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      dir={dir}
    >
      <div className="bg-white border border-natural-border rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-natural-border/80 flex items-center justify-between bg-natural-footer/30">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <Mic className="w-5 h-5" />
            </div>
            <div className={isRtl ? 'text-right' : 'text-left'}>
              <h3 className="text-base font-extrabold text-natural-dark">
                {tr('ثبت و بارگذاری فایل صوتی / خاطره', 'تسجيل ورفع ملف صوتي / ذكرى', 'Record or Upload Voice Memory')}
              </h3>
              {localizedMemberName && (
                <p className="text-xs text-natural-sub mt-0.5">
                  {tr('برای:', 'لـ:', 'For:')}{' '}
                  <span className="font-bold text-natural-dark">{localizedMemberName}</span>
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-natural-footer hover:bg-natural-border/50 text-natural-sub hover:text-natural-dark flex items-center justify-center transition-colors cursor-pointer"
            aria-label={tr('بستن', 'إغلاق', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector Tabs */}
        <div className="p-4 border-b border-natural-border/60 bg-natural-footer/10 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('record');
              setErrorMsg('');
            }}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'record'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-white text-natural-sub hover:text-natural-dark border border-natural-border/60'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>{tr('ضبط مستقیم صدا با میکروفون', 'تسجيل مباشر بالميكروفون', 'Direct Microphone Recording')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('upload');
              setErrorMsg('');
            }}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'upload'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-white text-natural-sub hover:text-natural-dark border border-natural-border/60'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>{tr('بارگذاری فایل صوتی (MP3/WAV)', 'رفع ملف صوتي (MP3/WAV)', 'Upload Audio File (MP3/WAV)')}</span>
          </button>
        </div>

        {/* Content Body */}
        <div className={`p-5 overflow-y-auto space-y-4 ${isRtl ? 'text-right' : 'text-left'} flex-1`}>
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB 1: Live Voice Recording */}
          {activeTab === 'record' && (
            <div className="bg-natural-footer/20 border border-natural-border/60 rounded-2xl p-5 text-center space-y-4">
              {!audioUrl ? (
                <div className="space-y-4">
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <div
                      className={`w-20 h-20 rounded-full flex items-center justify-center transition-all ${
                        isRecording
                          ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/30 animate-pulse scale-105'
                          : 'bg-primary/10 text-primary'
                      }`}
                    >
                      {isRecording ? <Radio className="w-10 h-10 animate-spin" /> : <Mic className="w-9 h-9" />}
                    </div>

                    <span className="text-2xl font-mono font-black text-natural-dark" dir="ltr">
                      {formatTimer(recordingSeconds)}
                    </span>
                    <span className="text-xs text-natural-sub">
                      {isRecording
                        ? tr('در حال ضبط صدا... دکمه توقف را بزنید', 'جارٍ التسجيل... اضغط على إيقاف عند الانتهاء', 'Recording audio... tap Stop when finished')
                        : tr('برای شروع دکمه زیر را لمس کنید', 'اضغط على الزر أدناه لبدء التسجيل', 'Tap the button below to start recording')}
                    </span>
                  </div>

                  <div className="flex justify-center gap-3">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="px-6 py-3 bg-primary hover:bg-primary/90 text-white rounded-2xl text-xs font-black shadow-md flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
                        id="btn-start-record-audio"
                      >
                        <Mic className="w-4 h-4" />
                        <span>{tr('شروع ضبط صدا', 'بدء التسجيل', 'Start Recording')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="px-6 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl text-xs font-black shadow-md flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
                        id="btn-stop-record-audio"
                      >
                        <Square className="w-4 h-4 fill-white" />
                        <span>{tr('توقف و پایان ضبط', 'إيقاف وإنهاء التسجيل', 'Stop Recording')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-3 bg-white rounded-xl border border-natural-border shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-natural-dark">
                        {tr('صدای ضبط شده آماده است', 'التسجيل الصوتي جاهز', 'Recorded audio is ready')}
                      </span>
                      <span className="text-[11px] font-mono text-natural-sub">
                        {tr('مدت زمان:', 'المدة:', 'Duration:')} {formatTimer(audioDuration)}
                      </span>
                    </div>

                    <audio ref={previewAudioRef} src={audioUrl} preload="metadata" />

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={togglePreviewPlay}
                        className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shadow-xs cursor-pointer active:scale-95"
                      >
                        {isPreviewPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
                      </button>

                      <div className={`flex-1 ${isRtl ? 'text-right' : 'text-left'}`}>
                        <div className="w-full bg-natural-footer h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-primary h-full transition-all"
                            style={{ width: `${audioDuration > 0 ? (previewTime / audioDuration) * 100 : 0}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-natural-sub mt-1 block" dir="ltr">
                          {formatTimer(Math.floor(previewTime))} / {formatTimer(audioDuration)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setAudioUrl('');
                          setAudioDuration(0);
                          setIsPreviewPlaying(false);
                        }}
                        className="p-2 text-natural-sub hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                        title={tr('ضبط مجدد', 'إعادة التسجيل', 'Record Again')}
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Upload Audio File */}
          {activeTab === 'upload' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
                onChange={handleFileUpload}
                className="hidden"
              />

              {!audioUrl ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-natural-border hover:border-primary rounded-2xl p-6 text-center cursor-pointer bg-natural-footer/20 hover:bg-natural-footer/40 transition-all space-y-2"
                >
                  <div className="w-12 h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-natural-dark block">
                      {tr(
                        'برای انتخاب فایل صوتی کلیک کنید یا آن را به اینجا بکشید',
                        'انقر لاختيار ملف صوتي أو اسحبه إلى هنا',
                        'Click to choose an audio file or drag it here'
                      )}
                    </span>
                    <span className="text-[11px] text-natural-sub mt-1 block">
                      {tr(
                        'پشتیبانی از فرمت‌های MP3, WAV, M4A, OGG, AAC',
                        'يدعم صيغ MP3 و WAV و M4A و OGG و AAC',
                        'Supports MP3, WAV, M4A, OGG, and AAC formats'
                      )}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-white rounded-xl border border-natural-border shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-natural-dark truncate max-w-[200px]">{title}</span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[11px] text-primary font-bold hover:underline cursor-pointer"
                    >
                      {tr('تغییر فایل', 'تغيير الملف', 'Change File')}
                    </button>
                  </div>

                  <audio ref={previewAudioRef} src={audioUrl} preload="metadata" />

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={togglePreviewPlay}
                      className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shadow-xs cursor-pointer active:scale-95"
                    >
                      {isPreviewPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
                    </button>

                    <div className={`flex-1 ${isRtl ? 'text-right' : 'text-left'}`}>
                      <div className="w-full bg-natural-footer h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-primary h-full transition-all"
                          style={{ width: `${audioDuration > 0 ? (previewTime / audioDuration) * 100 : 0}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-mono text-natural-sub mt-1 block" dir="ltr">
                        {formatTimer(Math.floor(previewTime))} / {formatTimer(audioDuration)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Details Form: Title, Date, Description */}
          <div className="space-y-3 pt-2 border-t border-natural-border/60">
            <div>
              <label className="text-xs font-bold text-natural-sub mb-1 flex items-center gap-1">
                <Music className="w-3.5 h-3.5 text-primary" />
                <span>{tr('عنوان فایل صوتی / خاطره:', 'عنوان الملف الصوتي / الذكرى:', 'Audio / Memory Title:')}</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tr('مثال: صدای پدربزرگ در نوروز ۱۳۸۵ یا خاطره سفر', 'مثال: صوت الجد في العيد أو ذكرى عائلية', 'e.g., Grandfather’s voice message or family story')}
                className="w-full px-3.5 py-2 border border-natural-border rounded-xl text-xs bg-white text-natural-dark focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-natural-sub mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                <span>{tr('تاریخ یا سال ضبط:', 'تاريخ أو سنة التسجيل:', 'Recording Date or Year:')}</span>
              </label>
              <input
                type="text"
                value={recordedDate}
                onChange={(e) => setRecordedDate(e.target.value)}
                placeholder={tr('مثال: ۱۳۸۵/۰۱/۰۵ یا سال ۱۳۷۲', 'مثال: ١٤٤٥/٠١/٠٥ أو سنة ١٩٩٥', 'e.g., 2006/03/25 or 1995')}
                className="w-full px-3.5 py-2 border border-natural-border rounded-xl text-xs bg-white text-natural-dark focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-natural-sub mb-1 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-primary" />
                <span>{tr('توضیحات و یادداشت‌ها:', 'الملاحظات والتفاصيل:', 'Notes & Transcript:')}</span>
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={tr('متن گفتگو، پندها، یا رویدادی که در این صوت ذکر شده است...', 'نص الحديث أو الوصايا أو المناسبة المذكورة في الصوت...', 'Summary of conversation, advice, or event...')}
                className="w-full px-3.5 py-2 border border-natural-border rounded-xl text-xs bg-white text-natural-dark focus:ring-2 focus:ring-primary focus:outline-none resize-none"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-natural-border/80 bg-natural-footer/30 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-natural-text hover:bg-natural-footer text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            {tr('انصراف', 'إلغاء', 'Cancel')}
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={!audioUrl}
            className={`px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-xs ${
              audioUrl
                ? 'bg-primary hover:bg-primary/90 text-white cursor-pointer active:scale-95'
                : 'bg-natural-border text-natural-sub cursor-not-allowed opacity-60'
            }`}
            id="btn-save-audio-modal"
          >
            <Check className="w-4 h-4" />
            <span>{tr('ذخیره فایل صوتی', 'حفظ الملف الصوتي', 'Save Audio')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
