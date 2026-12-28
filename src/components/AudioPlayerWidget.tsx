/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  Download,
  Calendar,
  User,
  Music,
  Lock,
} from 'lucide-react';
import { AudioMemory, FamilyMember } from '../types';
import { getAvatarConfig } from '../utils/layout';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedText,
} from '../utils/nameTransliteration';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getMaskedRelativeLabel,
  isMotherWithOutsideSpouse,
} from '../utils/genderPrivacy';

interface AudioPlayerWidgetProps {
  key?: React.Key;
  audio: AudioMemory;
  member?: FamilyMember;
  allMembers?: Record<string, FamilyMember>;
  onSelectMember?: (memberId: string) => void;
  onDelete?: (audioId: string) => void;
  variant?: 'compact' | 'card' | 'hero';
  autoPlay?: boolean;
}

export default function AudioPlayerWidget({
  audio,
  member,
  allMembers,
  onSelectMember,
  onDelete,
  variant = 'card',
  autoPlay = false,
}: AudioPlayerWidgetProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(String(val), language);
  const isPrivacyUnlocked = useGenderPrivacyUnlocked();
  const isLockedFemale = Boolean(member && isFemaleMemberLocked(member, allMembers, isPrivacyUnlocked));
  const maskedLadyLabel = member
    ? getMaskedRelativeLabel(
        allMembers && isMotherWithOutsideSpouse(member, allMembers) ? 'mother' : 'lady',
        language,
        true
      )
    : '';
  const memberLoc = member
    ? isLockedFemale
      ? { firstName: maskedLadyLabel, lastName: '' }
      : getLocalizedMemberFirstLast(member, language)
    : null;
  const father = member?.fatherId && allMembers ? allMembers[member.fatherId] : null;
  const fatherLoc =
    father && !isFemaleMemberLocked(father, allMembers, isPrivacyUnlocked)
      ? getLocalizedMemberFirstLast(father, language)
      : null;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(audio.duration || 0);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    const onTimeUpdate = () => setCurrentTime(el.currentTime);
    const onLoadedMetadata = () => {
      setDuration(el.duration || audio.duration || 0);
      setIsLoaded(true);
    };
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('loadedmetadata', onLoadedMetadata);
    el.addEventListener('ended', onEnded);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);

    return () => {
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('loadedmetadata', onLoadedMetadata);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
    };
  }, [audio]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch((err) => {
        console.warn('Audio play prevented:', err);
      });
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    setCurrentTime(time);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    audioRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (audioRef.current) {
      audioRef.current.volume = val;
      audioRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
  };

  const cyclePlaybackRate = () => {
    const rates = [1, 1.25, 1.5, 2];
    const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length;
    const nextRate = rates[nextIdx];
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const restartAudio = () => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = 0;
    setCurrentTime(0);
    if (!isPlaying) {
      audioRef.current.play();
    }
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return fmt('00:00');
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    const mStr = m.toString().padStart(2, '0');
    const sStr = s.toString().padStart(2, '0');
    return fmt(`${mStr}:${sStr}`);
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const localizedAudioTitle = getLocalizedText(audio.title, language);
  const localizedAudioDesc = getLocalizedText(audio.description, language);

  if (variant === 'compact') {
    return (
      <div
        className={`bg-white/90 border border-natural-border rounded-xl p-2.5 flex items-center justify-between gap-3 shadow-2xs ${
          isRtl ? 'text-right' : 'text-left'
        }`}
        dir={dir}
      >
        <audio ref={audioRef} src={audio.url} preload="metadata" />
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={togglePlay}
            className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center shrink-0 hover:bg-primary/90 transition-transform active:scale-95 shadow-xs cursor-pointer"
            title={isPlaying ? tr('توقف', 'إيقاف مؤقت', 'Pause') : tr('پخش', 'تشغيل', 'Play')}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white mr-0.5" />}
          </button>
          <div className="min-w-0 flex-1">
            <span className="text-xs font-bold text-natural-dark block truncate">{localizedAudioTitle}</span>
            <div className="flex items-center gap-2 text-[10px] text-natural-sub">
              <span>
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
              {audio.recordedDate && <span>• {fmt(audio.recordedDate)}</span>}
            </div>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={duration || 100}
          step={0.1}
          value={currentTime}
          onChange={handleSeek}
          className="w-24 sm:w-32 h-1.5 bg-natural-footer/80 rounded-lg appearance-none cursor-pointer accent-primary"
        />
      </div>
    );
  }

  const avatarCfg =
    member && memberLoc
      ? getAvatarConfig(
          isLockedFemale ? '🔒' : memberLoc.firstName || member.firstName,
          isLockedFemale ? '' : memberLoc.lastName || member.lastName,
          member.gender
        )
      : null;

  return (
    <div
      className={`bg-white border border-natural-border hover:border-primary/40 rounded-2xl p-4 shadow-2xs hover:shadow-md transition-all duration-300 space-y-3.5 ${
        isRtl ? 'text-right' : 'text-left'
      } relative overflow-hidden`}
      dir={dir}
      id={`audio-card-${audio.id}`}
    >
      <audio ref={audioRef} src={audio.url} preload="metadata" />

      {/* Top Header: Member Info & Title */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {member && memberLoc && (
            <button
              type="button"
              onClick={() => onSelectMember && onSelectMember(member.id)}
              className="relative w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs group overflow-hidden cursor-pointer"
              style={{ background: avatarCfg?.bgGradient || '#7D8461' }}
              title={tr(
                `مشاهده شجره‌نامه ${memberLoc.firstName} ${memberLoc.lastName}`,
                `عرض ملف ${memberLoc.firstName} ${memberLoc.lastName}`,
                `View profile of ${memberLoc.firstName} ${memberLoc.lastName}`
              )}
            >
              {isLockedFemale ? (
                <Lock className="w-4 h-4 text-white" />
              ) : member.avatar ? (
                <img src={member.avatar} alt={memberLoc.firstName} className="w-full h-full object-cover rounded-xl" />
              ) : (
                <span className="text-white text-xs font-black font-display">{avatarCfg?.initials}</span>
              )}
              <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-xl">
                <User className="w-4 h-4 text-white" />
              </div>
            </button>
          )}

          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-extrabold text-natural-dark truncate flex items-center gap-1.5">
              <Music className="w-4 h-4 text-primary shrink-0" />
              <span className="truncate">{localizedAudioTitle}</span>
            </h4>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-natural-sub mt-0.5">
              {member && memberLoc && (
                <span
                  onClick={() => onSelectMember && onSelectMember(member.id)}
                  className="font-bold text-natural-text hover:text-primary transition-colors cursor-pointer"
                >
                  {memberLoc.firstName} {memberLoc.lastName}
                  {fatherLoc?.firstName
                    ? tr(
                        ` (فرزند: ${fatherLoc.firstName})`,
                        ` (نجل: ${fatherLoc.firstName})`,
                        ` (Child of ${fatherLoc.firstName})`
                      )
                    : ''}
                </span>
              )}
              {audio.recordedDate && (
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-natural-sub/80" />
                  <span>{fmt(audio.recordedDate)}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action badges */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={cyclePlaybackRate}
            className="px-2 py-1 bg-natural-footer hover:bg-natural-border/50 text-natural-sub hover:text-natural-dark text-[10px] font-black rounded-lg border border-natural-border/50 transition-colors cursor-pointer"
            title={tr('سرعت پخش صدا', 'سرعة التشغيل', 'Playback Speed')}
          >
            {fmt(playbackRate)}x
          </button>

          {audio.url && (
            <a
              href={audio.url}
              download={`${audio.title || 'voice-memory'}.mp3`}
              className="p-1.5 bg-natural-footer hover:bg-natural-border/50 text-natural-sub hover:text-primary rounded-lg border border-natural-border/50 transition-colors cursor-pointer"
              title={tr('دانلود فایل صوتی', 'تنزيل الملف الصوتي', 'Download Audio File')}
            >
              <Download className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Description / Note if available */}
      {localizedAudioDesc && (
        <p className="text-xs text-natural-sub/90 bg-natural-footer/30 p-2.5 rounded-xl border border-natural-border/40 leading-relaxed">
          {localizedAudioDesc}
        </p>
      )}

      {/* Animated Waveform & Visualizer bars */}
      <div className="flex items-center gap-1 h-6 px-1 justify-center opacity-85">
        {[40, 70, 25, 90, 60, 30, 80, 50, 100, 45, 65, 85, 35, 75, 55, 95, 30, 60, 80, 40, 70, 50, 90, 65].map((height, i) => {
          const isPassed = (i / 24) * 100 <= progressPercent;
          return (
            <div
              key={i}
              className={`w-1 rounded-full transition-all duration-150 ${
                isPassed ? 'bg-primary' : 'bg-natural-border/60'
              } ${isPlaying ? 'animate-pulse' : ''}`}
              style={{
                height: isPlaying
                  ? `${Math.max(20, height * (0.6 + Math.sin(currentTime * 4 + i) * 0.4))}%`
                  : `${height * 0.5}%`,
              }}
            />
          );
        })}
      </div>

      {/* Scrubber Progress Slider */}
      <div className="space-y-1">
        <input
          type="range"
          min={0}
          max={duration || 100}
          step={0.1}
          value={currentTime}
          onChange={handleSeek}
          className="w-full h-1.5 bg-natural-footer/90 rounded-lg appearance-none cursor-pointer accent-primary"
        />
        <div className="flex justify-between items-center text-[10.5px] font-mono text-natural-sub">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Playback Controls Bar */}
      <div className="flex items-center justify-between gap-3 pt-1 border-t border-natural-border/50">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            className="w-10 h-10 rounded-xl bg-primary hover:bg-primary/90 text-white flex items-center justify-center shadow-xs active:scale-95 transition-all cursor-pointer"
            id={`btn-play-audio-${audio.id}`}
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-white" /> : <Play className="w-5 h-5 fill-white mr-0.5" />}
          </button>

          <button
            type="button"
            onClick={restartAudio}
            className="p-2 text-natural-sub hover:text-natural-dark hover:bg-natural-footer rounded-lg transition-colors cursor-pointer"
            title={tr('پخش مجدد از ابتدا', 'إعادة التشغيل من البداية', 'Restart from Beginning')}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Volume Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            className="p-1.5 text-natural-sub hover:text-natural-dark rounded-lg transition-colors cursor-pointer"
            title={isMuted ? tr('وصل صدا', 'إلغاء كتم الصوت', 'Unmute') : tr('قطع صدا', 'كتم الصوت', 'Mute')}
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="w-4 h-4 text-rose-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-natural-sub" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : volume}
            onChange={handleVolumeChange}
            className="w-16 h-1 bg-natural-footer rounded-lg appearance-none cursor-pointer accent-primary"
            title={tr('میزان صدا', 'مستوى الصوت', 'Volume')}
          />
        </div>
      </div>
    </div>
  );
}
