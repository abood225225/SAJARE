/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { AppLanguage, FamilyMember } from '../types';
import { useLanguage } from '../utils/i18n';
import { getLocalizedMemberFirstLast, getLocalizedText } from '../utils/nameTransliteration';
import {
  useGenderPrivacyUnlocked,
  isGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  isMotherWithOutsideSpouse,
} from '../utils/genderPrivacy';
import { buildMemberSlug } from '../utils/urlRouting';

interface SeoManagerProps {
  selectedMember: FamilyMember | null;
  allMembers: Record<string, FamilyMember>;
  activeTab?: 'tree' | 'list' | 'reports' | 'stats' | 'timeline' | 'about' | 'management' | 'documents';
  baseUrl?: string;
}

export const DEFAULT_BASE_URL = 'https://mashayekhkarian.ir';

export const getBaseSiteUrl = (): string => {
  if (typeof window !== 'undefined' && window.location && window.location.origin) {
    return window.location.origin;
  }
  return DEFAULT_BASE_URL;
};

export const BASE_SITE_URL =
  typeof window !== 'undefined' && window.location && window.location.origin
    ? window.location.origin
    : DEFAULT_BASE_URL;

/**
 * Utility to build comprehensive Schema.org JSON-LD for a family member
 */
export function buildPersonJsonLd(
  selectedMember: FamilyMember,
  allMembers: Record<string, FamilyMember>,
  baseUrl = getBaseSiteUrl(),
  lang: AppLanguage = 'fa',
  isUnlockedParam?: boolean
): object {
  const trLocal = (fa: string, ar: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fa);
  const isUnlocked = typeof isUnlockedParam === 'boolean' ? isUnlockedParam : isGenderPrivacyUnlocked();
  const isLocked = isFemaleMemberLocked(selectedMember, allMembers, isUnlocked);
  const memberPrivacy = (m: any) => isFemaleMemberLocked(m, allMembers, isUnlocked);
  const getMemberProfileUrl = (m: FamilyMember) =>
    `${baseUrl}/?member=${encodeURIComponent(buildMemberSlug(m, allMembers, memberPrivacy))}`;
  const selLoc = getLocalizedMemberFirstLast(selectedMember, lang, {
    isProtectedFemale: isLocked,
    isMaternalOutsideMother: isMotherWithOutsideSpouse(selectedMember, allMembers),
  });

  const father = selectedMember.fatherId ? allMembers[selectedMember.fatherId] : null;
  const mother = selectedMember.motherId ? allMembers[selectedMember.motherId] : null;
  const spouse = selectedMember.spouseId ? allMembers[selectedMember.spouseId] : null;

  // Parents list with Person schemas
  const parents = [];
  if (father) {
    const fLocked = isFemaleMemberLocked(father, allMembers, isUnlocked);
    const fLoc = getLocalizedMemberFirstLast(father, lang, {
      isProtectedFemale: fLocked,
      isMaternalOutsideMother: isMotherWithOutsideSpouse(father, allMembers),
    });
    const fUrl = getMemberProfileUrl(father);
    parents.push({
      '@type': 'Person',
      '@id': `${fUrl}#person`,
      name: `${fLoc.firstName} ${fLoc.lastName}`.trim(),
      givenName: fLoc.firstName,
      familyName: fLoc.lastName,
      gender: father.gender === 'male' ? 'Male' : 'Female',
      url: fUrl,
    });
  }
  if (mother) {
    const mLocked = isFemaleMemberLocked(mother, allMembers, isUnlocked);
    const mLoc = getLocalizedMemberFirstLast(mother, lang, {
      isProtectedFemale: mLocked,
      isMaternalOutsideMother: isMotherWithOutsideSpouse(mother, allMembers),
    });
    const mUrl = getMemberProfileUrl(mother);
    parents.push({
      '@type': 'Person',
      '@id': `${mUrl}#person`,
      name: `${mLoc.firstName} ${mLoc.lastName}`.trim(),
      givenName: mLoc.firstName,
      familyName: mLoc.lastName,
      gender: mother.gender === 'male' ? 'Male' : 'Female',
      url: mUrl,
    });
  }

  // Children list with Person schemas
  const children = Object.values(allMembers)
    .filter((m) => m.fatherId === selectedMember.id || m.motherId === selectedMember.id)
    .map((c) => {
      const cLocked = isFemaleMemberLocked(c, allMembers, isUnlocked);
      const cLoc = getLocalizedMemberFirstLast(c, lang, {
        isProtectedFemale: cLocked,
        isMaternalOutsideMother: isMotherWithOutsideSpouse(c, allMembers),
      });
      const cUrl = getMemberProfileUrl(c);
      return {
        '@type': 'Person',
        '@id': `${cUrl}#person`,
        name: `${cLoc.firstName} ${cLoc.lastName}`.trim(),
        givenName: cLoc.firstName,
        familyName: cLoc.lastName,
        gender: c.gender === 'male' ? 'Male' : 'Female',
        birthDate: cLocked || !c.birthDate ? undefined : String(c.birthDate),
        url: cUrl,
      };
    });

  // Spouse Person schema
  let spouseObj = undefined;
  if (spouse && !isLocked) {
    const sLocked = isFemaleMemberLocked(spouse, allMembers, isUnlocked);
    const sLoc = getLocalizedMemberFirstLast(spouse, lang, {
      isProtectedFemale: sLocked,
      isMaternalOutsideMother: isMotherWithOutsideSpouse(spouse, allMembers),
    });
    const sUrl = getMemberProfileUrl(spouse);
    spouseObj = {
      '@type': 'Person',
      '@id': `${sUrl}#person`,
      name: `${sLoc.firstName} ${sLoc.lastName}`.trim(),
      givenName: sLoc.firstName,
      familyName: sLoc.lastName,
      gender: spouse.gender === 'male' ? 'Male' : 'Female',
      url: sUrl,
    };
  }

  // Siblings list
  const siblings = Object.values(allMembers)
    .filter(
      (m) =>
        m.id !== selectedMember.id &&
        ((selectedMember.fatherId && m.fatherId === selectedMember.fatherId) ||
          (selectedMember.motherId && m.motherId === selectedMember.motherId))
    )
    .map((s) => {
      const sLocked = isFemaleMemberLocked(s, allMembers, isUnlocked);
      const sLoc = getLocalizedMemberFirstLast(s, lang, {
        isProtectedFemale: sLocked,
        isMaternalOutsideMother: isMotherWithOutsideSpouse(s, allMembers),
      });
      const sibUrl = getMemberProfileUrl(s);
      return {
        '@type': 'Person',
        '@id': `${sibUrl}#person`,
        name: `${sLoc.firstName} ${sLoc.lastName}`.trim(),
        givenName: sLoc.firstName,
        familyName: sLoc.lastName,
        gender: s.gender === 'male' ? 'Male' : 'Female',
        url: sibUrl,
      };
    });

  // Grandparents
  const grandParents = [];
  if (father) {
    if (father.fatherId && allMembers[father.fatherId]) {
      const pGrandfather = allMembers[father.fatherId];
      const pgfLocked = isFemaleMemberLocked(pGrandfather, allMembers, isUnlocked);
      const pgLoc = getLocalizedMemberFirstLast(pGrandfather, lang, {
        isProtectedFemale: pgfLocked,
        isMaternalOutsideMother: isMotherWithOutsideSpouse(pGrandfather, allMembers),
      });
      const pgfUrl = getMemberProfileUrl(pGrandfather);
      grandParents.push({
        '@type': 'Person',
        '@id': `${pgfUrl}#person`,
        name: `${pgLoc.firstName} ${pgLoc.lastName}`.trim(),
        relationship: 'Paternal Grandfather',
        url: pgfUrl,
      });
    }
    if (father.motherId && allMembers[father.motherId]) {
      const pGrandmother = allMembers[father.motherId];
      const pgmLocked = isFemaleMemberLocked(pGrandmother, allMembers, isUnlocked);
      const pgmLoc = getLocalizedMemberFirstLast(pGrandmother, lang, {
        isProtectedFemale: pgmLocked,
        isMaternalOutsideMother: isMotherWithOutsideSpouse(pGrandmother, allMembers),
      });
      const pgmUrl = getMemberProfileUrl(pGrandmother);
      grandParents.push({
        '@type': 'Person',
        '@id': `${pgmUrl}#person`,
        name: `${pgmLoc.firstName} ${pgmLoc.lastName}`.trim(),
        relationship: 'Paternal Grandmother',
        url: pgmUrl,
      });
    }
  }

  const canonicalUrl = getMemberProfileUrl(selectedMember);
  const fullName = `${selLoc.firstName} ${selLoc.lastName}`.trim();
  const validHttpAvatar =
    !isLocked && selectedMember.avatar && /^https?:\/\//i.test(selectedMember.avatar)
      ? selectedMember.avatar
      : undefined;

  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': `${canonicalUrl}#person`,
    name: fullName,
    givenName: selLoc.firstName,
    familyName: selLoc.lastName,
    gender: selectedMember.gender === 'male' ? 'Male' : 'Female',
    birthDate: isLocked || !selectedMember.birthDate ? undefined : String(selectedMember.birthDate),
    deathDate:
      isLocked || !selectedMember.isDeceased || !selectedMember.deathDate
        ? undefined
        : String(selectedMember.deathDate),
    jobTitle: isLocked || !selectedMember.occupation ? undefined : getLocalizedText(selectedMember.occupation, lang),
    workLocation:
      isLocked || !selectedMember.currentResidence
        ? undefined
        : getLocalizedText(selectedMember.currentResidence, lang),
    birthPlace:
      !isLocked && selectedMember.birthPlace
        ? {
            '@type': 'Place',
            name: getLocalizedText(selectedMember.birthPlace, lang),
          }
        : {
            '@type': 'Place',
            name: trLocal('کاریان', 'كاريان', 'Karian'),
          },
    description:
      (!isLocked && selectedMember.bio) ||
      trLocal(
        `صفحه اختصاصی ${fullName} در درختواره شجره‌نامه خاندان صدیقی کاریان`,
        `الصفحة الخاصة لـ ${fullName} في شجرة عائلة الصديقي بكاريان`,
        `Profile of ${fullName} in the Seddiqi Family Tree of Karian`
      ),
    image: validHttpAvatar || `${baseUrl}/og-image.jpg`,
    parent: parents.length > 0 ? parents : undefined,
    children: children.length > 0 ? children : undefined,
    spouse: spouseObj,
    sibling: siblings.length > 0 ? siblings : undefined,
    relatedTo: grandParents.length > 0 ? grandParents : undefined,
    memberOf: {
      '@type': 'Organization',
      name: trLocal('خاندان صدیقی کاریان', 'عائلة الصديقي في كاريان', 'Seddiqi Family of Karian'),
      url: baseUrl,
    },
    url: canonicalUrl,
  };
}

export default function SeoManager({
  selectedMember,
  allMembers,
  activeTab = 'tree',
  baseUrl = getBaseSiteUrl(),
}: SeoManagerProps) {
  const { language, tr } = useLanguage();
  const isUnlocked = useGenderPrivacyUnlocked();

  useEffect(() => {
    // 1. Determine Title, Description, Canonical & Social Card
    let pageTitle = tr(
      'شجره‌نامه خانوادگی صدیقی کاریان | درختواره و نسب‌نامه',
      'شجرة عائلة الصديقي كاريان | شجرة الأنساب والذرية',
      'Seddiqi Family Tree of Karian | Lineage & Heritage'
    );
    let metaDescription = tr(
      'شجره‌نامه آنلاین خاندان صدیقی و مشایخ کاریان؛ درختواره تعاملی، جستجوی نسب، زندگینامه و مزار بزرگان، محاسبه نسبت فامیلی و مشاهده تاریخچه خاندان.',
      'المنصة الشاملة لشجرة عائلة الصديقي ومشايخ كاريان؛ استعرض شجرة النسب، وابحث في الأنساب والسيرة التاريخية وخريطة المقبرة.',
      'Explore the interactive Seddiqi Family Tree of Karian; search lineage, read biographies, calculate kinship, and view heritage records.'
    );
    let canonicalUrl = `${baseUrl}/`;
    let ogType = 'website';
    let ogImage = `${baseUrl}/og-image.jpg`;

    if (selectedMember) {
      const isLocked = isFemaleMemberLocked(selectedMember, allMembers, isUnlocked);
      const selLoc = getLocalizedMemberFirstLast(selectedMember, language, {
        isProtectedFemale: isLocked,
        isMaternalOutsideMother: isMotherWithOutsideSpouse(selectedMember, allMembers),
      });

      const father = selectedMember.fatherId ? allMembers[selectedMember.fatherId] : null;
      const mother = selectedMember.motherId ? allMembers[selectedMember.motherId] : null;
      const fatherLocked = father ? isFemaleMemberLocked(father, allMembers, isUnlocked) : false;
      const fatherLoc = father
        ? getLocalizedMemberFirstLast(father, language, {
            isProtectedFemale: fatherLocked,
            isMaternalOutsideMother: isMotherWithOutsideSpouse(father, allMembers),
          })
        : null;
      const motherLocked = mother ? isFemaleMemberLocked(mother, allMembers, isUnlocked) : false;
      const motherLoc = mother
        ? getLocalizedMemberFirstLast(mother, language, {
            isProtectedFemale: motherLocked,
            isMaternalOutsideMother: isMotherWithOutsideSpouse(mother, allMembers),
          })
        : null;

      const fullName = `${selLoc.firstName} ${selLoc.lastName}`.trim();
      const parentInfo = fatherLoc
        ? tr(
            `فرزند ${fatherLoc.firstName} ${fatherLoc.lastName}`,
            `نجل ${fatherLoc.firstName} ${fatherLoc.lastName}`,
            `Child of ${fatherLoc.firstName} ${fatherLoc.lastName}`
          )
        : motherLoc
        ? tr(
            `فرزند ${motherLoc.firstName} ${motherLoc.lastName}`,
            `نجل ${motherLoc.firstName} ${motherLoc.lastName}`,
            `Child of ${motherLoc.firstName} ${motherLoc.lastName}`
          )
        : '';
      const birthInfo =
        !isLocked && selectedMember.birthDate
          ? tr(`متولد ${selectedMember.birthDate}`, `مواليد ${selectedMember.birthDate}`, `Born ${selectedMember.birthDate}`)
          : '';
      const occupationInfo =
        !isLocked && selectedMember.occupation
          ? tr(
              `شغل: ${getLocalizedText(selectedMember.occupation, language)}`,
              `المهنة: ${getLocalizedText(selectedMember.occupation, language)}`,
              `Occupation: ${getLocalizedText(selectedMember.occupation, language)}`
            )
          : '';

      pageTitle = `${fullName} ${parentInfo ? `(${parentInfo})` : ''} | ${tr(
        'شجره‌نامه صدیقی کاریان',
        'شجرة الصديقي كاريان',
        'Seddiqi Family Tree'
      )}`;

      const descParts = [
        tr(`صفحه اختصاصی ${fullName}`, `ملف ${fullName}`, `Profile for ${fullName}`),
        parentInfo,
        birthInfo,
        occupationInfo,
        tr(
          'ثبت‌شده در درختواره خاندان بزرگ صدیقی کاریان و مشایخ کاریان.',
          'مسجل في شجرة عائلة الصديقي ومشایخ كاريان.',
          'Recorded in the Seddiqi Family of Karian heritage tree.'
        ),
      ].filter(Boolean);

      metaDescription = descParts.join(' - ');
      const slug = buildMemberSlug(selectedMember, allMembers, (m) =>
        isFemaleMemberLocked(m, allMembers, isUnlocked)
      );
      canonicalUrl = `${baseUrl}/?member=${encodeURIComponent(slug)}`;
      ogType = 'profile';
      if (!isLocked && selectedMember.avatar) {
        if (/^https?:\/\//i.test(selectedMember.avatar)) {
          ogImage = selectedMember.avatar;
        } else if (selectedMember.avatar.startsWith('/')) {
          ogImage = `${baseUrl}${selectedMember.avatar}`;
        }
      }
    } else if (activeTab === 'about') {
      pageTitle = tr(
        'درباره خاندان صدیقی و مشایخ کاریان | پیشینه تاریخی',
        'عن عائلة الصديقي ومشايخ كاريان | التاريخ والتراث',
        'About the Seddiqi Family & Sheikhs of Karian | Heritage'
      );
      metaDescription = tr(
        'آشنایی با ریشه تاریخی خاندان صدیقی، مشایخ کهن‌دیار کاریان، شخصیت‌های برجسته، اسناد تاریخی و پیشینه علمی و اجتماعی خاندان.',
        'تعرف على التاريخ العريق لعائلة الصديقي ومشايخ كاريان وأبرز الشخصيات والوثائق التاريخية.',
        'Discover the historical roots of the Seddiqi Family and the Sheikhs of Karian, notable scholars, and ancestral heritage.'
      );
      canonicalUrl = `${baseUrl}/?tab=about`;
    } else if (activeTab === 'reports' || activeTab === 'stats' || activeTab === 'timeline' || activeTab === 'documents') {
      pageTitle = tr(
        'آمار، گاه‌شمار و اسناد تاریخی | شجره‌نامه صدیقی کاریان',
        'الإحصائيات والخط الزمني والوثائق | شجرة الصديقي كاريان',
        'Statistics, Timeline & Archives | Seddiqi Family Tree'
      );
      metaDescription = tr(
        'تحلیل آماری نسل‌ها، گاه‌شمار وقایع تاریخی و آرشیو اسناد و تصاویر خاندان صدیقی و مشایخ کاریان.',
        'التحليل الإحصائي للأجيال والخط الزمني للأحداث وأرشيف وثائق وصور عائلة الصديقي بكاريان.',
        'Generational analytics, historical timeline, and document archives of the Seddiqi Family of Karian.'
      );
      canonicalUrl = `${baseUrl}/?tab=reports`;
    }

    // Update document.title
    document.title = pageTitle;

    // Update or create meta tags
    const setMetaTag = (attrName: string, attrVal: string, contentVal: string) => {
      let element = document.querySelector(`meta[${attrName}="${attrVal}"]`) as HTMLMetaElement;
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attrName, attrVal);
        document.head.appendChild(element);
      }
      element.setAttribute('content', contentVal);
    };

    setMetaTag('name', 'description', metaDescription);
    setMetaTag('property', 'og:type', ogType);
    setMetaTag('property', 'og:title', pageTitle);
    setMetaTag('property', 'og:description', metaDescription);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:image', ogImage);
    setMetaTag('property', 'og:image:secure_url', ogImage);
    setMetaTag('name', 'twitter:title', pageTitle);
    setMetaTag('name', 'twitter:description', metaDescription);
    setMetaTag('name', 'twitter:image', ogImage);

    // Update Canonical link
    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    // 2. Generate and inject JSON-LD Structured Data
    let jsonLdData: object;

    if (selectedMember) {
      jsonLdData = buildPersonJsonLd(selectedMember, allMembers, baseUrl, language, isUnlocked);
    } else {
      jsonLdData = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebSite',
            '@id': `${baseUrl}/#website`,
            name: tr('شجره‌نامه خانوادگی صدیقی کاریان', 'شجرة عائلة الصديقي كاريان', 'Seddiqi Family Tree of Karian'),
            alternateName: ['Seddiqi Family Tree', 'شجرة عائلة الصديقي', 'شجره‌نامه صدیقی', 'مشایخ کاریان'],
            url: `${baseUrl}/`,
            description: metaDescription,
            inLanguage: ['fa', 'ar', 'en'],
            potentialAction: {
              '@type': 'SearchAction',
              target: {
                '@type': 'EntryPoint',
                urlTemplate: `${baseUrl}/?q={search_term_string}`,
              },
              'query-input': 'required name=search_term_string',
            },
            publisher: {
              '@type': 'Organization',
              name: tr('خاندان صدیقی کاریان', 'عائلة الصديقي كاريان', 'Seddiqi Family of Karian'),
              logo: `${baseUrl}/pwa-512x512.png`,
            },
          },
          {
            '@type': 'WebApplication',
            name: tr('شجره‌نامه خانوادگی صدیقی کاریان', 'شجرة عائلة الصديقي كاريان', 'Seddiqi Family Tree of Karian'),
            url: `${baseUrl}/`,
            applicationCategory: 'ReferenceApplication',
            operatingSystem: 'Web, Android, iOS',
            image: `${baseUrl}/og-image.jpg`,
            description: metaDescription,
            inLanguage: ['fa', 'ar', 'en'],
          },
          {
            '@type': 'Organization',
            '@id': `${baseUrl}/#organization`,
            name: tr('خاندان صدیقی کاریان', 'عائلة الصديقي كاريان', 'Seddiqi Family of Karian'),
            url: `${baseUrl}/`,
            logo: `${baseUrl}/pwa-512x512.png`,
            image: `${baseUrl}/og-image.jpg`,
            description: metaDescription,
          },
        ],
      };
    }

    // Clean up undefined properties in jsonLdData
    const cleanedJsonLd = JSON.parse(JSON.stringify(jsonLdData));

    let scriptTag = document.getElementById('jsonld-schema') as HTMLScriptElement;
    if (!scriptTag) {
      scriptTag = document.createElement('script');
      scriptTag.id = 'jsonld-schema';
      scriptTag.type = 'application/ld+json';
      document.head.appendChild(scriptTag);
    }
    scriptTag.textContent = JSON.stringify(cleanedJsonLd, null, 2);
  }, [selectedMember, allMembers, activeTab, baseUrl, language, tr, isUnlocked]);

  return null;
}

function escapeXmlStr(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Utility to generate full sitemap XML string from current member database
 */
export function generateSitemapXml(allMembers: Record<string, FamilyMember>, baseUrl = getBaseSiteUrl()): string {
  const today = new Date().toISOString().split('T')[0];
  const isUnlocked = isGenderPrivacyUnlocked();
  const membersList = Object.values(allMembers).filter((m) => !isFemaleMemberLocked(m, allMembers, isUnlocked));

  let urls = `  <url>
    <loc>${escapeXmlStr(`${baseUrl}/`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${escapeXmlStr(`${baseUrl}/?tab=about`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${escapeXmlStr(`${baseUrl}/?tab=reports`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>\n`;

  const privacyCheck = (m: any) => isFemaleMemberLocked(m, allMembers, isUnlocked);
  membersList.forEach((m) => {
    const slug = buildMemberSlug(m, allMembers, privacyCheck);
    urls += `  <url>
    <loc>${escapeXmlStr(`${baseUrl}/?member=${encodeURIComponent(slug)}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>\n`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}</urlset>`;
}
