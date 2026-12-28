/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Scale,
  BookOpen,
  DollarSign,
  Users,
  CheckCircle2,
  AlertCircle,
  Printer,
  RotateCcw,
  Sparkles,
  Info,
  ChevronDown,
  Search,
  UserCheck
} from 'lucide-react';
import { FamilyMember } from '../types';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  matchesMemberLocalizedQuery,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName, getMaskedRelativeLabel, isMotherWithOutsideSpouse } from '../utils/genderPrivacy';
import { triggerScopedPrint } from '../utils/printManager';

interface ShafiiInheritanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialDeceasedMemberId?: string | null;
}

export interface HeirCountState {
  wives: number; // همسر زن (الزوجات)
  husband: boolean; // شوهر (الزوج)
  sons: number; // فرزند پسر (الأبناء)
  daughters: number; // فرزند دختر (البنات)
  father: boolean; // پدر (الأب)
  mother: boolean; // مادر (الأم)
  paternalGrandfather: boolean; // پدربزرگ پدری (الجد لأب)
  grandmothers: number; // مادربزرگ (الجدات)
  uncles: number; // عمو (الأعمام)
  maternalBrothers: number; // پسر مادری / برادر مادری (الأخ لأم)
  maternalSisters: number; // دختر مادری / خواهر مادری (الأخت لأم)
  paternalBrothers: number; // برادر پدری (الأخ لأب)
  paternalSisters: number; // دختر پدری / خواهر پدری (الأخت لأب)
  fullBrothers: number; // برادر تنی (الأخ الشقیق)
  fullSisters: number; // خواهر تنی (الأخت الشقیقة)
  grandsons: number; // نوه پسر (ابن الابن)
  granddaughters: number; // نوه دختر (بنت الابن)
}

export interface CalculatedShare {
  heirKey: string;
  heirTitle: string;
  count: number;
  shareCategory: 'fard' | 'asabah' | 'fard_asabah' | 'mahjub';
  shareType: string;
  fractionString: string;
  fractionValue: number;
  percentage: number;
  amount: number;
  perPersonAmount: number;
  quranicEvidence: string;
  shafiiNote: string;
}

export default function ShafiiInheritanceModal({
  isOpen,
  onClose,
  members,
  initialDeceasedMemberId,
}: ShafiiInheritanceModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(val, language);
  const numberLocale = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-EG' : 'fa-IR';
  const privacyUnlocked = useGenderPrivacyUnlocked();

  const isProtectedFemale = (m?: FamilyMember | null): boolean =>
    Boolean(m && isFemaleMemberLocked(m, members, privacyUnlocked));

  const getMemberName = (m: FamilyMember): string =>
    getDisplayMemberName(m, members, privacyUnlocked, language);

  const getMemberFirst = (m: FamilyMember): string => {
    if (isProtectedFemale(m)) {
      return getMaskedRelativeLabel(isMotherWithOutsideSpouse(m, members) ? 'mother' : 'lady', language, false);
    }
    return getLocalizedMemberFirstLast(m, language).firstName;
  };

  const [selectedDeceasedId, setSelectedDeceasedId] = useState<string>(initialDeceasedMemberId || '');
  const [treeSearchQuery, setTreeSearchQuery] = useState<string>('');
  const [isTreeSelectorOpen, setIsTreeSelectorOpen] = useState<boolean>(false);
  const [estateTotal, setEstateTotal] = useState<number>(1000000000);
  const [currencyUnit, setCurrencyUnit] = useState<'تومان' | 'ریال'>('تومان');

  const currencyLabel = currencyUnit === 'تومان'
    ? tr('تومان', 'تومان', 'Toman')
    : tr('ریال', 'ريال', 'Rial');

  // Deceased gender and heirs state
  const [deceasedGender, setDeceasedGender] = useState<'male' | 'female'>('male');
  const [heirs, setHeirs] = useState<HeirCountState>({
    wives: 1,
    husband: false,
    sons: 4,
    daughters: 5,
    father: false,
    mother: false,
    paternalGrandfather: false,
    grandmothers: 0,
    uncles: 0,
    maternalBrothers: 0,
    maternalSisters: 0,
    paternalBrothers: 0,
    paternalSisters: 0,
    fullBrothers: 0,
    fullSisters: 0,
    grandsons: 0,
    granddaughters: 0,
  });

  // Search filtered tree members for selecting deceased/relative
  const filteredTreeMembers = useMemo(() => {
    const rawQuery = treeSearchQuery.trim();
    const list = Object.values(members).filter((m) => !isProtectedFemale(m));
    if (!rawQuery) {
      return list
        .sort((a, b) => {
          if (a.isDeceased && !b.isDeceased) return -1;
          if (!a.isDeceased && b.isDeceased) return 1;
          return (a.firstName || '').localeCompare(b.firstName || '');
        })
        .slice(0, 35);
    }
    const cleanQuery = rawQuery.replace(/^(مرحوم|مرحومه|فرزند|ابن|ولد|son of|daughter of)\s+/i, '').trim();
    return list
      .filter((m) => {
        if (matchesMemberLocalizedQuery(m, rawQuery, members)) return true;
        if (cleanQuery && matchesMemberLocalizedQuery(m, cleanQuery, members)) return true;
        return false;
      })
      .slice(0, 35);
  }, [members, treeSearchQuery, privacyUnlocked]);

  // Automatically detect heirs from family tree when a deceased member is selected
  const detectHeirsFromMember = (mId: string) => {
    setSelectedDeceasedId(mId);
    const m = members[mId];
    if (!m) return;

    const isMale = m.gender === 'male';
    setDeceasedGender(isMale ? 'male' : 'female');

    const allMembers = Object.values(members);

    // 1. Spouses (only living spouses inherit)
    let wCount = 0;
    let hBool = false;
    if (isMale) {
      if (m.spouseIds && m.spouseIds.length > 0) {
        wCount = m.spouseIds.filter((spId) => (members[spId] ? !members[spId].isDeceased : true)).length;
      } else if (m.spouseId && (!members[m.spouseId] || !members[m.spouseId].isDeceased)) {
        wCount = 1;
      }
    } else {
      if (m.spouseId && (!members[m.spouseId] || !members[m.spouseId].isDeceased)) {
        hBool = true;
      } else if (m.spouseIds && m.spouseIds.length > 0) {
        hBool = m.spouseIds.some((spId) => (members[spId] ? !members[spId].isDeceased : true));
      }
    }

    // 2. Children (living children inherit)
    const children = allMembers.filter((c) => (c.fatherId === m.id || c.motherId === m.id) && !c.isDeceased);
    const sCount = children.filter((c) => c.gender === 'male').length;
    const dCount = children.filter((c) => c.gender === 'female').length;

    // 3. Parents (only if living)
    const fatherMember = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
    const motherMember = m.motherId && members[m.motherId] ? members[m.motherId] : null;
    const fBool = Boolean(fatherMember && !fatherMember.isDeceased);
    const mBool = Boolean(motherMember && !motherMember.isDeceased);

    // 4. Siblings (living full, paternal, and maternal siblings)
    let fbCount = 0;
    let fsCount = 0;
    let mbCount = 0;
    let msCount = 0;
    let pbCount = 0;
    let psCount = 0;

    if (m.fatherId || m.motherId) {
      const siblings = allMembers.filter(
        (s) =>
          s.id !== m.id &&
          !s.isDeceased &&
          ((m.fatherId && s.fatherId === m.fatherId) || (m.motherId && s.motherId === m.motherId))
      );
      siblings.forEach((s) => {
        const isSameFather = m.fatherId && s.fatherId === m.fatherId;
        const isSameMother = m.motherId && s.motherId === m.motherId;
        if (isSameFather && isSameMother) {
          if (s.gender === 'male') fbCount++;
          else fsCount++;
        } else if (isSameFather && !isSameMother) {
          if (s.gender === 'male') pbCount++;
          else psCount++;
        } else if (!isSameFather && isSameMother) {
          if (s.gender === 'male') mbCount++;
          else msCount++;
        }
      });
    }

    // 5. Grandchildren through deceased sons
    const deceasedSons = allMembers.filter(
      (c) => (c.fatherId === m.id || c.motherId === m.id) && c.gender === 'male' && c.isDeceased
    );
    let gsCount = 0;
    let gdCount = 0;
    deceasedSons.forEach((ds) => {
      const gChildren = allMembers.filter((gc) => (gc.fatherId === ds.id || gc.motherId === ds.id) && !gc.isDeceased);
      gsCount += gChildren.filter((gc) => gc.gender === 'male').length;
      gdCount += gChildren.filter((gc) => gc.gender === 'female').length;
    });

    setHeirs({
      wives: wCount,
      husband: hBool,
      sons: sCount,
      daughters: dCount,
      father: fBool,
      mother: mBool,
      paternalGrandfather: false,
      grandmothers: 0,
      uncles: 0,
      maternalBrothers: mbCount,
      maternalSisters: msCount,
      paternalBrothers: pbCount,
      paternalSisters: psCount,
      fullBrothers: fbCount,
      fullSisters: fsCount,
      grandsons: gsCount,
      granddaughters: gdCount,
    });
  };

  useEffect(() => {
    if (initialDeceasedMemberId && members[initialDeceasedMemberId]) {
      detectHeirsFromMember(initialDeceasedMemberId);
    } else if (!selectedDeceasedId) {
      const firstDeceased = Object.values(members).find((m) => m.isDeceased && !isProtectedFemale(m));
      if (firstDeceased) {
        detectHeirsFromMember(firstDeceased.id);
      }
    }
  }, [initialDeceasedMemberId, isOpen]);

  // Faraidh Engine according to Sunni Shafi'i Jurisprudence (فقه امام شافعی)
  const calculationResult = useMemo(() => {
    const list: CalculatedShare[] = [];

    const hasChildren = heirs.sons > 0 || heirs.daughters > 0 || heirs.grandsons > 0 || heirs.granddaughters > 0;
    const hasMaleChildren = heirs.sons > 0 || heirs.grandsons > 0;
    const totalSiblingsCount =
      heirs.fullBrothers +
      heirs.fullSisters +
      heirs.paternalBrothers +
      heirs.paternalSisters +
      heirs.maternalBrothers +
      heirs.maternalSisters;

    const hasMultipleSiblings = totalSiblingsCount >= 2;

    let totalFixedShares = 0;

    const fardLabel = tr('فرض', 'فرض', 'Fixed (Fard)');
    const asabahLabel = tr('عصبه', 'عصبة', 'Residuary (Asabah)');
    const fardAsabahLabel = tr('فرض + عصبه', 'فرض + عصبة', 'Fard + Asabah');
    const mahjubLabel = tr('حجب (محروم)', 'حجب (محروم)', 'Excluded (Mahjub)');

    // 1. Spouse
    if (deceasedGender === 'female' && heirs.husband) {
      const share = hasChildren ? 1 / 4 : 1 / 2;
      const fracStr = hasChildren
        ? tr('۱/۴ (ربع)', '١/٤ (ربع)', '1/4 (One-Fourth)')
        : tr('۱/۲ (نصف)', '١/٢ (نصف)', '1/2 (Half)');
      list.push({
        heirKey: 'husband',
        heirTitle: tr('شوهر (الزوج)', 'الزوج', 'Husband (Al-Zawj)'),
        count: 1,
        shareCategory: 'fard',
        shareType: fardLabel,
        fractionString: fracStr,
        fractionValue: share,
        percentage: 0,
        amount: 0,
        perPersonAmount: 0,
        quranicEvidence: hasChildren
          ? tr('نساء ۱۲: فَإِن كَانَ لَهُنَّ وَلَدٌ فَلَكُمُ الرُّبُعُ', 'النساء ١٢: فَإِن كَانَ لَهُنَّ وَلَدٌ فَلَكُمُ الرُّبُعُ', 'An-Nisa 4:12 — “If they have a child, you receive one-fourth”')
          : tr('نساء ۱۲: وَلَكُمْ نِصْفُ مَا تَرَكَ أَزْوَاجُكُمْ', 'النساء ١٢: وَلَكُمْ نِصْفُ مَا تَرَكَ أَزْوَاجُكُمْ', 'An-Nisa 4:12 — “You receive half of what your wives leave”'),
        shafiiNote: hasChildren
          ? tr('وجود فرع وارث سهم زوج را به ۱/۴ کاهش می‌دهد.', 'وجود فرع وارث يخفض نصيب الزوج إلى الربع.', 'Presence of inheriting descendants reduces the husband’s share to 1/4.')
          : tr('به دلیل عدم وجود فرع وارث، شوهر مستحق نصف ترکه است.', 'لعدم وجود فرع وارث يستحق الزوج نصف التركة.', 'With no inheriting descendants, the husband receives 1/2 of the estate.'),
      });
      totalFixedShares += share;
    } else if (deceasedGender === 'male' && heirs.wives > 0) {
      const share = hasChildren ? 1 / 8 : 1 / 4;
      const fracStr = hasChildren
        ? tr('۱/۸ (ثمن)', '١/٨ (ثمن)', '1/8 (One-Eighth)')
        : tr('۱/۴ (ربع)', '١/٤ (ربع)', '1/4 (One-Fourth)');
      list.push({
        heirKey: 'wife',
        heirTitle: tr('همسر زن (الزوجة)', 'الزوجة', 'Wife (Al-Zawjah)'),
        count: heirs.wives,
        shareCategory: 'fard',
        shareType: fardLabel,
        fractionString: fracStr,
        fractionValue: share,
        percentage: 0,
        amount: 0,
        perPersonAmount: 0,
        quranicEvidence: hasChildren
          ? tr('نساء ۱۲: فَإِن كَانَ لَكُمْ وَلَدٌ فَلَهُنَّ الثُّمُنُ', 'النساء ١٢: فَإِن كَانَ لَكُمْ وَلَدٌ فَلَهُنَّ الثُّمُنُ', 'An-Nisa 4:12 — “If you have a child, they receive one-eighth”')
          : tr('نساء ۱۲: وَلَهُنَّ الرُّبُعُ مِمَّا تَرَكْتُمْ إِن لَّمْ يَكُن لَّكُمْ وَلَدٌ', 'النساء ١٢: وَلَهُنَّ الرُّبُعُ مِمَّا تَرَكْتُمْ إِن لَّمْ يَكُن لَّكُمْ وَلَدٌ', 'An-Nisa 4:12 — “They receive one-fourth if you leave no child”'),
        shafiiNote: hasChildren
          ? tr(
              `با وجود فرزند، سهم یک‌هشتم بین ${fmt(heirs.wives)} همسر به طور مساوی تقسیم می‌شود.`,
              `مع وجود فرع وارث، يُقسم الثمن بالتساوي بين ${fmt(heirs.wives)} زوجة/زوجات.`,
              `With children present, 1/8 is divided equally among ${heirs.wives} wife(ves).`
            )
          : tr(
              `بدون وجود فرزند، سهم یک‌چهارم بین ${fmt(heirs.wives)} همسر به طور مساوی تقسیم می‌شود.`,
              `عند عدم وجود فرع وارث، يُقسم الربع بالتساوي بين ${fmt(heirs.wives)} زوجة/زوجات.`,
              `Without children, 1/4 is divided equally among ${heirs.wives} wife(ves).`
            ),
      });
      totalFixedShares += share;
    }

    // 2. Mother
    if (heirs.mother) {
      const isUmariyyatan =
        !hasChildren &&
        !hasMultipleSiblings &&
        heirs.father &&
        ((deceasedGender === 'male' && heirs.wives > 0) || (deceasedGender === 'female' && heirs.husband));

      if (isUmariyyatan) {
        const spouseShare = deceasedGender === 'male' ? 1 / 4 : 1 / 2;
        const remainder = 1 - spouseShare;
        const share = remainder * (1 / 3);
        list.push({
          heirKey: 'mother',
          heirTitle: tr('مادر (الأم) - مسئله عُمَریَّتین', 'الأم - المسألة العمرية', 'Mother (Al-Umariyyatan Case)'),
          count: 1,
          shareCategory: 'fard',
          shareType: fardLabel,
          fractionString: tr('۱/۳ مابقی (ثلث الباقی)', '١/٣ الباقي (ثلث الباقي)', '1/3 of Remainder'),
          fractionValue: share,
          percentage: 0,
          amount: 0,
          perPersonAmount: 0,
          quranicEvidence: tr('اجماع صحابه و فقه امام شافعی در مسئله الغراوین', 'إجماع الصحابة ومذهب الشافعي في الغراوين', 'Consensus of Companions & Shafi’i Fiqh (Al-Gharrawayn)'),
          shafiiNote: tr(
            'در مسئله عمریتین، مادر یک‌سوم باقیمانده را می‌برد تا سهم پدر دو برابر مادر باقی بماند.',
            'في المسألة العمرية تأخذ الأم ثلث الباقي بعد نصيب أحد الزوجين ليبقى للأب ضعف نصيب الأم.',
            'In Al-Umariyyatan, the mother takes 1/3 of the remainder after the spouse’s share so the father receives twice her share.'
          ),
        });
        totalFixedShares += share;
      } else {
        const share = hasChildren || hasMultipleSiblings ? 1 / 6 : 1 / 3;
        const fracStr = hasChildren || hasMultipleSiblings
          ? tr('۱/۶ (سدس)', '١/٦ (سدس)', '1/6 (One-Sixth)')
          : tr('۱/۳ (ثلث)', '١/٣ (ثلث)', '1/3 (One-Third)');
        list.push({
          heirKey: 'mother',
          heirTitle: tr('مادر (الأم)', 'الأم', 'Mother (Al-Umm)'),
          count: 1,
          shareCategory: 'fard',
          shareType: fardLabel,
          fractionString: fracStr,
          fractionValue: share,
          percentage: 0,
          amount: 0,
          perPersonAmount: 0,
          quranicEvidence: hasChildren || hasMultipleSiblings
            ? tr('نساء ۱۱: وَلِأَبَوَيْهِ لِكُلِّ وَاحِدٍ مِّنْهُمَا السُّدُسُ', 'النساء ١١: وَلِأَبَوَيْهِ لِكُلِّ وَاحِدٍ مِّنْهُمَا السُّدُسُ', 'An-Nisa 4:11 — “To each parent one-sixth”')
            : tr('نساء ۱۱: فَإِن لَّمْ يَكُن لَّهُ وَلَدٌ وَوَرِثَهُ أَبَوَاهُ فَلِأُمِّهِ الثُّلُثُ', 'النساء ١١: فَإِن لَّمْ يَكُن لَّهُ وَلَدٌ وَوَرِثَهُ أَبَوَاهُ فَلِأُمِّهِ الثُّلُثُ', 'An-Nisa 4:11 — “If he has no child and his parents inherit, his mother receives one-third”'),
          shafiiNote: hasChildren || hasMultipleSiblings
            ? tr('وجود فرع وارث یا دو نفر و بیشتر برادر/خواهر، سهم مادر را به سدس کاهش می‌دهد.', 'وجود فرع وارث أو جمع من الإخوة يخفض نصيب الأم إلى السدس.', 'Presence of descendants or 2+ siblings reduces the mother’s share to 1/6.')
            : tr('عدم وجود فرع وارث و اخوه، مادر را مستحق یک‌سوم کل ترکه می‌کند.', 'عدم وجود فرع وارث أو عدد من الإخوة يجعل نصيب الأم الثلث كاملاً.', 'With no descendants or multiple siblings, the mother receives 1/3.'),
        });
        totalFixedShares += share;
      }
    } else if (heirs.grandmothers > 0) {
      const share = 1 / 6;
      list.push({
        heirKey: 'grandmother',
        heirTitle: tr('مادربزرگ (الجدة)', 'الجدة', 'Grandmother (Al-Jaddah)'),
        count: heirs.grandmothers,
        shareCategory: 'fard',
        shareType: fardLabel,
        fractionString: tr('۱/۶ (سدس)', '١/٦ (سدس)', '1/6 (One-Sixth)'),
        fractionValue: share,
        percentage: 0,
        amount: 0,
        perPersonAmount: 0,
        quranicEvidence: tr('سنت نبوی: قضاوت ابوبکر و عمر رضی‌الله‌عنهما بر سدس برای جده', 'السنة النبوية: قضاء أبي بكر وعمر رضي الله عنهما بالسدس للجدة', 'Prophetic Sunnah: 1/6 fixed share for the grandmother'),
        shafiiNote: tr('در غیاب مادر، مادربزرگ پدری یا مادری مستحق سدس هستند.', 'عند غياب الأم تستحق الجدة الصحيحة السدس.', 'In the absence of the mother, grandmothers inherit 1/6.'),
      });
      totalFixedShares += share;
    }

    // 3. Father
    if (heirs.father) {
      if (hasMaleChildren) {
        const share = 1 / 6;
        list.push({
          heirKey: 'father',
          heirTitle: tr('پدر (الأب)', 'الأب', 'Father (Al-Ab)'),
          count: 1,
          shareCategory: 'fard',
          shareType: fardLabel,
          fractionString: tr('۱/۶ (سدس)', '١/٦ (سدس)', '1/6 (One-Sixth)'),
          fractionValue: share,
          percentage: 0,
          amount: 0,
          perPersonAmount: 0,
          quranicEvidence: tr('نساء ۱۱: وَلِأَبَوَيْهِ لِكُلِّ وَاحِدٍ مِّنْهُمَا السُّدُسُ مِمَّا تَرَكَ إِن كَانَ لَهُ وَلَدٌ', 'النساء ١١: وَلِأَبَوَيْهِ لِكُلِّ وَاحِدٍ مِّنْهُمَا السُّدُسُ', 'An-Nisa 4:11 — “To each parent one-sixth if he left a child”'),
          shafiiNote: tr('با وجود فرع مذکر (پسر یا نوه پسر)، پدر صرفاً صاحب فرض سدس است.', 'مع وجود فرع وارث مذكر يرث الأب السدس فرضاً فقط.', 'With a male descendant, the father receives only 1/6 fixed share.'),
        });
        totalFixedShares += share;
      } else if (heirs.daughters > 0 || heirs.granddaughters > 0) {
        const share = 1 / 6;
        list.push({
          heirKey: 'father',
          heirTitle: tr('پدر (الأب)', 'الأب', 'Father (Al-Ab)'),
          count: 1,
          shareCategory: 'fard_asabah',
          shareType: fardAsabahLabel,
          fractionString: tr('۱/۶ فرضاً + عَصَبه مابقی', '١/٦ فرضاً + الباقي تعصيباً', '1/6 Fixed + Residue'),
          fractionValue: share,
          percentage: 0,
          amount: 0,
          perPersonAmount: 0,
          quranicEvidence: tr('نساء ۱۱ و حدیث: فما بقي فلأولى رجل ذكر', 'النساء ١١ والحديث: فما بقي فلأولى رجل ذكر', 'An-Nisa 4:11 & Hadith: “Whatever remains goes to the nearest male heir”'),
          shafiiNote: tr('با وجود دختر و نبود پسر، پدر ابتدا سدس را می‌برد و مابقی ترکه را به عنوان عَصَبه دریافت می‌کند.', 'مع وجود البنت وعدم وجود الابن يرث الأب السدس فرضاً والباقي تعصيباً.', 'With daughters and no sons, the father takes 1/6 plus any remaining residue.'),
        });
        totalFixedShares += share;
      } else {
        list.push({
          heirKey: 'father',
          heirTitle: tr('پدر (الأب)', 'الأب', 'Father (Al-Ab)'),
          count: 1,
          shareCategory: 'asabah',
          shareType: asabahLabel,
          fractionString: tr('عَصَبه (کل مابقی ترکه)', 'عصبة (كامل الباقي)', 'Asabah (All Remainder)'),
          fractionValue: 0,
          percentage: 0,
          amount: 0,
          perPersonAmount: 0,
          quranicEvidence: tr('حدیث پیامبر ﷺ: فما بقي فلأولى رجل ذكر', 'الحديث النبوي: فما بقي فلأولى رجل ذكر', 'Hadith: “Whatever remains goes to the nearest male heir”'),
          shafiiNote: tr('در غیاب اولاد، پدر عَصَبه بالنفس است و تمام باقیمانده را به تنهایی دریافت می‌کند.', 'عند عدم وجود الفرع الوارث يكون الأب عصبة بالنفس ويأخذ كل الباقي.', 'With no children, the father is primary residuary heir (Asabah).'),
        });
      }
    } else if (heirs.paternalGrandfather) {
      if (hasMaleChildren) {
        const share = 1 / 6;
        list.push({
          heirKey: 'grandfather',
          heirTitle: tr('پدربزرگ پدری (الجد)', 'الجد لأب', 'Paternal Grandfather'),
          count: 1,
          shareCategory: 'fard',
          shareType: fardLabel,
          fractionString: tr('۱/۶ (سدس)', '١/٦ (سدس)', '1/6 (One-Sixth)'),
          fractionValue: share,
          percentage: 0,
          amount: 0,
          perPersonAmount: 0,
          quranicEvidence: tr('قیاس بر پدر در غیاب اب', 'قياس على الأب عند غياب الأب', 'Analogy to father when father is absent'),
          shafiiNote: tr('پدربزرگ در غیاب پدر و با وجود پسر، صاحب سدس است.', 'يرث الجد السدس عند غياب الأب ووجود الابن.', 'In the father’s absence and with sons present, grandfather gets 1/6.'),
        });
        totalFixedShares += share;
      } else {
        list.push({
          heirKey: 'grandfather',
          heirTitle: tr('پدربزرگ پدری (الجد)', 'الجد لأب', 'Paternal Grandfather'),
          count: 1,
          shareCategory: 'asabah',
          shareType: asabahLabel,
          fractionString: tr('عَصَبه مابقی', 'الباقي تعصيباً', 'Residuary (Remainder)'),
          fractionValue: 0,
          percentage: 0,
          amount: 0,
          perPersonAmount: 0,
          quranicEvidence: tr('حدیث نبوی', 'الحديث النبوي', 'Prophetic Hadith'),
          shafiiNote: tr('در غیاب پدر و اولاد ذکور، پدربزرگ عَصَبه است.', 'عند غياب الأب والفرع المذكر يرث الجد بالتعصيب.', 'In absence of father and male descendants, grandfather is Asabah.'),
        });
      }
    }

    // 4. Children
    if (heirs.daughters > 0 && heirs.sons === 0) {
      const share = heirs.daughters === 1 ? 1 / 2 : 2 / 3;
      const fracStr = heirs.daughters === 1
        ? tr('۱/۲ (نصف)', '١/٢ (نصف)', '1/2 (Half)')
        : tr('۲/۳ (ثلثان)', '٢/٣ (ثلثان)', '2/3 (Two-Thirds)');
      list.push({
        heirKey: 'daughters',
        heirTitle: tr('فرزند دختر (البنت)', 'البنت', 'Daughter (Al-Bint)'),
        count: heirs.daughters,
        shareCategory: 'fard',
        shareType: fardLabel,
        fractionString: fracStr,
        fractionValue: share,
        percentage: 0,
        amount: 0,
        perPersonAmount: 0,
        quranicEvidence: heirs.daughters === 1
          ? tr('نساء ۱۱: وَإِن كَانَتْ وَاحِدَةً فَلَهَا النِّصْفُ', 'النساء ١١: وَإِن كَانَتْ وَاحِدَةً فَلَهَا النِّصْفُ', 'An-Nisa 4:11 — “If there is only one daughter, her share is half”')
          : tr('نساء ۱۱: فَإِن كُنَّ نِسَاءً فَوْقَ اثْنَتَيْنِ فَلَهُنَّ ثُلُثَا مَا تَرَكَ', 'النساء ١١: فَإِن كُنَّ نِسَاءً فَوْقَ اثْنَتَيْنِ فَلَهُنَّ ثُلُثَا مَا تَرَكَ', 'An-Nisa 4:11 — “Two or more daughters receive two-thirds”'),
        shafiiNote: heirs.daughters === 1
          ? tr('یک دختر در غیاب پسر صاحب نصف ترکه است.', 'البنت الواحدة في غياب الابن تستحق نصف التركة.', 'A single daughter without sons receives 1/2.')
          : tr(
              `${fmt(heirs.daughters)} دختر در غیاب پسر دو سوم ترکه را مساوی تقسیم می‌کنند.`,
              `تتقاسم ${fmt(heirs.daughters)} بنات الثلثين بالتساوي عند عدم وجود الابن.`,
              `${heirs.daughters} daughters without sons share 2/3 equally.`
            ),
      });
      totalFixedShares += share;
    }

    if (heirs.sons > 0 && heirs.daughters === 0) {
      list.push({
        heirKey: 'sons',
        heirTitle: tr('فرزند پسر (الابن)', 'الابن', 'Son (Al-Ibn)'),
        count: heirs.sons,
        shareCategory: 'asabah',
        shareType: asabahLabel,
        fractionString: tr('عَصَبه بالنفس (کل مابقی ترکه)', 'عصبة بالنفس (كامل الباقي)', 'Asabah (All Remainder)'),
        fractionValue: 0,
        percentage: 0,
        amount: 0,
        perPersonAmount: 0,
        quranicEvidence: tr('نساء ۱۱ و حدیث: ألحقوا الفرائض بأهلها فما بقي فلأولى رجل ذكر', 'النساء ١١ والحديث: ألحقوا الفرائض بأهلها فما بقي فلأولى رجل ذكر', 'An-Nisa 4:11 & Hadith: “Give fixed shares, and the remainder to the nearest male heir”'),
        shafiiNote: tr(
          `${fmt(heirs.sons)} فرزند پسر کل باقیمانده را به صورت مساوی دریافت می‌کنند.`,
          `يتقاسم ${fmt(heirs.sons)} أبناء كامل الباقي بالتساوي.`,
          `${heirs.sons} son(s) divide the entire remaining estate equally.`
        ),
      });
    }

    if (heirs.sons > 0 && heirs.daughters > 0) {
      list.push({
        heirKey: 'sons',
        heirTitle: tr('فرزند پسر (الابن)', 'الابن', 'Son (Al-Ibn)'),
        count: heirs.sons,
        shareCategory: 'asabah',
        shareType: asabahLabel,
        fractionString: tr('عَصَبه بالغیر (دو سهم به ازای هر پسر)', 'عصبة بالغير (سهمان لكل ابن)', 'Asabah bi-l-Ghayr (2 parts per son)'),
        fractionValue: 0,
        percentage: 0,
        amount: 0,
        perPersonAmount: 0,
        quranicEvidence: tr('نساء ۱۱: يُوصِيكُمُ اللَّهُ فِي أَوْلَادِكُمْ لِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ', 'النساء ١١: يُوصِيكُمُ اللَّهُ فِي أَوْلَادِكُمْ لِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ', 'An-Nisa 4:11 — “For the male, what is equal to the share of two females”'),
        shafiiNote: tr(
          `سهم ${fmt(heirs.sons)} فرزند پسر از باقیمانده ترکه (دو برابر هر دختر)`,
          `نصيب ${fmt(heirs.sons)} ابن/أبناء من الباقي (ضعف نصيب البنت).`,
          `Share of ${heirs.sons} son(s) from the remainder (2x each daughter).`
        ),
      });

      list.push({
        heirKey: 'daughters',
        heirTitle: tr('فرزند دختر (البنت)', 'البنت', 'Daughter (Al-Bint)'),
        count: heirs.daughters,
        shareCategory: 'asabah',
        shareType: asabahLabel,
        fractionString: tr('عَصَبه بالغیر (یک سهم به ازای هر دختر)', 'عصبة بالغير (سهم واحد لكل بنت)', 'Asabah bi-l-Ghayr (1 part per daughter)'),
        fractionValue: 0,
        percentage: 0,
        amount: 0,
        perPersonAmount: 0,
        quranicEvidence: tr('نساء ۱۱: لِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ', 'النساء ١١: لِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ', 'An-Nisa 4:11 — “To the male, a share equal to two females”'),
        shafiiNote: tr(
          `سهم ${fmt(heirs.daughters)} فرزند دختر از باقیمانده ترکه (نصف هر پسر)`,
          `نصيب ${fmt(heirs.daughters)} بنت/بنات من الباقي (نصف نصيب الابن).`,
          `Share of ${heirs.daughters} daughter(s) from the remainder (half of each son).`
        ),
      });
    }

    // 5. Maternal siblings
    const maternalBlocked = heirs.father || heirs.paternalGrandfather || hasChildren;
    const totalMaternals = heirs.maternalBrothers + heirs.maternalSisters;

    if (totalMaternals > 0) {
      if (maternalBlocked) {
        if (heirs.maternalBrothers > 0) {
          list.push({
            heirKey: 'maternal_brothers',
            heirTitle: tr('پسر مادری / برادر مادری (الأخ لأم)', 'الأخ لأم', 'Maternal Brother'),
            count: heirs.maternalBrothers,
            shareCategory: 'mahjub',
            shareType: mahjubLabel,
            fractionString: tr('حجب حرمان (محروم)', 'حجب حرمان (محروم)', 'Totally Excluded (Mahjub)'),
            fractionValue: 0,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('اجماع فقه شافعی در باب کلاله', 'إجماع الفقه الشافعي في باب الكلالة', 'Shafi’i consensus on Kalalah rules'),
            shafiiNote: tr('برادر مادری به دلیل وجود اصل مذکر (پدر) یا فرع وارث (فرزند) محجوب است.', 'الأخ لأم محجوب بالأصل المذكر أو الفرع الوارث.', 'Maternal brother is excluded by father, paternal grandfather, or descendants.'),
          });
        }
        if (heirs.maternalSisters > 0) {
          list.push({
            heirKey: 'maternal_sisters',
            heirTitle: tr('دختر مادری / خواهر مادری (الأخت لأم)', 'الأخت لأم', 'Maternal Sister'),
            count: heirs.maternalSisters,
            shareCategory: 'mahjub',
            shareType: mahjubLabel,
            fractionString: tr('حجب حرمان (محروم)', 'حجب حرمان (محروم)', 'Totally Excluded (Mahjub)'),
            fractionValue: 0,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('اجماع فقه شافعی در باب کلاله', 'إجماع الفقه الشافعي في باب الكلالة', 'Shafi’i consensus on Kalalah rules'),
            shafiiNote: tr('خواهر مادری به دلیل وجود اصل مذکر یا فرع وارث محجوب است.', 'الأخت لأم محجوبة بالأصل المذكر أو الفرع الوارث.', 'Maternal sister is excluded by father, paternal grandfather, or descendants.'),
          });
        }
      } else {
        const share = totalMaternals === 1 ? 1 / 6 : 1 / 3;
        const fracStr = totalMaternals === 1
          ? tr('۱/۶ (سدس)', '١/٦ (سدس)', '1/6 (One-Sixth)')
          : tr('۱/۳ (ثلث)', '١/٣ (ثلث)', '1/3 (One-Third)');
        if (heirs.maternalBrothers > 0) {
          const brotherPart = (share * heirs.maternalBrothers) / totalMaternals;
          list.push({
            heirKey: 'maternal_brothers',
            heirTitle: tr('پسر مادری / برادر مادری (الأخ لأم)', 'الأخ لأم', 'Maternal Brother'),
            count: heirs.maternalBrothers,
            shareCategory: 'fard',
            shareType: fardLabel,
            fractionString: `${fracStr} (${tr('مساوی با خواهر مادری', 'بالتساوي مع الأخت لأم', 'Equal with maternal sister')})`,
            fractionValue: brotherPart,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('نساء ۱۲: فَهُمْ شُرَكَاءُ فِي الثُّلُثِ', 'النساء ١٢: فَهُمْ شُرَكَاءُ فِي الثُّلُثِ', 'An-Nisa 4:12 — “They share equally in one-third”'),
            shafiiNote: tr('خواهر و برادر مادری در ثلث شریک مساوی هستند و مذکر دو برابر مؤنث نیست.', 'الإخوة لأم يتساوى ذكرهم وأنثاهم في السدس أو الثلث.', 'Maternal brothers and sisters share equally with no 2:1 ratio.'),
          });
        }
        if (heirs.maternalSisters > 0) {
          const sisterPart = (share * heirs.maternalSisters) / totalMaternals;
          list.push({
            heirKey: 'maternal_sisters',
            heirTitle: tr('دختر مادری / خواهر مادری (الأخت لأم)', 'الأخت لأم', 'Maternal Sister'),
            count: heirs.maternalSisters,
            shareCategory: 'fard',
            shareType: fardLabel,
            fractionString: `${fracStr} (${tr('مساوی با برادر مادری', 'بالتساوي مع الأخ لأم', 'Equal with maternal brother')})`,
            fractionValue: sisterPart,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('نساء ۱۲: فَهُمْ شُرَكَاءُ فِي الثُّلُثِ', 'النساء ١٢: فَهُمْ شُرَكَاءُ فِي الثُّلُثِ', 'An-Nisa 4:12 — “They share equally in one-third”'),
            shafiiNote: tr('خواهر مادری در ثلث شریک مساوی است.', 'الأخت لأم تشارك بالتساوي مع الأخ لأم.', 'Maternal sister shares equally.'),
          });
        }
        totalFixedShares += share;
      }
    }

    // 6. Paternal siblings
    const paternalSiblingsBlocked = heirs.father || hasMaleChildren || heirs.fullBrothers > 0;
    if (heirs.paternalBrothers > 0 || heirs.paternalSisters > 0) {
      if (paternalSiblingsBlocked) {
        if (heirs.paternalBrothers > 0) {
          list.push({
            heirKey: 'paternal_brothers',
            heirTitle: tr('برادر پدری (الأخ لأب)', 'الأخ لأب', 'Paternal Brother'),
            count: heirs.paternalBrothers,
            shareCategory: 'mahjub',
            shareType: mahjubLabel,
            fractionString: tr('حجب حرمان (محروم)', 'حجب حرمان (محروم)', 'Totally Excluded (Mahjub)'),
            fractionValue: 0,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('قواعد حجب در فقه شافعی', 'قواعد الحجب في الفقه الشافعي', 'Shafi’i Exclusion (Hajb) rules'),
            shafiiNote: tr('برادر پدری به دلیل وجود پدر یا پسر یا برادر تنی محجوب است.', 'الأخ لأب محجوب بالأب أو الابن أو الأخ الشقيق.', 'Paternal brother is excluded by father, son, or full brother.'),
          });
        }
        if (heirs.paternalSisters > 0) {
          list.push({
            heirKey: 'paternal_sisters',
            heirTitle: tr('دختر پدری / خواهر پدری (الأخت لأب)', 'الأخت لأب', 'Paternal Sister'),
            count: heirs.paternalSisters,
            shareCategory: 'mahjub',
            shareType: mahjubLabel,
            fractionString: tr('حجب حرمان (محروم)', 'حجب حرمان (محروم)', 'Totally Excluded (Mahjub)'),
            fractionValue: 0,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('قواعد حجب در فقه شافعی', 'قواعد الحجب في الفقه الشافعي', 'Shafi’i Exclusion (Hajb) rules'),
            shafiiNote: tr('خواهر پدری به دلیل وجود پدر یا پسر یا برادر تنی محجوب است.', 'الأخت لأب محجوبة بالأب أو الابن أو الأخ الشقيق.', 'Paternal sister is excluded by father, son, or full brother.'),
          });
        }
      } else if (!hasChildren) {
        if (heirs.paternalBrothers > 0) {
          list.push({
            heirKey: 'paternal_brothers',
            heirTitle: tr('برادر پدری (الأخ لأب)', 'الأخ لأب', 'Paternal Brother'),
            count: heirs.paternalBrothers,
            shareCategory: 'asabah',
            shareType: asabahLabel,
            fractionString: tr('عَصَبه مابقی', 'الباقي تعصيباً', 'Residuary (Remainder)'),
            fractionValue: 0,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('حدیث پیامبر ﷺ', 'الحديث النبوي', 'Prophetic Hadith'),
            shafiiNote: tr('برادر پدری در غیاب برادر تنی عَصَبه است.', 'الأخ لأب عصبة عند غياب الأخ الشقيق.', 'Paternal brother is Asabah in the absence of full brothers.'),
          });
        }
        if (heirs.paternalSisters > 0) {
          list.push({
            heirKey: 'paternal_sisters',
            heirTitle: tr('دختر پدری / خواهر پدری (الأخت لأب)', 'الأخت لأب', 'Paternal Sister'),
            count: heirs.paternalSisters,
            shareCategory: 'asabah',
            shareType: asabahLabel,
            fractionString: tr('عَصَبه بالغیر با برادر پدری', 'عصبة بالغير مع الأخ لأب', 'Asabah with Paternal Brother'),
            fractionValue: 0,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('نساء ۱۷۶: لِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ', 'النساء ١٧٦: لِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ', 'An-Nisa 4:176 — “For the male, twice the female share”'),
            shafiiNote: tr('خواهر پدری با برادر پدری عَصَبه بالغیر می‌شود.', 'الأخت لأب تصير عصبة بالغير مع الأخ لأب.', 'Paternal sister becomes residuary with paternal brother.'),
          });
        }
      }
    }

    // 7. Full siblings
    const fullSiblingsBlocked = heirs.father || hasMaleChildren;
    if (heirs.fullBrothers > 0 || heirs.fullSisters > 0) {
      if (fullSiblingsBlocked) {
        if (heirs.fullBrothers > 0) {
          list.push({
            heirKey: 'full_brothers',
            heirTitle: tr('برادر تنی (الأخ الشقیق)', 'الأخ الشقيق', 'Full Brother'),
            count: heirs.fullBrothers,
            shareCategory: 'mahjub',
            shareType: mahjubLabel,
            fractionString: tr('حجب حرمان (محروم)', 'حجب حرمان (محروم)', 'Totally Excluded (Mahjub)'),
            fractionValue: 0,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('قواعد حجب', 'قواعد الحجب', 'Exclusion Rules'),
            shafiiNote: tr('برادر تنی به دلیل وجود پدر یا فرزند مذکر محجوب است.', 'الأخ الشقيق محجوب بالأب أو الفرع المذكر.', 'Full brother is excluded by father or male descendant.'),
          });
        }
        if (heirs.fullSisters > 0) {
          list.push({
            heirKey: 'full_sisters',
            heirTitle: tr('خواهر تنی (الأخت الشقیقة)', 'الأخت الشقيقة', 'Full Sister'),
            count: heirs.fullSisters,
            shareCategory: 'mahjub',
            shareType: mahjubLabel,
            fractionString: tr('حجب حرمان (محروم)', 'حجب حرمان (محروم)', 'Totally Excluded (Mahjub)'),
            fractionValue: 0,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('قواعد حجب', 'قواعد الحجب', 'Exclusion Rules'),
            shafiiNote: tr('خواهر تنی به دلیل وجود پدر یا فرزند مذکر محجوب است.', 'الأخت الشقيقة محجوبة بالأب أو الفرع المذكر.', 'Full sister is excluded by father or male descendant.'),
          });
        }
      } else if (!hasChildren) {
        if (heirs.fullBrothers > 0) {
          list.push({
            heirKey: 'full_brothers',
            heirTitle: tr('برادر تنی (الأخ الشقیق)', 'الأخ الشقيق', 'Full Brother'),
            count: heirs.fullBrothers,
            shareCategory: 'asabah',
            shareType: asabahLabel,
            fractionString: tr('عَصَبه (دو سهم)', 'عصبة (سهمان)', 'Asabah (2 parts)'),
            fractionValue: 0,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('نساء ۱۷۶: لِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ', 'النساء ١٧٦: لِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ', 'An-Nisa 4:176 — “For the male, twice the female share”'),
            shafiiNote: tr('برادر تنی عَصَبه بالنفس است.', 'الأخ الشقيق عصبة بالنفس.', 'Full brother is Asabah bi-l-Nafs.'),
          });
        }
        if (heirs.fullSisters > 0) {
          const hasFB = heirs.fullBrothers > 0;
          list.push({
            heirKey: 'full_sisters',
            heirTitle: tr('خواهر تنی (الأخت الشقیقة)', 'الأخت الشقيقة', 'Full Sister'),
            count: heirs.fullSisters,
            shareCategory: hasFB ? 'asabah' : 'fard',
            shareType: hasFB ? asabahLabel : fardLabel,
            fractionString: hasFB
              ? tr('عَصَبه (یک سهم)', 'عصبة (سهم واحد)', 'Asabah (1 part)')
              : heirs.fullSisters === 1
              ? fmt('1/2')
              : fmt('2/3'),
            fractionValue: hasFB ? 0 : heirs.fullSisters === 1 ? 1 / 2 : 2 / 3,
            percentage: 0,
            amount: 0,
            perPersonAmount: 0,
            quranicEvidence: tr('نساء ۱۷۶', 'النساء ١٧٦', 'An-Nisa 4:176'),
            shafiiNote: hasFB
              ? tr('خواهر تنی با برادر تنی عَصَبه است.', 'الأخت الشقيقة عصبة مع الأخ الشقيق.', 'Full sister becomes Asabah with full brother.')
              : tr('خواهران تنی در غیاب برادر صاحب فرض هستند.', 'الأخت/الأخوات الشقيقات صاحبات فرض عند غياب الأخ الشقيق.', 'Full sisters receive a fixed share without full brothers.'),
          });
          if (!hasFB) {
            totalFixedShares += heirs.fullSisters === 1 ? 1 / 2 : 2 / 3;
          }
        }
      }
    }

    // 8. Uncles
    const uncleBlocked = heirs.father || heirs.paternalGrandfather || hasMaleChildren || heirs.fullBrothers > 0 || heirs.paternalBrothers > 0;
    if (heirs.uncles > 0) {
      if (uncleBlocked) {
        list.push({
          heirKey: 'uncles',
          heirTitle: tr('عمو (العم الشقیق یا لأب)', 'العم الشقيق أو لأب', 'Paternal Uncle'),
          count: heirs.uncles,
          shareCategory: 'mahjub',
          shareType: mahjubLabel,
          fractionString: tr('حجب حرمان (محروم)', 'حجب حرمان (محروم)', 'Totally Excluded (Mahjub)'),
          fractionValue: 0,
          percentage: 0,
          amount: 0,
          perPersonAmount: 0,
          quranicEvidence: tr('قاعده تقدم عصبات در فقه شافعی (الأقرب فالأقرب)', 'قاعدة تقديم العصبات (الأقرب فالأقرب)', 'Shafi’i Asabah priority rule (nearest excludes further)'),
          shafiiNote: tr('عمو به دلیل وجود پدر، فرزند پسر یا برادر متوفی محروم از ارث است.', 'العم محجوب بالأب أو الابن أو الأخ.', 'Uncle is excluded by father, son, or brother.'),
        });
      } else if (!hasChildren) {
        list.push({
          heirKey: 'uncles',
          heirTitle: tr('عمو (العم الشقیق یا لأب)', 'العم الشقيق أو لأب', 'Paternal Uncle'),
          count: heirs.uncles,
          shareCategory: 'asabah',
          shareType: asabahLabel,
          fractionString: tr('عَصَبه مابقی', 'الباقي تعصيباً', 'Residuary (Remainder)'),
          fractionValue: 0,
          percentage: 0,
          amount: 0,
          perPersonAmount: 0,
          quranicEvidence: tr('حدیث نبوی: فما بقي فلأولى رجل ذكر', 'الحديث النبوي: فما بقي فلأولى رجل ذكر', 'Hadith: “Whatever remains goes to the nearest male heir”'),
          shafiiNote: tr(
            `${fmt(heirs.uncles)} عمو کل باقیمانده را مساوی تقسیم می‌کنند.`,
            `يتقاسم ${fmt(heirs.uncles)} عم/أعمام كل الباقي بالتساوي.`,
            `${heirs.uncles} uncle(s) divide the remaining estate equally.`
          ),
        });
      }
    }

    // Calculations of Awl or Remainder (Asabah / Radd)
    let isAwl = false;
    let isRadd = false;
    let awlDenominator = 1;

    const hasAnyAsabah = list.some((it) => it.shareCategory === 'asabah' || it.shareCategory === 'fard_asabah');

    if (totalFixedShares > 1.0001) {
      isAwl = true;
      awlDenominator = totalFixedShares;
      list.forEach((item) => {
        if (item.shareCategory === 'fard') {
          const adjustedShare = item.fractionValue / awlDenominator;
          item.percentage = Math.round(adjustedShare * 1000) / 10;
          item.amount = Math.round(estateTotal * adjustedShare);
          item.perPersonAmount = Math.round(item.amount / item.count);
        } else if (item.shareCategory === 'asabah') {
          item.percentage = 0;
          item.amount = 0;
          item.perPersonAmount = 0;
          item.shafiiNote += tr(
            ' (به دلیل استغراق ترکه توسط اصحاب فروض، سهمی به عَصَبه نرسید).',
            ' (استغرقت الفروض التركة فلم يبق للعصبة شيء).',
            ' (Fixed shares exhausted the estate; no residue remained).'
          );
        }
      });
    } else {
      const remainderFraction = Math.max(1 - totalFixedShares, 0);

      list.forEach((item) => {
        if (item.shareCategory === 'fard') {
          item.percentage = Math.round(item.fractionValue * 1000) / 10;
          item.amount = Math.round(estateTotal * item.fractionValue);
          item.perPersonAmount = Math.round(item.amount / item.count);
        }
      });

      if (heirs.sons > 0 && heirs.daughters > 0) {
        const totalPortions = heirs.sons * 2 + heirs.daughters * 1;
        const portionFraction = remainderFraction / totalPortions;

        const sonsItem = list.find((it) => it.heirKey === 'sons');
        if (sonsItem) {
          const sonsTotalFraction = portionFraction * (heirs.sons * 2);
          sonsItem.fractionValue = sonsTotalFraction;
          sonsItem.percentage = Math.round(sonsTotalFraction * 1000) / 10;
          sonsItem.amount = Math.round(estateTotal * sonsTotalFraction);
          sonsItem.perPersonAmount = Math.round(sonsItem.amount / heirs.sons);
        }

        const daughtersItem = list.find((it) => it.heirKey === 'daughters');
        if (daughtersItem) {
          const daughtersTotalFraction = portionFraction * (heirs.daughters * 1);
          daughtersItem.fractionValue = daughtersTotalFraction;
          daughtersItem.percentage = Math.round(daughtersTotalFraction * 1000) / 10;
          daughtersItem.amount = Math.round(estateTotal * daughtersTotalFraction);
          daughtersItem.perPersonAmount = Math.round(daughtersItem.amount / heirs.daughters);
        }
      } else {
        list.forEach((item) => {
          if (item.shareCategory === 'asabah') {
            item.fractionValue = remainderFraction;
            item.percentage = Math.round(remainderFraction * 1000) / 10;
            item.amount = Math.round(estateTotal * remainderFraction);
            item.perPersonAmount = Math.round(item.amount / item.count);
          } else if (item.shareCategory === 'fard_asabah') {
            const totalF = item.fractionValue + remainderFraction;
            item.percentage = Math.round(totalF * 1000) / 10;
            item.amount = Math.round(estateTotal * totalF);
            item.perPersonAmount = Math.round(item.amount / item.count);
          }
        });
      }

      if (!hasAnyAsabah && remainderFraction > 0.001) {
        isRadd = true;
        const nonSpouseSharesTotal = list
          .filter((it) => it.heirKey !== 'husband' && it.heirKey !== 'wife' && it.shareCategory === 'fard')
          .reduce((sum, it) => sum + it.fractionValue, 0);

        if (nonSpouseSharesTotal > 0) {
          list.forEach((it) => {
            if (it.heirKey !== 'husband' && it.heirKey !== 'wife' && it.shareCategory === 'fard') {
              const raddGain = remainderFraction * (it.fractionValue / nonSpouseSharesTotal);
              const newFraction = it.fractionValue + raddGain;
              it.percentage = Math.round(newFraction * 1000) / 10;
              it.amount = Math.round(estateTotal * newFraction);
              it.perPersonAmount = Math.round(it.amount / it.count);
              it.shafiiNote += tr(
                ' + سهم رد (الرد بر مذهب متأخرین شافعیه)',
                ' + سهم الرد على قول متأخري الشافعية',
                ' + Radd redistribution (later Shafi’i opinion)'
              );
            }
          });
        }
      }
    }

    return {
      list,
      totalFixedShares,
      isAwl,
      isRadd,
      estateTotal,
    };
  }, [heirs, deceasedGender, estateTotal, currencyUnit, language]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200 font-vazirmatn ${isRtl ? 'text-right' : 'text-left'}`}
      dir={dir}
      id="shafii-inheritance-modal-overlay"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] h-[90vh] sm:h-auto flex flex-col bg-white dark:bg-slate-900 border border-emerald-600/30 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-slate-800 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
        id="shafii-inheritance-card"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-natural-border/70 dark:border-slate-800 bg-gradient-to-l from-emerald-800/20 via-emerald-700/10 to-transparent flex items-center justify-between shrink-0 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-950 text-white flex items-center justify-center shadow-md shadow-emerald-800/20 shrink-0">
              <Scale className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  {tr('محاسبه‌گر احکام ارث و انحصار وراثت فقه شافعی', 'حاسبة المواريث وفق الفقه الشافعي', 'Shafi’i Islamic Inheritance Calculator')}
                </h2>
                <span className="text-[10px] bg-emerald-600/20 text-emerald-900 dark:text-emerald-300 border border-emerald-600/30 px-2 py-0.5 rounded-full font-black">
                  {tr('اهل سنت و جماعت', 'أهل السنة والجماعة', 'Sunni Shafi’i')}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-bold">
                {tr(
                  'محاسبه جزء به جزء سهم تک‌تک ورثه (فرزند پسر، فرزند دختر، همسر، والدین، برادران و عمو)',
                  'حساب تفصيلي لأنصبة كل وارث (الأبناء، البنات، الزوجان، الوالدان، الإخوة والأعمام)',
                  'Itemized calculation of every heir’s share (sons, daughters, spouse, parents, siblings & uncles)'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            id="btn-close-inheritance-modal"
            aria-label={tr('بستن', 'إغلاق', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body with Mobile Scroll Fix */}
        <div id="shafii-inheritance-scroll-body" className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6 pb-28 touch-pan-y">
          {/* Formal Summary Box (Visible only when printing) */}
          <div
            id="shafii-inheritance-print-summary"
            className="hidden p-4 rounded-2xl border-2 border-emerald-800/40 bg-emerald-50/40 text-xs space-y-2"
          >
            <div className="flex items-center justify-between border-b border-emerald-800/20 pb-2">
              <div className="font-black text-emerald-950 text-sm">
                {tr('گزارش رسمی تقسیم ارث بر مبنای فقه امام شافعی', 'التقرير الرسمي لتقسيم الميراث وفق الفقه الشافعي', 'Official Shafi’i Inheritance Distribution Schedule')}
              </div>
              <div className="font-mono font-bold text-slate-700">
                {tr('تاریخ تنظیم:', 'التاريخ:', 'Date:')}{' '}
                {fmt(new Date().toLocaleDateString(language === 'ar' ? 'ar-SA' : language === 'en' ? 'en-US' : 'fa-IR'))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-bold text-slate-800 pt-1">
              <div>
                <span className="text-slate-500">{tr('متوفی:', 'المتوفى:', 'Deceased:')}{' '}</span>
                <span>
                  {selectedDeceasedId && members[selectedDeceasedId]
                    ? `${getMemberName(members[selectedDeceasedId])} (${deceasedGender === 'male' ? tr('مرد', 'ذكر', 'Male') : tr('زن', 'أنثى', 'Female')})`
                    : deceasedGender === 'male'
                    ? tr('محاسبه عمومی (مرد)', 'حساب عام (ذكر)', 'General Case (Male)')
                    : tr('محاسبه عمومی (زن)', 'حساب عام (أنثى)', 'General Case (Female)')}
                </span>
              </div>
              <div>
                <span className="text-slate-500">{tr('خالص ماترک قابل تقسیم:', 'صافي التركة:', 'Net Estate:')}{' '}</span>
                <span className="font-mono font-black text-emerald-900">
                  {estateTotal.toLocaleString(numberLocale)} {currencyLabel}
                </span>
              </div>
              <div>
                <span className="text-slate-500">{tr('تعداد گروه‌های وارث:', 'عدد فئات الورثة:', 'Heir Groups:')}{' '}</span>
                <span className="font-mono font-black">{fmt(calculationResult.list.length)}</span>
              </div>
            </div>
          </div>

          {/* 1. Religious Disclaimer Banner */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-50 to-amber-100/60 dark:from-amber-950/40 dark:to-slate-900 border-2 border-amber-300 dark:border-amber-700/80 text-amber-950 dark:text-amber-100 shadow-xs space-y-2.5">
            <div className="flex items-center gap-2.5 font-black text-amber-900 dark:text-amber-200 text-sm">
              <Scale className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {tr(
                  'توجه و تذکر شرعی مهم: لزوم بازبینی و تایید نهایی توسط علمای فقه شافعی',
                  'تنبيه شرعي مهم: ضرورة المراجعة والاعتماد النهائي من علماء الفقه الشافعي',
                  'Important Sharia Notice: Final Review & Approval by Qualified Shafi’i Scholars'
                )}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-amber-950/90 dark:text-amber-200/90 font-medium text-justify">
              {tr(
                'این سامانه بر اساس فروض مقدّره در فقه امام شافعی (رحمه‌الله) و آیات صریح سوره مبارکه نساء برای برآورد اولیه طراحی شده است. تقسیم رسمی منوط به احراز حیات و فوت وراث، تسویه دیون و بدهی‌ها، پرداخت مهریه زوجه و اجرای وصیت شرعی (تا سقف ثلث) است؛ بنابراین پیش از هر اقدام عملی و حقوقی، جدول خروجی را نزد علما و مفتیان معتمد شافعی تایید نهایی نمایید.',
                'تم تصميم هذه الحاسبة استناداً إلى الفروض المقدرة في الفقه الشافعي وآيات سورة النساء للتقدير المبدئي. القسمة الشرعية الرسمية مشروطة بالتحقق من حياة الورثة، وسداد الديون والمهر، وتنفيذ الوصايا الشرعية (حتى الثلث)، لذا يرجى عرض الجدول المطبوع على أحد العلماء أو المفتين المعتمدين للاعتماد النهائي قبل التنفيذ.',
                'This calculator provides an initial estimate based on Sunni Shafi’i inheritance rules and Surah An-Nisa. Official distribution requires verifying surviving heirs, settling debts and marital obligations, and executing valid wills (up to 1/3). Always have the printed schedule reviewed and certified by a qualified Shafi’i scholar or mufti before legal distribution.'
              )}
            </p>
          </div>

          {/* 2. Member Auto-detect Selector */}
          <div className="print-hide bg-slate-50 dark:bg-slate-800/70 p-4 sm:p-5 rounded-2xl border-2 border-emerald-500/30 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                    {tr(
                      'انتخاب شخص از شجره‌نامه خاندان جهت استخراج خودکار وراث:',
                      'اختر شخصاً من شجرة العائلة لاستخراج الورثة تلقائياً:',
                      'Select a family member to auto-detect surviving heirs:'
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tr(
                      'با انتخاب هر شخص، جنسیت، همسران، فرزندان و والدین او از ساختار درختی استخراج و در فرم بارگذاری می‌شود.',
                      'عند اختيار أي فرد، يتم استخراج الجنس والأزواج والأبناء والوالدين من الشجرة تلقائياً.',
                      'Selecting a person automatically extracts gender, spouses, children, parents, and siblings from the tree.'
                    )}
                  </p>
                </div>
              </div>

              {selectedDeceasedId && members[selectedDeceasedId] && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeceasedId('');
                    setTreeSearchQuery('');
                  }}
                  className="px-3 py-1 bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 rounded-lg text-xs font-bold transition-all cursor-pointer self-start sm:self-auto shrink-0"
                >
                  {tr('حذف انتخاب و محاسبه دستی', 'إلغاء الاختيار والحساب اليدوي', 'Clear Selection (Manual)')}
                </button>
              )}
            </div>

            {selectedDeceasedId && members[selectedDeceasedId] ? (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md animate-fade-in border border-emerald-500/40">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400 text-emerald-950 font-black flex items-center justify-center text-base shadow-sm shrink-0">
                    <CheckCircle2 className="w-6 h-6 text-emerald-950" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-white text-sm sm:text-base">
                        {getMemberName(members[selectedDeceasedId])}
                      </span>
                      <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded-full shadow-2xs">
                        {tr('شخص انتخاب‌شده از شجره‌نامه', 'مختار من الشجرة', 'Selected from Tree')}
                      </span>
                      {members[selectedDeceasedId].isDeceased && (
                        <span className="text-[10px] bg-rose-500/80 text-white font-bold px-2 py-0.5 rounded-full">
                          {tr('مرحوم', 'متوفى', 'Deceased')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-emerald-200 font-medium truncate">
                      {members[selectedDeceasedId].fatherId && members[members[selectedDeceasedId].fatherId]
                        ? `${tr('فرزند', 'ابن/بنت', 'Child of')} ${getMemberName(members[members[selectedDeceasedId].fatherId])}`
                        : tr('عضو محترم خاندان', 'عضو العائلة', 'Family Member')} • {tr('جنسیت', 'الجنس', 'Gender')}: {deceasedGender === 'male' ? tr('مرد', 'ذكر', 'Male') : tr('زن', 'أنثى', 'Female')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsTreeSelectorOpen((v) => !v)}
                    className="px-3.5 py-1.5 bg-white/20 hover:bg-white/30 text-white rounded-xl text-xs font-black transition-all cursor-pointer shadow-2xs"
                  >
                    {isTreeSelectorOpen ? tr('بستن لیست', 'إغلاق القائمة', 'Close List') : tr('انتخاب شخص دیگر', 'اختر شخصاً آخر', 'Choose Another')}
                  </button>
                  <button
                    type="button"
                    onClick={() => detectHeirsFromMember(selectedDeceasedId)}
                    className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-xl text-xs font-black transition-all cursor-pointer shadow-sm flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{tr('بازخوانی مجدد وراث', 'إعادة قراءة الورثة', 'Re-detect Heirs')}</span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* Tree Member Search Input & Grid */}
            {(!selectedDeceasedId || isTreeSelectorOpen) && (
              <div className="space-y-2 pt-1 animate-fade-in">
                <div className="relative">
                  <input
                    type="text"
                    value={treeSearchQuery}
                    onChange={(e) => setTreeSearchQuery(e.target.value)}
                    placeholder={tr(
                      'جستجوی شخص یا نام پدر از شجره‌نامه خاندان...',
                      'ابحث بالاسم أو اسم الأب في شجرة العائلة...',
                      'Search member or father name...'
                    )}
                    className={`w-full ${isRtl ? 'pl-9 pr-3' : 'pr-9 pl-3'} py-2 text-xs bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 font-bold focus:border-emerald-500 focus:outline-none shadow-2xs`}
                  />
                  <Search className={`w-4 h-4 text-slate-400 absolute ${isRtl ? 'left-3' : 'right-3'} top-2.5 pointer-events-none`} />
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-700 rounded-xl p-1.5 bg-white/90 dark:bg-slate-900/90 shadow-inner">
                  {filteredTreeMembers.slice(0, 20).map((m) => {
                    const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
                    const isSelected = selectedDeceasedId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          detectHeirsFromMember(m.id);
                          setIsTreeSelectorOpen(false);
                        }}
                        className={`w-full p-2 ${isRtl ? 'text-right' : 'text-left'} rounded-lg flex items-center justify-between text-xs transition-colors cursor-pointer group ${
                          isSelected
                            ? 'bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-400 font-black'
                            : 'hover:bg-emerald-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${m.gender === 'male' ? 'bg-sky-500' : 'bg-rose-500'}`} />
                          <span className="font-black text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                            {getMemberName(m)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {father && (
                            <span className="text-[10px] text-amber-800 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded font-bold">
                              {tr('فرزند', 'ابن/بنت', 'Child of')} {getMemberFirst(father)}
                            </span>
                          )}
                          {m.isDeceased ? (
                            <span className="text-[9.5px] bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 rounded font-bold">
                              {tr('مرحوم', 'متوفى', 'Deceased')}
                            </span>
                          ) : (
                            <span className="text-[9.5px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded">
                              {tr('در قید حیات', 'على قيد الحياة', 'Living')}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Estate Total Value Input */}
          <div className="print-hide bg-emerald-50/70 dark:bg-slate-800/60 p-4 rounded-2xl border border-emerald-200 dark:border-slate-700 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                <span>{tr('ارزش کل ماترک و دارایی متوفی:', 'إجمالي قيمة التركة والأموال:', 'Total Net Estate Value:')}</span>
              </label>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step="10000000"
                  value={estateTotal}
                  onChange={(e) => setEstateTotal(Math.max(0, parseInt(e.target.value) || 0))}
                  dir="ltr"
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono font-black text-left text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 w-44"
                />
                <select
                  value={currencyUnit}
                  onChange={(e) => setCurrencyUnit(e.target.value as any)}
                  className="px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white"
                >
                  <option value="تومان">{tr('تومان', 'تومان', 'Toman')}</option>
                  <option value="ریال">{tr('ریال', 'ريال', 'Rial')}</option>
                </select>
              </div>
            </div>

            <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between font-bold flex-wrap gap-1">
              <span>{tr('مبلغ معادل:', 'المبلغ المعادل:', 'Formatted amount:')} {estateTotal.toLocaleString(numberLocale)} {currencyLabel}</span>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-400">
                {tr('(پس از کسر دیون، مهریه زوجه و وصیت ثلث)', '(بعد خصم الديون والمهر والوصية بالثلث)', '(After debts, mahr & valid wills up to 1/3)')}
              </span>
            </div>
          </div>

          {/* Individual Heirs Input Controls */}
          <div className="print-hide space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-600" />
                <span>{tr('تعیین تعداد هر یک از ورثه در قید حیات (جزء به جزء):', 'تحديد عدد الورثة الأحياء (بالتفصيل):', 'Surviving Heirs Count (Detailed):')}</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeceasedGender('male')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg cursor-pointer ${
                    deceasedGender === 'male' ? 'bg-sky-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                  }`}
                >
                  {tr('متوفی: مرد', 'المتوفى: ذكر', 'Deceased: Male')}
                </button>
                <button
                  type="button"
                  onClick={() => setDeceasedGender('female')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg cursor-pointer ${
                    deceasedGender === 'female' ? 'bg-rose-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                  }`}
                >
                  {tr('متوفی: زن', 'المتوفاة: أنثى', 'Deceased: Female')}
                </button>
              </div>
            </div>

            {/* Heirs Counters Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {/* Spouses */}
              {deceasedGender === 'male' ? (
                <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('همسر زن (الزوجة):', 'الزوجات:', 'Wives:')}</span>
                  <div className="flex items-center justify-between mt-1.5">
                    <button
                      type="button"
                      onClick={() => setHeirs((h) => ({ ...h, wives: Math.max(h.wives - 1, 0) }))}
                      className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                    >
                      -
                    </button>
                    <span className="font-mono font-black text-emerald-600">{fmt(heirs.wives)}</span>
                    <button
                      type="button"
                      onClick={() => setHeirs((h) => ({ ...h, wives: Math.min(h.wives + 1, 4) }))}
                      className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                    >
                      +
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('شوهر (الزوج):', 'الزوج:', 'Husband:')}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, husband: !h.husband }))}
                    className={`mt-1.5 py-1 rounded-lg font-bold text-xs ${
                      heirs.husband ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                    }`}
                  >
                    {heirs.husband ? tr('در قید حیات', 'على قيد الحياة', 'Living') : tr('ندارد/فوت‌شده', 'غير موجود/متوفى', 'None / Deceased')}
                  </button>
                </div>
              )}

              {/* Sons */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border-2 border-emerald-500/40 flex flex-col justify-between">
                <span className="font-black text-emerald-800 dark:text-emerald-300 text-[11px]">{tr('فرزند پسر (الابن):', 'الأبناء:', 'Sons:')}</span>
                <div className="flex items-center justify-between mt-1.5">
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, sons: Math.max(h.sons - 1, 0) }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    -
                  </button>
                  <span className="font-mono font-black text-emerald-700 dark:text-emerald-300 text-sm">{fmt(heirs.sons)}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, sons: h.sons + 1 }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Daughters */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border-2 border-rose-500/40 flex flex-col justify-between">
                <span className="font-black text-rose-800 dark:text-rose-300 text-[11px]">{tr('فرزند دختر (البنت):', 'البنات:', 'Daughters:')}</span>
                <div className="flex items-center justify-between mt-1.5">
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, daughters: Math.max(h.daughters - 1, 0) }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    -
                  </button>
                  <span className="font-mono font-black text-rose-700 dark:text-rose-300 text-sm">{fmt(heirs.daughters)}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, daughters: h.daughters + 1 }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Father */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('پدر (الأب):', 'الأب:', 'Father:')}</span>
                <button
                  type="button"
                  onClick={() => setHeirs((h) => ({ ...h, father: !h.father }))}
                  className={`mt-1.5 py-1 rounded-lg font-bold text-xs ${
                    heirs.father ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                  }`}
                >
                  {heirs.father ? tr('در قید حیات', 'على قيد الحياة', 'Living') : tr('فوت‌شده', 'متوفى / غير موجود', 'Deceased')}
                </button>
              </div>

              {/* Mother */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('مادر (الأم):', 'الأم:', 'Mother:')}</span>
                <button
                  type="button"
                  onClick={() => setHeirs((h) => ({ ...h, mother: !h.mother }))}
                  className={`mt-1.5 py-1 rounded-lg font-bold text-xs ${
                    heirs.mother ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                  }`}
                >
                  {heirs.mother ? tr('در قید حیات', 'على قيد الحياة', 'Living') : tr('فوت‌شده', 'متوفاة / غير موجودة', 'Deceased')}
                </button>
              </div>

              {/* Uncles */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('عمو (الأعمام):', 'الأعمام:', 'Paternal Uncles:')}</span>
                <div className="flex items-center justify-between mt-1.5">
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, uncles: Math.max(h.uncles - 1, 0) }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    -
                  </button>
                  <span className="font-mono font-black">{fmt(heirs.uncles)}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, uncles: h.uncles + 1 }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Maternal Brothers */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('پسر مادری (برادر مادری):', 'الإخوة لأم:', 'Maternal Brothers:')}</span>
                <div className="flex items-center justify-between mt-1.5">
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, maternalBrothers: Math.max(h.maternalBrothers - 1, 0) }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    -
                  </button>
                  <span className="font-mono font-black">{fmt(heirs.maternalBrothers)}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, maternalBrothers: h.maternalBrothers + 1 }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Maternal Sisters */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('دختر مادری (خواهر مادری):', 'الأخوات لأم:', 'Maternal Sisters:')}</span>
                <div className="flex items-center justify-between mt-1.5">
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, maternalSisters: Math.max(h.maternalSisters - 1, 0) }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    -
                  </button>
                  <span className="font-mono font-black">{fmt(heirs.maternalSisters)}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, maternalSisters: h.maternalSisters + 1 }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Paternal Brothers */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('برادر پدری (الأخ لأب):', 'الإخوة لأب:', 'Paternal Brothers:')}</span>
                <div className="flex items-center justify-between mt-1.5">
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, paternalBrothers: Math.max(h.paternalBrothers - 1, 0) }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    -
                  </button>
                  <span className="font-mono font-black">{fmt(heirs.paternalBrothers)}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, paternalBrothers: h.paternalBrothers + 1 }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Paternal Sisters */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('دختر پدری (الأخت لأب):', 'الأخوات لأب:', 'Paternal Sisters:')}</span>
                <div className="flex items-center justify-between mt-1.5">
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, paternalSisters: Math.max(h.paternalSisters - 1, 0) }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    -
                  </button>
                  <span className="font-mono font-black">{fmt(heirs.paternalSisters)}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, paternalSisters: h.paternalSisters + 1 }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Full Brothers */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('برادر تنی (شقیق):', 'الإخوة الأشقاء:', 'Full Brothers:')}</span>
                <div className="flex items-center justify-between mt-1.5">
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, fullBrothers: Math.max(h.fullBrothers - 1, 0) }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    -
                  </button>
                  <span className="font-mono font-black">{fmt(heirs.fullBrothers)}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, fullBrothers: h.fullBrothers + 1 }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Full Sisters */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">{tr('خواهر تنی (شقیقه):', 'الأخوات الشقيقات:', 'Full Sisters:')}</span>
                <div className="flex items-center justify-between mt-1.5">
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, fullSisters: Math.max(h.fullSisters - 1, 0) }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    -
                  </button>
                  <span className="font-mono font-black">{fmt(heirs.fullSisters)}</span>
                  <button
                    type="button"
                    onClick={() => setHeirs((h) => ({ ...h, fullSisters: h.fullSisters + 1 }))}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 font-bold border border-slate-300 dark:border-slate-600 shadow-2xs"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Shafi'i Jurisprudence Notice Banner */}
          <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-2xl flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
            <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-black">
                {tr('مبانی فقهی این جدول رسمی مطابق فقه امام شافعی (رحمه‌الله):', 'الأسس الفقهية لهذا الجدول وفق مذهب الإمام الشافعي (رحمه الله):', 'Shafi’i Jurisprudential Basis (Imam Ash-Shafi’i):')}
              </span>
              <p className="text-[11px] leading-relaxed text-emerald-800/90 dark:text-emerald-300/90">
                {tr(
                  'در این جدول رسمی، سهم هر یک از اعضایی که ارث می‌برند به صورت جزء به جزء و کاملاً مجزا همراه با تعداد، نوع استحقاق و سهم مالی تفکیک شده است.',
                  'في هذا الجدول الرسمي تم تفصيل نصيب كل وارث بشكل منفصل مع العدد ونوع الاستحقاق والمبلغ الإجمالي والفردي.',
                  'This table itemizes each heir group separately with headcount, legal classification, fraction, percentage, group total, and per-person amount.'
                )}
              </p>
            </div>
          </div>

          {/* Official Calculation Results Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{tr('جدول رسمی تسهیم سهام و مبالغ ماترک به تفکیک جزء به جزء:', 'الجدول الرسمي لتوزيع الأنصبة ومبالغ التركة بالتفصيل:', 'Official Itemized Estate Distribution Table:')}</span>
              </h3>
              <div className="flex items-center gap-2 text-xs">
                {calculationResult.isAwl && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 font-bold text-[10px]">
                    {tr('قاعده العَوْل اعمال شد (مجموع فروض بیش از ۱)', 'تم تطبيق قاعدة العَوْل (مجموع الفروض يتجاوز ١)', 'Awl Applied (Fixed shares > 1)')}
                  </span>
                )}
                {calculationResult.isRadd && (
                  <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-300 border border-teal-300 font-bold text-[10px]">
                    {tr('قاعده الرَّدّ اعمال شد (توزیع مازاد ترکه)', 'تم تطبيق قاعدة الرَّدّ (توزيع الفائض)', 'Radd Applied (Surplus Redistributed)')}
                  </span>
                )}
              </div>
            </div>

            <div className="border border-slate-300 dark:border-slate-800 rounded-2xl overflow-x-auto shadow-xs">
              <table className={`w-full ${isRtl ? 'text-right' : 'text-left'} text-xs`}>
                <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-200 font-black border-b border-slate-300 dark:border-slate-700">
                  <tr>
                    <th className="p-3 text-center">{tr('ردیف', 'م', '#')}</th>
                    <th className="p-3">{tr('عنوان وارث شرعی', 'الوارث الشرعي', 'Legal Heir')}</th>
                    <th className="p-3 text-center">{tr('تعداد', 'العدد', 'Count')}</th>
                    <th className="p-3">{tr('نوع استحقاق', 'نوع الاستحقاق', 'Share Type')}</th>
                    <th className="p-3">{tr('سهم شرعی (فرض/عصبه)', 'النصيب الشرعي', 'Jurisprudential Share')}</th>
                    <th className="p-3 text-center">{tr('درصد', 'النسبة', '%')}</th>
                    <th className="p-3">{tr(`مبلغ کل گروه (${currencyLabel})`, `إجمالي المجموعة (${currencyLabel})`, `Group Total (${currencyLabel})`)}</th>
                    <th className="p-3">{tr(`سهم هر یک نفر (${currencyLabel})`, `نصيب الفرد (${currencyLabel})`, `Per Person (${currencyLabel})`)}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 font-medium">
                  {calculationResult.list.map((row, idx) => (
                    <tr key={idx} className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="p-3 font-mono text-slate-400 text-center">{fmt(idx + 1)}</td>
                      <td className="p-3">
                        <div className="font-black text-slate-900 dark:text-white">{row.heirTitle}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{row.quranicEvidence}</div>
                        <div className="text-[10px] text-emerald-700/90 dark:text-emerald-400/90 mt-0.5">{row.shafiiNote}</div>
                      </td>
                      <td className="p-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono font-black text-emerald-700 dark:text-emerald-300">
                          {fmt(row.count)} {tr('نفر', 'فرد', row.count === 1 ? 'person' : 'people')}
                        </span>
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${
                            row.shareCategory === 'fard'
                              ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-300'
                              : row.shareCategory === 'asabah'
                              ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'
                              : row.shareCategory === 'mahjub'
                              ? 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {row.shareType}
                        </span>
                      </td>
                      <td className="p-3 font-bold text-emerald-800 dark:text-emerald-300">{row.fractionString}</td>
                      <td className="p-3 font-mono font-black text-center">{fmt(row.percentage)}%</td>
                      <td className="p-3 font-mono font-black text-slate-900 dark:text-white">
                        {row.amount > 0 ? row.amount.toLocaleString(numberLocale) : fmt(0)}
                      </td>
                      <td className="p-3 font-mono font-black text-emerald-700 dark:text-emerald-400">
                        {row.perPersonAmount > 0 ? row.perPersonAmount.toLocaleString(numberLocale) : fmt(0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Islamic Scholar Endorsement Box */}
            <div className="p-4 rounded-xl border border-dashed border-amber-400 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-bold">
                <span className="flex items-center gap-1.5 font-black text-amber-900 dark:text-amber-200">
                  <Scale className="w-4 h-4 text-amber-600" />
                  <span>{tr('تاییدیه و تنفیذ شرعی (فقه امام شافعی):', 'التصديق والاعتماد الشرعي (الفقه الشافعي):', 'Scholar Endorsement & Certification (Shafi’i Fiqh):')}</span>
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{tr('تاریخ بررسی: ........................', 'تاريخ المراجعة: ........................', 'Review Date: ........................')}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                {tr(
                  'این جدول طبق اصول ارث مذهب شافعی محاسبه شده است. جهت قطعیت شرعی، تسویه دیون و اجرای رسمی، صحت سهام فوق به رویت و تایید یکی از علمای معتمد فقه شافعی منطقه برسد.',
                  'تم احتساب هذا الجدول وفق أصول الميراث في المذهب الشافعي. وللقطع الشرعي وتصفية الديون والتنفيذ الرسمي، يُعتمد من أحد العلماء المعتمدين.',
                  'Calculated per Shafi’i inheritance jurisprudence. For legal finality and debt settlement, obtain sign-off from a trusted regional Shafi’i scholar.'
                )}
              </p>
              <div className="pt-2 flex flex-col sm:flex-row justify-between sm:items-end gap-2 border-t border-amber-200 dark:border-amber-800 text-[11px]">
                <span>{tr('نام و مشخصات عالم / مفتی محترم: ...................................................', 'اسم العالم / المفتي المعتمد: ...................................................', 'Scholar / Mufti Name: ...................................................')}</span>
                <span>{tr('امضاء و مهر تایید: ........................................', 'التوقيع والختم: ........................................', 'Signature & Seal: ........................................')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="print-hide p-3.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 shrink-0 font-bold">
          <div>{tr('مجموع ترکه:', 'إجمالي التركة:', 'Total Estate:')} {estateTotal.toLocaleString(numberLocale)} {currencyLabel}</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => triggerScopedPrint('inheritance', { size: 'A4 portrait', margin: '10mm' }, 180)}
              className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl transition-all cursor-pointer flex items-center gap-1 font-bold"
              id="btn-print-shafii-inheritance"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{tr('چاپ جدول رسمی', 'طباعة الجدول الرسمي', 'Print Official Schedule')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-black transition-all cursor-pointer"
            >
              {tr('بستن', 'إغلاق', 'Close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
