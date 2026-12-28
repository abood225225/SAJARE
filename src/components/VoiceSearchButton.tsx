/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

interface VoiceSearchButtonProps {
  onSearchResult: (spokenText: string) => void;
  className?: string;
  placeholderText?: string;
  size?: 'sm' | 'md' | 'lg';
}

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export default function VoiceSearchButton({
  onSearchResult,
  className = '',
  placeholderText,
  size = 'md',
}: VoiceSearchButtonProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const effectivePlaceholder =
    placeholderText ||
    tr(
      'اسمی که می‌خواهید جستجو شود را بگویید...',
      'انطق الاسم الذي تريد البحث عنه...',
      'Speak the name you want to search for...'
    );

  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [transcript, setTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechSupported(false);
    }
  }, []);

  const startListeningSession = () => {
    setErrorMessage(null);
    setTranscript('');
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechSupported(false);
      setErrorMessage(
        tr(
          'مرورگر شما از جستجوی صوتی پشتیبانی نمی‌کند.',
          'متصفحك لا يدعم البحث الصوتي.',
          'Your browser does not support voice search.'
        )
      );
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = language === 'ar' ? 'ar-SA' : language === 'en' ? 'en-US' : 'fa-IR';
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let currentTranscript = '';
        for (let i = 0; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }
        setTranscript(currentTranscript);

        // Real-time search update as user speaks (interim and final)
        const cleanText = currentTranscript.trim();
        if (cleanText) {
          onSearchResult(cleanText);
        }
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        if (event.error === 'not-allowed') {
          setErrorMessage(
            tr(
              'دسترسی به میکروفون توسط مرورگر مسدود شده است.',
              'تم حظر الوصول إلى الميكروفون من قبل المتصفح.',
              'Microphone access is blocked by the browser.'
            )
          );
        } else if (event.error === 'no-speech') {
          setErrorMessage(
            tr(
              'صدایی شنیده نشد. دوباره تلاش کنید.',
              'لم يتم سماع أي صوت. حاول مرة أخرى.',
              'No speech detected. Please try again.'
            )
          );
        } else {
          setErrorMessage(
            tr('خطا در تشخیص صدا.', 'حدث خطأ في التعرف على الصوت.', 'Speech recognition error.')
          );
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('Failed to start speech recognition:', err);
      setIsListening(false);
      setErrorMessage(
        tr('خطا در اجرای جستجوی صوتی.', 'تعذر بدء البحث الصوتي.', 'Failed to start voice search.')
      );
    }
  };

  const requestMicPermissionAndStart = async () => {
    setShowPermissionModal(false);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Release stream tracks immediately as speech recognition manages its audio
        stream.getTracks().forEach((track) => track.stop());
      }
      startListeningSession();
    } catch (err) {
      console.warn('Microphone permission denied or error:', err);
      setErrorMessage(
        tr(
          'برای جستجوی صوتی باید دسترسی به میکروفون را تأیید کنید.',
          'يجب السماح بالوصول إلى الميكروفون لاستخدام البحث الصوتي.',
          'Please allow microphone access to use voice search.'
        )
      );
    }
  };

  const handleMicClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
      }
      setIsListening(false);
    } else {
      // Prompt user with permission dialog first
      setShowPermissionModal(true);
    }
  };

  const iconSizes = {
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  };

  const btnPaddings = {
    sm: 'p-1',
    md: 'p-1.5',
    lg: 'p-2',
  };

  if (!speechSupported) {
    return (
      <button
        type="button"
        disabled
        title={tr(
          'جستجوی صوتی در این مرورگر پشتیبانی نمی‌شود',
          'البحث الصوتي غير مدعوم في هذا المتصفح',
          'Voice search is not supported in this browser'
        )}
        className={`opacity-40 text-natural-sub cursor-not-allowed ${btnPaddings[size]} ${className}`}
      >
        <MicOff className={iconSizes[size]} />
      </button>
    );
  }

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleMicClick}
        title={
          isListening
            ? tr('در حال شنیدن... جهت توقف کلیک کنید', 'جارٍ الاستماع... انقر للإيقاف', 'Listening... click to stop')
            : tr('جستجوی صوتی با گفتن اسم', 'البحث الصوتي بنطق الاسم', 'Voice Search')
        }
        className={`rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
          isListening
            ? 'bg-rose-500 text-white animate-pulse shadow-md ring-2 ring-rose-400/50'
            : 'hover:bg-primary/10 text-natural-sub hover:text-primary active:scale-95'
        } ${btnPaddings[size]} ${className}`}
        id="voice-search-mic-btn"
      >
        {isListening ? (
          <>
            <Mic className={`${iconSizes[size]} animate-bounce`} />
            <span className="text-[10px] font-bold hidden sm:inline">
              {tr('در حال ضبط...', 'جارٍ التسجيل...', 'Listening...')}
            </span>
          </>
        ) : (
          <Mic className={iconSizes[size]} />
        )}
      </button>

      {/* Permission Request Modal */}
      {showPermissionModal && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div
            className={`bg-white rounded-2xl p-5 max-w-sm w-full border border-natural-border shadow-2xl ${
              isRtl ? 'text-right' : 'text-left'
            } space-y-4`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-natural-border/60 pb-3">
              <div className="flex items-center gap-2 text-emerald-800 font-black text-sm">
                <div className="p-2 bg-emerald-100 rounded-xl text-emerald-700">
                  <Mic className="w-5 h-5" />
                </div>
                <span>
                  {tr('درخواست دسترسی به میکروفون', 'طلب الإذن للميكروفون', 'Microphone Permission')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPermissionModal(false)}
                className="text-natural-sub hover:text-natural-dark p-1 rounded-lg hover:bg-natural-footer/50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-natural-dark leading-relaxed font-medium">
              {tr(
                'برای استفاده از جستجوی صوتی و انتخاب اسامی با گفتن نام، نیاز به مجوز دسترسی به میکروفون دستگاه شما است.',
                'لاستخدام البحث الصوتي ونطق الأسماء للبحث، يلزم السماح بالوصول إلى ميكروفون جهازك.',
                'To use voice search and speak names to search, the app needs access to your device microphone.'
              )}
            </p>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {tr(
                  'پس از کلیک روی «تأیید»، در پیغامی که بالای مرورگر ظاهر می‌شود گزینه «Allow» یا «اجازه دادن» را انتخاب کنید.',
                  'بعد النقر على «موافق»، اختر «Allow» أو «سماح» في نافذة المتصفح.',
                  'After clicking Confirm, choose "Allow" in your browser prompt.'
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={requestMicPermissionAndStart}
                className="flex-1 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{tr('تأیید و شروع ضبط', 'موافق وبدء التسجيل', 'Confirm & Listen')}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPermissionModal(false)}
                className="py-2.5 px-4 bg-natural-footer/80 hover:bg-natural-footer text-natural-dark rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                {tr('انصراف', 'إلغاء', 'Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Listening Popup status tooltip */}
      {isListening && (
        <div
          dir={dir}
          className={`absolute top-full mt-2 ${
            isRtl ? 'left-0' : 'right-0'
          } z-50 bg-slate-900/95 text-white text-xs p-3 rounded-2xl shadow-2xl w-68 border border-amber-400/40 animate-in fade-in slide-in-from-top-2 backdrop-blur-md`}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-rose-400 font-bold text-[11px]">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
              <span>{tr('جستجوی همزمان زنده...', 'بحث صوتي مباشر...', 'Live Voice Search...')}</span>
            </div>
            <span className="text-[9px] px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 rounded-md font-bold">
              {tr('زنده', 'مباشر', 'Live')}
            </span>
          </div>
          <p className="text-[11px] text-amber-100 font-medium min-h-[1.75rem] bg-white/10 p-2 rounded-xl leading-relaxed border border-white/10">
            {transcript || effectivePlaceholder}
          </p>
          <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-white/10 text-[9px] text-gray-300">
            <span>{tr('نتایج بلافاصله فیلتر می‌شوند', 'تصفية النتائج فورياً', 'Results filter live')}</span>
            <button
              type="button"
              onClick={() => {
                if (recognitionRef.current) {
                  try {
                    recognitionRef.current.stop();
                  } catch (e) {}
                }
                setIsListening(false);
              }}
              className="text-amber-300 hover:underline cursor-pointer font-bold"
            >
              {tr('اتمام ضبط', 'إيقاف', 'Stop')}
            </button>
          </div>
        </div>
      )}

      {/* Error message toast */}
      {errorMessage && (
        <div
          dir={dir}
          className={`absolute top-full mt-2 ${
            isRtl ? 'left-0' : 'right-0'
          } z-50 bg-rose-900 text-rose-100 text-[11px] p-2.5 rounded-xl shadow-lg w-60 border border-rose-700 leading-relaxed flex items-center justify-between gap-2`}
        >
          <span>{errorMessage}</span>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-white/80 hover:text-white p-0.5 rounded cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
