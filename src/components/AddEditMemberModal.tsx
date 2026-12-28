/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { FamilyMember, Gender, IdentityDocument, AudioMemory, VideoMemory } from '../types';
import { X, Save, User, Calendar, MapPin, Briefcase, Phone, Mail, HelpCircle, Camera, Trash2, FileText, Plus, Heart, Mic, Music, Film, Video, Globe, Sun, ArrowLeftRight, CalendarCheck, GitBranch, Send, Users, UserCheck, UserX, Sparkles, Upload, CheckCircle2 } from 'lucide-react';
import WebcamModal from './WebcamModal';
import DocumentCaptureModal from './DocumentCaptureModal';
import AudioRecorderModal from './AudioRecorderModal';
import AudioPlayerWidget from './AudioPlayerWidget';
import VideoCaptureModal from './VideoCaptureModal';
import VideoPlayerWidget from './VideoPlayerWidget';
import LiveTreeSchematicPreview from './LiveTreeSchematicPreview';
import ErrorBoundary from './ErrorBoundary';
import IslamicDeathIcon from './IslamicDeathIcon';
import { convertDateToAllCalendars, CalendarType } from '../utils/dateHelper';
import { useLanguage } from '../utils/i18n';
import { getLocalizedMemberFullName, getLocalizedText, formatLocalizedDigits, matchesMemberLocalizedQuery } from '../utils/nameTransliteration';
import { optimizeUploadedImageFile, optimizeUploadedPortrait } from '../utils/imageOptimizer';
import { getSpouseRelationStatus } from '../utils/spouseStatus';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
  getMaskedRelativeLabel,
} from '../utils/genderPrivacy';

interface AddEditMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    member: FamilyMember,
    relativeConnection?: { memberId: string; type: 'father' | 'mother' | 'spouse' | 'child' },
    extraMembersToCreate?: FamilyMember[],
    proposalMeta?: { authorName?: string; authorMemberId?: string; clientNote?: string },
    childSeparationUpdates?: Record<string, boolean | string>
  ) => void;
  allMembers: Record<string, FamilyMember>;
  editMember: FamilyMember | null; // If set, we are in Edit Mode
  relativeOf: { memberId: string; type: 'father' | 'mother' | 'spouse' | 'child' } | null; // If set, we are adding a relative
  isAuthenticated?: boolean;
}

export default function AddEditMemberModal({
  isOpen,
  onClose,
  onSave,
  allMembers,
  editMember,
  relativeOf,
  isAuthenticated = false,
}: AddEditMemberModalProps) {
  const { language, dir, isRtl, t, tr } = useLanguage();
  const fmtDigits = (v: string | number) => formatLocalizedDigits(v, language);
  const isGenderUnlocked = useGenderPrivacyUnlocked();
  const [formError, setFormError] = useState('');
  // Form States
  const [firstName, setFirstName] = useState('');
  const [officialName, setOfficialName] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstNameEn, setFirstNameEn] = useState('');
  const [lastNameEn, setLastNameEn] = useState('');
  const [firstNameAr, setFirstNameAr] = useState('');
  const [lastNameAr, setLastNameAr] = useState('');
  const [showMultilingualNames, setShowMultilingualNames] = useState(false);
  const [gender, setGender] = useState<Gender>('male');
  const [isDeceased, setIsDeceased] = useState(false);
  const [isRoot, setIsRoot] = useState(false);
  const [birthDate, setBirthDate] = useState('');
  const [deathDate, setDeathDate] = useState('');

  // Multi-calendar date states (Shamsi, Qamari, Gregorian)
  const [birthCalendarType, setBirthCalendarType] = useState<CalendarType>('shamsi');
  const [birthDateShamsi, setBirthDateShamsi] = useState('');
  const [birthDateQamari, setBirthDateQamari] = useState('');
  const [birthDateGregorian, setBirthDateGregorian] = useState('');
  const [showAllBirthCalendars, setShowAllBirthCalendars] = useState(false);

  const [deathCalendarType, setDeathCalendarType] = useState<CalendarType>('shamsi');
  const [deathDateShamsi, setDeathDateShamsi] = useState('');
  const [deathDateQamari, setDeathDateQamari] = useState('');
  const [deathDateGregorian, setDeathDateGregorian] = useState('');
  const [showAllDeathCalendars, setShowAllDeathCalendars] = useState(false);

  const [birthPlace, setBirthPlace] = useState('');
  const [deathPlace, setDeathPlace] = useState('');
  const [currentResidence, setCurrentResidence] = useState('');
  const [occupation, setOccupation] = useState('');
  const [bio, setBio] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [clan, setClan] = useState('');
  const [avatar, setAvatar] = useState('');
  const [avatarOptNote, setAvatarOptNote] = useState('');
  const [isOptimizingAvatar, setIsOptimizingAvatar] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<IdentityDocument[]>([]);
  const [audioMemories, setAudioMemories] = useState<AudioMemory[]>([]);
  const [videoMemories, setVideoMemories] = useState<VideoMemory[]>([]);
  const [isWebcamOpen, setIsWebcamOpen] = useState(false);
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [isAudioModalOpen, setIsAudioModalOpen] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  const handleDirectAvatarFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setIsOptimizingAvatar(true);
    try {
      const opt = await optimizeUploadedImageFile(file, {
        maxDimension: 640,
        maxSizeKB: 55,
      });
      setAvatar(opt.dataUrl);
      const kb = Math.max(1, Math.round(opt.optimizedBytes / 1024));
      setAvatarOptNote(
        opt.width > 0
          ? `${fmtDigits(opt.width)}×${fmtDigits(opt.height)} · ${fmtDigits(kb)} KB`
          : `${fmtDigits(kb)} KB`
      );
    } finally {
      setIsOptimizingAvatar(false);
    }
  };

  // Relationship dropdown & custom entry states
  const [fatherId, setFatherId] = useState('');
  const [motherId, setMotherId] = useState('');
  const [spouseId, setSpouseId] = useState('');
  const [spouseIds, setSpouseIds] = useState<string[]>([]);
  const [divorcedSpouseIds, setDivorcedSpouseIds] = useState<string[]>([]);
  const [isMultiSpouseMode, setIsMultiSpouseMode] = useState(false);
  const [isNotFromSpouse, setIsNotFromSpouse] = useState(false);
  const [childSeparations, setChildSeparations] = useState<Record<string, boolean | string>>({});

  // Mother Custom Entry States
  const [motherMode, setMotherMode] = useState<'tree' | 'custom'>('tree');
  const [customMotherFirstName, setCustomMotherFirstName] = useState('');
  const [customMotherLastName, setCustomMotherLastName] = useState('');

  // Spouse Custom Entry States
  const [spouseMode, setSpouseMode] = useState<'tree' | 'custom'>('tree');
  const [customSpouseFirstName, setCustomSpouseFirstName] = useState('');
  const [customSpouseLastName, setCustomSpouseLastName] = useState('');
  const [customSpouseGender, setCustomSpouseGender] = useState<Gender>('female');
  const [customSpousesCreated, setCustomSpousesCreated] = useState<FamilyMember[]>([]);

  // Family Proposer states for non-admin contribution (must be selected from existing tree members)
  const [proposerMemberId, setProposerMemberId] = useState('');
  const [proposerSearchQuery, setProposerSearchQuery] = useState('');
  const [isProposerDropdownOpen, setIsProposerDropdownOpen] = useState(false);
  const [proposerNote, setProposerNote] = useState('');
  const proposerPickerRef = useRef<HTMLDivElement>(null);

  const getProposerFatherFirstName = (m: FamilyMember): string => {
    if (!m.fatherId || !allMembers[m.fatherId]) return '';
    const f = allMembers[m.fatherId];
    if (language === 'en' && f.firstNameEn) return f.firstNameEn;
    if (language === 'ar' && f.firstNameAr) return f.firstNameAr;
    return getLocalizedText(f.firstName, language) || f.firstName || '';
  };

  const selectedProposerMember = proposerMemberId && allMembers[proposerMemberId] ? allMembers[proposerMemberId] : null;
  const proposerDisplayLabel = useMemo(() => {
    if (!selectedProposerMember) return '';
    const full = getDisplayMemberName(selectedProposerMember, allMembers, isGenderUnlocked, language, 'lady');
    const fName = getProposerFatherFirstName(selectedProposerMember);
    return fName
      ? `${full} (${tr('فرزند:', 'ابن/ابنة:', 'Child of')} ${fName})`
      : full;
  }, [selectedProposerMember, allMembers, isGenderUnlocked, language]);

  const filteredProposerMembers = useMemo(() => {
    try {
      const list = Object.values(allMembers || {}).filter(
        (m) => m && !isFemaleMemberLocked(m, allMembers, isGenderUnlocked)
      );
      if (!proposerSearchQuery.trim()) return list.slice(0, 25);
      return list
        .filter((m) => matchesMemberLocalizedQuery(m, proposerSearchQuery, allMembers))
        .slice(0, 30);
    } catch {
      return [];
    }
  }, [allMembers, proposerSearchQuery, isGenderUnlocked]);

  useEffect(() => {
    if (!isProposerDropdownOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (proposerPickerRef.current && !proposerPickerRef.current.contains(ev.target as Node)) {
        setIsProposerDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isProposerDropdownOpen]);

  // Password States
  const [adminPassword, setAdminPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Mobile Screen Detection (< 1024px) to disable heavy live preview on mobile
  const [isMobileScreen, setIsMobileScreen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 1024;
    }
    return false;
  });

  useEffect(() => {
    const handleResize = () => {
      if (typeof window !== 'undefined') {
        setIsMobileScreen(window.innerWidth < 1024);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Live preview is disabled on mobile for fast, smooth admin editing
  const [showLiveTreePreview, setShowLiveTreePreview] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024;
    }
    return false;
  });

  // Unique first names, last names and clans from existing members (exclude locked females)
  const uniqueFirstNames = useMemo(() => {
    try {
      const names = new Set<string>();
      Object.values(allMembers || {}).forEach((member) => {
        if (!member || isFemaleMemberLocked(member, allMembers, isGenderUnlocked)) return;
        if (member.firstName && typeof member.firstName === 'string' && member.firstName.trim()) {
          names.add(member.firstName.trim());
        }
      });
      return Array.from(names);
    } catch {
      return [];
    }
  }, [allMembers, isGenderUnlocked]);

  const uniqueLastNames = useMemo(() => {
    try {
      const names = new Set<string>();
      Object.values(allMembers || {}).forEach((member) => {
        if (!member || isFemaleMemberLocked(member, allMembers, isGenderUnlocked)) return;
        if (member.lastName && typeof member.lastName === 'string' && member.lastName.trim()) {
          names.add(member.lastName.trim());
        }
      });
      return Array.from(names);
    } catch {
      return [];
    }
  }, [allMembers, isGenderUnlocked]);

  const uniqueClans = useMemo(() => {
    try {
      const names = new Set<string>();
      Object.values(allMembers || {}).forEach((member) => {
        if (member && member.clan && typeof member.clan === 'string' && member.clan.trim()) {
          names.add(member.clan.trim());
        }
      });
      return Array.from(names);
    } catch {
      return [];
    }
  }, [allMembers]);

  // Autocomplete suggestions states
  const [showFirstSuggestions, setShowFirstSuggestions] = useState(false);
  const [showLastSuggestions, setShowLastSuggestions] = useState(false);
  const [showClanSuggestions, setShowClanSuggestions] = useState(false);

  const filteredFirstNames = useMemo(() => {
    try {
      const query = (firstName || '').trim().toLowerCase();
      if (!query) return [];
      return uniqueFirstNames.filter(
        (name) => name && name.toLowerCase().includes(query) && name.toLowerCase() !== query
      );
    } catch {
      return [];
    }
  }, [firstName, uniqueFirstNames]);

  const filteredLastNames = useMemo(() => {
    try {
      const query = (lastName || '').trim().toLowerCase();
      if (!query) return [];
      return uniqueLastNames.filter(
        (name) => name && name.toLowerCase().includes(query) && name.toLowerCase() !== query
      );
    } catch {
      return [];
    }
  }, [lastName, uniqueLastNames]);

  const filteredClans = useMemo(() => {
    try {
      const query = (clan || '').trim().toLowerCase();
      if (!query) return [];
      return uniqueClans.filter(
        (name) => name && name.toLowerCase().includes(query) && name.toLowerCase() !== query
      );
    } catch {
      return [];
    }
  }, [clan, uniqueClans]);

  // Existing children of the member being edited
  const currentMemberChildren = useMemo(() => {
    try {
      if (!editMember || !allMembers) return [];
      return Object.values(allMembers).filter(
        (m) => m && (m.fatherId === editMember.id || m.motherId === editMember.id)
      );
    } catch {
      return [];
    }
  }, [editMember, allMembers]);

  // Effective list of all spouses (from tree or created in this modal)
  const effectiveSpouseList = useMemo(() => {
    try {
      const list: FamilyMember[] = [];
      const seenIds = new Set<string>();

      const allSpouseIds = [
        ...(Array.isArray(spouseIds) ? spouseIds : []),
        ...(spouseId ? [spouseId] : []),
      ];

      allSpouseIds.forEach((id) => {
        if (id && !seenIds.has(id)) {
          seenIds.add(id);
          const mem = (allMembers && allMembers[id]) || (Array.isArray(customSpousesCreated) ? customSpousesCreated.find((c) => c && c.id === id) : undefined);
          if (mem) {
            list.push(mem);
          }
        }
      });

      if (Array.isArray(customSpousesCreated)) {
        customSpousesCreated.forEach((sp) => {
          if (sp && sp.id && !seenIds.has(sp.id)) {
            seenIds.add(sp.id);
            list.push(sp);
          }
        });
      }

      return list;
    } catch {
      return [];
    }
  }, [spouseIds, spouseId, allMembers, customSpousesCreated]);

  // Populate form based on editMember or relativeOf context
  useEffect(() => {
    if (!isOpen) return;

    setAdminPassword('');
    setPasswordError('');

    // Reset Mother and Spouse mode and custom fields
    setMotherMode('tree');
    setCustomMotherFirstName('');
    setCustomMotherLastName('');
    setSpouseMode('tree');
    setCustomSpouseFirstName('');
    setCustomSpouseLastName('');
    setCustomSpousesCreated([]);
    setProposerSearchQuery('');
    setIsProposerDropdownOpen(false);
    setFormError('');

    const sourceMember = editMember ? (allMembers?.[editMember.id] || editMember) : null;
    const isSourceLockedFemale = Boolean(
      sourceMember && isFemaleMemberLocked(sourceMember, allMembers, isGenderUnlocked)
    );

    if (sourceMember) {
      // Edit Mode (mask protected female names & avatar when privacy is locked)
      setFirstName(isSourceLockedFemale ? '' : (sourceMember.firstName || ''));
      setOfficialName(isSourceLockedFemale ? '' : (sourceMember.officialName || ''));
      setLastName(isSourceLockedFemale ? '' : (sourceMember.lastName || ''));
      setFirstNameEn(isSourceLockedFemale ? '' : (sourceMember.firstNameEn || ''));
      setLastNameEn(isSourceLockedFemale ? '' : (sourceMember.lastNameEn || ''));
      setFirstNameAr(isSourceLockedFemale ? '' : (sourceMember.firstNameAr || ''));
      setLastNameAr(isSourceLockedFemale ? '' : (sourceMember.lastNameAr || ''));
      setShowMultilingualNames(
        !isSourceLockedFemale &&
          Boolean(sourceMember.firstNameEn || sourceMember.lastNameEn || sourceMember.firstNameAr || sourceMember.lastNameAr)
      );
      setGender(sourceMember.gender || 'male');
      setIsDeceased(sourceMember.isDeceased || false);
      setIsRoot(sourceMember.isRoot || false);
      setBirthDate(isSourceLockedFemale ? '' : (sourceMember.birthDate || ''));
      setDeathDate(isSourceLockedFemale ? '' : (sourceMember.deathDate || ''));

      // Populate multi-calendar birth date
      const bCal = sourceMember.birthCalendarType || 'shamsi';
      setBirthCalendarType(bCal);
      const bSh = sourceMember.birthDateShamsi || sourceMember.birthDate || '';
      const bQa = sourceMember.birthDateQamari || '';
      const bGr = sourceMember.birthDateGregorian || '';
      setBirthDateShamsi(bSh);
      setBirthDateQamari(bQa);
      setBirthDateGregorian(bGr);
      // If only one was provided, pre-calculate the rest
      if (bSh && (!bQa || !bGr)) {
        const conv = convertDateToAllCalendars('shamsi', bSh);
        if (!bQa && conv.qamari) setBirthDateQamari(conv.qamari);
        if (!bGr && conv.gregorian) setBirthDateGregorian(conv.gregorian);
      }

      // Populate multi-calendar death date
      const dCal = sourceMember.deathCalendarType || 'shamsi';
      setDeathCalendarType(dCal);
      const dSh = sourceMember.deathDateShamsi || sourceMember.deathDate || '';
      const dQa = sourceMember.deathDateQamari || '';
      const dGr = sourceMember.deathDateGregorian || '';
      setDeathDateShamsi(dSh);
      setDeathDateQamari(dQa);
      setDeathDateGregorian(dGr);
      if (dSh && (!dQa || !dGr)) {
        const conv = convertDateToAllCalendars('shamsi', dSh);
        if (!dQa && conv.qamari) setDeathDateQamari(conv.qamari);
        if (!dGr && conv.gregorian) setDeathDateGregorian(conv.gregorian);
      }

      setShowAllBirthCalendars(Boolean(sourceMember.birthDateQamari || sourceMember.birthDateGregorian));
      setShowAllDeathCalendars(Boolean(sourceMember.deathDateQamari || sourceMember.deathDateGregorian));

      setBirthPlace(isSourceLockedFemale ? '' : (sourceMember.birthPlace || ''));
      setDeathPlace(isSourceLockedFemale ? '' : (sourceMember.deathPlace || ''));
      setCurrentResidence(isSourceLockedFemale ? '' : (sourceMember.currentResidence || ''));
      setOccupation(isSourceLockedFemale ? '' : (sourceMember.occupation || ''));
      setBio(isSourceLockedFemale ? '' : (sourceMember.bio || ''));
      setPhone(isSourceLockedFemale ? '' : (sourceMember.phone || ''));
      setEmail(isSourceLockedFemale ? '' : (sourceMember.email || ''));
      setClan(isSourceLockedFemale ? '' : (sourceMember.clan || ''));
      setAvatar(isSourceLockedFemale ? '' : (sourceMember.avatar || ''));
      setDocuments(isSourceLockedFemale ? [] : (sourceMember.documents || []));
      setAudioMemories(isSourceLockedFemale ? [] : (sourceMember.audioMemories || []));
      setVideoMemories(isSourceLockedFemale ? [] : (sourceMember.videoMemories || []));
      setFatherId(sourceMember.fatherId || '');
      setMotherId(sourceMember.motherId || '');

      const initialSpouseIds: string[] = (sourceMember.spouseIds && sourceMember.spouseIds.length > 0)
        ? [...sourceMember.spouseIds]
        : (sourceMember.spouseId ? [sourceMember.spouseId] : []);
      setSpouseIds(initialSpouseIds);
      const restoredPrimarySpouse =
        sourceMember.spouseId && initialSpouseIds.includes(sourceMember.spouseId)
          ? sourceMember.spouseId
          : initialSpouseIds[0] || '';
      setSpouseId(restoredPrimarySpouse);
      setIsMultiSpouseMode(initialSpouseIds.length > 1);

      const initialDivorcedSpouseIds: string[] = Array.isArray(sourceMember.divorcedSpouseIds)
        ? [...sourceMember.divorcedSpouseIds]
        : [];
      initialSpouseIds.forEach((sid) => {
        if (allMembers[sid]?.divorcedSpouseIds?.includes(sourceMember.id) && !initialDivorcedSpouseIds.includes(sid)) {
          initialDivorcedSpouseIds.push(sid);
        }
      });
      setDivorcedSpouseIds(initialDivorcedSpouseIds);

      setIsNotFromSpouse(Boolean(sourceMember.isNotFromSpouse));
      setCustomSpouseGender(sourceMember.gender === 'male' ? 'female' : 'male');

      // Initialize child separations for sourceMember (preserve unassigned without auto-assigning spouse[0])
      const initialSeps: Record<string, boolean | string> = {};
      Object.values(allMembers || {}).forEach((m) => {
        if (m && (m.fatherId === sourceMember.id || m.motherId === sourceMember.id)) {
          if (m.isNotFromSpouse) {
            initialSeps[m.id] = 'detached';
          } else {
            const otherParentId = sourceMember.gender === 'male' ? m.motherId : m.fatherId;
            if (otherParentId && initialSpouseIds.includes(otherParentId)) {
              initialSeps[m.id] = otherParentId;
            } else {
              initialSeps[m.id] = 'unassigned';
            }
          }
        }
      });
      setChildSeparations(initialSeps);
    } else {
      // Create Mode
      setFirstName('');
      setOfficialName('');
      setLastName('');
      setFirstNameEn('');
      setLastNameEn('');
      setFirstNameAr('');
      setLastNameAr('');
      setShowMultilingualNames(false);
      setGender('male');
      setIsDeceased(false);
      setIsRoot(false);
      setBirthDate('');
      setDeathDate('');
      setBirthCalendarType('shamsi');
      setBirthDateShamsi('');
      setBirthDateQamari('');
      setBirthDateGregorian('');
      setShowAllBirthCalendars(false);

      setDeathCalendarType('shamsi');
      setDeathDateShamsi('');
      setDeathDateQamari('');
      setDeathDateGregorian('');
      setShowAllDeathCalendars(false);

      setBirthPlace('');
      setDeathPlace('');
      setCurrentResidence('');
      setOccupation('');
      setBio('');
      setPhone('');
      setEmail('');
      setClan('');
      setAvatar('');
      setDocuments([]);
      setAudioMemories([]);
      setVideoMemories([]);
      setFatherId('');
      setMotherId('');
      setSpouseId(relativeOf?.type === 'spouse' ? relativeOf.memberId : '');
      setSpouseIds(relativeOf?.type === 'spouse' ? [relativeOf.memberId] : []);
      setDivorcedSpouseIds([]);
      setIsMultiSpouseMode(false);
      setIsNotFromSpouse(false);
      setChildSeparations({});
      setCustomSpouseGender('female');

      if (relativeOf) {
        const relative = allMembers[relativeOf.memberId];
        if (relative) {
          if (relativeOf.type === 'child') {
            setLastName(relative.lastName || '');
            setClan(relative.clan || '');
            const relSpouses = (relative.spouseIds && relative.spouseIds.length > 0)
              ? relative.spouseIds
              : (relative.spouseId ? [relative.spouseId] : []);
            const relDivorced = relative.divorcedSpouseIds || [];
            const activeSpId =
              (relative.spouseId && relSpouses.includes(relative.spouseId) && !relDivorced.includes(relative.spouseId) ? relative.spouseId : undefined) ||
              relSpouses.find((sid) => !relDivorced.includes(sid)) ||
              relative.spouseId ||
              relSpouses[0];

            if (relative.gender === 'male') {
              setFatherId(relative.id);
              if (activeSpId && allMembers[activeSpId]) {
                setMotherId(activeSpId);
              }
            } else if (relative.gender === 'female') {
              setMotherId(relative.id);
              if (activeSpId && allMembers[activeSpId]) {
                setFatherId(activeSpId);
              }
            }
          } else if (relativeOf.type === 'father') {
            setLastName(relative.lastName || '');
            setClan(relative.clan || '');
            setGender('male');
          } else if (relativeOf.type === 'mother') {
            setLastName('');
            setClan(relative.clan || '');
            setGender('female');
          } else if (relativeOf.type === 'spouse') {
            setLastName('');
            setClan(relative.clan || '');
            const targetGender: Gender = relative.gender === 'male' ? 'female' : 'male';
            setGender(targetGender);
            setCustomSpouseGender(targetGender);
            setSpouseId(relative.id);
            setSpouseIds([relative.id]);
          }
        } else {
          setLastName('');
          setClan('');
        }
      } else {
        setLastName('');
        setClan('');
      }
    }
  }, [editMember?.id, relativeOf?.memberId, relativeOf?.type, isOpen, isGenderUnlocked]);

  // Compute direct lineal ancestors and descendants to prevent impossible spouse cycles
  const forbiddenLineageSpouseIds = useMemo(() => {
    const blocked = new Set<string>();
    if (!allMembers) return blocked;

    const childrenByParent = new Map<string, string[]>();
    Object.values(allMembers).forEach((m) => {
      if (!m || !m.id) return;
      if (m.fatherId) {
        if (!childrenByParent.has(m.fatherId)) childrenByParent.set(m.fatherId, []);
        childrenByParent.get(m.fatherId)!.push(m.id);
      }
      if (m.motherId) {
        if (!childrenByParent.has(m.motherId)) childrenByParent.set(m.motherId, []);
        childrenByParent.get(m.motherId)!.push(m.id);
      }
    });

    // Walk all direct ancestors starting from editMember (or selected form parents when adding)
    const ancQueue: string[] = [];
    if (editMember?.id) ancQueue.push(editMember.id);
    if (fatherId) ancQueue.push(fatherId);
    if (motherId) ancQueue.push(motherId);
    const ancVisited = new Set<string>();
    while (ancQueue.length > 0) {
      const curId = ancQueue.shift()!;
      if (ancVisited.has(curId)) continue;
      ancVisited.add(curId);
      if (!editMember || curId !== editMember.id) blocked.add(curId);
      const m = allMembers[curId];
      if (m?.fatherId) ancQueue.push(m.fatherId);
      if (m?.motherId) ancQueue.push(m.motherId);
    }

    // Walk all direct descendants starting from editMember
    if (editMember?.id) {
      const descQueue: string[] = [editMember.id];
      const descVisited = new Set<string>();
      while (descQueue.length > 0) {
        const curId = descQueue.shift()!;
        if (descVisited.has(curId)) continue;
        descVisited.add(curId);
        if (curId !== editMember.id) blocked.add(curId);
        const kids = childrenByParent.get(curId) || [];
        kids.forEach((kId) => {
          if (!descVisited.has(kId)) descQueue.push(kId);
        });
      }
    }

    return blocked;
  }, [allMembers, editMember?.id, fatherId, motherId]);

  if (!isOpen) return null;

  // Filter possible fathers (males in tree) and mothers (females in tree)
  const availableFathers = Object.values(allMembers || {}).filter(
    (m) => m && m.id && m.gender === 'male' && (!editMember || m.id !== editMember.id)
  );
  const availableMothers = Object.values(allMembers || {}).filter(
    (m) => m && m.id && m.gender === 'female' && (!editMember || m.id !== editMember.id)
  );
  const availableSpouses = Object.values(allMembers || {}).filter(
    (m) =>
      m &&
      m.id &&
      (!editMember || m.id !== editMember.id) &&
      m.gender !== gender &&
      !forbiddenLineageSpouseIds.has(m.id)
  );

  const fatherObj = (fatherId && allMembers) ? allMembers[fatherId] : null;
  const motherObj = (motherId && allMembers) ? allMembers[motherId] : null;

  const fatherSpouseIds = fatherObj
    ? (fatherObj.spouseIds && fatherObj.spouseIds.length > 0
        ? fatherObj.spouseIds
        : (fatherObj.spouseId ? [fatherObj.spouseId] : []))
    : [];
  const fatherSpouses = fatherSpouseIds.map((id) => allMembers && allMembers[id]).filter(Boolean) as FamilyMember[];

  const motherSpouseIds = motherObj
    ? (motherObj.spouseIds && motherObj.spouseIds.length > 0
        ? motherObj.spouseIds
        : (motherObj.spouseId ? [motherObj.spouseId] : []))
    : [];
  const motherSpouses = motherSpouseIds.map((id) => allMembers && allMembers[id]).filter(Boolean) as FamilyMember[];

  const hasAnyParentSpouses = fatherSpouses.length > 0 || motherSpouses.length > 0;

  const sourceMemberForPrivacy = editMember ? (allMembers?.[editMember.id] || editMember) : null;
  const isEditingLockedFemale = Boolean(
    sourceMemberForPrivacy && isFemaleMemberLocked(sourceMemberForPrivacy, allMembers, isGenderUnlocked)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!firstName.trim() && !isEditingLockedFemale) {
      setFormError(tr('لطفاً نام را وارد کنید.', 'يرجى إدخال الاسم.', 'Please enter the first name.'));
      return;
    }

    if (!isAuthenticated && (!proposerMemberId || !allMembers[proposerMemberId])) {
      setFormError(
        tr(
          'لطفاً نام خود را از میان اعضای ثبت‌شده شجره‌نامه در بخش «مشخصات پیشنهاد‌دهنده» انتخاب کنید.',
          'يرجى اختيار اسمك من أعضاء الشجرة المسجلين في قسم بيانات مقدم الاقتراح.',
          'Please select your name from existing family tree members in Contributor Info.'
        )
      );
      setIsProposerDropdownOpen(true);
      proposerPickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const currentMemberId = editMember ? editMember.id : `m_${Date.now()}`;
    const extraMembersToCreate: FamilyMember[] = [];

    let finalMotherId = motherId || undefined;
    let finalSpouseId = spouseId || undefined;

    // Process Custom Mother Entry
    if (motherMode === 'custom' && customMotherFirstName.trim()) {
      const typedMothFirst = customMotherFirstName.trim();
      const typedMothLast = customMotherLastName.trim() || lastName.trim() || tr('نامشخص', 'غير معروف', 'Unknown');

      // Check if an existing female member in the tree matches this exact name
      const existingMotherMatch = Object.values(allMembers || {}).find(
        (m) =>
          m &&
          m.gender === 'female' &&
          (m.firstName ? String(m.firstName) : '').trim().toLowerCase() === typedMothFirst.toLowerCase() &&
          (m.lastName ? String(m.lastName) : '').trim().toLowerCase() === typedMothLast.toLowerCase()
      );

      if (existingMotherMatch) {
        finalMotherId = existingMotherMatch.id;
      } else {
        const newMotherId = `m_moth_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        const newMother: FamilyMember = {
          id: newMotherId,
          firstName: typedMothFirst,
          lastName: typedMothLast,
          gender: 'female',
          isDeceased: false,
          clan: clan.trim() || undefined,
          spouseId: fatherId || undefined,
          spouseIds: fatherId ? [fatherId] : [],
        };
        extraMembersToCreate.push(newMother);
        finalMotherId = newMotherId;
      }
    }

    // Process Custom Spouse Entry (if user typed into the form but didn't click the add button)
    if (spouseMode === 'custom' && customSpouseFirstName.trim()) {
      const typedSpouseFirst = customSpouseFirstName.trim();
      const rawCustomSpouseLast = customSpouseLastName.trim();

      if (customSpouseGender === gender) {
        setFormError(
          tr(
            `خطا در ثبت همسر: پیوند همسری فقط میان زن و مرد امکان‌پذیر است. نمی‌توان همسر هم‌جنس (${gender === 'male' ? 'مرد با مرد' : 'زن با زن'}) انتخاب نمود.`,
            `خطأ في تسجيل الزوج/الزوجة: لا يمكن اختيار شريك من نفس الجنس.`,
            `Spouse error: marriage links can only connect opposite genders.`
          )
        );
        return;
      }

      // Only auto-match an existing member when BOTH firstName AND lastName are provided,
      // preventing accidental hijacking of another external spouse who shares a first name with blank surname.
      const existingSpouseMatch = rawCustomSpouseLast
        ? Object.values(allMembers || {}).find((m) => {
            if (!m || !m.id || m.id === currentMemberId || forbiddenLineageSpouseIds.has(m.id)) return false;
            const mFirst = (m.firstName ? String(m.firstName) : '').trim().toLowerCase();
            const mLast = (m.lastName ? String(m.lastName) : '').trim().toLowerCase();
            return mFirst === typedSpouseFirst.toLowerCase() && mLast === rawCustomSpouseLast.toLowerCase();
          })
        : undefined;

      if (existingSpouseMatch) {
        if (existingSpouseMatch.gender === gender) {
          const matchedSpouseLabel = getDisplayMemberName(existingSpouseMatch, allMembers, isGenderUnlocked, language, 'lady');
          setFormError(
            tr(
              `خطا در ثبت همسر: عضو یافت‌شده «${matchedSpouseLabel}» هم‌جنس این شخص (${gender === 'male' ? 'مرد' : 'زن'}) است. پیوند همسری فقط میان زن و مرد امکان‌پذیر است.`,
              `خطأ في تسجيل الشريك: العضو «${matchedSpouseLabel}» من نفس الجنس.`,
              `Spouse error: matched member "${matchedSpouseLabel}" has the same gender.`
            )
          );
          return;
        }
        finalSpouseId = existingSpouseMatch.id;
      } else {
        const newSpouseId = `m_sp_${Date.now() + 5}_${Math.floor(Math.random() * 1000)}`;
        const resolvedSpGender: 'male' | 'female' =
          customSpouseGender === 'female' || customSpouseGender === 'male'
            ? customSpouseGender
            : gender === 'male'
            ? 'female'
            : 'male';
        const newSpouse: FamilyMember = {
          id: newSpouseId,
          firstName: typedSpouseFirst,
          lastName: rawCustomSpouseLast,
          gender: resolvedSpGender,
          isDeceased: false,
          spouseId: currentMemberId,
          spouseIds: [currentMemberId],
        };
        extraMembersToCreate.push(newSpouse);
        finalSpouseId = newSpouseId;
      }
    }

    const finalSpouseIdsSet = new Set<string>();
    spouseIds.forEach((id) => { if (id && id !== currentMemberId) finalSpouseIdsSet.add(id); });
    if (finalSpouseId && finalSpouseId !== currentMemberId) finalSpouseIdsSet.add(finalSpouseId);
    else if (spouseId && spouseId !== currentMemberId) finalSpouseIdsSet.add(spouseId);

    // Include any custom spouses created in this modal
    if (customSpousesCreated.length > 0) {
      customSpousesCreated.forEach((sp) => {
        if (sp.id && sp.id !== currentMemberId) {
          finalSpouseIdsSet.add(sp.id);
          extraMembersToCreate.push({
            ...sp,
            spouseId: currentMemberId,
            spouseIds: [currentMemberId],
          });
        }
      });
    }

    const finalSpouseIds = Array.from(finalSpouseIdsSet);
    const activeSpouse = finalSpouseIds.find((sid) => !divorcedSpouseIds.includes(sid));
    const resolvedPrimarySpouseId = activeSpouse || finalSpouseIds[0] || undefined;

    const sourceMemberForSave = editMember ? (allMembers?.[editMember.id] || editMember) : null;

    const savedMember: FamilyMember = {
      ...(sourceMemberForSave || {}),
      id: currentMemberId,
      firstName: isEditingLockedFemale && !firstName.trim() ? (sourceMemberForSave?.firstName || '') : firstName.trim(),
      lastName: isEditingLockedFemale && !lastName.trim() ? (sourceMemberForSave?.lastName || '') : lastName.trim(),
      firstNameEn: isEditingLockedFemale && !firstNameEn.trim() ? sourceMemberForSave?.firstNameEn : (firstNameEn.trim() || undefined),
      lastNameEn: isEditingLockedFemale && !lastNameEn.trim() ? sourceMemberForSave?.lastNameEn : (lastNameEn.trim() || undefined),
      firstNameAr: isEditingLockedFemale && !firstNameAr.trim() ? sourceMemberForSave?.firstNameAr : (firstNameAr.trim() || undefined),
      lastNameAr: isEditingLockedFemale && !lastNameAr.trim() ? sourceMemberForSave?.lastNameAr : (lastNameAr.trim() || undefined),
      officialName: officialName.trim() || undefined,
      gender,
      isDeceased,
      isRoot: isRoot || undefined,
      birthDate: (birthDateShamsi.trim() || birthDate.trim() || birthDateGregorian.trim() || birthDateQamari.trim()) || undefined,
      deathDate: isDeceased ? (deathDateShamsi.trim() || deathDate.trim() || deathDateGregorian.trim() || deathDateQamari.trim() || undefined) : undefined,
      birthCalendarType,
      birthDateShamsi: birthDateShamsi.trim() || undefined,
      birthDateQamari: birthDateQamari.trim() || undefined,
      birthDateGregorian: birthDateGregorian.trim() || undefined,
      deathCalendarType,
      deathDateShamsi: isDeceased ? (deathDateShamsi.trim() || undefined) : undefined,
      deathDateQamari: isDeceased ? (deathDateQamari.trim() || undefined) : undefined,
      deathDateGregorian: isDeceased ? (deathDateGregorian.trim() || undefined) : undefined,
      birthPlace: birthPlace.trim() || undefined,
      deathPlace: isDeceased ? (deathPlace.trim() || undefined) : undefined,
      currentResidence: isDeceased ? undefined : (currentResidence.trim() || undefined),
      occupation: occupation.trim() || undefined,
      bio: bio.trim() || undefined,
      phone: isDeceased ? undefined : (phone.trim() || undefined),
      email: isDeceased ? undefined : (email.trim() || undefined),
      clan: clan.trim() || undefined,
      avatar: avatar || undefined,
      documents: documents.length > 0 ? documents : undefined,
      audioMemories: audioMemories.length > 0 ? audioMemories : undefined,
      videoMemories: videoMemories.length > 0 ? videoMemories : undefined,
      
      // Assign resolved relationships
      fatherId: fatherId || undefined,
      motherId: finalMotherId,
      spouseId: resolvedPrimarySpouseId,
      spouseIds: finalSpouseIds,
      divorcedSpouseIds: divorcedSpouseIds.filter((sid) => finalSpouseIds.includes(sid)),
      isNotFromSpouse: isNotFromSpouse || undefined,
    };

    const resolvedProposerName =
      !isAuthenticated && proposerMemberId && allMembers[proposerMemberId]
        ? (() => {
            const pMember = allMembers[proposerMemberId];
            const base = getLocalizedMemberFullName(pMember, language) || `${pMember.firstName || ''} ${pMember.lastName || ''}`.trim();
            const fName = getProposerFatherFirstName(pMember);
            return fName ? `${base} (فرزند ${fName})` : base;
          })()
        : undefined;

    onSave(
      savedMember,
      relativeOf || undefined,
      extraMembersToCreate,
      !isAuthenticated
        ? {
            authorName: resolvedProposerName,
            authorMemberId: proposerMemberId || undefined,
            clientNote: proposerNote.trim() || undefined,
          }
        : undefined,
      childSeparations
    );
  };

  const titlePrefix = !isAuthenticated ? tr('پیشنهاد ', 'اقتراح ', 'Suggest ') : '';
  const relMember = relativeOf ? allMembers[relativeOf.memberId] : null;
  const titleText = editMember
    ? `${titlePrefix}${tr('ویرایش مشخصات', 'تعديل بيانات', 'Edit')} ${getDisplayMemberName(editMember, allMembers, isGenderUnlocked, language, 'lady')}`
    : relativeOf
    ? `${titlePrefix}${tr('افزودن', 'إضافة', 'Add')} ${
        relativeOf.type === 'father'
          ? tr('پدر', 'الأب', 'Father')
          : relativeOf.type === 'mother'
          ? tr('مادر', 'الأم', 'Mother')
          : relativeOf.type === 'spouse'
          ? tr('همسر', 'الزوج/الزوجة', 'Spouse')
          : tr('فرزند', 'ابن/ابنة', 'Child')
      } ${tr('برای', 'لـ', 'for')} ${relMember ? getDisplayMemberName(relMember, allMembers, isGenderUnlocked, language, 'lady') : ''}`
    : `${titlePrefix}${tr('افزودن عضو جدید به شجره‌نامه', 'إضافة عضو جديد إلى الشجرة', 'Add New Member')}`;

  return (
    <div dir={dir} className="fixed inset-0 bg-[#4A3728]/40 backdrop-blur-xs flex items-center justify-center z-50 p-4" id="add-edit-modal-overlay">
      <div
        className={`bg-[#FDFBF7] rounded-2xl w-full ${
          showLiveTreePreview && !isMobileScreen ? 'max-w-5xl' : 'max-w-2xl'
        } max-h-[92vh] flex flex-col shadow-2xl border border-natural-border animate-in fade-in zoom-in-95 duration-200 ${isRtl ? 'text-right' : 'text-left'} transition-all`}
        id="add-edit-modal-box"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-natural-border bg-white/50" id="modal-header">
          <div className="flex items-center gap-2.5">
            <button
              onClick={onClose}
              className="p-1.5 text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50 rounded-lg transition-colors cursor-pointer"
              id="btn-close-modal"
            >
              <X className="w-5 h-5" />
            </button>
            {/* Live Tree Preview Toggle */}
            <button
              type="button"
              onClick={() => setShowLiveTreePreview(!showLiveTreePreview)}
              className={`flex px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all items-center gap-1.5 cursor-pointer border ${
                showLiveTreePreview
                  ? 'bg-amber-100/90 text-amber-950 border-amber-300 shadow-2xs'
                  : 'bg-white/80 text-natural-sub border-natural-border hover:text-natural-dark'
              }`}
              title={tr('پیش‌نمایش شماتیک پیوندهای درختی', 'معاينة تخطيطية لروابط الشجرة', 'Schematic Tree Links Preview')}
            >
              <GitBranch className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="hidden xs:inline sm:inline">{tr('پیش‌نمایش درختواره:', 'معاينة الشجرة:', 'Tree Preview:')}</span>
              <span>{showLiveTreePreview ? tr('فعال ✓', 'مفعّل ✓', 'On ✓') : tr('مشاهده', 'عرض', 'Show')}</span>
            </button>
          </div>

          <h3 className="text-base font-bold text-natural-dark" id="modal-title">
            {titleText}
          </h3>
        </div>

        {formError && (
          <div className="mx-6 mt-3 px-4 py-2.5 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl text-xs font-bold flex items-center justify-between gap-2">
            <span>{formError}</span>
            <button type="button" onClick={() => setFormError('')} className="text-rose-600 hover:text-rose-900 cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Modal Content Wrapper: Form + Live Tree Preview */}
        <div className="flex-1 overflow-y-auto flex flex-col lg:flex-row bg-white/30 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-natural-border">
          {/* Form Body */}
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6 text-natural-text" id="member-form">
          
          {/* Welcoming Banner for Family Contributors */}
          {!isAuthenticated && (
            <div className={`p-3.5 bg-amber-50/90 border border-amber-200/90 rounded-2xl flex items-start gap-3 shadow-2xs ${isRtl ? 'text-right' : 'text-left'}`} id="guest-contribution-banner">
              <span className="p-2 bg-amber-100 text-amber-900 rounded-xl shrink-0 mt-0.5 shadow-2xs">
                <Users className="w-4 h-4" />
              </span>
              <div className="text-xs text-amber-950 space-y-1">
                <div className="font-black text-amber-900 flex items-center gap-1.5 flex-wrap">
                  <span>{tr('فرم مشارکت خانواده و ثبت پیشنهاد ویرایش', 'نموذج مساهمة العائلة واقتراح التعديل', 'Family Contribution & Edit Proposal')}</span>
                  <span className="text-[10px] bg-amber-200/80 text-amber-950 px-2 py-0.5 rounded-full font-bold">{tr('پیشنهاد برخط', 'اقتراح مباشر', 'Online Proposal')}</span>
                </div>
                <p className="leading-relaxed opacity-90 text-[11.5px]">
                  {tr(
                    'خویشاوند گرامی، می‌توانید اطلاعات، تاریخ تولد/وفات، عکس یا مدارک جدید را در این فرم تکمیل فرمایید. پیشنهاد شما پس از ثبت، مستقیماً به مدیر سامانه شجره‌نامه ارسال شده و پس از بررسی منتشر خواهد شد.',
                    'عزيزي القريب، يمكنك إكمال البيانات أو تواريخ الميلاد/الوفاة أو الصور والوثائق في هذا النموذج، وسيُرسل اقتراحك للمراجعة والاعتماد.',
                    'Dear relative, you can submit details, dates, photos, or documents here. Your proposal will be sent to the family archive admin for review.'
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Section 1: Basic Info */}
          <div className="space-y-4" id="section-basic">
            <h4 className="text-xs font-bold text-natural-sub uppercase tracking-wider border-b border-natural-border pb-2">{tr('مشخصات اصلی', 'البيانات الأساسية', 'Basic Information')}</h4>

            {/* Avatar / Webcam Photo Block */}
            <div className="flex items-center gap-4 p-3.5 bg-white/80 border border-natural-border rounded-2xl shadow-xs" id="form-group-avatar-photo">
              <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#5C4D42] to-[#7D8461] border-2 border-white shadow-md flex items-center justify-center font-bold text-white text-lg overflow-hidden shrink-0">
                {avatar ? (
                  <img src={avatar} alt={tr('پروفایل', 'صورة الملف', 'Profile')} className="w-full h-full object-cover" />
                ) : (
                  <User className="w-7 h-7 text-white/80" />
                )}
              </div>
              <div className={`flex-1 space-y-1.5 ${isRtl ? 'text-right' : 'text-left'}`}>
                <label className="text-xs font-bold text-natural-dark block">{tr('تصویر پروفایل', 'الصورة الشخصية', 'Profile Photo')}</label>
                <input
                  ref={avatarFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleDirectAvatarFileSelect}
                  className="hidden"
                  id="input-direct-avatar-upload"
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={isOptimizingAvatar}
                    onClick={() => avatarFileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-800 border border-emerald-600/25 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    id="btn-direct-upload-avatar"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {isOptimizingAvatar
                        ? tr('در حال بهینه‌سازی...', 'جارٍ التحسين...', 'Optimizing...')
                        : tr('آپلود و بهینه‌سازی عکس', 'رفع وتحسين الصورة', 'Upload & Optimize')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsWebcamOpen(true)}
                    className="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                    id="btn-open-webcam-modal"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{tr('ثبت با دوربین', 'التقاط بالكاميرا', 'Camera')}</span>
                  </button>
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatar('');
                        setAvatarOptNote('');
                      }}
                      className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                      id="btn-clear-avatar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{tr('حذف عکس', 'حذف الصورة', 'Remove Photo')}</span>
                    </button>
                  )}
                </div>
                <p className="text-[10.5px] text-natural-sub leading-snug">
                  {avatarOptNote
                    ? tr(
                        `بهینه‌سازی خودکار بدون افت کیفیت (${avatarOptNote})`,
                        `تحسين تلقائي دون فقدان الجودة (${avatarOptNote})`,
                        `Auto-optimized with crisp clarity (${avatarOptNote})`
                      )
                    : tr(
                        'فشرده‌سازی خودکار و تنظیم رزولوشن برای بارگذاری سریع شجره‌نامه بدون افت کیفیت',
                        'ضغط تلقائي وتعديل الدقة لتسريع تحميل الشجرة دون فقدان الجودة',
                        'Auto-compresses & optimizes resolution for fast tree loading without quality loss'
                      )}
                </p>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Colloquial Name */}
              <div className="space-y-1.5 relative" id="form-group-firstname">
                <label className="text-xs font-bold text-natural-dark flex items-center justify-between">
                  <span>{tr('نام عامیانه / معروف به', 'الاسم الشائع / المعروف به', 'Known As / First Name')} <span className="text-rose-500">*</span></span>
                  <span className="text-[10px] text-primary font-black">{tr('(نمایشی در شجره)', '(للعرض في الشجرة)', '(Tree display)')}</span>
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => {
                    setFirstName(e.target.value);
                    setShowFirstSuggestions(true);
                  }}
                  onFocus={() => setShowFirstSuggestions(true)}
                  onBlur={() => {
                    setTimeout(() => setShowFirstSuggestions(false), 200);
                  }}
                  placeholder={
                    gender === 'female'
                      ? tr('مثال: فاطمه (نامی که صدا زده می‌شود)', 'مثال: فاطمة (الاسم الشائع)', 'e.g. Fatemeh (commonly called)')
                      : tr('مثال: عبدالخالق (نامی که صدا زده می‌شود)', 'مثال: عبد الخالق (الاسم الشائع)', 'e.g. Abdalkhaleq (commonly called)')
                  }
                  className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60 font-bold`}
                  id="input-firstname"
                  autoComplete="off"
                />
                {showFirstSuggestions && filteredFirstNames.length > 0 && (
                  <div className={`absolute z-50 left-0 right-0 mt-1 max-h-40 overflow-y-auto bg-white border border-natural-border rounded-xl shadow-lg divide-y divide-natural-border/30 ${isRtl ? 'text-right' : 'text-left'}`}>
                    {filteredFirstNames.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onMouseDown={() => {
                          setFirstName(name);
                          setShowFirstSuggestions(false);
                        }}
                        className={`w-full px-4 py-2 text-xs text-natural-dark hover:bg-primary/10 hover:text-primary transition-colors ${isRtl ? 'text-right' : 'text-left'} block cursor-pointer font-medium`}
                      >
                        {getLocalizedText(name, language)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Official Name */}
              <div className="space-y-1.5 relative" id="form-group-officialname">
                <label className="text-xs font-bold text-natural-dark flex items-center justify-between">
                  <span>{tr('نام شناسنامه‌ای / رسمی', 'الاسم الرسمي في السجلات', 'Official Name')}</span>
                  <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold">{tr('(در صورت تفاوت)', '(إذا اختلف)', '(if different)')}</span>
                </label>
                <input
                  type="text"
                  value={officialName}
                  onChange={(e) => setOfficialName(e.target.value)}
                  placeholder={
                    gender === 'female'
                      ? tr('مثال: فاطمه', 'مثال: فاطمة', 'e.g. Fatemeh')
                      : tr('مثال: عبدالله', 'مثال: عبد الله', 'e.g. Abdullah')
                  }
                  className={`w-full px-3.5 py-2 border border-amber-300/80 rounded-xl text-sm bg-amber-50/40 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60 font-bold`}
                  id="input-officialname"
                  autoComplete="off"
                />
              </div>

              {/* Last Name */}
              <div className="space-y-1.5 relative" id="form-group-lastname">
                <label className="text-xs font-bold text-natural-sub block">{tr('نام خانوادگی', 'اسم العائلة / اللقب', 'Last Name')}</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => {
                    setLastName(e.target.value);
                    setShowLastSuggestions(true);
                  }}
                  onFocus={() => setShowLastSuggestions(true)}
                  onBlur={() => {
                    setTimeout(() => setShowLastSuggestions(false), 200);
                  }}
                  placeholder={tr('مثال: صدیقی', 'مثال: الصديقي', 'e.g. Seddiqi')}
                  className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60 font-bold`}
                  id="input-lastname"
                  autoComplete="off"
                />
                {showLastSuggestions && filteredLastNames.length > 0 && (
                  <div className={`absolute z-50 left-0 right-0 mt-1 max-h-40 overflow-y-auto bg-white border border-natural-border rounded-xl shadow-lg divide-y divide-natural-border/30 ${isRtl ? 'text-right' : 'text-left'}`}>
                    {filteredLastNames.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onMouseDown={() => {
                          setLastName(name);
                          setShowLastSuggestions(false);
                        }}
                        className={`w-full px-4 py-2 text-xs text-natural-dark hover:bg-primary/10 hover:text-primary transition-colors ${isRtl ? 'text-right' : 'text-left'} block cursor-pointer font-medium`}
                      >
                        {getLocalizedText(name, language)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Helper guidance for two names */}
            {officialName.trim() && (
              <div className="text-[11px] bg-amber-500/10 border border-amber-400/40 text-amber-950 dark:text-amber-200 rounded-xl p-2.5 flex items-center gap-2 font-medium">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {tr(
                    `این شخص روی کارت‌های شجره‌نامه با نام عامیانه «${firstName || '...'}» نمایش داده می‌شود و نام شناسنامه‌ای «${officialName}» نیز در کنار آن و در پروفایل و جستجوها نمایش داده خواهد شد.`,
                    `سيُعرض هذا الشخص على بطاقات الشجرة بالاسم الشائع «${firstName || '...'}» وبجانبه الاسم الرسمي «${officialName}» في الملف الشخصي والبحث.`,
                    `Displayed on tree cards as "${firstName || '...'}" with official name "${officialName}" also shown in profile details and search.`
                  )}
                </span>
              </div>
            )}

            {/* Clan / Lineage / House */}
            <div className="space-y-1.5 relative" id="form-group-clan">
              <label className="text-xs font-bold text-natural-sub block">{tr('خاندان / طایفه', 'العائلة / الفرع', 'Clan / Branch')}</label>
              <input
                type="text"
                value={clan}
                onChange={(e) => {
                  setClan(e.target.value);
                  setShowClanSuggestions(true);
                }}
                onFocus={() => setShowClanSuggestions(true)}
                onBlur={() => {
                  setTimeout(() => setShowClanSuggestions(false), 200);
                }}
                placeholder={tr('مثال: کریمی، حسینی، الیاسی (اختیاری)', 'مثال: كريمي، حسيني، إلياسي (اختياري)', 'e.g. Karimi, Hosseini, Elyasi (optional)')}
                className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60`}
                id="input-clan"
                autoComplete="off"
              />
              {showClanSuggestions && filteredClans.length > 0 && (
                <div className={`absolute z-50 left-0 right-0 mt-1 max-h-40 overflow-y-auto bg-white border border-natural-border rounded-xl shadow-lg divide-y divide-natural-border/30 ${isRtl ? 'text-right' : 'text-left'}`}>
                  {filteredClans.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onMouseDown={() => {
                        setClan(name);
                        setShowClanSuggestions(false);
                      }}
                      className={`w-full px-4 py-2 text-xs text-natural-dark hover:bg-primary/10 hover:text-primary transition-colors ${isRtl ? 'text-right' : 'text-left'} block cursor-pointer font-medium`}
                    >
                      {getLocalizedText(name, language)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Optional Multilingual Names (English & Arabic) for Diaspora Relatives */}
            <div className="rounded-xl border border-natural-border/70 bg-white/60 overflow-hidden" id="form-group-multilingual-names">
              <button
                type="button"
                onClick={() => setShowMultilingualNames(!showMultilingualNames)}
                className="w-full px-3.5 py-2 text-xs font-bold text-natural-dark flex items-center justify-between hover:bg-natural-footer/40 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{t('form.multilingualSection')}</span>
                </span>
                <span className="text-[11px] text-primary">{showMultilingualNames ? '▲' : '▼'}</span>
              </button>
              {showMultilingualNames && (
                <div className="p-3 border-t border-natural-border/50 space-y-3 bg-white/80">
                  <p className="text-[11px] text-natural-sub leading-relaxed">
                    {t('form.multilingualHint')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-natural-sub block">{t('form.firstNameEn')}</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={firstNameEn}
                        onChange={(e) => setFirstNameEn(e.target.value)}
                        placeholder={gender === 'female' ? 'e.g. Fatemeh' : 'e.g. Abdalkhaleq'}
                        className="w-full px-3 py-1.5 border border-natural-border rounded-xl text-xs bg-white text-left text-natural-dark focus:outline-none focus:ring-2 focus:ring-primary"
                        id="input-firstname-en"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-natural-sub block">{t('form.lastNameEn')}</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={lastNameEn}
                        onChange={(e) => setLastNameEn(e.target.value)}
                        placeholder="e.g. Seddiqi"
                        className="w-full px-3 py-1.5 border border-natural-border rounded-xl text-xs bg-white text-left text-natural-dark focus:outline-none focus:ring-2 focus:ring-primary"
                        id="input-lastname-en"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-natural-sub block">{t('form.firstNameAr')}</label>
                      <input
                        type="text"
                        dir="rtl"
                        value={firstNameAr}
                        onChange={(e) => setFirstNameAr(e.target.value)}
                        placeholder={gender === 'female' ? 'مثال: فاطمة' : 'مثال: عبد الخالق'}
                        className="w-full px-3 py-1.5 border border-natural-border rounded-xl text-xs bg-white text-right text-natural-dark focus:outline-none focus:ring-2 focus:ring-primary"
                        id="input-firstname-ar"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-natural-sub block">{t('form.lastNameAr')}</label>
                      <input
                        type="text"
                        dir="rtl"
                        value={lastNameAr}
                        onChange={(e) => setLastNameAr(e.target.value)}
                        placeholder="مثال: الصديقي"
                        className="w-full px-3 py-1.5 border border-natural-border rounded-xl text-xs bg-white text-right text-natural-dark focus:outline-none focus:ring-2 focus:ring-primary"
                        id="input-lastname-ar"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              {/* Gender Selector */}
              <div className="space-y-1.5" id="form-group-gender">
                <label className="text-xs font-bold text-natural-sub block">{tr('جنسیت', 'الجنس', 'Gender')}</label>
                <div className="flex gap-2" id="gender-pills">
                  <button
                    type="button"
                    onClick={() => {
                      setGender('male');
                      setCustomSpouseGender('female');
                    }}
                    className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                      gender === 'male'
                        ? 'bg-[#939A77]/20 border-primary text-primary font-bold shadow-xs'
                        : 'bg-white border-natural-border text-natural-sub hover:bg-natural-footer/50'
                    }`}
                    id="pill-gender-male"
                  >
                    {tr('مرد', 'ذكر', 'Male')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGender('female');
                      setCustomSpouseGender('male');
                    }}
                    className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                      gender === 'female'
                        ? 'bg-[#EBD9CE]/45 border-[#C3A18C] text-[#4A3728] font-bold shadow-xs'
                        : 'bg-white border-natural-border text-natural-sub hover:bg-natural-footer/50'
                    }`}
                    id="pill-gender-female"
                  >
                    {tr('زن', 'أنثى', 'Female')}
                  </button>
                </div>
              </div>

              {/* Status Selector (Deceased/Alive) */}
              <div className="space-y-1.5" id="form-group-status">
                <label className="text-xs font-bold text-natural-sub block">{tr('وضعیت حیات', 'الحالة', 'Vital Status')}</label>
                <div className="flex gap-2" id="status-pills">
                  <button
                    type="button"
                    onClick={() => setIsDeceased(false)}
                    className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                      !isDeceased
                        ? 'bg-[#939A77]/20 border-primary text-primary font-bold shadow-xs'
                        : 'bg-white border-natural-border text-natural-sub hover:bg-natural-footer/50'
                    }`}
                    id="pill-status-alive"
                  >
                    {tr('در قید حیات', 'على قيد الحياة', 'Living')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDeceased(true)}
                    className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                      isDeceased
                        ? 'bg-natural-footer border-natural-sub text-natural-dark font-bold shadow-xs'
                        : 'bg-white border-natural-border text-natural-sub hover:bg-natural-footer/50'
                    }`}
                    id="pill-status-deceased"
                  >
                    {tr('درگذشته', 'متوفى', 'Deceased')}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Dates & Location with Multi-Calendar Support */}
          <div className="space-y-4" id="section-dates-location">
            <div className="flex items-center justify-between border-b border-natural-border pb-2">
              <h4 className="text-xs font-black text-natural-dark uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-primary" />
                <span>{tr('تاریخ‌ها و تقویم سه‌گانه (هجری شمسی، هجری قمری و میلادی)', 'التواريخ والتقويم الثلاثي (هجري شمسي، هجري قمري، ميلادي)', 'Dates & Tri-Calendar (Solar Hijri, Lunar Hijri, Gregorian)')}</span>
              </h4>
              <span className="text-[10.5px] text-primary font-bold bg-primary/10 px-2.5 py-0.5 rounded-full border border-primary/20">
                {tr('پشتیبانی کامل تقویم‌های سه‌گانه', 'دعم كامل للتقاويم الثلاثة', 'Tri-Calendar Support')}
              </span>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Birth Date Multi-Calendar Box */}
              <div className="p-3 bg-natural-footer/30 dark:bg-slate-800/40 rounded-2xl border border-natural-border/70 space-y-2.5" id="form-group-birthdate">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-natural-dark flex items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-amber-600" />
                    <span>{tr('تاریخ ولادت / تولد', 'تاريخ الميلاد', 'Birth Date')}</span>
                  </label>
                  
                  {/* Calendar Mode Selector */}
                  <div className="flex items-center gap-1 bg-white dark:bg-slate-700 p-0.5 rounded-lg border border-natural-border/60 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setBirthCalendarType('shamsi')}
                      className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                        birthCalendarType === 'shamsi' ? 'bg-amber-500 text-slate-950 font-black' : 'text-natural-sub'
                      }`}
                    >
                      {tr('شمسی', 'شمسي', 'Solar')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBirthCalendarType('qamari')}
                      className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                        birthCalendarType === 'qamari' ? 'bg-amber-500 text-slate-950 font-black' : 'text-natural-sub'
                      }`}
                    >
                      {tr('قمری', 'قمري', 'Hijri')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBirthCalendarType('gregorian')}
                      className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                        birthCalendarType === 'gregorian' ? 'bg-amber-500 text-slate-950 font-black' : 'text-natural-sub'
                      }`}
                    >
                      {tr('میلادی', 'ميلادي', 'Gregorian')}
                    </button>
                  </div>
                </div>

                {/* Primary Input with Instant Auto-Sync */}
                <div className="relative">
                  <input
                    type="text"
                    value={
                      birthCalendarType === 'shamsi'
                        ? birthDateShamsi
                        : birthCalendarType === 'qamari'
                        ? birthDateQamari
                        : birthDateGregorian
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (birthCalendarType === 'shamsi') {
                        setBirthDateShamsi(val);
                        setBirthDate(val);
                        const conv = convertDateToAllCalendars('shamsi', val);
                        if (conv.qamari) setBirthDateQamari(conv.qamari);
                        if (conv.gregorian) setBirthDateGregorian(conv.gregorian);
                      } else if (birthCalendarType === 'qamari') {
                        setBirthDateQamari(val);
                        const conv = convertDateToAllCalendars('qamari', val);
                        if (conv.shamsi) {
                          setBirthDateShamsi(conv.shamsi);
                          setBirthDate(conv.shamsi);
                        }
                        if (conv.gregorian) setBirthDateGregorian(conv.gregorian);
                      } else {
                        setBirthDateGregorian(val);
                        const conv = convertDateToAllCalendars('gregorian', val);
                        if (conv.shamsi) {
                          setBirthDateShamsi(conv.shamsi);
                          setBirthDate(conv.shamsi);
                        }
                        if (conv.qamari) setBirthDateQamari(conv.qamari);
                      }
                    }}
                    placeholder={
                      birthCalendarType === 'shamsi'
                        ? tr('مثال: ۱۳۴۰/۰۲/۱۵ یا ۱۳۴۰', 'مثال: ١٣٤٠/٠٢/١٥', 'e.g. 1340/02/15 or 1340')
                        : birthCalendarType === 'qamari'
                        ? tr('مثال: ۱۳۸۱/۱۱/۰۴ یا ۱۳۸۱ هـ.ق', 'مثال: ١٣٨١/١١/٠٤ هـ', 'e.g. 1381/11/04 AH')
                        : tr('مثال: 1961/05/05 یا 1961', 'مثال: 1961/05/05', 'e.g. 1961/05/05 or 1961')
                    }
                    className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60 font-bold`}
                    id="input-birthdate"
                  />
                </div>

                {/* Badges showing corresponding dates in other calendars */}
                <div className="flex flex-wrap items-center gap-1 text-[10px] pt-0.5">
                  {birthDateShamsi && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-100/80 text-amber-900 border border-amber-200/80 font-bold">
                      {tr('شمسی:', 'شمسي:', 'Solar:')} {fmtDigits(birthDateShamsi)}
                    </span>
                  )}
                  {birthDateQamari && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 text-emerald-900 border border-emerald-200/80 font-bold">
                      {tr('قمری:', 'قمري:', 'Hijri:')} {fmtDigits(birthDateQamari)} {tr('هـ.ق', 'هـ', 'AH')}
                    </span>
                  )}
                  {birthDateGregorian && (
                    <span className="px-2 py-0.5 rounded-md bg-blue-100/80 text-blue-900 border border-blue-200/80 font-bold">
                      {tr('میلادی:', 'ميلادي:', 'Greg:')} {fmtDigits(birthDateGregorian)} {tr('م', 'م', 'AD')}
                    </span>
                  )}
                </div>

                {/* Toggle to view and fine-tune all 3 fields separately */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAllBirthCalendars(!showAllBirthCalendars)}
                    className="text-[10.5px] text-primary hover:text-primary-hover font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>{showAllBirthCalendars ? tr('بستن تنظیم تفکیکی تقویم‌ها', 'إغلاق الضبط التفصيلي للتقاويم', 'Hide Individual Calendar Fields') : tr('تنظیم و ویرایش دقیق هر سه تقویم (شمسی، قمری، میلادی)', 'ضبط وتعديل التقاويم الثلاثة بدقة', 'Edit All 3 Calendars Separately')}</span>
                  </button>

                  {showAllBirthCalendars && (
                    <div className="mt-2 space-y-2 p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-natural-border/80 text-[11px] animate-in fade-in duration-150">
                      <div>
                        <label className="text-natural-sub font-bold block mb-0.5">{tr('تاریخ هجری شمسی:', 'التاريخ الهجري الشمسي:', 'Solar Hijri Date:')}</label>
                        <input
                          type="text"
                          value={birthDateShamsi}
                          onChange={(e) => {
                            setBirthDateShamsi(e.target.value);
                            setBirthDate(e.target.value);
                          }}
                          placeholder="1340/02/15"
                          className="w-full px-2.5 py-1 border border-natural-border rounded-lg text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-natural-sub font-bold block mb-0.5">{tr('تاریخ هجری قمری (اسناد کهن):', 'التاريخ الهجري القمري:', 'Lunar Hijri Date:')}</label>
                        <input
                          type="text"
                          value={birthDateQamari}
                          onChange={(e) => setBirthDateQamari(e.target.value)}
                          placeholder="1381/11/04"
                          className="w-full px-2.5 py-1 border border-natural-border rounded-lg text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-natural-sub font-bold block mb-0.5">{tr('تاریخ میلادی (Gregorian):', 'التاريخ الميلادي:', 'Gregorian Date:')}</label>
                        <input
                          type="text"
                          value={birthDateGregorian}
                          onChange={(e) => setBirthDateGregorian(e.target.value)}
                          placeholder="1961/05/05"
                          className="w-full px-2.5 py-1 border border-natural-border rounded-lg text-xs text-left"
                          dir="ltr"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const src = birthDateShamsi || birthDate || birthDateGregorian || birthDateQamari;
                          if (src) {
                            const conv = convertDateToAllCalendars(birthDateShamsi ? 'shamsi' : birthDateGregorian ? 'gregorian' : 'qamari', src);
                            if (conv.shamsi) {
                              setBirthDateShamsi(conv.shamsi);
                              setBirthDate(conv.shamsi);
                            }
                            if (conv.qamari) setBirthDateQamari(conv.qamari);
                            if (conv.gregorian) setBirthDateGregorian(conv.gregorian);
                          }
                        }}
                        className="w-full py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 font-black rounded-lg border border-amber-300/80 text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CalendarCheck className="w-3 h-3" />
                        <span>{tr('محاسبه و تطبیق خودکار تاریخ‌ها', 'حساب ومطابقة التواريخ تلقائياً', 'Auto-Convert All Calendars')}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Death Date Multi-Calendar Box (only visible if deceased) */}
              {isDeceased ? (
                <div className="p-3 bg-natural-footer/30 dark:bg-slate-800/40 rounded-2xl border border-natural-border/70 space-y-2.5" id="form-group-deathdate">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-natural-dark flex items-center gap-1.5">
                      <IslamicDeathIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      <span>{tr('تاریخ وفات (رحمة‌الله)', 'تاريخ الوفاة (رحمه الله)', 'Death Date')}</span>
                    </label>
                    
                    {/* Calendar Mode Selector */}
                    <div className="flex items-center gap-1 bg-white dark:bg-slate-700 p-0.5 rounded-lg border border-natural-border/60 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setDeathCalendarType('shamsi')}
                        className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                          deathCalendarType === 'shamsi' ? 'bg-slate-800 text-white font-black' : 'text-natural-sub'
                        }`}
                      >
                        {tr('شمسی', 'شمسي', 'Solar')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeathCalendarType('qamari')}
                        className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                          deathCalendarType === 'qamari' ? 'bg-slate-800 text-white font-black' : 'text-natural-sub'
                        }`}
                      >
                        {tr('قمری', 'قمري', 'Hijri')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeathCalendarType('gregorian')}
                        className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                          deathCalendarType === 'gregorian' ? 'bg-slate-800 text-white font-black' : 'text-natural-sub'
                        }`}
                      >
                        {tr('میلادی', 'ميلادي', 'Gregorian')}
                      </button>
                    </div>
                  </div>

                  {/* Primary Input with Instant Auto-Sync */}
                  <div className="relative">
                    <input
                      type="text"
                      value={
                        deathCalendarType === 'shamsi'
                          ? deathDateShamsi
                          : deathCalendarType === 'qamari'
                          ? deathDateQamari
                          : deathDateGregorian
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (deathCalendarType === 'shamsi') {
                          setDeathDateShamsi(val);
                          setDeathDate(val);
                          const conv = convertDateToAllCalendars('shamsi', val);
                          if (conv.qamari) setDeathDateQamari(conv.qamari);
                          if (conv.gregorian) setDeathDateGregorian(conv.gregorian);
                        } else if (deathCalendarType === 'qamari') {
                          setDeathDateQamari(val);
                          const conv = convertDateToAllCalendars('qamari', val);
                          if (conv.shamsi) {
                            setDeathDateShamsi(conv.shamsi);
                            setDeathDate(conv.shamsi);
                          }
                          if (conv.gregorian) setDeathDateGregorian(conv.gregorian);
                        } else {
                          setDeathDateGregorian(val);
                          const conv = convertDateToAllCalendars('gregorian', val);
                          if (conv.shamsi) {
                            setDeathDateShamsi(conv.shamsi);
                            setDeathDate(conv.shamsi);
                          }
                          if (conv.qamari) setDeathDateQamari(conv.qamari);
                        }
                      }}
                      placeholder={
                        deathCalendarType === 'shamsi'
                          ? tr('مثال: ۱۳۹۵/۱۰/۱۲ یا ۱۳۹۵', 'مثال: ١٣٩٥/١٠/١٢', 'e.g. 1395/10/12 or 1395')
                          : deathCalendarType === 'qamari'
                          ? tr('مثال: ۱۴۳۸/۰۴/۰۲ هـ.ق', 'مثال: ١٤٣٨/٠٤/٠٢ هـ', 'e.g. 1438/04/02 AH')
                          : tr('مثال: 2017/01/01 یا 2017', 'مثال: 2017/01/01', 'e.g. 2017/01/01 or 2017')
                      }
                      className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60 font-bold`}
                      id="input-deathdate"
                    />
                  </div>

                  {/* Badges */}
                  <div className="flex flex-wrap items-center gap-1 text-[10px] pt-0.5">
                    {deathDateShamsi && (
                      <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-800 border border-stone-300 font-bold">
                        {tr('شمسی:', 'شمسي:', 'Solar:')} {fmtDigits(deathDateShamsi)}
                      </span>
                    )}
                    {deathDateQamari && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold">
                        {tr('قمری:', 'قمري:', 'Hijri:')} {fmtDigits(deathDateQamari)} {tr('هـ.ق', 'هـ', 'AH')}
                      </span>
                    )}
                    {deathDateGregorian && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-300 font-bold">
                        {tr('میلادی:', 'ميلادي:', 'Greg:')} {fmtDigits(deathDateGregorian)} {tr('م', 'م', 'AD')}
                      </span>
                    )}
                  </div>

                  {/* Toggle to view and fine-tune all 3 death date fields separately */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllDeathCalendars(!showAllDeathCalendars)}
                      className="text-[10.5px] text-primary hover:text-primary-hover font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span>{showAllDeathCalendars ? tr('بستن تنظیم تفکیکی تقویم‌ها', 'إغلاق الضبط التفصيلي للتقاويم', 'Hide Individual Calendar Fields') : tr('تنظیم و تطبیق دقیق هر سه تقویم فوت', 'ضبط ومطابقة تقاويم الوفاة الثلاثة', 'Edit All 3 Death Calendars')}</span>
                    </button>

                    {showAllDeathCalendars && (
                      <div className="mt-2 space-y-2 p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-natural-border/80 text-[11px] animate-in fade-in duration-150">
                        <div>
                          <label className="text-natural-sub font-bold block mb-0.5">{tr('تاریخ فوت هجری شمسی:', 'تاريخ الوفاة الهجري الشمسي:', 'Death Date (Solar Hijri):')}</label>
                          <input
                            type="text"
                            value={deathDateShamsi}
                            onChange={(e) => {
                              setDeathDateShamsi(e.target.value);
                              setDeathDate(e.target.value);
                            }}
                            placeholder="1395/10/12"
                            className="w-full px-2.5 py-1 border border-natural-border rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-natural-sub font-bold block mb-0.5">{tr('تاریخ فوت هجری قمری:', 'تاريخ الوفاة الهجري القمري:', 'Death Date (Lunar Hijri):')}</label>
                          <input
                            type="text"
                            value={deathDateQamari}
                            onChange={(e) => setDeathDateQamari(e.target.value)}
                            placeholder="1438/04/02"
                            className="w-full px-2.5 py-1 border border-natural-border rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-natural-sub font-bold block mb-0.5">{tr('تاریخ فوت میلادی:', 'تاريخ الوفاة الميلادي:', 'Death Date (Gregorian):')}</label>
                          <input
                            type="text"
                            value={deathDateGregorian}
                            onChange={(e) => setDeathDateGregorian(e.target.value)}
                            placeholder="2017/01/01"
                            className="w-full px-2.5 py-1 border border-natural-border rounded-lg text-xs text-left"
                            dir="ltr"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-natural-footer/10 rounded-2xl border border-dashed border-natural-border/60 flex flex-col justify-center items-center text-center text-xs text-natural-sub">
                  <div className="p-2 rounded-full bg-emerald-100 text-emerald-800 mb-1.5 font-bold">
                    {tr('در قید حیات', 'على قيد الحياة', 'Living')}
                  </div>
                  <span className="text-[11px]">{tr('با فعال‌سازی گزینه «متوفی»، امکان درج تاریخ وفات به شمسی، قمری و میلادی فراهم می‌گردد.', 'بتفعيل خيار «متوفى»، يمكن إدخال تاريخ الوفاة بالتقاويم الثلاثة.', 'Switch status to "Deceased" to record death dates across all 3 calendars.')}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Birth Place */}
              <div className="space-y-1.5" id="form-group-birthplace">
                <label className="text-xs font-bold text-natural-sub flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  <span>{tr('محل تولد', 'مكان الميلاد', 'Birth Place')}</span>
                </label>
                <input
                  type="text"
                  value={birthPlace}
                  onChange={(e) => setBirthPlace(e.target.value)}
                  placeholder={tr('مثال: کاریان', 'مثال: كاريان', 'e.g. Karyan')}
                  className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60`}
                  id="input-birthplace"
                />
              </div>

              {/* Current Residence - only visible if alive; Place of Death - only visible if deceased */}
              {!isDeceased ? (
                <div className="space-y-1.5" id="form-group-residence">
                  <label className="text-xs font-bold text-natural-sub flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    <span>{tr('محل سکونت فعلی', 'مكان الإقامة الحالي', 'Current Residence')}</span>
                  </label>
                  <input
                    type="text"
                    value={currentResidence}
                    onChange={(e) => setCurrentResidence(e.target.value)}
                    placeholder={tr('مثال: کاریان', 'مثال: كاريان', 'e.g. Karyan')}
                    className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60`}
                    id="input-residence"
                  />
                </div>
              ) : (
                <div className="space-y-1.5" id="form-group-deathplace">
                  <label className="text-xs font-bold text-natural-sub flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{tr('محل وفات', 'مكان الوفاة', 'Place of Death')}</span>
                  </label>
                  <input
                    type="text"
                    value={deathPlace}
                    onChange={(e) => setDeathPlace(e.target.value)}
                    placeholder={tr('مثال: کاریان', 'مثال: كاريان', 'e.g. Karyan')}
                    className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60`}
                    id="input-deathplace"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Professional & Contact */}
          <div className="space-y-4" id="section-professional">
            <h4 className="text-xs font-bold text-natural-sub uppercase tracking-wider border-b border-natural-border pb-2">{tr('اطلاعات حرفه‌ای و تماس', 'المعلومات المهنية والتواصل', 'Occupation & Contact')}</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Occupation */}
              <div className="space-y-1.5" id="form-group-occupation">
                <label className="text-xs font-bold text-natural-sub flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 text-primary" />
                  <span>{tr('شغل / حرفه', 'المهنة / العمل', 'Occupation')}</span>
                </label>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder={tr('مثال: مهندس معمار', 'مثال: مهندس معماري', 'e.g. Architect / Merchant')}
                  className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark placeholder-natural-sub/60`}
                  id="input-occupation"
                />
              </div>

              {/* Phone (only if alive) */}
              {!isDeceased && (
                <div className="space-y-1.5" id="form-group-phone">
                  <label className="text-xs font-bold text-natural-sub flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-primary" />
                    <span>{tr('تلفن همراه', 'رقم الهاتف', 'Phone Number')}</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={tr('مثال: ۰۹۱۲۳۴۵۶۷۸۹', 'مثال: 09123456789', 'e.g. +98 912 345 6789')}
                    className="w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all text-left font-mono text-natural-dark placeholder-natural-sub/60"
                    id="input-phone"
                  />
                </div>
              )}
            </div>

            {/* Email (only if alive) */}
            {!isDeceased && (
              <div className="space-y-1.5" id="form-group-email">
                <label className="text-xs font-bold text-natural-sub flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-primary" />
                  <span>{tr('ایمیل', 'البريد الإلكتروني', 'Email')}</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@mail.com"
                  className="w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all text-left font-mono text-natural-dark placeholder-natural-sub/60"
                  id="input-email"
                />
              </div>
            )}
          </div>

          {/* Section 4: Relationship Links */}
          <div className="space-y-4 border-t border-natural-border/60 pt-4" id="section-relationships">
            <div className="flex items-center justify-between border-b border-natural-border/60 pb-2">
              <h4 className="text-xs font-bold text-natural-sub uppercase tracking-wider">
                {tr('پیوند با سایر اعضای خانواده', 'الروابط مع أفراد العائلة', 'Family Links & Relationships')}
              </h4>
              <span className="text-[11px] font-semibold text-primary">
                {tr('امکان انتخاب از شجره یا ورود مستقیم نام و نام خانوادگی', 'الاختيار من الشجرة أو الإدخال اليدوي للاسم', 'Select from tree or enter manually')}
              </span>
            </div>

            {/* Father Selection Dropdown */}
            <div className="bg-white/80 border border-natural-border/80 rounded-2xl p-4 space-y-2.5 shadow-2xs" id="form-group-link-father">
              <label className="text-xs font-bold text-natural-dark flex items-center gap-1.5">
                <User className="w-4 h-4 text-blue-600" />
                <span>{tr('پدر', 'الأب', 'Father')}</span>
              </label>

              {motherSpouses.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap p-2 bg-blue-50/70 rounded-xl border border-blue-200/70 text-xs">
                  <span className="text-[11px] font-bold text-blue-900">{tr('همسران مادر انتخابی:', 'أزواج الأم المختارة:', 'Spouses of selected mother:')}</span>
                  {motherSpouses.map((sp) => {
                    const isSelected = fatherId === sp.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => {
                          setFatherId(sp.id);
                          setIsNotFromSpouse(false);
                        }}
                        className={`px-2 py-0.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-700 text-white shadow-xs'
                            : 'bg-white text-blue-900 border border-blue-300 hover:bg-blue-100'
                        }`}
                      >
                        {isSelected && '✓ '}
                        {getDisplayMemberName(sp, allMembers, isGenderUnlocked, language, 'lady')}{' '}
                        {sp.fatherId && allMembers[sp.fatherId] && !isFemaleMemberLocked(allMembers[sp.fatherId], allMembers, isGenderUnlocked)
                          ? `(${tr('فرزند:', 'ابن:', 'Child of:')} ${getLocalizedText(allMembers[sp.fatherId].firstName, language)})`
                          : ''}
                      </button>
                    );
                  })}
                </div>
              )}

              <select
                value={fatherId}
                onChange={(e) => setFatherId(e.target.value)}
                className={`w-full px-3 py-2 border border-natural-border rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark font-medium cursor-pointer`}
                id="select-father"
              >
                <option value="">{tr('-- بدون انتخاب پدر --', '-- بدون اختيار الأب --', '-- No Father Selected --')}</option>
                {availableFathers.map((f) => {
                  const birthYear = f.birthDate ? String(f.birthDate).split('/')[0] : '';
                  const fFather = f.fatherId && allMembers[f.fatherId] ? getLocalizedText(allMembers[f.fatherId].firstName, language) : '';
                  return (
                    <option key={f.id} value={f.id}>
                      {getLocalizedMemberFullName(f, language)} {fFather ? `(${tr('فرزند:', 'ابن:', 'Child of:')} ${fFather})` : tr('(ریشه تبار)', '(جذر النسب)', '(Root)')} {f.clan ? `(${getLocalizedText(f.clan, language)})` : ''} {birthYear ? `- ${tr('متولد', 'مواليد', 'b.')} ${fmtDigits(birthYear)}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Detach child from spouse checkbox */}
            {hasAnyParentSpouses && (
              <div className={`bg-amber-50/80 border border-amber-300/80 rounded-xl p-3 flex items-start gap-2.5 ${isRtl ? 'text-right' : 'text-left'} shadow-2xs`} id="box-child-not-from-spouse">
                <input
                  type="checkbox"
                  id="checkbox-child-not-from-spouse"
                  checked={isNotFromSpouse}
                  onChange={(e) => setIsNotFromSpouse(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded text-amber-700 border-amber-300 focus:ring-amber-600 cursor-pointer"
                />
                <label htmlFor="checkbox-child-not-from-spouse" className="text-xs text-amber-950 cursor-pointer select-none">
                  <span className="font-bold block text-amber-950">
                    {tr('این فرزند از همسر این والد نیست (جداسازی از زوجین)', 'هذا الابن/الابنة ليس من زوج/زوجة هذا الوالد (فصل عن الزوجين)', 'Not from this parent’s spouse (detach couple line)')}
                  </span>
                  <span className="text-[11px] text-amber-800 block mt-0.5">
                    {tr(
                      'به صورت پیش‌فرض، خط اتصال فرزندان به وسط دو زوج متصل می‌شود. در صورت فعال بودن این گزینه، این فرزند فقط به همین والد اختصاص می‌یابد و از همسر او جدا می‌شود.',
                      'افتراضياً يتصل خط الأبناء بمنتصف الزوجين. بتفعيل هذا الخيار يرتبط الابن بهذا الوالد فقط.',
                      'By default, children connect from the midpoint of the couple. Enable this to link the child strictly to one parent.'
                    )}
                  </span>
                </label>
              </div>
            )}

            {/* Mother & Spouse Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Mother Selection & Manual Entry Card */}
              <div className="bg-white/80 border border-natural-border/80 rounded-2xl p-4 space-y-3 shadow-2xs" id="group-mother-selection">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-natural-border/40 pb-2.5">
                  <label className="text-xs font-bold text-natural-dark flex items-center gap-1.5">
                    <User className="w-4 h-4 text-pink-600" />
                    <span>{tr('مادر', 'الأم', 'Mother')}</span>
                  </label>

                  {/* Mode Selector Tabs */}
                  <div className="flex bg-natural-footer/70 p-0.5 rounded-xl border border-natural-border/50 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setMotherMode('tree')}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        motherMode === 'tree'
                          ? 'bg-primary text-white shadow-2xs font-extrabold'
                          : 'text-natural-sub hover:text-natural-dark'
                      }`}
                      id="btn-mother-mode-tree"
                    >
                      {tr('انتخاب از شجره', 'الاختيار من الشجرة', 'From Tree')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMotherMode('custom')}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        motherMode === 'custom'
                          ? 'bg-amber-700 text-white shadow-2xs font-extrabold'
                          : 'text-natural-sub hover:text-natural-dark'
                      }`}
                      id="btn-mother-mode-custom"
                    >
                      {tr('ورود دستی نام و فامیلی', 'إدخال يدوي للاسم', 'Manual Entry')}
                    </button>
                  </div>
                </div>

                {fatherSpouses.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap p-2 bg-pink-50/70 rounded-xl border border-pink-200/70 text-xs">
                    <span className="text-[11px] font-bold text-pink-900">{tr('همسران پدر انتخابی:', 'زوجات الأب المختار:', 'Spouses of selected father:')}</span>
                    {fatherSpouses.map((sp) => {
                      const isSelected = motherId === sp.id;
                      const spLocked = isFemaleMemberLocked(sp, allMembers, isGenderUnlocked);
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => {
                            setMotherId(sp.id);
                            setMotherMode('tree');
                            setIsNotFromSpouse(false);
                          }}
                          className={`px-2 py-0.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-pink-700 text-white shadow-xs'
                              : 'bg-white text-pink-900 border border-pink-300 hover:bg-pink-100'
                          }`}
                        >
                          {isSelected && '✓ '}
                          {getDisplayMemberName(sp, allMembers, isGenderUnlocked, language, 'mother')}{' '}
                          {!spLocked && sp.fatherId && allMembers[sp.fatherId]
                            ? `(${tr('فرزند:', 'ابنة:', 'Child of:')} ${getLocalizedText(allMembers[sp.fatherId].firstName, language)})`
                            : ''}
                        </button>
                      );
                    })}
                  </div>
                )}

                {motherMode === 'tree' ? (
                  <div className="space-y-1" id="mother-select-container">
                    <select
                      value={motherId}
                      onChange={(e) => setMotherId(e.target.value)}
                      className={`w-full px-3 py-2 border border-natural-border rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark font-medium cursor-pointer`}
                      id="select-mother"
                    >
                      <option value="">{tr('-- بدون انتخاب مادر --', '-- بدون اختيار الأم --', '-- No Mother Selected --')}</option>
                      {availableMothers.map((m) => {
                        const isLocked = isFemaleMemberLocked(m, allMembers, isGenderUnlocked);
                        const birthYear = !isLocked && m.birthDate ? String(m.birthDate).split('/')[0] : '';
                        const mFather = !isLocked && m.fatherId && allMembers[m.fatherId] ? getLocalizedText(allMembers[m.fatherId].firstName, language) : '';
                        const mSpouseObj = m.spouseId && allMembers[m.spouseId] ? allMembers[m.spouseId] : null;
                        const mLabel = isLocked
                          ? `${getDisplayMemberName(m, allMembers, isGenderUnlocked, language, 'mother')}${
                              mSpouseObj && !isFemaleMemberLocked(mSpouseObj, allMembers, isGenderUnlocked)
                                ? ` · ${tr('همسر', 'زوجة', 'Spouse of')} ${getLocalizedMemberFullName(mSpouseObj, language)}`
                                : ''
                            }`
                          : `${getLocalizedMemberFullName(m, language)} ${mFather ? `(${tr('فرزند:', 'ابنة:', 'Child of:')} ${mFather})` : tr('(ریشه تبار)', '(جذر النسب)', '(Root)')} ${m.clan ? `(${getLocalizedText(m.clan, language)})` : ''} ${birthYear ? `- ${tr('متولد', 'مواليد', 'b.')} ${fmtDigits(birthYear)}` : ''}`;
                        return (
                          <option key={m.id} value={m.id}>
                            {mLabel}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-2.5 bg-amber-50/50 p-3 rounded-xl border border-amber-200/60" id="mother-custom-container">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-natural-sub block mb-1">{tr('نام کوچک مادر', 'الاسم الأول للأم', 'Mother First Name')}</label>
                        <input
                          type="text"
                          value={customMotherFirstName}
                          onChange={(e) => setCustomMotherFirstName(e.target.value)}
                          placeholder={tr('مثال: فاطمه', 'مثال: فاطمة', 'e.g. Fatemeh')}
                          className={`w-full px-3 py-1.5 border border-amber-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-amber-600 ${isRtl ? 'text-right' : 'text-left'} font-medium`}
                          id="input-custom-mother-firstname"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-natural-sub block mb-1">{tr('نام خانوادگی مادر', 'لقب عائلة الأم', 'Mother Last Name')}</label>
                        <input
                          type="text"
                          value={customMotherLastName}
                          onChange={(e) => setCustomMotherLastName(e.target.value)}
                          placeholder={tr(`مثال: ${lastName || 'احمدی'}`, `مثال: ${lastName || 'الأحمدي'}`, `e.g. ${lastName || 'Ahmadi'}`)}
                          className={`w-full px-3 py-1.5 border border-amber-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-amber-600 ${isRtl ? 'text-right' : 'text-left'} font-medium`}
                          id="input-custom-mother-lastname"
                        />
                      </div>
                    </div>
                    
                    {/* Helper feedback indicator */}
                    {(customMotherFirstName || '').trim() && (
                      <div className="text-[11px] font-medium text-amber-900 bg-amber-100/90 px-2.5 py-1.5 rounded-lg border border-amber-300/80 flex items-center justify-between">
                        <span>
                          {(() => {
                            try {
                              const typedName = (customMotherFirstName || '').trim();
                              if (!typedName) return null;
                              const typedLast = (customMotherLastName || '').trim() || (lastName || '').trim();
                              const match = Object.values(allMembers || {}).find(
                                (m) =>
                                  m &&
                                  m.gender === 'female' &&
                                  (m.firstName ? String(m.firstName) : '').trim().toLowerCase() === typedName.toLowerCase() &&
                                  (m.lastName ? String(m.lastName) : '').trim().toLowerCase() === typedLast.toLowerCase()
                              );
                              if (match && !isFemaleMemberLocked(match, allMembers, isGenderUnlocked)) {
                                return tr(
                                  `💡 عضو موجود با نام "${match.firstName || ''} ${match.lastName || ''}" پیدا شد و پیوند داده می‌شود.`,
                                  `💡 تم العثور على العضو «${getLocalizedMemberFullName(match, language)}» وسيتم ربطه.`,
                                  `💡 Existing member "${getLocalizedMemberFullName(match, language)}" found and will be linked.`
                                );
                              }
                              return tr(
                                `✨ عضو جدید با نام "${typedName} ${typedLast}" ایجاد و به عنوان مادر وصل می‌شود.`,
                                `✨ سيتم إنشاء وربط «${typedName} ${typedLast}» كأم.`,
                                `✨ New member "${typedName} ${typedLast}" will be created and linked as mother.`
                              );
                            } catch {
                              return null;
                            }
                          })()}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Spouse Selection & Multi-Spouse Management Card */}
              <div className="bg-white/90 border border-rose-200/80 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm" id="group-spouse-selection">
                {/* Header */}
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-rose-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shadow-2xs shrink-0">
                      <Heart className="w-4 h-4 fill-white" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-black text-natural-dark flex items-center gap-2">
                        {tr('اطلاعات همسر / همسران', 'بيانات الزوج / الزوجات', 'Spouse(s) Information')}
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                          {effectiveSpouseList.length > 0
                            ? `${fmtDigits(effectiveSpouseList.length)} ${tr('همسر ثبت‌شده', 'شريك مسجّل', 'spouse(s)')}`
                            : tr('بدون همسر', 'بدون شريك', 'No spouse')}
                        </span>
                      </h4>
                      <p className="text-[11px] text-natural-sub mt-0.5">
                        {tr('ثبت و مدیریت همسران، تعیین همسر اصلی و تنظیم پیوند زوجین', 'إدارة الأزواج وتحديد الشريك الرئيسي وضبط الروابط', 'Manage spouses, set primary partner & marriage status')}
                      </p>
                    </div>
                  </div>

                  {/* Mode Selector Tabs for adding */}
                  <div className="flex bg-natural-footer/80 p-1 rounded-xl border border-natural-border/60 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setSpouseMode('tree')}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                        spouseMode === 'tree'
                          ? 'bg-primary text-white shadow-2xs font-extrabold'
                          : 'text-natural-sub hover:text-natural-dark'
                      }`}
                      id="btn-spouse-mode-tree"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>{tr('انتخاب از شجره', 'من الشجرة', 'From Tree')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpouseMode('custom')}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                        spouseMode === 'custom'
                          ? 'bg-rose-600 text-white shadow-2xs font-extrabold'
                          : 'text-natural-sub hover:text-natural-dark'
                      }`}
                      id="btn-spouse-mode-custom"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{tr('ورود مشخصات همسر جدید', 'إضافة شريك جديد', 'Add New Spouse')}</span>
                    </button>
                  </div>
                </div>

                {/* Relative Of Notice if adding as spouse */}
                {relativeOf && relativeOf.type === 'spouse' && allMembers[relativeOf.memberId] && (
                  <div className="bg-rose-50/80 border border-rose-300/80 rounded-xl p-3 text-xs text-rose-950 flex items-center gap-2">
                    <Heart className="w-4 h-4 text-rose-600 fill-rose-600 shrink-0" />
                    <span>
                      {tr('این عضو به عنوان همسر برای', 'يُضاف هذا العضو كزوج/زوجة لـ', 'Adding this person as spouse of')}{' '}
                      <strong>{getDisplayMemberName(allMembers[relativeOf.memberId], allMembers, isGenderUnlocked, language, 'lady')}</strong>.
                    </span>
                  </div>
                )}

                {/* Registered Spouses List */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-natural-dark block">
                    {tr('فهرست همسران ثبت‌شده:', 'قائمة الأزواج المسجلين:', 'Registered Spouses:')}
                  </label>

                  {effectiveSpouseList.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(() => {
                        const selfSpouseLike = { isDeceased, divorcedSpouseIds, id: editMember?.id };
                        const primarySpouseId =
                          (spouseId && effectiveSpouseList.some((s) => s.id === spouseId && !getSpouseRelationStatus(selfSpouseLike, s, effectiveSpouseList).isFormer))
                            ? spouseId
                            : (effectiveSpouseList.find((s) => !getSpouseRelationStatus(selfSpouseLike, s, effectiveSpouseList).isFormer)?.id || effectiveSpouseList[0]?.id);
                        return effectiveSpouseList.map((sp, idx) => {
                        const spStatus = getSpouseRelationStatus(selfSpouseLike, sp, effectiveSpouseList);
                        const isPrimary = sp.id === primarySpouseId;
                        const isDivorced = spStatus.isDivorced;
                        const isDeceasedFormer = spStatus.isDeceasedFormer;
                        const isFormer = spStatus.isFormer;
                        const spLocked = isFemaleMemberLocked(sp, allMembers, isGenderUnlocked);
                        const displaySpName = getDisplayMemberName(sp, allMembers, isGenderUnlocked, language, 'wife');
                        return (
                          <div
                            key={sp.id}
                            className={`rounded-xl border p-3 flex flex-col gap-2 transition-all shadow-2xs ${
                              isDivorced
                                ? 'bg-amber-50/80 border-amber-300 ring-1 ring-amber-200'
                                : isDeceasedFormer
                                ? 'bg-stone-100/85 border-stone-300 ring-1 ring-stone-200'
                                : isPrimary
                                ? 'bg-rose-50/90 border-rose-300 ring-1 ring-rose-200'
                                : 'bg-natural-footer/40 border-natural-border/70 hover:bg-natural-footer/70'
                            }`}
                            id={`spouse-item-${sp.id}`}
                          >
                            <div className="flex items-center justify-between gap-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                                    isDivorced
                                      ? 'bg-amber-200 text-amber-900 border border-amber-300'
                                      : isDeceasedFormer
                                      ? 'bg-stone-300 text-stone-800 border border-stone-400'
                                      : sp.gender === 'female'
                                      ? 'bg-pink-100 text-pink-700 border border-pink-200'
                                      : 'bg-blue-100 text-blue-700 border border-blue-200'
                                  }`}
                                >
                                  {spLocked ? '🔒' : displaySpName ? displaySpName[0] : '؟'}
                                </div>
                                <div className="truncate">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-black text-natural-dark truncate">
                                      {displaySpName}
                                    </span>
                                    {isDivorced ? (
                                      <span className="text-[10px] font-black px-2 py-0.2 rounded-full bg-amber-200 text-amber-950 border border-amber-300 shadow-2xs">
                                        {tr('همسر قبلی (طلاق گرفته)', 'شريك سابق (مطلّق)', 'Previous Spouse (Divorced)')}
                                      </span>
                                    ) : isDeceasedFormer ? (
                                      <span className="text-[10px] font-black px-2 py-0.2 rounded-full bg-stone-200 text-stone-800 border border-stone-300 shadow-2xs">
                                        {!spLocked
                                          ? tr('همسر قبلی (درگذشته)', 'شريك سابق (متوفى)', 'Previous Spouse (Deceased)')
                                          : tr('همسر قبلی', 'شريك سابق', 'Previous Spouse')}
                                      </span>
                                    ) : spStatus.isCurrentExplicit ? (
                                      <span className="text-[10px] font-extrabold px-2 py-0.2 rounded-full bg-rose-600 text-white shadow-2xs">
                                        {isPrimary
                                          ? tr('همسر فعلی (اصلی)', 'الشريك الحالي (الرئيسي)', 'Current (Primary)')
                                          : spStatus.activeCount > 1
                                          ? `${tr('همسر فعلی', 'الشريك الحالي', 'Current')} ${fmtDigits(spStatus.activeIndex)}`
                                          : tr('همسر فعلی', 'الشريك الحالي', 'Current Spouse')}
                                      </span>
                                    ) : isPrimary ? (
                                      <span className="text-[10px] font-extrabold px-2 py-0.2 rounded-full bg-rose-600 text-white shadow-2xs">
                                        {tr('همسر اصلی', 'الشريك الرئيسي', 'Primary Spouse')}
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                                        {tr('همسر', 'شريك', 'Spouse')} {fmtDigits(idx + 1)}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px] text-natural-sub block truncate mt-0.5">
                                    {!spLocked && sp.clan ? `${tr('طایفه', 'فرع', 'Clan')} ${getLocalizedText(sp.clan, language)}` : (sp.gender === 'female' ? tr('همسر (زن)', 'الزوجة', 'Spouse (F)') : tr('همسر (مرد)', 'الزوج', 'Spouse (M)'))}
                                    {!spLocked && sp.birthDate ? ` • ${tr('متولد', 'مواليد', 'b.')} ${fmtDigits(sp.birthDate)}` : ''}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {!isPrimary && !isFormer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reordered = [sp.id, ...spouseIds.filter((id) => id !== sp.id)];
                                      setSpouseIds(reordered);
                                      setSpouseId(sp.id);
                                    }}
                                    className="text-[10px] font-bold px-2 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-800 border border-rose-200 transition-all cursor-pointer shadow-2xs"
                                    title={tr('تعیین به عنوان همسر اصلی', 'تعيين كشريك رئيسي', 'Set as Primary Spouse')}
                                    id={`btn-set-primary-spouse-${sp.id}`}
                                  >
                                    {tr('اصلی شود', 'تعيين كرئيسي', 'Set Primary')}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = spouseIds.filter((id) => id !== sp.id);
                                    const nextDivorced = divorcedSpouseIds.filter((id) => id !== sp.id);
                                    setSpouseIds(next);
                                    setDivorcedSpouseIds(nextDivorced);
                                    setSpouseId(next.find((id) => !nextDivorced.includes(id)) || next[0] || '');
                                    setCustomSpousesCreated((prev) => prev.filter((c) => c.id !== sp.id));
                                    setChildSeparations((prev) => {
                                      const updated = { ...prev };
                                      Object.entries(updated).forEach(([cId, val]) => {
                                        if (val === sp.id) {
                                          updated[cId] = 'unassigned';
                                        }
                                      });
                                      return updated;
                                    });
                                  }}
                                  className="text-[10px] font-bold text-rose-700 hover:text-white bg-white hover:bg-rose-600 p-1.5 rounded-lg transition-all border border-rose-300 cursor-pointer shadow-2xs"
                                  title={tr('حذف این همسر و قطع پیوند', 'إزالة هذا الشريك وفصل الرابط', 'Remove Spouse Link')}
                                  id={`btn-remove-spouse-${sp.id}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Marital Status Toggle Button */}
                            <div className="pt-2 border-t border-natural-border/50 flex items-center justify-between gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  const willBeDivorced = !divorcedSpouseIds.includes(sp.id);
                                  const nextDivorced = willBeDivorced
                                    ? [...divorcedSpouseIds, sp.id]
                                    : divorcedSpouseIds.filter((id) => id !== sp.id);
                                  setDivorcedSpouseIds(nextDivorced);
                                  if (willBeDivorced && spouseId === sp.id) {
                                    const altActive = spouseIds.find((id) => id !== sp.id && !nextDivorced.includes(id));
                                    if (altActive) setSpouseId(altActive);
                                  }
                                }}
                                className={`text-[10.5px] font-bold px-2.5 py-1 rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs ${
                                  isDivorced
                                    ? 'bg-amber-100 text-amber-950 border-amber-400 hover:bg-amber-200 font-black'
                                    : 'bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300'
                                }`}
                                title={tr('برای تغییر وضعیت میان همسر فعلی و طلاق گرفته کلیک کنید', 'انقر للتبديل بين الشريك الحالي والمطلّق', 'Toggle Married / Divorced Status')}
                                id={`btn-toggle-divorce-${sp.id}`}
                              >
                                {isDivorced ? (
                                  <>
                                    <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" />
                                    <span>{tr('وضعیت: طلاق گرفته (همسر قبلی)', 'الحالة: مطلّق (شريك سابق)', 'Status: Divorced (Previous)')}</span>
                                  </>
                                ) : isDeceasedFormer ? (
                                  <>
                                    <span className="w-2 h-2 rounded-full bg-stone-500 shrink-0" />
                                    <span>
                                      {!spLocked
                                        ? tr('وضعیت: همسر قبلی (درگذشته)', 'الحالة: شريك سابق (متوفى)', 'Status: Previous (Deceased)')
                                        : tr('وضعیت: همسر قبلی', 'الحالة: شريك سابق', 'Status: Previous')}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Heart className="w-3 h-3 text-rose-500 fill-rose-500 shrink-0" />
                                    <span>{tr('وضعیت: همسر فعلی (پایدار)', 'الحالة: شريك حالي', 'Status: Current')}</span>
                                  </>
                                )}
                              </button>
                              <span className="text-[10px] text-natural-sub">
                                {isDivorced
                                  ? tr('در شجره با نشان «متارکه / قبلی» نمایش می‌یابد', 'يُعرض بشارة «انفصال / سابق» في الشجرة', 'Shown as previous on tree')
                                  : isDeceasedFormer
                                  ? tr('در شجره با نشان «همسر قبلی» نمایش می‌یابد', 'يُعرض بشارة «شريك سابق» في الشجرة', 'Shown as previous spouse on tree')
                                  : tr('پیوند جاری در شجره‌نامه', 'رابط حالي في الشجرة', 'Active link in tree')}
                              </span>
                            </div>
                          </div>
                        );
                      });
                      })()}
                    </div>
                  ) : (
                    <div className="bg-natural-footer/50 border border-natural-border/70 rounded-xl p-3.5 text-center text-xs text-natural-sub">
                      {tr(
                        'هنوز هیچ همسری برای این شخص ثبت نشده است. از بخش زیر می‌توانید همسر را از اعضای شجره‌نامه انتخاب نموده یا مشخصات او را دستی وارد نمایید.',
                        'لم يُسجّل أي شريك بعد. يمكنك اختياره من الشجرة أو إدخال بياناته يدوياً أدناه.',
                        'No spouse added yet. Select from the tree or enter details manually below.'
                      )}
                    </div>
                  )}
                </div>

                {/* Adding Section: Select from Tree */}
                {spouseMode === 'tree' && (
                  <div className="bg-natural-footer/40 border border-natural-border/80 rounded-xl p-3.5 space-y-2.5" id="spouse-tree-selector-panel">
                    <label className="text-xs font-bold text-natural-dark block">
                      {tr('افزودن همسر از بین اعضای موجود در شجره‌نامه:', 'إضافة شريك من أعضاء الشجرة الحاليين:', 'Add spouse from existing members:')}
                    </label>
                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                      <select
                        value=""
                        onChange={(e) => {
                          const newId = e.target.value;
                          if (!newId) return;
                          const candidate = allMembers[newId];
                          if (forbiddenLineageSpouseIds.has(newId)) {
                            const candName = candidate ? getDisplayMemberName(candidate, allMembers, isGenderUnlocked, language, 'lady') : '';
                            setFormError(
                              tr(
                                `خطا در انتخاب همسر: عضو انتخابی («${candName}») جزو اجداد یا نوادگان مستقیم این شخص است و پیوند همسری با او باعث چرخه نامعتبر در شجره‌نامه می‌شود.`,
                                `خطأ: العضو «${candName}» من الأصول أو الفروع المباشرين ولا يمكن ربطه كشريك.`,
                                `Error: "${candName}" is a direct ancestor/descendant and cannot be linked as spouse.`
                              )
                            );
                            e.target.value = '';
                            return;
                          }
                          if (candidate && candidate.gender === gender) {
                            setFormError(
                              tr(
                                `خطا در انتخاب همسر: پیوند همسری فقط میان زن و مرد امکان‌پذیر است.`,
                                `خطأ: لا يمكن اختيار شريك من نفس الجنس.`,
                                `Error: spouse link must connect opposite genders.`
                              )
                            );
                            e.target.value = '';
                            return;
                          }
                          if (newId && !spouseIds.includes(newId)) {
                            const next = [...spouseIds, newId];
                            setSpouseIds(next);
                            if (!spouseId) setSpouseId(newId);
                          }
                        }}
                        className={`w-full px-3 py-2 border border-natural-border rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} text-natural-dark font-medium cursor-pointer shadow-2xs`}
                        id="select-spouse-from-tree"
                      >
                        <option value="">{tr('-- انتخاب عضوی از شجره‌نامه به عنوان همسر --', '-- اختر عضواً من الشجرة كشريك --', '-- Select a Tree Member as Spouse --')}</option>
                        {availableSpouses
                          .filter((s) => !effectiveSpouseList.some((e) => e.id === s.id))
                          .map((s) => {
                            const isLocked = isFemaleMemberLocked(s, allMembers, isGenderUnlocked);
                            if (isLocked) {
                              const sFatherObj = s.fatherId && allMembers[s.fatherId] ? allMembers[s.fatherId] : null;
                              const sFatherLocked = sFatherObj && isFemaleMemberLocked(sFatherObj, allMembers, isGenderUnlocked);
                              const sFatherHint = sFatherObj && !sFatherLocked ? ` · ${tr('فرزند:', 'ابنة:', 'Child of:')} ${getLocalizedMemberFullName(sFatherObj, language)}` : '';
                              return (
                                <option key={s.id} value={s.id}>
                                  {getDisplayMemberName(s, allMembers, isGenderUnlocked, language, 'wife')}{sFatherHint}
                                </option>
                              );
                            }
                            const birthYear = s.birthDate ? String(s.birthDate).split('/')[0] : '';
                            const sFather = s.fatherId && allMembers[s.fatherId] ? getLocalizedText(allMembers[s.fatherId].firstName, language) : '';
                            const sMotherObj = s.motherId && allMembers[s.motherId] ? allMembers[s.motherId] : null;
                            const sMother = sMotherObj && !isFemaleMemberLocked(sMotherObj, allMembers, isGenderUnlocked)
                              ? getLocalizedText(sMotherObj.firstName, language)
                              : sMotherObj
                              ? getMaskedRelativeLabel('mother', language, false)
                              : '';
                            const originLabel = sFather
                              ? `(${tr('فرزند:', 'ابن/بنت:', 'Child of:')} ${sFather})`
                              : sMother
                              ? `(${tr('مادر:', 'الأم:', 'Mother:')} ${sMother})`
                              : s.isRoot || s.isFocalRoot
                              ? tr('(ریشه تبار)', '(جذر النسب)', '(Root)')
                              : tr('(خارج از شجره)', '(من خارج العائلة)', '(External)');
                            return (
                              <option key={s.id} value={s.id}>
                                {getLocalizedMemberFullName(s, language)} {originLabel} {s.clan ? `(${getLocalizedText(s.clan, language)})` : ''} {birthYear ? `- ${tr('متولد', 'مواليد', 'b.')} ${fmtDigits(birthYear)}` : ''}
                              </option>
                            );
                          })}
                      </select>
                    </div>
                    <p className="text-[11px] text-natural-sub">
                      {tr(
                        '💡 با انتخاب هر شخص، او بلافاصله به فهرست همسران این شخص اضافه می‌شود و پیوند دوطرفه در شجره‌نامه برقرار خواهد شد.',
                        '💡 باختيار أي شخص يُضاف فوراً لقائمة الأزواج ويُنشأ رابط ثنائي في الشجرة.',
                        '💡 Selecting a member immediately creates a reciprocal spouse link in the tree.'
                      )}
                    </p>
                  </div>
                )}

                {/* Adding Section: Custom Entry */}
                {spouseMode === 'custom' && (
                  <div className="bg-rose-50/50 border border-rose-200/80 rounded-xl p-3.5 space-y-3" id="spouse-custom-panel">
                    <span className="text-xs font-bold text-rose-950 block">
                      {tr('ورود مشخصات همسر جدید (ورود دستی):', 'إدخال بيانات شريك جديد يدوياً:', 'Enter New Spouse Manually:')}
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-natural-sub block mb-1">{tr('نام کوچک همسر *', 'الاسم الأول للشريك *', 'Spouse First Name *')}</label>
                        <input
                          type="text"
                          value={customSpouseFirstName}
                          onChange={(e) => setCustomSpouseFirstName(e.target.value)}
                          placeholder={
                            customSpouseGender === 'female'
                              ? tr('مثال: فاطمه', 'مثال: فاطمة', 'e.g. Fatemeh')
                              : tr('مثال: عبدالله', 'مثال: عبد الله', 'e.g. Abdullah')
                          }
                          className={`w-full px-3 py-1.5 border border-rose-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-rose-600 ${isRtl ? 'text-right' : 'text-left'} font-medium`}
                          id="input-custom-spouse-firstname"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-natural-sub block mb-1">{tr('نام خانوادگی همسر', 'اسم عائلة الشريك', 'Spouse Last Name')}</label>
                        <input
                          type="text"
                          value={customSpouseLastName}
                          onChange={(e) => setCustomSpouseLastName(e.target.value)}
                          placeholder={tr('مثال: صدیقی', 'مثال: الصديقي', 'e.g. Seddiqi')}
                          className={`w-full px-3 py-1.5 border border-rose-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-rose-600 ${isRtl ? 'text-right' : 'text-left'} font-medium`}
                          id="input-custom-spouse-lastname"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                      <label className="text-[11px] font-bold text-natural-sub">{tr('جنسیت همسر:', 'جنس الشريك:', 'Spouse Gender:')}</label>
                      <div className="flex gap-2 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => {
                            if (gender === 'female') {
                              setFormError(tr('خطا در تعیین جنسیت همسر: عضو فعلی زن است، بنابراین همسر باید مرد باشد.', 'خطأ: العضو الحالي أنثى لذا يجب أن يكون الشريك ذكراً.', 'Spouse error: current member is female, so spouse must be male.'));
                              return;
                            }
                            setCustomSpouseGender('female');
                          }}
                          className={`px-3 py-1 rounded-lg border transition-all cursor-pointer ${
                            customSpouseGender === 'female'
                              ? 'bg-rose-600 text-white border-rose-700 font-extrabold shadow-2xs'
                              : 'bg-white border-rose-200 text-natural-sub'
                          }`}
                          id="btn-spouse-gender-female"
                        >
                          {tr('زن', 'أنثى', 'Female')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (gender === 'male') {
                              setFormError(tr('خطا در تعیین جنسیت همسر: عضو فعلی مرد است، بنابراین همسر باید زن باشد.', 'خطأ: العضو الحالي ذكر لذا يجب أن يكون الشريك أنثى.', 'Spouse error: current member is male, so spouse must be female.'));
                              return;
                            }
                            setCustomSpouseGender('male');
                          }}
                          className={`px-3 py-1 rounded-lg border transition-all cursor-pointer ${
                            customSpouseGender === 'male'
                              ? 'bg-blue-600 text-white border-blue-700 font-extrabold shadow-2xs'
                              : 'bg-white border-blue-200 text-natural-sub'
                          }`}
                          id="btn-spouse-gender-male"
                        >
                          {tr('مرد', 'ذكر', 'Male')}
                        </button>
                      </div>
                    </div>

                    {/* Helper Feedback & Add Button */}
                    {(customSpouseFirstName || '').trim() && (
                      <div className="text-[11px] font-medium text-purple-950 bg-purple-50/95 p-2.5 rounded-xl border border-purple-200/90 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span>
                            {(() => {
                                try {
                                  const typedName = (customSpouseFirstName || '').trim();
                                  if (!typedName) return null;
                                  const typedLast = (customSpouseLastName || '').trim();
                                  const match = typedLast
                                    ? Object.values(allMembers || {}).find((m) => {
                                        if (!m || !m.id) return false;
                                        if (editMember && m.id === editMember.id) return false;
                                        if (forbiddenLineageSpouseIds.has(m.id)) return false;
                                        const mFirst = (m.firstName ? String(m.firstName) : '').trim().toLowerCase();
                                        const mLast = (m.lastName ? String(m.lastName) : '').trim().toLowerCase();
                                        return mFirst === typedName.toLowerCase() && mLast === typedLast.toLowerCase();
                                      })
                                    : undefined;
                                  if (match && !isFemaleMemberLocked(match, allMembers, isGenderUnlocked)) {
                                    return tr(
                                      `💡 عضو موجود با نام «${match.firstName || ''} ${match.lastName || ''}» (${match.gender === 'female' ? 'زن' : 'مرد'}) در شجره‌نامه پیدا شد.`,
                                      `💡 تم العثور على العضو «${getLocalizedMemberFullName(match, language)}» في الشجرة.`,
                                      `💡 Existing member "${getLocalizedMemberFullName(match, language)}" found in tree.`
                                    );
                                  }
                                  return tr(
                                    `✨ همسر جدید با نام «${typedName}${typedLast ? ` ${typedLast}` : ''}» (${customSpouseGender === 'female' ? 'زن' : 'مرد'}) ثبت خواهد شد.`,
                                    `✨ سيتم تسجيل الشريك الجديد «${typedName}${typedLast ? ` ${typedLast}` : ''}».`,
                                    `✨ New spouse "${typedName}${typedLast ? ` ${typedLast}` : ''}" will be created.`
                                  );
                                } catch {
                                  return null;
                                }
                              })()}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCustomSpouseFirstName('');
                                setCustomSpouseLastName('');
                              }}
                              className="text-[11px] font-bold text-natural-dark bg-white hover:bg-stone-50 px-2 py-0.5 rounded-lg border border-natural-border cursor-pointer flex items-center gap-1 shadow-2xs"
                              id="btn-clear-custom-spouse"
                            >
                              <Trash2 className="w-3 h-3 text-rose-500" />
                              {tr('پاک کردن', 'مسح', 'Clear')}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              try {
                                const typedName = (typeof customSpouseFirstName === 'string' ? customSpouseFirstName : '').trim();
                                if (!typedName) {
                                  setFormError(tr('لطفاً نام همسر را وارد نمایید.', 'يرجى إدخال اسم الشريك.', 'Please enter spouse first name.'));
                                  return;
                                }
                                if (typedName.length > 50) {
                                  setFormError(tr('نام وارد شده برای همسر طولانی‌تر از حد مجاز است.', 'اسم الشريك أطول من الحد المسموح.', 'Spouse first name is too long.'));
                                  return;
                                }
                                const typedLast = typeof customSpouseLastName === 'string' ? customSpouseLastName.trim() : '';

                                if (typedLast.length > 50) {
                                  setFormError(tr('نام خانوادگی وارد شده برای همسر طولانی‌تر از حد مجاز است.', 'اسم عائلة الشريك أطول من الحد المسموح.', 'Spouse last name is too long.'));
                                  return;
                                }

                                const resolvedGender: 'male' | 'female' =
                                  customSpouseGender === 'female'
                                    ? 'female'
                                    : customSpouseGender === 'male'
                                    ? 'male'
                                    : gender === 'male'
                                    ? 'female'
                                    : 'male';

                                const match = typedLast
                                  ? Object.values(allMembers || {}).find((m) => {
                                      if (!m || !m.id || typeof m.id !== 'string') return false;
                                      if (editMember && m.id === editMember.id) return false;
                                      if (forbiddenLineageSpouseIds.has(m.id)) return false;
                                      const mFirst = (m.firstName ? String(m.firstName) : '').trim().toLowerCase();
                                      const mLast = (m.lastName ? String(m.lastName) : '').trim().toLowerCase();
                                      return mFirst === typedName.toLowerCase() && mLast === typedLast.toLowerCase();
                                    })
                                  : undefined;
                                if (match && match.gender === gender) {
                                  setFormError(tr('خطا در ثبت همسر: عضو یافت‌شده هم‌جنس این شخص است.', 'خطأ: العضو المطابق من نفس الجنس.', 'Spouse error: matched member is same gender.'));
                                  return;
                                }
                                if (resolvedGender === gender) {
                                  setFormError(tr('خطا در ثبت همسر: پیوند همسری فقط میان زن و مرد امکان‌پذیر است.', 'خطأ: لا يمكن اختيار شريك من نفس الجنس.', 'Spouse error: opposite gender required.'));
                                  return;
                                }
                                const newId = match ? match.id : `m_sp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
                                if (!match) {
                                  const newSp: FamilyMember = {
                                    id: newId,
                                    firstName: typedName,
                                    lastName: typedLast,
                                    gender: resolvedGender,
                                    isDeceased: false,
                                    spouseId: editMember ? editMember.id : undefined,
                                    spouseIds: editMember ? [editMember.id] : [],
                                  };
                                  setCustomSpousesCreated((prev) => [...(Array.isArray(prev) ? prev : []), newSp]);
                                }
                              setSpouseIds((prev) => Array.from(new Set([...(Array.isArray(prev) ? prev : []), newId])));
                              if (!spouseId) setSpouseId(newId);
                              setCustomSpouseFirstName('');
                              setCustomSpouseLastName('');
                            } catch (e) {
                              console.error('Error adding custom spouse:', e);
                              setFormError(tr('خطایی در پردازش اطلاعات همسر رخ داد. لطفاً ورودی‌ها را بررسی کنید.', 'حدث خطأ أثناء معالجة بيانات الشريك.', 'Error processing spouse data.'));
                            }
                          }}
                          className="w-full py-2 px-3 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                          id="btn-add-custom-spouse-to-list"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{tr('افزودن این همسر به فهرست همسران', 'إضافة هذا الشريك إلى القائمة', 'Add This Spouse to List')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Children Management Section */}
            {editMember && currentMemberChildren.length > 0 && (
              <div className="bg-emerald-50/40 border border-emerald-300/90 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm" id="section-children-management">
                {/* Header */}
                <div className="flex items-center justify-between gap-3 flex-wrap border-b border-emerald-200/70 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                      <Users className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-natural-dark flex items-center gap-2">
                        {tr('مدیریت فرزندان', 'إدارة الأبناء', 'Children Management')}
                        <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/90 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          {isMultiSpouseMode || effectiveSpouseList.length > 1 ? tr('حالت چندهمسری فعال', 'تعدد الأزواج نشط', 'Multi-Spouse Active') : tr('تنظیم پیوند والد-فرزند', 'ضبط رابط الوالد والابن', 'Parent-Child Link')}
                        </span>
                      </h4>
                      <p className="text-xs text-natural-sub mt-0.5">
                        {tr(
                          'تنظیم نسبت و اتصال هر فرزند به همسر مربوطه (زوجین). در صورت نادرست بودن نسبت، می‌توانید با چک‌باکس اتصال فرزند به همسر خاص را لغو نمایید.',
                          'تحديد ربط كل ابن بالشريك المناسب. يمكنك إلغاء الربط بالشريك عبر مربعات الاختيار.',
                          'Assign each child to the corresponding spouse, or detach if linked to one parent only.'
                        )}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-black bg-emerald-100 text-emerald-900 px-3 py-1 rounded-full border border-emerald-300 shrink-0 shadow-2xs">
                    {fmtDigits(currentMemberChildren.length)} {tr('فرزند ثبت شده', 'ابن مسجل', 'children')}
                  </span>
                </div>

                {/* Spouses status notice if none exists */}
                {effectiveSpouseList.length === 0 ? (
                  <div className="bg-amber-50/90 border border-amber-300/80 rounded-xl p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
                    <span className="text-base">💡</span>
                    <p className="leading-relaxed">
                      {tr(
                        'هنوز همسری برای این شخص در فرم ثبت نشده است. پس از افزودن همسر در بخش فوق، چک‌باکس‌های اتصال فرزندان به همسر مربوطه در این بخش به طور خودکار فعال خواهند شد.',
                        'لم يُسجّل أي شريك بعد. بعد إضافة شريك في القسم أعلاه ستظهر خيارات ربط الأبناء تلقائياً.',
                        'No spouse added yet. Add a spouse above to assign children to specific parents.'
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {currentMemberChildren.map((child) => {
                      const currentSep = childSeparations[child.id];
                      const isExplicitlyDetached = currentSep === 'detached' || currentSep === true;
                      const isSeparated = currentSep !== undefined ? isExplicitlyDetached : Boolean(child.isNotFromSpouse);
                      const isUnassigned = !isSeparated && currentSep === 'unassigned';

                      const explicitSpouseId =
                        typeof currentSep === 'string' && currentSep !== 'detached' && currentSep !== 'unassigned'
                          ? currentSep
                          : undefined;
                      const defaultSpouseId = editMember.gender === 'male' ? child.motherId : child.fatherId;
                      const activeSpouseId = !isSeparated && !isUnassigned
                        ? (explicitSpouseId || (defaultSpouseId && effectiveSpouseList.some((s) => s.id === defaultSpouseId) ? defaultSpouseId : undefined))
                        : undefined;

                      const activeSpouse = activeSpouseId
                        ? (allMembers[activeSpouseId] || customSpousesCreated.find((c) => c.id === activeSpouseId))
                        : null;
                      const isChildLocked = isFemaleMemberLocked(child, allMembers, isGenderUnlocked);
                      const childDisplayName = getDisplayMemberName(
                        child,
                        allMembers,
                        isGenderUnlocked,
                        language,
                        child.gender === 'female' ? 'daughter' : 'lady'
                      );

                      return (
                        <div
                          key={child.id}
                          className={`rounded-2xl border transition-all p-4 space-y-3.5 ${
                            isSeparated
                              ? 'bg-amber-50/50 border-amber-300 shadow-2xs'
                              : 'bg-white border-emerald-200 shadow-2xs hover:border-emerald-300'
                          }`}
                          id={`child-management-card-${child.id}`}
                        >
                          {/* Child Card Header */}
                          <div className="flex items-center justify-between gap-2.5 flex-wrap border-b border-natural-border/40 pb-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                                  child.gender === 'female'
                                    ? 'bg-pink-100 text-pink-700 border border-pink-200'
                                    : 'bg-blue-100 text-blue-700 border border-blue-200'
                                }`}
                              >
                                {isChildLocked ? '🔒' : childDisplayName ? childDisplayName[0] : '؟'}
                              </div>
                              <div className="truncate">
                                <span className="text-xs font-extrabold text-natural-dark block truncate">
                                  {childDisplayName}
                                </span>
                                <span className="text-[10px] text-natural-sub block">
                                  {!isChildLocked && child.birthDate ? `${tr('متولد:', 'مواليد:', 'Born:')} ${fmtDigits(child.birthDate)}` : (child.gender === 'female' ? tr('فرزند دختر', 'ابنة', 'Daughter') : tr('فرزند پسر', 'ابن', 'Son'))}
                                </span>
                              </div>
                            </div>

                            {/* Status Badge */}
                            <div>
                              {isSeparated ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-100/90 text-amber-950 border border-amber-300">
                                  <UserX className="w-3.5 h-3.5 text-amber-700" />
                                  {tr('لغو اتصال به همسر (فقط این والد)', 'فصل عن الشريك (هذا الوالد فقط)', 'Detached from spouse')}
                                </span>
                              ) : activeSpouse ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-100/90 text-emerald-950 border border-emerald-300">
                                  <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                                  {tr('متصل به همسر:', 'مرتبط بالشريك:', 'Linked to:')} {getDisplayMemberName(activeSpouse, allMembers, isGenderUnlocked, language, 'wife')}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-natural-footer text-natural-sub border border-natural-border">
                                  {tr('بدون اتصال به والد دوم', 'بدون ربط بالوالد الآخر', 'Unassigned co-parent')}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Spouses Selection Controls with Checkboxes */}
                          {effectiveSpouseList.length > 1 ? (
                            <div className="space-y-2">
                              <span className="text-[11px] font-bold text-natural-dark block">
                                {tr('انتخاب همسر (زوج) مربوط به این فرزند:', 'اختر الشريك المرتبط بهذا الابن:', 'Select spouse for this child:')}
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {effectiveSpouseList.map((sp, idx) => {
                                  const isChecked = !isSeparated && activeSpouseId === sp.id;
                                  const spLocked = isFemaleMemberLocked(sp, allMembers, isGenderUnlocked);
                                  return (
                                    <label
                                      key={sp.id}
                                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                                        isChecked
                                          ? 'bg-emerald-50/90 border-emerald-400 ring-1 ring-emerald-400 text-emerald-950 font-bold shadow-2xs'
                                          : 'bg-natural-footer/40 border-natural-border/80 hover:bg-natural-footer/80 text-natural-text'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => {
                                          if (isChecked) {
                                            setChildSeparations((prev) => ({
                                              ...prev,
                                              [child.id]: 'unassigned',
                                            }));
                                          } else {
                                            setChildSeparations((prev) => ({
                                              ...prev,
                                              [child.id]: sp.id,
                                            }));
                                          }
                                        }}
                                        className="w-4 h-4 text-emerald-600 rounded border-natural-border focus:ring-emerald-500 cursor-pointer shrink-0"
                                        id={`chk-child-${child.id}-sp-${sp.id}`}
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="text-xs font-bold block truncate">
                                            {tr('همسر', 'الشريك', 'Spouse')} {fmtDigits(idx + 1)}: {getDisplayMemberName(sp, allMembers, isGenderUnlocked, language, 'wife')}
                                          </span>
                                          {(() => {
                                            const childSpStatus = getSpouseRelationStatus(
                                              { isDeceased, divorcedSpouseIds, id: editMember?.id },
                                              sp,
                                              effectiveSpouseList
                                            );
                                            if (childSpStatus.isDivorced) {
                                              return (
                                                <span className="text-[9.5px] font-black text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.2 rounded">
                                                  {tr('همسر قبلی (طلاق گرفته)', 'شريك سابق (مطلّق)', 'Previous Spouse (Divorced)')}
                                                </span>
                                              );
                                            }
                                            if (childSpStatus.isDeceasedFormer) {
                                              return (
                                                <span className="text-[9.5px] font-black text-stone-700 bg-stone-200 border border-stone-300 px-1.5 py-0.2 rounded">
                                                  {!spLocked
                                                    ? tr('همسر قبلی (درگذشته)', 'شريك سابق (متوفى)', 'Previous Spouse (Deceased)')
                                                    : tr('همسر قبلی', 'شريك سابق', 'Previous Spouse')}
                                                </span>
                                              );
                                            }
                                            return (
                                              <span className="text-[9.5px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-1.5 py-0.2 rounded">
                                                {tr('همسر فعلی', 'الشريك الحالي', 'Current')}
                                              </span>
                                            );
                                          })()}
                                        </div>
                                        <span className="text-[10px] text-natural-sub block truncate">
                                          {!spLocked && sp.clan ? `${tr('طایفه', 'فرع', 'Clan')} ${getLocalizedText(sp.clan, language)}` : (sp.gender === 'female' ? tr('همسر (زن)', 'الزوجة', 'Spouse (F)') : tr('همسر (مرد)', 'الزوج', 'Spouse (M)'))}
                                        </span>
                                      </div>
                                      {isChecked && (
                                        <span className="text-[10px] font-black text-emerald-800 bg-emerald-200 px-2 py-0.5 rounded shrink-0">
                                          {tr('متصل ✓', 'مرتبط ✓', 'Linked ✓')}
                                        </span>
                                      )}
                                    </label>
                                  );
                                })}
                              </div>

                              <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                                <label className="flex items-center gap-2 text-[11px] font-bold text-amber-900 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={isSeparated}
                                    onChange={(e) => {
                                      setChildSeparations((prev) => ({
                                        ...prev,
                                        [child.id]: e.target.checked ? 'detached' : 'unassigned',
                                      }));
                                    }}
                                    className="w-4 h-4 text-amber-600 rounded border-amber-300 focus:ring-amber-500 cursor-pointer shrink-0"
                                    id={`chk-detach-all-${child.id}`}
                                  />
                                  <span>{tr('لغو انتساب به همسران (این فرزند حاصل این همسران نیست / اختصاصی والد)', 'إلغاء الانتساب للأزواج (لهذا الوالد فقط)', 'Detach from all spouses (this parent only)')}</span>
                                </label>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              <label
                                className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                                  !isSeparated && Boolean(activeSpouseId)
                                    ? 'bg-emerald-50/90 border-emerald-400 ring-1 ring-emerald-400 text-emerald-950 font-bold shadow-2xs'
                                    : 'bg-amber-50/70 border-amber-300 text-amber-950'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={!isSeparated && Boolean(activeSpouseId)}
                                  onChange={(e) => {
                                    setChildSeparations((prev) => ({
                                      ...prev,
                                      [child.id]: e.target.checked ? (effectiveSpouseList[0]?.id || 'unassigned') : 'detached',
                                    }));
                                  }}
                                  className="w-4 h-4 text-emerald-600 rounded border-natural-border focus:ring-emerald-500 cursor-pointer shrink-0"
                                  id={`chk-child-single-sp-${child.id}`}
                                />
                                <div className="min-w-0 flex-1">
                                  <span className="text-xs font-bold block">
                                    {tr('اتصال فرزند به همسر', 'ربط الابن بالشريك', 'Link child to spouse')} ({effectiveSpouseList[0] ? getDisplayMemberName(effectiveSpouseList[0], allMembers, isGenderUnlocked, language, 'wife') : ''})
                                  </span>
                                  <span className="text-[10px] text-natural-sub block">
                                    {!isSeparated && Boolean(activeSpouseId)
                                      ? tr('فرزند حاصل این پیوند مشترک است. در صورت اشتباه بودن نسبت، می‌توانید تیک را بردارید تا اتصال لغو شود.', 'الابن ثمرة هذا الزواج. يمكنك إلغاء التحديد لفصل الرابط.', 'Linked to both spouses. Uncheck to detach.')
                                      : isUnassigned
                                      ? tr('در حال حاضر بدون اتصال به والد دوم ثبت شده است. برای اتصال به این همسر تیک بزنید.', 'غير مرتبط بالوالد الثاني حالياً. حدد للربط.', 'Currently unassigned. Check to link.')
                                      : tr('اتصال به همسر لغو شده است؛ این فرزند تنها به عنوان فرزند اختصاصی این والد در شجره‌نامه قرار می‌گیرد.', 'تم فصل الرابط؛ الابن مرتبط بهذا الوالد فقط.', 'Detached from spouse; linked solely to this parent.')}
                                  </span>
                                </div>
                                <span
                                  className={`text-[10px] font-black px-2.5 py-1 rounded shrink-0 ${
                                    !isSeparated && Boolean(activeSpouseId)
                                      ? 'bg-emerald-200 text-emerald-900'
                                      : isUnassigned
                                      ? 'bg-stone-200 text-stone-800'
                                      : 'bg-amber-200 text-amber-900'
                                  }`}
                                >
                                  {!isSeparated && Boolean(activeSpouseId)
                                    ? tr('متصل ✓', 'مرتبط ✓', 'Linked ✓')
                                    : isUnassigned
                                    ? tr('تعیین نشده', 'غير محدد', 'Unassigned')
                                    : tr('لغو اتصال ✕', 'مفصول ✕', 'Detached ✕')}
                                </span>
                              </label>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 5: Identity Documents */}
          <div className="space-y-3" id="section-identity-documents">
            <div className="flex items-center justify-between border-b border-natural-border pb-2 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setIsDocModalOpen(true)}
                className="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                id="btn-add-document"
              >
                <Plus className="w-4 h-4" />
                <span>{tr('افزودن سند قدیمی، وقف‌نامه، گواهی فوت یا تولد', 'إضافة وثيقة أو شهادة ميلاد/وفاة', 'Add Historical Deed or Certificate')}</span>
              </button>
              <h4 className="text-xs font-bold text-natural-sub uppercase tracking-wider flex items-center gap-1">
                <FileText className="w-4 h-4 text-primary" />
                <span>{tr('اسناد هویتی، سند قدیمی، وقف‌نامه، گواهی فوت و تولد', 'الوثائق والمستندات التاريخية', 'Documents & Historical Deeds')} ({fmtDigits(documents.length)})</span>
              </h4>
            </div>

            {documents.length === 0 ? (
              <p className="text-xs text-natural-sub bg-white/60 p-3 rounded-xl border border-natural-border/60 text-center">
                {tr(
                  'هیچ مدرکی (مانند سندهای قدیمی، وقف‌نامه، گواهی فوت یا تولد، تصویر شناسنامه یا عقدنامه) ثبت نشده است.',
                  'لم تُسجّل أي وثائق أو شهادات بعد.',
                  'No identity documents, deeds, or certificates attached yet.'
                )}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {documents.map((doc, idx) => (
                  <div
                    key={doc.id || idx}
                    className={`group relative bg-white border border-natural-border rounded-xl p-2 shadow-2xs space-y-1.5 ${isRtl ? 'text-right' : 'text-left'} flex flex-col justify-between`}
                  >
                    <div className="relative h-24 bg-slate-100 rounded-lg overflow-hidden border border-natural-border/50 flex items-center justify-center">
                      <img
                        src={doc.url}
                        alt={doc.title}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setDocuments(documents.filter((_, i) => i !== idx));
                        }}
                        className="absolute top-1 left-1 bg-rose-600/90 text-white p-1 rounded-md opacity-90 hover:opacity-100 transition-opacity cursor-pointer shadow-xs"
                        title={tr('حذف این مدرک', 'حذف هذه الوثيقة', 'Remove Document')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-natural-dark block truncate" title={doc.title}>
                        {doc.title}
                      </span>
                      {doc.uploadDate && (
                        <span className="text-[9px] text-natural-sub block">{fmtDigits(doc.uploadDate)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 6: Voice Recordings */}
          <div className="space-y-3" id="section-audio-memories">
            <div className="flex items-center justify-between border-b border-natural-border pb-2">
              <button
                type="button"
                onClick={() => setIsAudioModalOpen(true)}
                className="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                id="btn-add-audio"
              >
                <Mic className="w-4 h-4" />
                <span>{tr('ضبط صدا یا بارگذاری فایل صوتی', 'تسجيل أو رفع ملف صوتي', 'Record / Upload Audio')}</span>
              </button>
              <h4 className="text-xs font-bold text-natural-sub uppercase tracking-wider flex items-center gap-1">
                <Music className="w-4 h-4 text-primary" />
                <span>{tr('فایل‌ها و خاطرات صوتی', 'الملفات والذكريات الصوتية', 'Audio Memories')} ({fmtDigits(audioMemories.length)})</span>
              </h4>
            </div>

            {audioMemories.length === 0 ? (
              <p className="text-xs text-natural-sub bg-white/60 p-3 rounded-xl border border-natural-border/60 text-center">
                {tr(
                  'هیچ صوت یا پیام صوتی برای این شخص ثبت نشده است. می‌توانید با دکمه بالا صدای او را ضبط یا بارگذاری کنید.',
                  'لا توجد تسجيلات صوتية بعد. يمكنك التسجيل أو الرفع من الزر أعلاه.',
                  'No audio recordings added yet. Use the button above to record or upload.'
                )}
              </p>
            ) : (
              <div className="space-y-2.5">
                {audioMemories.map((aud, idx) => (
                  <div
                    key={aud.id || idx}
                    className={`relative group bg-white border border-natural-border rounded-xl p-2.5 shadow-2xs space-y-2 ${isRtl ? 'text-right' : 'text-left'}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Music className="w-4 h-4 text-primary shrink-0" />
                        <span className="text-xs font-bold text-natural-dark truncate">{aud.title}</span>
                        {aud.recordedDate && (
                          <span className="text-[10px] text-natural-sub bg-natural-footer px-1.5 py-0.5 rounded">
                            {fmtDigits(aud.recordedDate)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAudioMemories(audioMemories.filter((_, i) => i !== idx));
                        }}
                        className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition-colors cursor-pointer"
                        title={tr('حذف این صوت', 'حذف هذا التسجيل', 'Delete Audio')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <AudioPlayerWidget
                      audio={aud}
                      variant="compact"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 6B: Video Memories & Multi-Format Playback */}
          <div className="space-y-3" id="section-video-memories">
            <div className="flex items-center justify-between border-b border-natural-border pb-2 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setIsVideoModalOpen(true)}
                className="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                id="btn-add-video"
              >
                <Video className="w-4 h-4" />
                <span>{tr('افزودن / ضبط ویدیو', 'إضافة / تسجيل فيديو', 'Add / Record Video')}</span>
              </button>
              <h4 className="text-xs font-bold text-natural-sub uppercase tracking-wider flex items-center gap-1">
                <Film className="w-4 h-4 text-primary" />
                <span>{tr('فایل‌ها و خاطره‌های ویدیویی', 'الملفات والذكريات المرئية', 'Video Memories')} ({fmtDigits(videoMemories.length)})</span>
              </h4>
            </div>

            {videoMemories.length === 0 ? (
              <p className="text-xs text-natural-sub bg-white/60 p-3 rounded-xl border border-natural-border/60 text-center">
                {tr(
                  'هیچ ویدیویی برای این شخص ثبت نشده است. پشتیبانی از فایل‌های MP4، WebM، MOV، MKV، OGV، ضبط مستقیم با دوربین و لینک‌های آپارات و یوتیوب.',
                  'لم يُسجّل أي فيديو بعد. يدعم صيغ MP4 و WebM و MOV و MKV والتسجيل المباشر وروابط يوتيوب.',
                  'No videos added yet. Supports MP4, WebM, MOV, MKV, OGV, camera recording, and Aparat/YouTube links.'
                )}
              </p>
            ) : (
              <div className="space-y-2.5">
                {videoMemories.map((vid, idx) => (
                  <div
                    key={vid.id || idx}
                    className={`relative group bg-white border border-natural-border rounded-xl p-2.5 shadow-2xs space-y-2 ${isRtl ? 'text-right' : 'text-left'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Film className="w-4 h-4 text-primary shrink-0" />
                        <span className="text-xs font-bold text-natural-dark truncate">{vid.title}</span>
                        {vid.format && (
                          <span className="text-[10px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded shrink-0">
                            {vid.format}
                          </span>
                        )}
                        {vid.recordedDate && (
                          <span className="text-[10px] text-natural-sub bg-natural-footer px-1.5 py-0.5 rounded shrink-0">
                            {fmtDigits(vid.recordedDate)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVideoMemories(videoMemories.filter((_, i) => i !== idx));
                        }}
                        className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
                        title={tr('حذف این ویدیو', 'حذف هذا الفيديو', 'Delete Video')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <VideoPlayerWidget
                      video={vid}
                      variant="compact"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 7: Biography */}
          <div className="space-y-1.5" id="form-group-bio">
            <h4 className="text-xs font-bold text-natural-sub uppercase tracking-wider border-b border-natural-border pb-2 mb-3">{tr('شرح حال و یادداشت‌ها', 'السيرة الذاتية والملاحظات', 'Biography & Notes')}</h4>
            <textarea
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={tr('توضیحات بیشتری درباره زندگی، علاقه‌مندی‌ها و خاطرات این شخص بنویسید...', 'اكتب نبذة عن حياة وذكريات هذا الشخص...', 'Write about this person’s life, achievements, and memories...')}
              className={`w-full px-3.5 py-2.5 border border-natural-border rounded-xl text-sm bg-white/75 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all ${isRtl ? 'text-right' : 'text-left'} whitespace-pre-wrap text-natural-dark placeholder-natural-sub/60`}
              id="textarea-bio"
            />
          </div>

          {/* Family Proposer Identification Block (must be selected from existing tree members) */}
          {!isAuthenticated && (
            <div className={`p-4 bg-emerald-50/70 border border-emerald-200/90 rounded-2xl space-y-3 ${isRtl ? 'text-right' : 'text-left'}`} id="section-proposer-info">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-700" />
                  <span>{tr('مشخصات پیشنهاد‌دهنده (فرستنده اطلاعات)', 'بيانات مقدم الاقتراح (مرسل المعلومة)', 'Contributor Info (Sender)')}</span>
                </div>
                <span className="text-[10.5px] font-bold text-emerald-800 bg-emerald-100/80 border border-emerald-300/70 px-2 py-0.5 rounded-lg">
                  {tr('انتخاب الزامی از اعضای شجره‌نامه', 'الاختيار إلزامي من أعضاء الشجرة', 'Must be a registered tree member')}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 relative" ref={proposerPickerRef}>
                  <label className="block text-[11px] font-bold text-natural-dark">
                    {tr('انتخاب نام شما از شجره‌نامه', 'اختر اسمك من شجرة العائلة', 'Select Your Name from Tree')} <span className="text-red-500">*</span>
                  </label>
                  {selectedProposerMember ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border-2 border-emerald-400/80 bg-white text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-black text-emerald-950 truncate">
                          {proposerDisplayLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProposerMemberId('');
                          setProposerSearchQuery('');
                          setIsProposerDropdownOpen(true);
                        }}
                        className="text-[11px] font-bold text-amber-700 hover:underline shrink-0 cursor-pointer"
                        id="btn-change-proposer-member"
                      >
                        {tr('تغییر', 'تغيير', 'Change')}
                      </button>
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        autoComplete="off"
                        value={proposerSearchQuery}
                        onChange={(e) => {
                          setProposerSearchQuery(e.target.value);
                          setIsProposerDropdownOpen(true);
                          if (formError) setFormError('');
                        }}
                        onFocus={() => setIsProposerDropdownOpen(true)}
                        placeholder={tr(
                          'نام، نام پدر یا نام خانوادگی خود را در شجره جستجو کنید...',
                          'ابحث عن اسمك أو اسم الأب في الشجرة...',
                          'Search your name, father, or surname in the tree...'
                        )}
                        className="w-full px-3 py-2 border border-emerald-300 rounded-xl text-xs bg-white text-natural-dark placeholder-natural-sub/60 outline-none focus:ring-2 focus:ring-emerald-500/40"
                        id="input-proposer-name"
                      />
                      {isProposerDropdownOpen && (
                        <div className="absolute bottom-full right-0 left-0 mb-1 max-h-52 overflow-y-auto bg-white rounded-xl shadow-xl border border-emerald-200 p-1 z-40">
                          {filteredProposerMembers.length === 0 ? (
                            <div className="p-3 text-center text-xs text-natural-sub">
                              {tr(
                                'عضوی با این نام در شجره‌نامه یافت نشد. فقط اعضای ثبت‌شده مجاز به ارسال هستند.',
                                'لم يتم العثور على هذا الاسم في شجرة العائلة.',
                                'No matching member found in the family tree.'
                              )}
                            </div>
                          ) : (
                            filteredProposerMembers.map((m) => {
                              const fName = getProposerFatherFirstName(m);
                              const label = getDisplayMemberName(m, allMembers, isGenderUnlocked, language, 'lady');
                              return (
                                <button
                                  key={`proposer_${m.id}`}
                                  type="button"
                                  onClick={() => {
                                    setProposerMemberId(m.id);
                                    setProposerSearchQuery('');
                                    setIsProposerDropdownOpen(false);
                                    setFormError('');
                                  }}
                                  className={`w-full p-2 ${isRtl ? 'text-right' : 'text-left'} rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-emerald-50 transition-colors cursor-pointer`}
                                >
                                  <span className="font-bold text-natural-dark">
                                    {label}{' '}
                                    {fName
                                      ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of')} ${fName})`
                                      : `(${tr('ریشه تبار', 'أصل النسب', 'Root Ancestor')})`}
                                  </span>
                                  {m.birthDate && (
                                    <span className="text-[10px] text-natural-sub shrink-0">{fmtDigits(m.birthDate)}</span>
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-natural-dark">
                    {tr('توضیح یا منبع اصلاح برای مدیر', 'ملاحظة أو مصدر التعديل للمدير', 'Note / Source for Admin')} <span className="text-natural-sub font-normal">{tr('(اختیاری)', '(اختياري)', '(optional)')}</span>:
                  </label>
                  <input
                    type="text"
                    value={proposerNote}
                    onChange={(e) => setProposerNote(e.target.value)}
                    placeholder={tr('مثال: اصلاح تاریخ تولد بر اساس شناسنامه جدید', 'مثال: تصحيح تاريخ الميلاد وفق السجل', 'e.g. Corrected birth year from registry')}
                    className="w-full px-3 py-2 border border-natural-border rounded-xl text-xs bg-white text-natural-dark placeholder-natural-sub/60 outline-none focus:ring-2 focus:ring-emerald-500/40"
                    id="input-proposer-note"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Informational notice */}
          <div className={`border-t border-natural-border/60 pt-4 text-xs text-natural-sub ${isRtl ? 'text-right' : 'text-left'}`} id="section-submit-notice">
            {!isAuthenticated ? (
              <p className="p-3 bg-amber-50/90 border border-amber-200/90 rounded-xl text-amber-950 font-medium leading-relaxed">
                ⚡ <strong>{tr('ارسال به مدیر سامانه:', 'الإرسال لمدير النظام:', 'Submit to Admin:')}</strong>{' '}
                {tr(
                  'اطلاعات وارد شده بلافاصله در پیش‌نمایش دستگاه شما قرار می‌گیرد و هم‌زمان در صف بررسی مدیر سامانه ثبت می‌شود تا پس از تأیید در شجره‌نامه سراسری درج گردد.',
                  'تُحفظ البيانات للمعاينة على جهازك وتُرسل للمراجعة والاعتماد في الشجرة الرئيسية.',
                  'Changes appear immediately in your local preview and enter the admin review queue for publishing.'
                )}
              </p>
            ) : (
              <p className="p-3 bg-emerald-50/80 border border-emerald-200/80 rounded-xl text-emerald-950 font-medium">
                ✓ <strong>{tr('حالت مدیریت:', 'وضع الإدارة:', 'Admin Mode:')}</strong>{' '}
                {tr(
                  'تغییرات مستقیماً در شجره‌نامه سراسری و دیتابیس ابری ذخیره خواهند شد.',
                  'ستُحفظ التغييرات مباشرة في الشجرة الرئيسية وقاعدة البيانات السحابية.',
                  'Changes are saved directly to the global family tree database.'
                )}
              </p>
            )}
          </div>

        </form>

        {/* Live Tree Preview Panel */}
        {showLiveTreePreview && (
          <div className="flex w-full lg:w-[410px] p-4 bg-[#FAF7F0] border-t lg:border-t-0 lg:border-r border-natural-border overflow-y-auto shrink-0 flex-col gap-3 max-h-[50vh] lg:max-h-none">
            <ErrorBoundary fallbackTitle={tr('پیش‌نمایش شماتیک موقتاً با خطا مواجه شد', 'تعذرت المعاينة التخطيطية مؤقتاً', 'Schematic preview encountered an error')}>
              <LiveTreeSchematicPreview
                currentMember={{
                  id: editMember?.id,
                  firstName: isEditingLockedFemale && !firstName.trim() ? getMaskedRelativeLabel('lady', language, false) : firstName,
                  lastName: isEditingLockedFemale && !lastName.trim() ? '' : lastName,
                  gender,
                  isDeceased,
                  birthDate,
                  birthDateShamsi,
                  birthDateQamari,
                  birthDateGregorian,
                  avatar: isEditingLockedFemale ? '' : avatar,
                  clan,
                  divorcedSpouseIds,
                }}
                fatherId={fatherId}
                motherId={motherId}
                customMotherName={motherMode === 'custom' ? customMotherFirstName : ''}
                spouseId={spouseId}
                spouseIds={spouseIds}
                customSpouses={customSpousesCreated}
                customSpouseName={spouseMode === 'custom' ? customSpouseFirstName : ''}
                allMembers={allMembers}
                calendarType={birthCalendarType}
              />
            </ErrorBoundary>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-6 py-4 border-t border-natural-border bg-natural-footer/40 flex items-center justify-between gap-3 rounded-b-2xl" id="modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-natural-text hover:bg-natural-footer/60 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            id="btn-cancel-modal"
          >
            {tr('انصراف', 'إلغاء', 'Cancel')}
          </button>
          <button
            onClick={handleSubmit}
            className={`px-5 py-2.5 ${
              !isAuthenticated
                ? 'bg-amber-700 hover:bg-amber-800 text-white'
                : 'bg-primary hover:bg-[#686E4E] text-white'
            } text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer`}
            id="btn-save-member"
          >
            {!isAuthenticated ? (
              <>
                <Send className="w-4 h-4" />
                <span>{tr('ارسال پیشنهاد به مدیریت', 'إرسال الاقتراح للإدارة', 'Submit Proposal')}</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{editMember ? tr('ثبت و ذخیره تغییرات', 'حفظ التغييرات', 'Save Changes') : tr('ذخیره عضو جدید', 'حفظ العضو الجديد', 'Save Member')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Webcam Capture Modal */}
      <WebcamModal
        isOpen={isWebcamOpen}
        onClose={() => setIsWebcamOpen(false)}
        onCapture={async (img) => {
          try {
            const opt = await optimizeUploadedPortrait(img, { maxDimension: 640, maxSizeKB: 55 });
            setAvatar(opt.dataUrl);
            const kb = Math.max(1, Math.round(opt.optimizedBytes / 1024));
            setAvatarOptNote(
              opt.width > 0
                ? `${fmtDigits(opt.width)}×${fmtDigits(opt.height)} · ${fmtDigits(kb)} KB`
                : `${fmtDigits(kb)} KB`
            );
          } catch {
            setAvatar(img);
          }
        }}
        onRemovePhoto={
          avatar
            ? () => {
                setAvatar('');
                setAvatarOptNote('');
              }
            : undefined
        }
        currentAvatar={avatar}
        memberName={firstName ? `${firstName} ${lastName}` : undefined}
      />

      {/* Identity Document Capture Modal */}
      <DocumentCaptureModal
        isOpen={isDocModalOpen}
        onClose={() => setIsDocModalOpen(false)}
        onSaveDocument={(newDoc) => {
          setDocuments((prev) => [...prev, newDoc]);
        }}
        memberName={firstName ? `${firstName} ${lastName}` : undefined}
      />

      {/* Audio Recorder & Upload Modal */}
      <AudioRecorderModal
        isOpen={isAudioModalOpen}
        onClose={() => setIsAudioModalOpen(false)}
        onSave={(newAudio) => {
          setAudioMemories((prev) => [...prev, newAudio]);
        }}
        memberName={firstName ? `${firstName} ${lastName}` : undefined}
      />

      {/* Video Upload, URL & Capture Modal */}
      <VideoCaptureModal
        isOpen={isVideoModalOpen}
        onClose={() => setIsVideoModalOpen(false)}
        onSave={(newVideo) => {
          setVideoMemories((prev) => [...prev, newVideo]);
        }}
        memberName={firstName ? `${firstName} ${lastName}` : undefined}
      />
    </div>
  );
}
