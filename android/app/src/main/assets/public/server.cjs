var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_compression = __toESM(require("compression"), 1);
var import_path = __toESM(require("path"), 1);
var import_fs = __toESM(require("fs"), 1);
var import_crypto = __toESM(require("crypto"), 1);
var import_child_process = require("child_process");
var import_util = require("util");
var import_vite = require("vite");

// src/version.ts
var APP_VERSION = "8.14.11";
var BUILD_TIMESTAMP = "2026-12-29-0011";

// src/utils/urlRouting.ts
function cleanSlugSegment(value) {
  if (!value) return "";
  return String(value).trim().replace(/[\u200f\u200e]/g, "").replace(/[\s/\\?#&=%+'"`<>[\]{}|()،,;:!؟.*]+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
}
function normalizeMemberSlugKey(value) {
  if (!value) return "";
  let decoded = String(value);
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
  }
  return decoded.replace(/ي|ى|ئ/g, "\u06CC").replace(/ك/g, "\u06A9").replace(/[أإآ]/g, "\u0627").replace(/ؤ/g, "\u0648").replace(/ة/g, "\u0647").replace(/[\u064B-\u065F\u0670\u0640\u200e\u200f]/g, "").replace(/[\u200c\u200d]+/g, "-").replace(/[\s_/\\?#&=%+'"`<>[\]{}|()،,;:!؟.*-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
}
function getBaseMemberSlug(member) {
  const clan = cleanSlugSegment(member.clan);
  const first = cleanSlugSegment(member.firstName);
  const last = cleanSlugSegment(member.lastName);
  const parts = [];
  if (clan && first) {
    const normClan = normalizeMemberSlugKey(clan);
    const normFirst = normalizeMemberSlugKey(first);
    if (normFirst !== normClan && !normFirst.startsWith(`${normClan}-`)) {
      parts.push(clan);
    }
  } else if (clan && !first) {
    parts.push(clan);
  }
  if (first) parts.push(first);
  if (last) {
    const normLast = normalizeMemberSlugKey(last);
    const existing = normalizeMemberSlugKey(parts.join("-"));
    if (!existing.endsWith(normLast)) {
      parts.push(last);
    }
  }
  return cleanSlugSegment(parts.join("-"));
}
function getShortMemberIdSuffix(id) {
  const cleaned = String(id || "").replace(/[^a-zA-Z0-9]/g, "");
  return cleaned.length > 4 ? cleaned.slice(-4) : cleaned;
}
function buildMemberSlugWithPeers(member, allMembers, peers, base, isLocked) {
  if (peers.length <= 1) return base;
  const getFatherSlugCandidate = (m) => {
    const father = m.fatherId ? allMembers[m.fatherId] : void 0;
    if (!father || isLocked && isLocked(father)) return "";
    const fFirst = cleanSlugSegment(father.firstName);
    if (!fFirst) return "";
    return cleanSlugSegment(`${base}-\u0641\u0631\u0632\u0646\u062F-${fFirst}`);
  };
  const withFather = getFatherSlugCandidate(member);
  if (withFather) {
    const normWithFather = normalizeMemberSlugKey(withFather);
    const sameFatherPeers = peers.filter(
      (p) => normalizeMemberSlugKey(getFatherSlugCandidate(p)) === normWithFather
    );
    if (sameFatherPeers.length === 1) {
      return withFather;
    }
    const shortSuffix2 = getShortMemberIdSuffix(member.id);
    if (shortSuffix2) {
      const candidate = `${withFather}-${shortSuffix2}`;
      const normCandidate = normalizeMemberSlugKey(candidate);
      const stillCollides = sameFatherPeers.some(
        (p) => p.id !== member.id && normalizeMemberSlugKey(`${getFatherSlugCandidate(p)}-${getShortMemberIdSuffix(p.id)}`) === normCandidate
      );
      if (!stillCollides) return candidate;
    }
    return `${withFather}-${cleanSlugSegment(member.id)}`;
  }
  const shortSuffix = getShortMemberIdSuffix(member.id);
  if (shortSuffix) {
    const candidate = `${base}-${shortSuffix}`;
    const normCandidate = normalizeMemberSlugKey(candidate);
    const stillCollides = peers.some(
      (p) => p.id !== member.id && normalizeMemberSlugKey(`${base}-${getShortMemberIdSuffix(p.id)}`) === normCandidate
    );
    if (!stillCollides) return candidate;
  }
  return `${base}-${cleanSlugSegment(member.id)}`;
}
function buildMemberSlug(member, allMembers, isLocked) {
  if (!member || !member.id) return "";
  if (isLocked && isLocked(member)) return member.id;
  const base = getBaseMemberSlug(member);
  if (!base) return member.id;
  if (!allMembers) return base;
  const normBase = normalizeMemberSlugKey(base);
  const peers = Object.values(allMembers).filter((m) => {
    if (!m || !m.id) return false;
    if (isLocked && isLocked(m)) return false;
    return normalizeMemberSlugKey(getBaseMemberSlug(m)) === normBase;
  });
  return buildMemberSlugWithPeers(member, allMembers, peers, base, isLocked);
}
function resolveMemberIdFromParam(rawParam, allMembers, isLocked) {
  if (!rawParam || !allMembers) return null;
  const trimmed = String(rawParam).trim();
  if (!trimmed) return null;
  if (allMembers[trimmed]) return trimmed;
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
  }
  if (allMembers[decoded]) return decoded;
  const targetKey = normalizeMemberSlugKey(decoded);
  if (!targetKey) return null;
  const membersList = Object.values(allMembers);
  const publicMembers = [];
  const peersByBase = /* @__PURE__ */ new Map();
  for (const m of membersList) {
    if (!m || !m.id || isLocked && isLocked(m)) continue;
    const base = getBaseMemberSlug(m);
    const normBase = normalizeMemberSlugKey(base);
    publicMembers.push({ m, base, normBase });
    if (normBase) {
      const list = peersByBase.get(normBase);
      if (list) list.push(m);
      else peersByBase.set(normBase, [m]);
    }
  }
  const exactBasePeers = peersByBase.get(targetKey);
  if (exactBasePeers && exactBasePeers.length > 0) {
    return exactBasePeers[0].id;
  }
  for (const entry of publicMembers) {
    if (!entry.normBase || !targetKey.startsWith(entry.normBase)) continue;
    const peers = peersByBase.get(entry.normBase) || [entry.m];
    const canonical = buildMemberSlugWithPeers(entry.m, allMembers, peers, entry.base, isLocked);
    if (normalizeMemberSlugKey(canonical) === targetKey) {
      return entry.m.id;
    }
  }
  for (const entry of publicMembers) {
    const fl = cleanSlugSegment(`${cleanSlugSegment(entry.m.firstName)}-${cleanSlugSegment(entry.m.lastName)}`);
    if (fl && normalizeMemberSlugKey(fl) === targetKey) {
      return entry.m.id;
    }
  }
  for (const entry of publicMembers) {
    const normId = normalizeMemberSlugKey(entry.m.id);
    if (normId && (targetKey === normId || targetKey.endsWith(`-${normId}`))) {
      return entry.m.id;
    }
  }
  return null;
}

// server.ts
var execFileAsync = (0, import_util.promisify)(import_child_process.execFile);
function loadFirebaseConfig() {
  try {
    const cfgPath = import_path.default.join(process.cwd(), "firebase-applet-config.json");
    if (import_fs.default.existsSync(cfgPath)) {
      return JSON.parse(import_fs.default.readFileSync(cfgPath, "utf-8"));
    }
  } catch (e) {
    console.warn("[Server] Could not read firebase-applet-config.json:", e);
  }
  return null;
}
var fbConfig = loadFirebaseConfig();
var FB_DB_ID = fbConfig?.firestoreDatabaseId && fbConfig.firestoreDatabaseId !== "" ? fbConfig.firestoreDatabaseId : "(default)";
var FB_DOC_BASE_PATH = fbConfig ? `projects/${fbConfig.projectId}/databases/${FB_DB_ID}/documents` : "";
var FB_REST_BASE = fbConfig ? `https://firestore.googleapis.com/v1/projects/${fbConfig.projectId}/databases/${encodeURIComponent(FB_DB_ID)}/documents` : "";
function setNoCacheHeaders(res) {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Cloudflare-CDN-Cache-Control", "no-store");
  res.setHeader("Surrogate-Control", "no-store");
}
var DEFAULT_PUBLIC_ORIGIN = "https://ais-pre-gc2mw65bwstjkcrctnijm2-64644908333.europe-west1.run.app";
function normalizeTwaPackageName(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 160) return "";
  return /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(trimmed) ? trimmed : "";
}
function parseTwaFingerprints(raw) {
  const input = Array.isArray(raw) ? raw.join("\n") : typeof raw === "string" ? raw : "";
  if (!input.trim()) return [];
  const tokens = input.split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean);
  const normalized = [];
  for (const token of tokens) {
    const cleanHex = token.replace(/[^a-fA-F0-9]/g, "").toUpperCase();
    if (cleanHex.length === 64) {
      const formatted = cleanHex.match(/.{2}/g)?.join(":") || "";
      if (formatted && !normalized.includes(formatted)) {
        normalized.push(formatted);
      }
    }
  }
  return normalized;
}
function loadStaticAssetLinksFallback() {
  try {
    const staticPath = import_path.default.join(process.cwd(), "public", ".well-known", "assetlinks.json");
    if (import_fs.default.existsSync(staticPath)) {
      const parsed = JSON.parse(import_fs.default.readFileSync(staticPath, "utf-8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
  }
  return [];
}
function buildAssetLinksPayload(packageName, fingerprints) {
  const cleanPkg = normalizeTwaPackageName(packageName);
  const cleanPrints = Array.isArray(fingerprints) ? fingerprints.filter(Boolean) : [];
  if (cleanPkg && cleanPrints.length > 0) {
    return [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: cleanPkg,
          sha256_cert_fingerprints: cleanPrints
        }
      }
    ];
  }
  const fallback = loadStaticAssetLinksFallback();
  return Array.isArray(fallback) ? fallback : [];
}
function getBaseUrl(req) {
  const rawHost = String(req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim().replace(/[^a-zA-Z0-9.:-]/g, "");
  const rawProto = String(req.get("x-forwarded-proto") || req.protocol || "https").split(",")[0].trim().toLowerCase();
  const proto = rawProto === "http" || rawProto === "https" ? rawProto : "https";
  const envOrigin = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  const isLoopback = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(rawHost);
  if (!rawHost) {
    return envOrigin || DEFAULT_PUBLIC_ORIGIN;
  }
  if (isLoopback && envOrigin) {
    return envOrigin;
  }
  return `${proto}://${rawHost}`;
}
function escapeHtmlAttr(value) {
  return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeXml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
var cachedInitialSeoMembers = null;
var cachedInitialSeoMembersAt = 0;
function isServerMemberProtectedFemale(member, allMembers) {
  if (!member || member.gender !== "female") return false;
  const children = Object.values(allMembers).filter((c) => c && c.motherId === member.id);
  if (children.length === 0) return false;
  const isExternalFather = (father) => {
    if (!father) return true;
    if (String(father.id || "").startsWith("m_sp_") && !father.fatherId && !father.motherId) {
      return true;
    }
    if (!father.fatherId && !father.motherId) {
      const fClan = String(father.clan || "").trim();
      const mClan = String(member.clan || "").trim();
      if (fClan && mClan && fClan !== mClan) return true;
      const fLast = String(father.lastName || "").trim();
      const mLast = String(member.lastName || "").trim();
      if (fLast && mLast && fLast !== mLast) return true;
    }
    return false;
  };
  if (children.some((c) => !c.fatherId || !allMembers[c.fatherId])) {
    const sIds = Array.isArray(member.spouseIds) && member.spouseIds.length > 0 ? member.spouseIds : member.spouseId ? [member.spouseId] : [];
    const validSpouses = sIds.map((id) => allMembers[id]).filter(Boolean);
    if (validSpouses.length === 0) return true;
    if (validSpouses.some((sp) => isExternalFather(sp))) return true;
  }
  for (const child of children) {
    if (child.fatherId && allMembers[child.fatherId] && isExternalFather(allMembers[child.fatherId])) {
      return true;
    }
  }
  const allSpouseIds = new Set(Array.isArray(member.spouseIds) ? member.spouseIds : []);
  if (member.spouseId) allSpouseIds.add(member.spouseId);
  for (const spId of allSpouseIds) {
    if (allMembers[spId] && isExternalFather(allMembers[spId])) {
      return true;
    }
  }
  return false;
}
function loadSeoMembers(snapshot) {
  const now = Date.now();
  if (!cachedInitialSeoMembers || now - cachedInitialSeoMembersAt > 3e5) {
    try {
      const dataPath = import_path.default.join(process.cwd(), "public", "initial_data.json");
      if (import_fs.default.existsSync(dataPath)) {
        const raw = import_fs.default.readFileSync(dataPath, "utf-8");
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          cachedInitialSeoMembers = parsed;
          cachedInitialSeoMembersAt = now;
        }
      }
    } catch (e) {
      console.error("Error reading initial_data for SEO:", e);
    }
  }
  const merged = { ...cachedInitialSeoMembers || {} };
  if (snapshot && snapshot.members && typeof snapshot.members === "object") {
    for (const [id, m] of Object.entries(snapshot.members)) {
      if (m && typeof m === "object") {
        merged[id] = m;
      }
    }
  }
  if (snapshot && Array.isArray(snapshot.deletedIds)) {
    for (const delId of snapshot.deletedIds) {
      delete merged[delId];
    }
  }
  return merged;
}
function replaceMetaOrLink(html, pattern, replacement) {
  return pattern.test(html) ? html.replace(pattern, replacement) : html;
}
function injectDynamicSeoHtml(html, req, snapshot) {
  const baseUrl = getBaseUrl(req);
  let output = html.split(DEFAULT_PUBLIC_ORIGIN).join(baseUrl).split("https://mashayekhkarian.ir").join(baseUrl);
  const memberParam = typeof req.query.member === "string" ? req.query.member.trim() : typeof req.query.id === "string" ? req.query.id.trim() : "";
  const tabParam = typeof req.query.tab === "string" ? req.query.tab.trim().toLowerCase() : "";
  let title = "";
  let description = "";
  let canonicalUrl = `${baseUrl}/`;
  let ogType = "website";
  let ogImage = `${baseUrl}/og-image.jpg`;
  let extraJsonLd = null;
  if (memberParam) {
    const members = loadSeoMembers(snapshot);
    const privacyCheck = (m) => isServerMemberProtectedFemale(m, members);
    const resolvedId = resolveMemberIdFromParam(memberParam, members, privacyCheck);
    const member = resolvedId ? members[resolvedId] : void 0;
    if (member) {
      const isLocked = privacyCheck(member);
      const canonicalSlug = buildMemberSlug(member, members, privacyCheck);
      const fullName = isLocked ? "\u0648\u0627\u0644\u062F\u0647 \u0645\u062D\u062A\u0631\u0645\u0647 (\u0646\u0627\u0645 \u0645\u062D\u0641\u0648\u0638)" : `${String(member.firstName || "").trim()} ${String(member.lastName || "").trim()}`.trim() || "\u0639\u0636\u0648 \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC";
      const father = member.fatherId ? members[member.fatherId] : null;
      const fatherText = father ? `\u0641\u0631\u0632\u0646\u062F ${String(father.firstName || "").trim()} ${String(father.lastName || "").trim()}`.trim() : "";
      title = `${fullName}${fatherText ? ` (${fatherText})` : ""} | \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646`;
      description = [
        `\u0635\u0641\u062D\u0647 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC ${fullName}`,
        fatherText,
        !isLocked && member.birthDate ? `\u0645\u062A\u0648\u0644\u062F ${member.birthDate}` : "",
        !isLocked && member.bio ? String(member.bio).slice(0, 90) : "",
        "\u062B\u0628\u062A\u200C\u0634\u062F\u0647 \u062F\u0631 \u062F\u0631\u062E\u062A\u0648\u0627\u0631\u0647 \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u062E\u0627\u0646\u062F\u0627\u0646 \u0628\u0632\u0631\u06AF \u0635\u062F\u06CC\u0642\u06CC \u0648 \u0645\u0634\u0627\u06CC\u062E \u06A9\u0627\u0631\u06CC\u0627\u0646."
      ].filter(Boolean).join(" - ");
      canonicalUrl = `${baseUrl}/?member=${encodeURIComponent(canonicalSlug)}`;
      ogType = "profile";
      if (!isLocked && typeof member.avatar === "string" && /^https?:\/\//i.test(member.avatar)) {
        ogImage = member.avatar;
      }
      extraJsonLd = {
        "@context": "https://schema.org",
        "@type": "Person",
        "@id": `${canonicalUrl}#person`,
        name: fullName,
        givenName: isLocked ? "\u0648\u0627\u0644\u062F\u0647 \u0645\u062D\u062A\u0631\u0645\u0647" : member.firstName || void 0,
        familyName: isLocked ? "\u0635\u062F\u06CC\u0642\u06CC" : member.lastName || void 0,
        gender: member.gender === "female" ? "Female" : "Male",
        birthDate: !isLocked && member.birthDate ? String(member.birthDate) : void 0,
        deathDate: !isLocked && member.isDeceased && member.deathDate ? String(member.deathDate) : void 0,
        description,
        url: canonicalUrl,
        memberOf: {
          "@type": "Organization",
          name: "\u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646",
          url: baseUrl
        }
      };
    }
  } else if (tabParam === "about") {
    title = "\u062F\u0631\u0628\u0627\u0631\u0647 \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC \u0648 \u0645\u0634\u0627\u06CC\u062E \u06A9\u0627\u0631\u06CC\u0627\u0646 | \u067E\u06CC\u0634\u06CC\u0646\u0647 \u062A\u0627\u0631\u06CC\u062E\u06CC";
    description = "\u0622\u0634\u0646\u0627\u06CC\u06CC \u0628\u0627 \u0631\u06CC\u0634\u0647 \u062A\u0627\u0631\u06CC\u062E\u06CC \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC\u060C \u0645\u0634\u0627\u06CC\u062E \u06A9\u0647\u0646\u200C\u062F\u06CC\u0627\u0631 \u06A9\u0627\u0631\u06CC\u0627\u0646\u060C \u0634\u062E\u0635\u06CC\u062A\u200C\u0647\u0627\u06CC \u0628\u0631\u062C\u0633\u062A\u0647\u060C \u0627\u0633\u0646\u0627\u062F \u062A\u0627\u0631\u06CC\u062E\u06CC \u0648 \u067E\u06CC\u0634\u06CC\u0646\u0647 \u0639\u0644\u0645\u06CC \u0648 \u0627\u062C\u062A\u0645\u0627\u0639\u06CC \u062E\u0627\u0646\u062F\u0627\u0646.";
    canonicalUrl = `${baseUrl}/?tab=about`;
  } else if (tabParam === "reports" || tabParam === "stats" || tabParam === "timeline" || tabParam === "documents") {
    title = "\u0622\u0645\u0627\u0631\u060C \u06AF\u0627\u0647\u200C\u0634\u0645\u0627\u0631 \u0648 \u0627\u0633\u0646\u0627\u062F \u062A\u0627\u0631\u06CC\u062E\u06CC | \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646";
    description = "\u062A\u062D\u0644\u06CC\u0644 \u0622\u0645\u0627\u0631\u06CC \u0646\u0633\u0644\u200C\u0647\u0627\u060C \u06AF\u0627\u0647\u200C\u0634\u0645\u0627\u0631 \u0648\u0642\u0627\u06CC\u0639 \u062A\u0627\u0631\u06CC\u062E\u06CC \u0648 \u0622\u0631\u0634\u06CC\u0648 \u0627\u0633\u0646\u0627\u062F \u0648 \u062A\u0635\u0627\u0648\u06CC\u0631 \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC \u0648 \u0645\u0634\u0627\u06CC\u062E \u06A9\u0627\u0631\u06CC\u0627\u0646.";
    canonicalUrl = `${baseUrl}/?tab=reports`;
  }
  const reqPathClean = (req.path || "/").replace(/\/+$/, "");
  const adPathMatch = reqPathClean.match(/^\/ads(?:\/([^/]+))?$/i);
  const queryAdId = typeof req.query.ad === "string" ? req.query.ad.trim() : "";
  const isAdsRoute = Boolean(adPathMatch || tabParam === "ads" || queryAdId);
  let noscriptAdsHtml = "";
  if (isAdsRoute) {
    const adsSettings = snapshot?.communityAdsSettings && typeof snapshot.communityAdsSettings === "object" ? snapshot.communityAdsSettings : {};
    const seoEnabled = adsSettings.enableGoogleSeo !== false;
    const allAds = Array.isArray(snapshot?.communityAds) ? snapshot.communityAds : [];
    const activeIndexableAds = allAds.filter((a) => a && a.status === "active" && a.allowGoogleIndexing !== false).slice(0, Math.max(1, Math.min(50, Number(adsSettings.maxDisplayedAds) || 3)));
    const targetAdId = adPathMatch?.[1] ? decodeURIComponent(adPathMatch[1]) : queryAdId;
    const matchedAd = targetAdId ? activeIndexableAds.find((a) => String(a.id) === targetAdId) : null;
    if (seoEnabled) {
      if (matchedAd) {
        const mediaAbsUrl = String(matchedAd.mediaUrl || "").startsWith("/") ? `${baseUrl}${matchedAd.mediaUrl}` : String(matchedAd.mediaUrl || "");
        const thumbAbsUrl = String(matchedAd.thumbnailUrl || "").startsWith("/") ? `${baseUrl}${matchedAd.thumbnailUrl}` : String(matchedAd.thumbnailUrl || "");
        title = `${String(matchedAd.title || "\u0622\u06AF\u0647\u06CC")} | ${String(adsSettings.sectionTitle || "\u062A\u0628\u0644\u06CC\u063A\u0627\u062A \u0634\u0645\u0627")} - \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646`;
        description = String(matchedAd.description || adsSettings.seoDescription || "\u0645\u0639\u0631\u0641\u06CC \u06A9\u0633\u0628\u200C\u0648\u06A9\u0627\u0631 \u0648 \u062E\u062F\u0645\u0627\u062A \u062F\u0631 \u0628\u062E\u0634 \u062A\u0628\u0644\u06CC\u063A\u0627\u062A \u0634\u0645\u0627").slice(0, 160);
        canonicalUrl = `${baseUrl}/ads/${encodeURIComponent(String(matchedAd.id))}`;
        ogType = matchedAd.mediaType === "video" ? "video.other" : "article";
        if (matchedAd.mediaType === "image" && /^https?:\/\//i.test(mediaAbsUrl)) {
          ogImage = mediaAbsUrl;
        } else if (thumbAbsUrl && /^https?:\/\//i.test(thumbAbsUrl)) {
          ogImage = thumbAbsUrl;
        }
        const schemaType = matchedAd.mediaType === "video" ? "VideoObject" : matchedAd.mediaType === "audio" ? "AudioObject" : "ImageObject";
        extraJsonLd = {
          "@context": "https://schema.org",
          "@type": schemaType,
          name: String(matchedAd.title || ""),
          description: String(matchedAd.description || ""),
          url: canonicalUrl,
          contentUrl: /^https?:\/\//i.test(mediaAbsUrl) ? mediaAbsUrl : void 0,
          thumbnailUrl: /^https?:\/\//i.test(ogImage) ? ogImage : void 0,
          uploadDate: String(matchedAd.createdAt || (/* @__PURE__ */ new Date()).toISOString()),
          keywords: String(matchedAd.keywords || adsSettings.seoKeywords || ""),
          author: {
            "@type": "Organization",
            name: String(matchedAd.advertiserName || "\u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646")
          }
        };
        noscriptAdsHtml = `<section dir="rtl"><h1>${escapeHtmlAttr(String(matchedAd.title || ""))}</h1><p>${escapeHtmlAttr(String(matchedAd.description || ""))}</p><p>\u062A\u0628\u0644\u06CC\u063A\u200C\u062F\u0647\u0646\u062F\u0647: ${escapeHtmlAttr(String(matchedAd.advertiserName || ""))}</p></section>`;
      } else {
        title = String(adsSettings.seoTitle || "\u062A\u0628\u0644\u06CC\u063A\u0627\u062A \u0634\u0645\u0627 | \u0645\u0639\u0631\u0641\u06CC \u06A9\u0633\u0628\u200C\u0648\u06A9\u0627\u0631\u0647\u0627 \u0648 \u0622\u06AF\u0647\u06CC\u200C\u0647\u0627\u06CC \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646");
        description = String(adsSettings.seoDescription || "\u0645\u0634\u0627\u0647\u062F\u0647 \u0622\u06AF\u0647\u06CC\u200C\u0647\u0627\u060C \u062A\u0635\u0627\u0648\u06CC\u0631\u060C \u0635\u0648\u062A \u0648 \u0648\u06CC\u062F\u06CC\u0648\u0647\u0627\u06CC \u0645\u0639\u0631\u0641\u06CC \u06A9\u0633\u0628\u200C\u0648\u06A9\u0627\u0631 \u0648 \u062E\u062F\u0645\u0627\u062A \u0627\u0639\u0636\u0627\u06CC \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646 \u0648 \u0647\u0645\u0631\u0627\u0647\u0627\u0646.").slice(0, 160);
        canonicalUrl = `${baseUrl}/ads`;
        extraJsonLd = {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: String(adsSettings.sectionTitle || "\u062A\u0628\u0644\u06CC\u063A\u0627\u062A \u0634\u0645\u0627"),
          description,
          url: canonicalUrl,
          numberOfItems: activeIndexableAds.length,
          itemListElement: activeIndexableAds.map((ad, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            url: `${baseUrl}/ads/${encodeURIComponent(String(ad.id))}`,
            name: String(ad.title || ""),
            item: {
              "@type": ad.mediaType === "video" ? "VideoObject" : ad.mediaType === "audio" ? "AudioObject" : "CreativeWork",
              name: String(ad.title || ""),
              description: String(ad.description || ""),
              keywords: String(ad.keywords || ""),
              provider: {
                "@type": "Organization",
                name: String(ad.advertiserName || "")
              }
            }
          }))
        };
        if (activeIndexableAds.length > 0) {
          noscriptAdsHtml = `<section dir="rtl"><h1>${escapeHtmlAttr(String(adsSettings.sectionTitle || "\u062A\u0628\u0644\u06CC\u063A\u0627\u062A \u0634\u0645\u0627"))}</h1><ul>${activeIndexableAds.map(
            (ad) => `<li><a href="${escapeHtmlAttr(`${baseUrl}/ads/${encodeURIComponent(String(ad.id))}`)}">${escapeHtmlAttr(String(ad.title || ""))}</a> - ${escapeHtmlAttr(String(ad.advertiserName || ""))}: ${escapeHtmlAttr(String(ad.description || "").slice(0, 140))}</li>`
          ).join("")}</ul></section>`;
        }
      }
      const keywordsContent = escapeHtmlAttr(
        String(matchedAd?.keywords || adsSettings.seoKeywords || "\u062A\u0628\u0644\u06CC\u063A\u0627\u062A, \u06A9\u0627\u0631\u06CC\u0627\u0646, \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646")
      );
      if (/<meta\s+name="keywords"/i.test(output)) {
        output = replaceMetaOrLink(output, /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i, `<meta name="keywords" content="${keywordsContent}" />`);
      } else {
        output = output.replace("</head>", `  <meta name="keywords" content="${keywordsContent}" />
  </head>`);
      }
    }
  }
  if (title) {
    const safeTitle = escapeHtmlAttr(title);
    const safeDesc = escapeHtmlAttr(description);
    const safeUrl = escapeHtmlAttr(canonicalUrl);
    const safeImage = escapeHtmlAttr(ogImage);
    output = replaceMetaOrLink(output, /<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
    output = replaceMetaOrLink(output, /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`);
    output = replaceMetaOrLink(output, /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${safeUrl}" />`);
    output = replaceMetaOrLink(output, /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${ogType}" />`);
    output = replaceMetaOrLink(output, /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`);
    output = replaceMetaOrLink(output, /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`);
    output = replaceMetaOrLink(output, /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${safeUrl}" />`);
    output = replaceMetaOrLink(output, /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${safeImage}" />`);
    output = replaceMetaOrLink(output, /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:secure_url" content="${safeImage}" />`);
    output = replaceMetaOrLink(output, /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`);
    output = replaceMetaOrLink(output, /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`);
    output = replaceMetaOrLink(output, /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${safeImage}" />`);
  }
  if (extraJsonLd) {
    const cleanJson = JSON.stringify(JSON.parse(JSON.stringify(extraJsonLd))).replace(/</g, "\\u003c");
    output = output.replace(
      "</head>",
      `  <script id="server-person-jsonld" type="application/ld+json">${cleanJson}</script>
  </head>`
    );
  }
  if (noscriptAdsHtml) {
    output = output.replace("</body>", `  <noscript>${noscriptAdsHtml}</noscript>
  </body>`);
  }
  return output;
}
function toFirestoreValue(val) {
  if (val === null || val === void 0) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return { nullValue: null };
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === "string") return { stringValue: val };
  if (val instanceof Date) return { stringValue: val.toISOString() };
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((item) => item !== void 0).map((item) => {
          if (Array.isArray(item)) {
            return { stringValue: JSON.stringify(item) };
          }
          return toFirestoreValue(item);
        })
      }
    };
  }
  if (typeof val === "object") {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== void 0) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}
function fromFirestoreValue(val) {
  if (!val || typeof val !== "object") return val;
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("stringValue" in val) return String(val.stringValue);
  if ("timestampValue" in val) return String(val.timestampValue);
  if ("arrayValue" in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map(fromFirestoreValue) : [];
  }
  if ("mapValue" in val) {
    const fields = val.mapValue?.fields || {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}
function firestoreDocToObject(docJson) {
  if (!docJson || !docJson.name) return null;
  const parts = String(docJson.name).split("/");
  const id = decodeURIComponent(parts[parts.length - 1] || "");
  const fields = docJson.fields || {};
  const data = {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = fromFirestoreValue(v);
  }
  return { id, data };
}
function plainObjectToFirestoreFields(obj) {
  const fields = {};
  if (!obj || typeof obj !== "object") return fields;
  for (const [k, v] of Object.entries(obj)) {
    if (v !== void 0) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}
function isQuotaStatus(status, bodyText) {
  const lower = bodyText.toLowerCase();
  return status === 429 || lower.includes("resource_exhausted") || lower.includes("resource-exhausted") || lower.includes("quota exceeded") || lower.includes("quota limit");
}
async function firestoreFetch(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18e3);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}
async function firestoreRunStructuredQuery(structuredQuery) {
  if (!fbConfig) throw new Error("Firebase config missing");
  const results = [];
  const url = `${FB_REST_BASE}:runQuery?key=${encodeURIComponent(fbConfig.apiKey)}`;
  const res = await firestoreFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery })
  });
  if (!res.ok) {
    const errText = await res.text();
    if (isQuotaStatus(res.status, errText)) {
      const qErr = new Error("Quota exceeded");
      qErr.quotaExceeded = true;
      throw qErr;
    }
    throw new Error(`Firestore query failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const json = await res.json();
  if (Array.isArray(json)) {
    for (const row of json) {
      if (row && row.document) {
        const parsed = firestoreDocToObject(row.document);
        if (parsed) results.push(parsed);
      }
    }
  }
  return results;
}
async function firestoreListCollection(collectionName) {
  return firestoreRunStructuredQuery({
    from: [{ collectionId: collectionName }]
  });
}
async function firestoreListPendingProposals() {
  const rows = await firestoreRunStructuredQuery({
    from: [{ collectionId: "change_proposals" }],
    where: {
      fieldFilter: {
        field: { fieldPath: "status" },
        op: "EQUAL",
        value: { stringValue: "pending" }
      }
    }
  });
  rows.sort((a, b) => new Date(b.data?.timestamp || 0).getTime() - new Date(a.data?.timestamp || 0).getTime());
  return rows;
}
async function firestoreListRecentProposals(limitCount = 100) {
  try {
    return await firestoreRunStructuredQuery({
      from: [{ collectionId: "change_proposals" }],
      orderBy: [{ field: { fieldPath: "timestamp" }, direction: "DESCENDING" }],
      limit: limitCount
    });
  } catch (err) {
    if (err?.quotaExceeded) throw err;
    return firestoreListCollection("change_proposals");
  }
}
async function firestoreListPendingAndRecentProposals(recentLimit = 100) {
  const [pendingRes, recentRes] = await Promise.allSettled([
    firestoreListPendingProposals(),
    firestoreListRecentProposals(recentLimit)
  ]);
  if (pendingRes.status === "rejected" && pendingRes.reason?.quotaExceeded) {
    throw pendingRes.reason;
  }
  if (recentRes.status === "rejected" && recentRes.reason?.quotaExceeded) {
    throw recentRes.reason;
  }
  if (pendingRes.status === "rejected" && recentRes.status === "rejected") {
    throw pendingRes.reason;
  }
  const merged = /* @__PURE__ */ new Map();
  if (pendingRes.status === "fulfilled") {
    for (const item of pendingRes.value) {
      if (item?.id) merged.set(item.id, item);
    }
  }
  if (recentRes.status === "fulfilled") {
    for (const item of recentRes.value) {
      if (item?.id && !merged.has(item.id)) merged.set(item.id, item);
    }
  }
  return Array.from(merged.values());
}
async function restoreOmittedMediaBeforeSave(memberData, cachedMembersFallback) {
  if (!memberData || typeof memberData !== "object") return memberData;
  const omittedFields = Array.isArray(memberData._omittedMediaFields) ? memberData._omittedMediaFields.map(String) : [];
  const cleaned = { ...memberData };
  delete cleaned._omittedMediaFields;
  if (omittedFields.length === 0 || !cleaned.id) return cleaned;
  let liveMember = null;
  try {
    liveMember = await firestoreGetDoc("members", String(cleaned.id));
  } catch {
  }
  if (!liveMember && cachedMembersFallback && typeof cachedMembersFallback === "object") {
    liveMember = cachedMembersFallback[String(cleaned.id)] || null;
  }
  if (liveMember) {
    for (const field of omittedFields) {
      if (cleaned[field] === void 0 && liveMember[field] !== void 0) {
        cleaned[field] = liveMember[field];
      }
    }
  }
  return cleaned;
}
async function firestoreGetDoc(collectionName, docId) {
  if (!fbConfig) throw new Error("Firebase config missing");
  const url = `${FB_REST_BASE}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}?key=${encodeURIComponent(fbConfig.apiKey)}`;
  const res = await firestoreFetch(url);
  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text();
    if (isQuotaStatus(res.status, errText)) {
      const qErr = new Error("Quota exceeded");
      qErr.quotaExceeded = true;
      throw qErr;
    }
    throw new Error(`Firestore get ${collectionName}/${docId} failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const json = await res.json();
  const parsed = firestoreDocToObject(json);
  return parsed ? parsed.data : null;
}
async function firestoreSetDoc(collectionName, docId, data, merge = false) {
  if (!fbConfig) throw new Error("Firebase config missing");
  const cleanData = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (v !== void 0) cleanData[k] = v;
  }
  const params = new URLSearchParams({ key: fbConfig.apiKey });
  if (merge) {
    const keys = Object.keys(cleanData);
    if (keys.length === 0) return;
    keys.forEach((k) => {
      const safePath = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k) ? k : `\`${k.replace(/`/g, "")}\``;
      params.append("updateMask.fieldPaths", safePath);
    });
  }
  const url = `${FB_REST_BASE}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}?${params.toString()}`;
  const res = await firestoreFetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: plainObjectToFirestoreFields(cleanData) })
  });
  if (!res.ok) {
    const errText = await res.text();
    if (isQuotaStatus(res.status, errText)) {
      const qErr = new Error("Quota exceeded");
      qErr.quotaExceeded = true;
      throw qErr;
    }
    const err = new Error(`Firestore set ${collectionName}/${docId} failed (${res.status}): ${errText.slice(0, 200)}`);
    if (res.status === 400 || res.status === 413) {
      err.nonRetryable = true;
    }
    throw err;
  }
}
async function firestoreDeleteDoc(collectionName, docId) {
  if (!fbConfig) throw new Error("Firebase config missing");
  const url = `${FB_REST_BASE}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}?key=${encodeURIComponent(fbConfig.apiKey)}`;
  const res = await firestoreFetch(url, { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    const errText = await res.text();
    if (isQuotaStatus(res.status, errText)) {
      const qErr = new Error("Quota exceeded");
      qErr.quotaExceeded = true;
      throw qErr;
    }
    throw new Error(`Firestore delete ${collectionName}/${docId} failed (${res.status}): ${errText.slice(0, 200)}`);
  }
}
async function firestoreCommitWrites(writes) {
  if (!fbConfig) throw new Error("Firebase config missing");
  if (!writes || writes.length === 0) return;
  const url = `${FB_REST_BASE}:commit?key=${encodeURIComponent(fbConfig.apiKey)}`;
  const MAX_WRITES_PER_COMMIT = 100;
  const MAX_BYTES_PER_COMMIT = 32e5;
  let currentChunk = [];
  let currentBytes = 0;
  const flushChunk = async () => {
    if (currentChunk.length === 0) return;
    const res = await firestoreFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ writes: currentChunk })
    });
    if (!res.ok) {
      const errText = await res.text();
      if (isQuotaStatus(res.status, errText)) {
        const qErr = new Error("Quota exceeded");
        qErr.quotaExceeded = true;
        throw qErr;
      }
      const err = new Error(`Firestore commit failed (${res.status}): ${errText.slice(0, 200)}`);
      if (res.status === 400 || res.status === 413) {
        err.nonRetryable = true;
      }
      throw err;
    }
    currentChunk = [];
    currentBytes = 0;
  };
  for (const w of writes) {
    const approxBytes = JSON.stringify(w).length;
    if (currentChunk.length > 0 && (currentChunk.length >= MAX_WRITES_PER_COMMIT || currentBytes + approxBytes > MAX_BYTES_PER_COMMIT)) {
      await flushChunk();
    }
    currentChunk.push(w);
    currentBytes += approxBytes;
  }
  await flushChunk();
}
async function startServer() {
  const app = (0, import_express.default)();
  let PORT = 3e3;
  const portArgIndex = process.argv.indexOf("--port");
  if (portArgIndex !== -1 && process.argv[portArgIndex + 1]) {
    PORT = Number(process.argv[portArgIndex + 1]) || 3e3;
  } else if (process.env.NODE_ENV === "production" && process.env.PORT) {
    PORT = Number(process.env.PORT) || 3e3;
  }
  app.use((0, import_compression.default)({
    threshold: 1024,
    level: 6,
    filter: (req, res) => {
      if (req.path.startsWith("/api/videos/") || req.path.startsWith("/src/") || req.path.startsWith("/@") || req.path.startsWith("/node_modules/")) {
        return false;
      }
      return import_compression.default.filter(req, res);
    }
  }));
  let cachedCloudSnapshot = null;
  let cachedCloudSnapshotAt = 0;
  let cachedProposalsList = null;
  let cachedProposalsAt = 0;
  let cachedPendingProposals = null;
  let cachedPendingProposalsAt = 0;
  let inFlightCoreSnapshotPromise = null;
  let inFlightProposalsPromise = null;
  let inFlightPendingProposalsPromise = null;
  let readQuotaCooldownUntil = 0;
  let writeQuotaCooldownUntil = 0;
  const QUOTA_COOLDOWN_MS = 15e3;
  const SNAPSHOT_CACHE_TTL_MS = 9e5;
  const PROPOSALS_CACHE_TTL_MS = 1e4;
  const AUTH_HMAC_SECRET = process.env.SESSION_SECRET || import_crypto.default.createHash("sha256").update(`${fbConfig?.projectId || "local"}:${fbConfig?.apiKey || "dev"}:${FB_DB_ID}:shajareh_auth_v1`).digest("hex");
  const DEFAULT_SECTION_PASSCODES = {
    super: "225225",
    editor: "5869",
    privacy: "9095",
    charity: "3030"
  };
  let cachedSecurityPasscodesDoc = null;
  let cachedSecurityPasscodesAt = 0;
  const hashPasswordPBKDF2 = (plain, existingSalt) => {
    const salt = existingSalt || import_crypto.default.randomBytes(16).toString("hex");
    const hash = import_crypto.default.pbkdf2Sync(plain, salt, 1e5, 32, "sha256").toString("hex");
    return { salt, hash };
  };
  const verifyPasswordPBKDF2 = (plain, salt, expectedHex) => {
    if (!plain || !salt || !expectedHex || expectedHex.length !== 64) return false;
    try {
      const derived = import_crypto.default.pbkdf2Sync(plain, salt, 1e5, 32, "sha256");
      const expected = Buffer.from(expectedHex, "hex");
      if (derived.length !== expected.length) return false;
      return import_crypto.default.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  };
  const encryptCredentialForManager = (plain) => {
    const key = import_crypto.default.createHash("sha256").update(`${AUTH_HMAC_SECRET}:charity_cred_v1`).digest();
    const iv = import_crypto.default.randomBytes(12);
    const cipher = import_crypto.default.createCipheriv("aes-256-gcm", key, iv);
    const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString("base64url")}.${tag.toString("base64url")}.${enc.toString("base64url")}`;
  };
  const decryptCredentialForManager = (token) => {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    try {
      const [ivB64, tagB64, encB64] = parts;
      const key = import_crypto.default.createHash("sha256").update(`${AUTH_HMAC_SECRET}:charity_cred_v1`).digest();
      const iv = Buffer.from(ivB64, "base64url");
      const tag = Buffer.from(tagB64, "base64url");
      const enc = Buffer.from(encB64, "base64url");
      const decipher = import_crypto.default.createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(tag);
      const plain = Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
      return plain || null;
    } catch {
      return null;
    }
  };
  const signScopedToken = (payloadObj, ttlSeconds = 43200) => {
    const payload = Buffer.from(
      JSON.stringify({
        ...payloadObj,
        iat: Math.floor(Date.now() / 1e3),
        exp: Math.floor(Date.now() / 1e3) + ttlSeconds
      }),
      "utf-8"
    ).toString("base64url");
    const sig = import_crypto.default.createHmac("sha256", AUTH_HMAC_SECRET).update(payload).digest("base64url");
    return `${payload}.${sig}`;
  };
  const verifyScopedToken = (token) => {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    try {
      const expectedSig = import_crypto.default.createHmac("sha256", AUTH_HMAC_SECRET).update(payload).digest("base64url");
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !import_crypto.default.timingSafeEqual(sigBuf, expBuf)) {
        return null;
      }
      const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
      if (!parsed || typeof parsed !== "object") return null;
      if (typeof parsed.exp === "number" && parsed.exp < Math.floor(Date.now() / 1e3)) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  };
  const sanitizeHttpUrl = (raw) => {
    if (raw === void 0 || raw === null) return { valid: true, value: "" };
    const str = String(raw).trim();
    if (!str) return { valid: true, value: "" };
    if (str.length > 500) return { valid: false, value: "" };
    try {
      const parsed = new URL(str);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return { valid: true, value: parsed.toString() };
      }
      return { valid: false, value: "" };
    } catch {
      return { valid: false, value: "" };
    }
  };
  const sanitizeCharityMemberPublic = (raw, fallbackId) => {
    const id = String(raw?.id || fallbackId || "").trim();
    if (!id) return null;
    return {
      id,
      fullName: String(raw.fullName || "").trim().slice(0, 120),
      username: String(raw.username || "").trim().slice(0, 50),
      ...raw.linkedTreeMemberId ? { linkedTreeMemberId: String(raw.linkedTreeMemberId).slice(0, 80) } : {},
      ...raw.phone ? { phone: String(raw.phone).trim().slice(0, 40) } : {},
      membershipPlan: raw.membershipPlan === "annual" ? "annual" : "monthly",
      ...typeof raw.commitmentAmount === "number" && Number.isFinite(raw.commitmentAmount) && raw.commitmentAmount >= 0 ? { commitmentAmount: Math.floor(raw.commitmentAmount) } : {},
      status: raw.status === "pending" || raw.status === "suspended" ? raw.status : "active",
      ...raw.notes ? { notes: String(raw.notes).trim().slice(0, 400) } : {},
      joinedAt: String(raw.joinedAt || (/* @__PURE__ */ new Date()).toISOString()),
      ...raw.updatedAt ? { updatedAt: String(raw.updatedAt) } : {}
    };
  };
  const resolveCallerCharityScope = (req) => {
    const authHeader = String(req.get("authorization") || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const claims = verifyScopedToken(bearer);
    if (!claims) return { isManager: false, selfMemberId: "" };
    const isManager = claims.scope === "charity" || claims.scope === "admin" && claims.role === "super";
    if (isManager) return { isManager: true, selfMemberId: "" };
    if (claims.scope === "charity_member" && typeof claims.memberId === "string" && claims.memberId.trim()) {
      return { isManager: false, selfMemberId: claims.memberId.trim() };
    }
    return { isManager: false, selfMemberId: "" };
  };
  const isCharityTxConfidentialServer = (tx, charitySettings) => {
    if (typeof tx?.isConfidential === "boolean") return tx.isConfidential;
    if (tx?.type === "charity_grant") return true;
    const maskLoans = charitySettings?.publicReportSections?.maskLoanBorrowersInPublic !== false;
    if (maskLoans && (tx?.type === "loan_disbursement" || tx?.type === "loan_repayment")) {
      return true;
    }
    return false;
  };
  const sanitizeCharityTxForCaller = (raw, charitySettings, scope) => {
    if (!raw || typeof raw !== "object") return raw;
    if (scope.isManager) return raw;
    const isSelfOwnNonGrant = Boolean(scope.selfMemberId) && String(raw.memberId || "") === scope.selfMemberId && raw.type !== "charity_grant";
    if (isSelfOwnNonGrant) return raw;
    const maskedCommittee = raw.investigationCommittee && typeof raw.investigationCommittee === "object" ? {
      firstApproved: Boolean(raw.investigationCommittee.firstApproved),
      secondApproved: Boolean(raw.investigationCommittee.secondApproved),
      ...raw.investigationCommittee.verifiedAt ? { verifiedAt: raw.investigationCommittee.verifiedAt } : {},
      ...raw.investigationCommittee.firstApprover ? { firstApprover: raw.investigationCommittee.firstApprover } : {},
      ...raw.investigationCommittee.secondApprover ? { secondApprover: raw.investigationCommittee.secondApprover } : {}
    } : void 0;
    if (!isCharityTxConfidentialServer(raw, charitySettings)) {
      return maskedCommittee ? { ...raw, investigationCommittee: maskedCommittee } : raw;
    }
    const code = String(raw.confidentialCaseCode || raw.id || "0000").slice(-4).toUpperCase();
    const isLoan = raw.type === "loan_disbursement" || raw.type === "loan_repayment";
    const defaultTitle = isLoan ? raw.type === "loan_disbursement" ? "\u0627\u0639\u0637\u0627\u06CC \u0642\u0631\u0636\u200C\u0627\u0644\u062D\u0633\u0646\u0647 \u0628\u0647 \u0639\u0636\u0648 (\u0645\u062D\u0641\u0648\u0638)" : "\u0628\u0627\u0632\u067E\u0631\u062F\u0627\u062E\u062A \u0642\u0633\u0637 \u0642\u0631\u0636\u200C\u0627\u0644\u062D\u0633\u0646\u0647 (\u0645\u062D\u0641\u0648\u0638)" : "\u06A9\u0645\u06A9 \u0645\u0648\u0645\u0646\u0627\u0646\u0647 \u0648 \u0627\u06A9\u0631\u0627\u0645 \u0645\u062D\u0631\u0645\u0627\u0646\u0647";
    return {
      id: raw.id,
      type: raw.type,
      fundBucket: raw.fundBucket === "qard" || raw.fundBucket === "zakat" ? raw.fundBucket : raw.type === "membership_dues" || raw.type === "loan_disbursement" || raw.type === "loan_repayment" ? "qard" : "zakat",
      amount: Math.max(0, Math.floor(Number(raw.amount) || 0)),
      dateStr: raw.dateStr,
      paymentMethod: raw.paymentMethod,
      ...raw.planAtPayment ? { planAtPayment: raw.planAtPayment } : {},
      status: raw.status,
      ...raw.loanId ? { loanId: raw.loanId } : {},
      isConfidential: true,
      publicCategoryTitle: String(raw.publicCategoryTitle || "").trim() || defaultTitle,
      confidentialCaseCode: code,
      ...maskedCommittee ? { investigationCommittee: maskedCommittee } : {},
      createdAt: raw.createdAt,
      ...raw.updatedAt ? { updatedAt: raw.updatedAt } : {}
    };
  };
  const sanitizeCharityLoanForCaller = (raw, charitySettings, scope) => {
    if (!raw || typeof raw !== "object") return raw;
    if (scope.isManager) return raw;
    if (scope.selfMemberId && String(raw.borrowerMemberId || "") === scope.selfMemberId) {
      return raw;
    }
    const maskLoans = charitySettings?.publicReportSections?.maskLoanBorrowersInPublic !== false;
    const shouldMask = raw.isConfidential !== false && (maskLoans || raw.isConfidential === true);
    if (!shouldMask) return raw;
    const code = String(raw.confidentialCaseCode || raw.id || "0000").slice(-4).toUpperCase();
    const lType = raw.type === "loan" ? "loan" : raw.type === "grant" ? "grant" : "qard_al_hasan";
    const maskedTitle = lType === "grant" ? `\u067E\u0631\u0648\u0646\u062F\u0647 \u06A9\u0645\u06A9 \u0628\u0644\u0627\u0639\u0648\u0636 #${code}` : lType === "loan" ? `\u067E\u0631\u0648\u0646\u062F\u0647 \u0648\u0627\u0645 #${code}` : `\u067E\u0631\u0648\u0646\u062F\u0647 \u0642\u0631\u0636\u200C\u0627\u0644\u062D\u0633\u0646\u0647 #${code}`;
    return {
      id: raw.id,
      borrowerName: maskedTitle,
      type: lType,
      principalAmount: Math.max(0, Math.floor(Number(raw.principalAmount) || 0)),
      paidAmount: Math.max(0, Math.floor(Number(raw.paidAmount) || 0)),
      installmentCount: lType === "grant" ? 0 : Math.max(1, Math.floor(Number(raw.installmentCount) || 12)),
      monthlyInstallmentAmount: lType === "grant" ? 0 : Math.max(0, Math.floor(Number(raw.monthlyInstallmentAmount) || 0)),
      startDate: raw.startDate,
      status: raw.status,
      isConfidential: true,
      confidentialCaseCode: code,
      createdAt: raw.createdAt,
      ...raw.updatedAt ? { updatedAt: raw.updatedAt } : {}
    };
  };
  const extractPasscodeLocks = (secDoc) => {
    const docData = secDoc || {};
    const isEnabled = (k) => {
      if (k === "super") return true;
      const entry = docData[k];
      if (!entry || typeof entry !== "object") return true;
      return entry.enabled !== false;
    };
    return {
      super: true,
      editor: isEnabled("editor"),
      privacy: isEnabled("privacy"),
      charity: isEnabled("charity")
    };
  };
  const loadSecurityPasscodesDoc = async (forceFresh = false) => {
    const now = Date.now();
    if (!forceFresh && cachedSecurityPasscodesDoc && now - cachedSecurityPasscodesAt < 6e4) {
      return cachedSecurityPasscodesDoc;
    }
    try {
      const docData = await firestoreGetDoc("app_settings", "security_passcodes");
      cachedSecurityPasscodesDoc = docData || {};
      cachedSecurityPasscodesAt = Date.now();
      return cachedSecurityPasscodesDoc;
    } catch {
      return cachedSecurityPasscodesDoc || {};
    }
  };
  const verifySingleSectionPasscode = (secDoc, section, inputPasscode) => {
    const entry = secDoc?.[section];
    if (section !== "super" && entry && typeof entry === "object" && entry.enabled === false) {
      return { valid: true, bypass: true };
    }
    const trimmed = String(inputPasscode || "").trim();
    if (!trimmed) return { valid: false, bypass: false };
    if (entry && typeof entry === "object" && typeof entry.hash === "string" && entry.hash.length === 64 && entry.salt) {
      return { valid: verifyPasswordPBKDF2(trimmed, String(entry.salt), String(entry.hash)), bypass: false };
    }
    const defCode = DEFAULT_SECTION_PASSCODES[section];
    const a = Buffer.from(trimmed);
    const b = Buffer.from(defCode);
    if (a.length !== b.length) return { valid: false, bypass: false };
    return { valid: import_crypto.default.timingSafeEqual(a, b), bypass: false };
  };
  const PENDING_MIRROR_FILE = "/tmp/shajareh-pending-proposals-mirror.json";
  const DATA_REVISION_FILE = "/tmp/shajareh-data-revision.json";
  let serverDataRevision = "";
  let serverDataRevisionReason = "";
  let serverDataUpdatedAt = "";
  let serverSettingsRevision = "";
  let serverSettingsUpdatedAt = "";
  let inFlightRevisionSeedPromise = null;
  let lastRevisionSeedAttemptAt = 0;
  try {
    if (import_fs.default.existsSync(DATA_REVISION_FILE)) {
      const rawRev = JSON.parse(import_fs.default.readFileSync(DATA_REVISION_FILE, "utf-8"));
      if (typeof rawRev?.dataRevision === "string" && rawRev.dataRevision.trim()) {
        serverDataRevision = rawRev.dataRevision.trim();
        serverDataRevisionReason = String(rawRev.reason || "");
        serverDataUpdatedAt = String(rawRev.updatedAt || "");
      }
      if (typeof rawRev?.settingsRevision === "string" && rawRev.settingsRevision.trim()) {
        serverSettingsRevision = rawRev.settingsRevision.trim();
        serverSettingsUpdatedAt = String(rawRev.settingsUpdatedAt || "");
      }
    }
  } catch {
  }
  const persistDataRevision = () => {
    try {
      import_fs.default.promises.writeFile(
        DATA_REVISION_FILE,
        JSON.stringify({
          dataRevision: serverDataRevision,
          updatedAt: serverDataUpdatedAt,
          reason: serverDataRevisionReason,
          settingsRevision: serverSettingsRevision,
          settingsUpdatedAt: serverSettingsUpdatedAt
        }),
        "utf-8"
      ).catch(() => {
      });
    } catch {
    }
  };
  const bumpServerDataRevision = (reason = "cloud_write", persistToFirestoreSettings = true) => {
    const nextRev = `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    serverDataRevision = nextRev;
    serverDataRevisionReason = reason;
    serverDataUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
    persistDataRevision();
    if (cachedCloudSnapshot) {
      cachedCloudSnapshot.dataRevision = nextRev;
      if (cachedCloudSnapshot.settings && typeof cachedCloudSnapshot.settings === "object") {
        cachedCloudSnapshot.settings.dataRevision = nextRev;
      }
    }
    if (persistToFirestoreSettings && fbConfig && Date.now() >= writeQuotaCooldownUntil) {
      firestoreSetDoc(
        "app_settings",
        "global",
        { dataRevision: nextRev, dataUpdatedAt: serverDataUpdatedAt },
        true
      ).catch(() => {
      });
    }
    return nextRev;
  };
  const bumpServerSettingsRevision = (reason = "save_settings", persistToFirestoreSettings = true) => {
    const nextRev = `srev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    serverSettingsRevision = nextRev;
    serverSettingsUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
    persistDataRevision();
    if (cachedCloudSnapshot) {
      cachedCloudSnapshot.settingsRevision = nextRev;
      if (cachedCloudSnapshot.settings && typeof cachedCloudSnapshot.settings === "object") {
        cachedCloudSnapshot.settings.settingsRevision = nextRev;
      }
    }
    if (persistToFirestoreSettings && fbConfig && Date.now() >= writeQuotaCooldownUntil) {
      firestoreSetDoc(
        "app_settings",
        "global",
        { settingsRevision: nextRev, settingsUpdatedAt: serverSettingsUpdatedAt },
        true
      ).catch(() => {
      });
    }
    return nextRev;
  };
  const CONTENT_MUTATING_ACTIONS = /* @__PURE__ */ new Set([
    "save_member",
    "save_members_batch",
    "delete_member",
    "delete_members_batch",
    "clear_all_members",
    "save_all_members",
    "save_deleted_ids",
    "remove_deleted_ids",
    "approve_proposal",
    "save_quran_session",
    "save_quran_volunteer",
    "delete_quran_volunteer",
    "save_quran_report",
    "delete_quran_report",
    "save_cemetery_map",
    "delete_cemetery_map",
    "save_reunion_settings",
    "save_reunion_attendee",
    "approve_all_reunion_attendees",
    "delete_reunion_attendee",
    "save_community_ad",
    "delete_community_ad"
  ]);
  const SETTINGS_MUTATING_ACTIONS = /* @__PURE__ */ new Set([
    "save_settings",
    "save_features_visibility",
    "save_charity_settings",
    "save_community_ads_settings"
  ]);
  const pendingProposalsMirror = /* @__PURE__ */ new Map();
  const resolvedProposalIdsMirror = /* @__PURE__ */ new Set();
  try {
    if (import_fs.default.existsSync(PENDING_MIRROR_FILE)) {
      const rawMirror = JSON.parse(import_fs.default.readFileSync(PENDING_MIRROR_FILE, "utf-8"));
      if (Array.isArray(rawMirror?.resolvedIds)) {
        rawMirror.resolvedIds.slice(-300).forEach((id) => {
          if (typeof id === "string" && id) resolvedProposalIdsMirror.add(id);
        });
      }
      if (Array.isArray(rawMirror?.pending)) {
        rawMirror.pending.forEach((p) => {
          if (p && p.id && (p.status || "pending") === "pending" && !resolvedProposalIdsMirror.has(String(p.id))) {
            pendingProposalsMirror.set(String(p.id), p);
          }
        });
      }
    }
  } catch {
  }
  const persistPendingMirror = () => {
    try {
      const payload = {
        pending: Array.from(pendingProposalsMirror.values()).slice(0, 200),
        resolvedIds: Array.from(resolvedProposalIdsMirror).slice(-300)
      };
      import_fs.default.promises.writeFile(PENDING_MIRROR_FILE, JSON.stringify(payload), "utf-8").catch(() => {
      });
    } catch {
    }
  };
  const mirrorUpsertPendingProposal = (entry) => {
    if (!entry || !entry.id) return;
    const id = String(entry.id);
    if ((entry.status || "pending") === "pending") {
      resolvedProposalIdsMirror.delete(id);
      pendingProposalsMirror.set(id, { ...entry, id, status: "pending" });
      persistPendingMirror();
    }
  };
  const mirrorResolveProposal = (proposalId) => {
    if (!proposalId) return;
    const id = String(proposalId);
    pendingProposalsMirror.delete(id);
    resolvedProposalIdsMirror.add(id);
    if (resolvedProposalIdsMirror.size > 350) {
      const trimmed = Array.from(resolvedProposalIdsMirror).slice(-300);
      resolvedProposalIdsMirror.clear();
      trimmed.forEach((x) => resolvedProposalIdsMirror.add(x));
    }
    persistPendingMirror();
  };
  const mergeWithPendingMirror = (remoteRows, pruneAgainstFullHistory = false) => {
    const byId = /* @__PURE__ */ new Map();
    const nonPendingIdsInRemote = /* @__PURE__ */ new Set();
    for (const item of remoteRows || []) {
      if (!item?.id) continue;
      const id = String(item.id);
      if (item.status && item.status !== "pending") {
        nonPendingIdsInRemote.add(id);
        pendingProposalsMirror.delete(id);
      }
      if (item.status === "pending" && resolvedProposalIdsMirror.has(id)) {
        continue;
      }
      byId.set(id, item);
    }
    for (const [id, mirrored] of pendingProposalsMirror.entries()) {
      if (resolvedProposalIdsMirror.has(id) || pruneAgainstFullHistory && nonPendingIdsInRemote.has(id)) {
        pendingProposalsMirror.delete(id);
        continue;
      }
      if (!byId.has(id)) {
        byId.set(id, mirrored);
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b?.timestamp || 0).getTime() - new Date(a?.timestamp || 0).getTime()
    );
  };
  let twaConfigCache = {
    packageName: "",
    rawFingerprints: "",
    fingerprints: [],
    updatedAt: 0
  };
  const TWA_CACHE_TTL_MS = 9e5;
  async function resolveTwaConfig(forceFresh = false) {
    const now = Date.now();
    if (!forceFresh && twaConfigCache.updatedAt > 0 && now - twaConfigCache.updatedAt < TWA_CACHE_TTL_MS) {
      return twaConfigCache;
    }
    if (!forceFresh && cachedCloudSnapshot?.settings && now - cachedCloudSnapshotAt < SNAPSHOT_CACHE_TTL_MS) {
      const s = cachedCloudSnapshot.settings;
      const pkg = normalizeTwaPackageName(s.twaPackageName || "");
      const rawFp = typeof s.twaSha256Fingerprints === "string" ? s.twaSha256Fingerprints : "";
      twaConfigCache = {
        packageName: pkg,
        rawFingerprints: rawFp,
        fingerprints: parseTwaFingerprints(rawFp),
        updatedAt: now
      };
      return twaConfigCache;
    }
    if (fbConfig && now >= readQuotaCooldownUntil) {
      try {
        const doc = await firestoreGetDoc("app_settings", "global");
        if (doc) {
          const pkg = normalizeTwaPackageName(doc.twaPackageName || "");
          const rawFp = typeof doc.twaSha256Fingerprints === "string" ? doc.twaSha256Fingerprints : "";
          twaConfigCache = {
            packageName: pkg,
            rawFingerprints: rawFp,
            fingerprints: parseTwaFingerprints(rawFp),
            updatedAt: now
          };
          return twaConfigCache;
        }
      } catch (e) {
        if (e?.quotaExceeded) {
          readQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        }
      }
    }
    return twaConfigCache;
  }
  app.get("/.well-known/assetlinks.json", async (_req, res) => {
    setNoCacheHeaders(res);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    try {
      const cfg = await resolveTwaConfig(false);
      const payload = buildAssetLinksPayload(cfg.packageName, cfg.fingerprints);
      res.status(200).send(JSON.stringify(payload, null, 2));
    } catch {
      res.status(200).send(JSON.stringify(loadStaticAssetLinksFallback(), null, 2));
    }
  });
  const serveSignedApk = (_req, res) => {
    const publicApk = import_path.default.join(process.cwd(), "public", "downloads", "shajareh-sediqi-signed.apk");
    const distApk = import_path.default.join(process.cwd(), "dist", "downloads", "shajareh-sediqi-signed.apk");
    const apkPath = import_fs.default.existsSync(publicApk) ? publicApk : distApk;
    if (!import_fs.default.existsSync(apkPath)) {
      res.status(404).json({ ok: false, error: "Signed APK not found" });
      return;
    }
    setNoCacheHeaders(res);
    res.setHeader("Content-Type", "application/vnd.android.package-archive");
    const safeVer = String(APP_VERSION || "").trim().replace(/[^a-zA-Z0-9._-]+/g, "-");
    const verSuffix = safeVer ? `-${safeVer}` : "";
    const asciiApkName = `shajareh-sediqi-signed${verSuffix}.apk`;
    const utf8ApkName = encodeURIComponent(safeVer ? `\u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u0635\u062F\u06CC\u0642\u06CC ${safeVer}.apk` : "\u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u0635\u062F\u06CC\u0642\u06CC.apk");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${asciiApkName}"; filename*=UTF-8''${utf8ApkName}`
    );
    res.sendFile(apkPath);
  };
  app.get("/downloads/shajareh-sediqi-signed.apk", serveSignedApk);
  app.get("/downloads/shajareh-sediqi-signed-:version.apk", serveSignedApk);
  app.get("/api/download-signed-apk", serveSignedApk);
  app.get("/sitemap.xml", (req, res) => {
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    const baseUrl = getBaseUrl(req);
    const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    const seoMembers = loadSeoMembers(cachedCloudSnapshot);
    const publicMemberIds = Object.keys(seoMembers).filter(
      (id) => !isServerMemberProtectedFemale(seoMembers[id], seoMembers)
    );
    const staticUrls = [
      { loc: `${baseUrl}/`, changefreq: "daily", priority: "1.0" },
      { loc: `${baseUrl}/?tab=about`, changefreq: "weekly", priority: "0.9" },
      { loc: `${baseUrl}/?tab=reports`, changefreq: "weekly", priority: "0.8" }
    ];
    let urlsXml = staticUrls.map(
      (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>
`
    ).join("");
    const seoPrivacyCheck = (m) => isServerMemberProtectedFemale(m, seoMembers);
    publicMemberIds.forEach((id) => {
      const slug = buildMemberSlug(seoMembers[id], seoMembers, seoPrivacyCheck);
      urlsXml += `  <url>
    <loc>${escapeXml(`${baseUrl}/?member=${encodeURIComponent(slug)}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
`;
    });
    const adsVisEnabled = cachedCloudSnapshot?.featuresVisibility?.showCommunityAds !== false;
    const adsSeoEnabled = cachedCloudSnapshot?.communityAdsSettings?.enableGoogleSeo !== false;
    if (adsVisEnabled && adsSeoEnabled) {
      urlsXml += `  <url>
    <loc>${escapeXml(`${baseUrl}/ads`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.85</priority>
  </url>
`;
      const publicAds = Array.isArray(cachedCloudSnapshot?.communityAds) ? cachedCloudSnapshot.communityAds.filter(
        (a) => a && a.id && a.status === "active" && a.allowGoogleIndexing !== false
      ) : [];
      publicAds.forEach((ad) => {
        urlsXml += `  <url>
    <loc>${escapeXml(`${baseUrl}/ads/${encodeURIComponent(String(ad.id))}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.75</priority>
  </url>
`;
      });
    }
    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}</urlset>`;
    res.send(sitemap);
  });
  app.get("/robots.txt", (req, res) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    const baseUrl = getBaseUrl(req);
    res.send(`User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${baseUrl}/sitemap.xml
`);
  });
  app.disable("x-powered-by");
  const rateLimitBuckets = /* @__PURE__ */ new Map();
  const getClientIp = (req) => {
    const fwd = String(req.get("x-forwarded-for") || "").split(",")[0].trim();
    return (fwd || req.socket?.remoteAddress || "unknown").slice(0, 64);
  };
  const checkRateLimit = (bucket, key, maxRequests, windowMs) => {
    const now = Date.now();
    const mapKey = `${bucket}:${key}`;
    const prev = rateLimitBuckets.get(mapKey) || [];
    const active = prev.filter((ts) => now - ts < windowMs);
    if (active.length >= maxRequests) {
      rateLimitBuckets.set(mapKey, active);
      return false;
    }
    active.push(now);
    rateLimitBuckets.set(mapKey, active);
    if (rateLimitBuckets.size > 4e3) {
      for (const [k, list] of rateLimitBuckets) {
        const fresh = list.filter((ts) => now - ts < windowMs);
        if (fresh.length === 0) rateLimitBuckets.delete(k);
        else rateLimitBuckets.set(k, fresh);
      }
    }
    return true;
  };
  const isSafePublicWebhookUrl = (rawUrl) => {
    try {
      const parsed = new URL(String(rawUrl || "").trim());
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
      const host = parsed.hostname.toLowerCase();
      if (!host) return false;
      if (host === "localhost" || host === "0.0.0.0" || host === "::1" || host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.") || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };
  const getBearerClaims = (req) => {
    const authHeader = String(req.get("authorization") || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    return bearer ? verifyScopedToken(bearer) : null;
  };
  const requireSuperAdminReq = (req) => {
    const claims = getBearerClaims(req);
    return Boolean((claims?.scope === "admin" || claims?.scope === "super") && claims?.role === "super");
  };
  const requireAdminReq = (req) => {
    const claims = getBearerClaims(req);
    return Boolean(
      (claims?.scope === "admin" || claims?.scope === "super" || claims?.scope === "editor") && (claims?.role === "super" || claims?.role === "editor")
    );
  };
  app.use(import_express.default.json({ limit: "25mb" }));
  app.use(import_express.default.urlencoded({ extended: true, limit: "25mb" }));
  const SENSITIVE_API_PREFIXES = [
    "/auth/",
    "/chat/",
    "/charity/auth/",
    "/host-package/",
    "/analytics/reset",
    "/test-webhook"
  ];
  app.use("/api", (req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    const isSensitive = SENSITIVE_API_PREFIXES.some((p) => req.path.startsWith(p)) || req.path === "/twa-config" && req.method === "POST";
    const origin = String(req.get("origin") || "");
    const rawForwardedHost = String(req.get("x-forwarded-host") || req.get("host") || "");
    const reqHost = rawForwardedHost.split(",")[0].trim().toLowerCase();
    let appUrlHost = "";
    try {
      if (process.env.APP_URL) appUrlHost = new URL(process.env.APP_URL).host.toLowerCase();
    } catch {
      appUrlHost = "";
    }
    if (isSensitive) {
      if (origin) {
        try {
          const originHost = new URL(origin).host.toLowerCase();
          if (originHost === reqHost || appUrlHost && originHost === appUrlHost) {
            res.setHeader("Access-Control-Allow-Origin", origin);
            res.setHeader("Vary", "Origin");
          }
        } catch {
        }
      }
    } else {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Cache-Control, Pragma, X-Requested-With, Range, Authorization");
    res.setHeader("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, Content-Length, Content-Disposition");
    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }
    if (!checkRateLimit("api_global", getClientIp(req), 220, 6e4)) {
      return res.status(429).json({ ok: false, error: "\u062A\u0639\u062F\u0627\u062F \u062F\u0631\u062E\u0648\u0627\u0633\u062A\u200C\u0647\u0627 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06A9\u0645\u06CC \u0635\u0628\u0631 \u06A9\u0646\u06CC\u062F." });
    }
    next();
  });
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader("Permissions-Policy", "geolocation=(self), microphone=(self), camera=(self)");
    if (String(req.get("x-forwarded-proto") || "").toLowerCase() === "https") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  });
  app.get("/api/health", (req, res) => {
    setNoCacheHeaders(res);
    res.json({ status: "ok", version: APP_VERSION, buildTimestamp: BUILD_TIMESTAMP, timestamp: (/* @__PURE__ */ new Date()).toISOString() });
  });
  app.get("/api/share-card", async (req, res) => {
    try {
      const cardType = typeof req.query.type === "string" ? req.query.type.trim().toLowerCase() : "home";
      const targetId = typeof req.query.id === "string" ? req.query.id.trim().slice(0, 120) : "";
      const snapshot = cachedCloudSnapshot;
      const xmlEsc = (val) => String(val || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").slice(0, 120);
      let kicker = "\u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646";
      let headline = "\u062F\u0631\u062E\u062A\u0648\u0627\u0631\u0647 \u0648 \u0646\u0633\u0628\u200C\u0646\u0627\u0645\u0647 \u0645\u0634\u0627\u06CC\u062E \u06A9\u0627\u0631\u06CC\u0627\u0646";
      let subline = "\u0645\u0634\u0627\u0647\u062F\u0647 \u0622\u0646\u0644\u0627\u06CC\u0646 \u0646\u0633\u0644\u200C\u0647\u0627\u060C \u0632\u0646\u062F\u06AF\u06CC\u0646\u0627\u0645\u0647 \u0628\u0632\u0631\u06AF\u0627\u0646 \u0648 \u0622\u0631\u0634\u06CC\u0648 \u0627\u0633\u0646\u0627\u062F \u062E\u0627\u0646\u062F\u0627\u0646";
      let footerMeta = "mashayekhkarian.ir";
      if (cardType === "member" && targetId) {
        const members = loadSeoMembers(snapshot);
        const privacyCheck = (m) => isServerMemberProtectedFemale(m, members);
        const resolvedId = resolveMemberIdFromParam(targetId, members, privacyCheck);
        const member = resolvedId ? members[resolvedId] : void 0;
        if (member) {
          const isLocked = privacyCheck(member);
          const fullName = isLocked ? "\u0648\u0627\u0644\u062F\u0647 \u0645\u062D\u062A\u0631\u0645\u0647 (\u0646\u0627\u0645 \u0645\u062D\u0641\u0648\u0638)" : `${String(member.firstName || "").trim()} ${String(member.lastName || "").trim()}`.trim() || "\u0639\u0636\u0648 \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC";
          const father = member.fatherId ? members[member.fatherId] : null;
          const fatherLine = father && !isServerMemberProtectedFemale(father, members) ? `\u0641\u0631\u0632\u0646\u062F ${String(father.firstName || "").trim()}` : "\u0633\u0631\u0634\u0627\u062E\u0647 \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC";
          kicker = "\u067E\u0631\u0648\u0641\u0627\u06CC\u0644 \u0646\u0633\u0628\u200C\u0646\u0627\u0645\u0647 \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC";
          headline = fullName;
          subline = `${fatherLine} \xB7 ${member.isDeceased ? "\u0645\u0631\u062D\u0648\u0645" : "\u062F\u0631 \u0642\u06CC\u062F \u062D\u06CC\u0627\u062A"}`;
        }
      } else if (cardType === "ad" && targetId && Array.isArray(snapshot?.communityAds)) {
        const ad = snapshot.communityAds.find((a) => String(a?.id || "") === targetId);
        if (ad) {
          kicker = "\u062A\u0628\u0644\u06CC\u063A\u0627\u062A \u0634\u0645\u0627 \xB7 \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646";
          headline = String(ad.title || "\u0622\u06AF\u0647\u06CC \u0648\u06CC\u0698\u0647");
          subline = [ad.advertiserName, ad.category, ad.city].filter(Boolean).join(" \xB7 ") || "\u0645\u0639\u0631\u0641\u06CC \u06A9\u0633\u0628\u200C\u0648\u06A9\u0627\u0631 \u0648 \u062E\u062F\u0645\u0627\u062A";
        }
      } else {
        const members = loadSeoMembers(snapshot);
        const count = Object.keys(members).length;
        if (count > 0) {
          footerMeta = `\u062B\u0628\u062A ${count} \u0639\u0636\u0648 \u062F\u0631 \u062F\u0631\u062E\u062A\u0648\u0627\u0631\u0647 \u0622\u0646\u0644\u0627\u06CC\u0646`;
        }
      }
      const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F2A1F"/>
      <stop offset="55%" stop-color="#1B4332"/>
      <stop offset="100%" stop-color="#112A1F"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#B6874C"/>
      <stop offset="50%" stop-color="#E6C37A"/>
      <stop offset="100%" stop-color="#B6874C"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="36" y="36" width="1128" height="558" rx="28" fill="none" stroke="url(#gold)" stroke-width="2" stroke-opacity="0.72"/>
  <rect x="52" y="52" width="1096" height="526" rx="20" fill="none" stroke="#E6C37A" stroke-width="1" stroke-opacity="0.28"/>
  <text x="1080" y="165" text-anchor="end" direction="rtl" fill="#E6C37A" font-family="Vazirmatn, Tahoma, Arial, sans-serif" font-size="26" font-weight="600">${xmlEsc(kicker)}</text>
  <text x="1080" y="295" text-anchor="end" direction="rtl" fill="#FFFDF7" font-family="Vazirmatn, Tahoma, Arial, sans-serif" font-size="60" font-weight="800">${xmlEsc(headline)}</text>
  <text x="1080" y="370" text-anchor="end" direction="rtl" fill="#D5E3DC" font-family="Vazirmatn, Tahoma, Arial, sans-serif" font-size="30" font-weight="400">${xmlEsc(subline)}</text>
  <line x1="120" y1="470" x2="1080" y2="470" stroke="#E6C37A" stroke-opacity="0.32" stroke-width="1.5"/>
  <text x="1080" y="522" text-anchor="end" direction="rtl" fill="#E6C37A" font-family="Vazirmatn, Tahoma, Arial, sans-serif" font-size="24" font-weight="500">${xmlEsc(footerMeta)}</text>
</svg>`;
      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=1800");
      res.send(svg);
    } catch {
      res.status(500).end();
    }
  });
  const ensureServerDataRevision = async () => {
    if (serverDataRevision && serverSettingsRevision) return serverDataRevision;
    if (cachedCloudSnapshot?.dataRevision && !serverDataRevision) {
      serverDataRevision = String(cachedCloudSnapshot.dataRevision);
    }
    if (cachedCloudSnapshot?.settings?.dataRevision && !serverDataRevision) {
      serverDataRevision = String(cachedCloudSnapshot.settings.dataRevision);
      persistDataRevision();
    }
    if (cachedCloudSnapshot?.settingsRevision && !serverSettingsRevision) {
      serverSettingsRevision = String(cachedCloudSnapshot.settingsRevision);
    }
    if (cachedCloudSnapshot?.settings?.settingsRevision && !serverSettingsRevision) {
      serverSettingsRevision = String(cachedCloudSnapshot.settings.settingsRevision);
      persistDataRevision();
    }
    if (serverDataRevision && serverSettingsRevision) return serverDataRevision;
    if (inFlightRevisionSeedPromise) {
      return inFlightRevisionSeedPromise;
    }
    const now = Date.now();
    if (fbConfig && now >= readQuotaCooldownUntil && now - lastRevisionSeedAttemptAt > 6e4) {
      lastRevisionSeedAttemptAt = now;
      inFlightRevisionSeedPromise = (async () => {
        try {
          const settingsDoc = await firestoreGetDoc("app_settings", "global");
          if (settingsDoc) {
            if (!serverDataRevision && typeof settingsDoc.dataRevision === "string" && settingsDoc.dataRevision.trim()) {
              serverDataRevision = settingsDoc.dataRevision.trim();
              serverDataUpdatedAt = String(settingsDoc.dataUpdatedAt || settingsDoc.updatedAt || "");
            }
            if (!serverSettingsRevision && typeof settingsDoc.settingsRevision === "string" && settingsDoc.settingsRevision.trim()) {
              serverSettingsRevision = settingsDoc.settingsRevision.trim();
              serverSettingsUpdatedAt = String(settingsDoc.settingsUpdatedAt || settingsDoc.updatedAt || "");
            }
          }
        } catch {
        }
        if (!serverDataRevision) {
          serverDataRevision = `rev_${BUILD_TIMESTAMP}`;
        }
        if (!serverSettingsRevision) {
          serverSettingsRevision = `srev_${BUILD_TIMESTAMP}`;
        }
        persistDataRevision();
        return serverDataRevision;
      })().finally(() => {
        inFlightRevisionSeedPromise = null;
      });
      return inFlightRevisionSeedPromise;
    }
    if (!serverDataRevision) serverDataRevision = `rev_${BUILD_TIMESTAMP}`;
    if (!serverSettingsRevision) serverSettingsRevision = `srev_${BUILD_TIMESTAMP}`;
    return serverDataRevision;
  };
  app.get("/api/app-version", async (req, res) => {
    setNoCacheHeaders(res);
    const dataRevision = await ensureServerDataRevision();
    const settingsRevision = serverSettingsRevision || `srev_${BUILD_TIMESTAMP}`;
    res.json({
      version: APP_VERSION,
      buildTimestamp: BUILD_TIMESTAMP,
      dataRevision,
      settingsRevision,
      dataUpdatedAt: serverDataUpdatedAt || null,
      settingsUpdatedAt: serverSettingsUpdatedAt || null,
      serverTime: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.post("/api/cloud/bump-revision", (req, res) => {
    setNoCacheHeaders(res);
    const reason = String(req.body?.reason || "direct_client_write").slice(0, 80);
    if (reason === "submit_proposal" || reason === "reject_proposal") {
      cachedProposalsList = null;
      cachedProposalsAt = 0;
      cachedPendingProposals = null;
      cachedPendingProposalsAt = 0;
      return res.json({
        ok: true,
        dataRevision: serverDataRevision || `rev_${BUILD_TIMESTAMP}`,
        settingsRevision: serverSettingsRevision || `srev_${BUILD_TIMESTAMP}`,
        dataUpdatedAt: serverDataUpdatedAt || null,
        settingsUpdatedAt: serverSettingsUpdatedAt || null,
        serverTime: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    cachedCloudSnapshot = null;
    cachedCloudSnapshotAt = 0;
    if (reason === "save_settings" || reason === "save_features_visibility") {
      twaConfigCache.updatedAt = 0;
      const nextSettingsRev = bumpServerSettingsRevision(reason, true);
      return res.json({
        ok: true,
        dataRevision: serverDataRevision || `rev_${BUILD_TIMESTAMP}`,
        settingsRevision: nextSettingsRev,
        dataUpdatedAt: serverDataUpdatedAt || null,
        settingsUpdatedAt: serverSettingsUpdatedAt,
        serverTime: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    if (reason === "approve_proposal") {
      cachedProposalsList = null;
      cachedProposalsAt = 0;
      cachedPendingProposals = null;
      cachedPendingProposalsAt = 0;
    }
    const nextRev = bumpServerDataRevision(reason, true);
    res.json({
      ok: true,
      dataRevision: nextRev,
      settingsRevision: serverSettingsRevision || `srev_${BUILD_TIMESTAMP}`,
      dataUpdatedAt: serverDataUpdatedAt,
      settingsUpdatedAt: serverSettingsUpdatedAt || null,
      serverTime: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  const VIDEO_UPLOADS_DIR = import_path.default.join(process.cwd(), "uploads", "videos");
  try {
    import_fs.default.mkdirSync(VIDEO_UPLOADS_DIR, { recursive: true });
  } catch (e) {
    console.warn("[Video Host Storage] Could not create uploads/videos directory:", e);
  }
  const ALLOWED_VIDEO_MIME_MAP = {
    mp4: "video/mp4",
    m4v: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
    ogv: "video/ogg",
    ogg: "video/ogg",
    mkv: "video/x-matroska",
    avi: "video/x-msvideo",
    "3gp": "video/3gpp",
    flv: "video/x-flv",
    wmv: "video/x-ms-wmv",
    ts: "video/mp2t",
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    wav: "audio/wav",
    aac: "audio/aac",
    opus: "audio/opus",
    flac: "audio/flac",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif"
  };
  const sanitizeVideoId = (raw) => {
    const val = String(raw || "").trim();
    return /^[a-zA-Z0-9_-]{4,80}$/.test(val) ? val : "";
  };
  const sanitizeVideoExt = (raw) => {
    const cleaned = String(raw || "").trim().toLowerCase().replace(/^\./, "");
    return ALLOWED_VIDEO_MIME_MAP[cleaned] ? cleaned : "mp4";
  };
  const sanitizeVideoFileName = (raw) => {
    const val = import_path.default.basename(String(raw || "").trim());
    const match = val.match(/^([a-zA-Z0-9_-]{4,80})\.([a-z0-9]{2,5})$/);
    if (!match) return null;
    const ext = match[2].toLowerCase();
    if (!ALLOWED_VIDEO_MIME_MAP[ext]) return null;
    return { fileName: val, ext };
  };
  const inFlightVideoRestores = /* @__PURE__ */ new Map();
  const syncVideoFileToFirestoreChunks = async (fileName, filePath, mimeType, totalBytes) => {
    if (!fbConfig || totalBytes > 10 * 1024 * 1024) return;
    if (Date.now() < writeQuotaCooldownUntil) return;
    try {
      const fileBuf = await import_fs.default.promises.readFile(filePath);
      const b64 = fileBuf.toString("base64");
      const CHUNK_LEN = 58e4;
      const chunks = [];
      for (let i = 0; i < b64.length; i += CHUNK_LEN) {
        chunks.push(b64.slice(i, i + CHUNK_LEN));
      }
      if (chunks.length > 0) {
        const chunkWrites = chunks.map((chunkStr, idx) => ({
          update: {
            name: `${FB_DOC_BASE_PATH}/video_chunks/${encodeURIComponent(`${fileName}_chunk_${idx}`)}`,
            fields: plainObjectToFirestoreFields({ fileName, index: idx, data: chunkStr })
          }
        }));
        for (let i = 0; i < chunkWrites.length; i += 8) {
          await firestoreCommitWrites(chunkWrites.slice(i, i + 8));
        }
      }
      await firestoreSetDoc(
        "video_assets",
        fileName,
        {
          fileName,
          mimeType,
          size: totalBytes,
          chunkCount: chunks.length,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        },
        false
      );
    } catch (err) {
      if (err?.quotaExceeded) {
        writeQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
      }
      console.warn("[Video Host Cloud Sync] Non-fatal backup error (video remains saved on host):", err?.message || err);
    }
  };
  const restoreVideoFromFirestoreChunks = async (fileName, targetPath) => {
    if (!fbConfig || Date.now() < readQuotaCooldownUntil) return false;
    const existingPromise = inFlightVideoRestores.get(fileName);
    if (existingPromise) return existingPromise;
    const job = (async () => {
      try {
        const asset = await firestoreGetDoc("video_assets", fileName);
        if (!asset || typeof asset.chunkCount !== "number" || asset.chunkCount <= 0) {
          return false;
        }
        const chunkDocs = await Promise.all(
          Array.from(
            { length: asset.chunkCount },
            (_, idx) => firestoreGetDoc("video_chunks", `${fileName}_chunk_${idx}`)
          )
        );
        const parts = chunkDocs.map((d) => d && typeof d.data === "string" ? d.data : "");
        if (parts.some((p) => !p)) return false;
        const fullBuf = Buffer.from(parts.join(""), "base64");
        await import_fs.default.promises.mkdir(import_path.default.dirname(targetPath), { recursive: true });
        await import_fs.default.promises.writeFile(targetPath, fullBuf);
        if (typeof asset.mimeType === "string" && asset.mimeType) {
          await import_fs.default.promises.writeFile(
            `${targetPath}.meta.json`,
            JSON.stringify({ mimeType: asset.mimeType, size: fullBuf.length, restoredAt: (/* @__PURE__ */ new Date()).toISOString() })
          ).catch(() => {
          });
        }
        return true;
      } catch (err) {
        if (err?.quotaExceeded) {
          readQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        }
        return false;
      } finally {
        inFlightVideoRestores.delete(fileName);
      }
    })();
    inFlightVideoRestores.set(fileName, job);
    return job;
  };
  app.post(
    "/api/videos/upload-chunk",
    import_express.default.raw({ type: "*/*", limit: "8mb" }),
    async (req, res) => {
      setNoCacheHeaders(res);
      try {
        const uploadId = sanitizeVideoId(req.query.uploadId);
        const ext = sanitizeVideoExt(req.query.ext);
        const chunkIndex = parseInt(String(req.query.chunkIndex ?? "-1"), 10);
        const totalChunks = parseInt(String(req.query.totalChunks ?? "0"), 10);
        if (!uploadId) {
          return res.status(400).json({ ok: false, error: "\u0634\u0646\u0627\u0633\u0647 \u0622\u067E\u0644\u0648\u062F \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
        }
        if (!Number.isInteger(chunkIndex) || !Number.isInteger(totalChunks) || chunkIndex < 0 || totalChunks < 1 || chunkIndex >= totalChunks || totalChunks > 45) {
          return res.status(400).json({ ok: false, error: "\u0634\u0645\u0627\u0631\u0647 \u0628\u062E\u0634 \u0648\u06CC\u062F\u06CC\u0648 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u06CC\u0627 \u062D\u062C\u0645 \u0641\u0627\u06CC\u0644 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A." });
        }
        const chunkBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
        if (!chunkBuf || chunkBuf.length === 0) {
          return res.status(400).json({ ok: false, error: "\u0628\u062E\u0634 \u0627\u0631\u0633\u0627\u0644\u06CC \u062E\u0627\u0644\u06CC \u0627\u0633\u062A." });
        }
        await import_fs.default.promises.mkdir(VIDEO_UPLOADS_DIR, { recursive: true });
        const partPath = import_path.default.join(VIDEO_UPLOADS_DIR, `${uploadId}.${ext}.part`);
        if (chunkIndex === 0) {
          await import_fs.default.promises.writeFile(partPath, chunkBuf);
        } else {
          await import_fs.default.promises.appendFile(partPath, chunkBuf);
        }
        return res.json({
          ok: true,
          uploadId,
          chunkIndex,
          receivedBytes: chunkBuf.length
        });
      } catch (e) {
        console.error("[Video Upload Chunk Error]:", e);
        return res.status(500).json({ ok: false, error: e?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0630\u062E\u06CC\u0631\u0647 \u0642\u0637\u0639\u0647 \u0648\u06CC\u062F\u06CC\u0648 \u0631\u0648\u06CC \u0647\u0627\u0633\u062A." });
      }
    }
  );
  app.post("/api/videos/upload-complete", async (req, res) => {
    setNoCacheHeaders(res);
    try {
      const uploadId = sanitizeVideoId(req.body?.uploadId);
      const ext = sanitizeVideoExt(req.body?.ext);
      const rawMime = typeof req.body?.mimeType === "string" ? req.body.mimeType.trim() : "";
      if (!uploadId) {
        return res.status(400).json({ ok: false, error: "\u0634\u0646\u0627\u0633\u0647 \u0622\u067E\u0644\u0648\u062F \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      const fileName = `${uploadId}.${ext}`;
      const partPath = import_path.default.join(VIDEO_UPLOADS_DIR, `${fileName}.part`);
      const finalPath = import_path.default.join(VIDEO_UPLOADS_DIR, fileName);
      if (!import_fs.default.existsSync(partPath)) {
        return res.status(404).json({ ok: false, error: "\u0641\u0627\u06CC\u0644 \u0645\u0648\u0642\u062A \u0648\u06CC\u062F\u06CC\u0648 \u0631\u0648\u06CC \u0647\u0627\u0633\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      }
      await import_fs.default.promises.rename(partPath, finalPath);
      const stat = await import_fs.default.promises.stat(finalPath);
      const resolvedMime = rawMime && (rawMime.startsWith("video/") || rawMime.startsWith("audio/") || rawMime.startsWith("image/")) ? rawMime : ALLOWED_VIDEO_MIME_MAP[ext] || "video/mp4";
      await import_fs.default.promises.writeFile(
        `${finalPath}.meta.json`,
        JSON.stringify({
          fileName,
          mimeType: resolvedMime,
          size: stat.size,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        })
      ).catch(() => {
      });
      void syncVideoFileToFirestoreChunks(fileName, finalPath, resolvedMime, stat.size);
      return res.json({
        ok: true,
        url: `/api/videos/${fileName}`,
        fileName,
        size: stat.size,
        mimeType: resolvedMime
      });
    } catch (e) {
      console.error("[Video Upload Complete Error]:", e);
      return res.status(500).json({ ok: false, error: e?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0646\u0647\u0627\u06CC\u06CC\u200C\u0633\u0627\u0632\u06CC \u0630\u062E\u06CC\u0631\u0647 \u0648\u06CC\u062F\u06CC\u0648." });
    }
  });
  app.get("/api/videos/:fileName", async (req, res) => {
    try {
      const parsed = sanitizeVideoFileName(req.params.fileName);
      if (!parsed) {
        return res.status(400).json({ ok: false, error: "\u0646\u0627\u0645 \u0641\u0627\u06CC\u0644 \u0648\u06CC\u062F\u06CC\u0648 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      const { fileName, ext } = parsed;
      const filePath = import_path.default.join(VIDEO_UPLOADS_DIR, fileName);
      if (!import_fs.default.existsSync(filePath)) {
        const restored = await restoreVideoFromFirestoreChunks(fileName, filePath);
        if (!restored || !import_fs.default.existsSync(filePath)) {
          return res.status(404).json({ ok: false, error: "\u0641\u0627\u06CC\u0644 \u0648\u06CC\u062F\u06CC\u0648 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
        }
      }
      let mimeType = ALLOWED_VIDEO_MIME_MAP[ext] || "video/mp4";
      try {
        const metaPath = `${filePath}.meta.json`;
        if (import_fs.default.existsSync(metaPath)) {
          const meta = JSON.parse(import_fs.default.readFileSync(metaPath, "utf-8"));
          if (typeof meta?.mimeType === "string" && (meta.mimeType.startsWith("video/") || meta.mimeType.startsWith("audio/") || meta.mimeType.startsWith("image/"))) {
            mimeType = meta.mimeType;
          }
        }
      } catch {
      }
      const stat = await import_fs.default.promises.stat(filePath);
      const totalSize = stat.size;
      const rangeHeader = req.headers.range;
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Access-Control-Allow-Origin", "*");
      if (rangeHeader && /^bytes=/i.test(rangeHeader)) {
        const parts = rangeHeader.replace(/^bytes=/i, "").split("-");
        const start = parts[0] ? parseInt(parts[0], 10) : 0;
        const end = parts[1] ? Math.min(parseInt(parts[1], 10), totalSize - 1) : totalSize - 1;
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
          res.setHeader("Content-Range", `bytes */${totalSize}`);
          return res.status(416).end();
        }
        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
        res.setHeader("Content-Length", String(chunkSize));
        if (req.method === "HEAD") {
          return res.end();
        }
        const stream2 = import_fs.default.createReadStream(filePath, { start, end });
        stream2.on("error", () => {
          if (!res.headersSent) res.status(500).end();
        });
        return stream2.pipe(res);
      }
      res.status(200);
      res.setHeader("Content-Length", String(totalSize));
      if (req.method === "HEAD") {
        return res.end();
      }
      const stream = import_fs.default.createReadStream(filePath);
      stream.on("error", () => {
        if (!res.headersSent) res.status(500).end();
      });
      return stream.pipe(res);
    } catch (e) {
      console.error("[Video Stream Error]:", e);
      if (!res.headersSent) {
        return res.status(500).json({ ok: false, error: "\u062E\u0637\u0627 \u062F\u0631 \u067E\u062E\u0634 \u0648\u06CC\u062F\u06CC\u0648 \u0627\u0632 \u0647\u0627\u0633\u062A." });
      }
    }
  });
  const ANALYTICS_DIR = import_path.default.join(process.cwd(), "uploads", "analytics");
  const ANALYTICS_FILE = import_path.default.join(ANALYTICS_DIR, "visits.json");
  const ANALYTICS_SCHEMA_VERSION = 2;
  const getTehranDateKeys = (date = /* @__PURE__ */ new Date()) => {
    try {
      const formatted = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Tehran",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(date);
      if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
        return {
          dateKey: formatted,
          monthKey: formatted.slice(0, 7),
          yearKey: formatted.slice(0, 4)
        };
      }
    } catch {
    }
    const tehranMs = date.getTime() + 3.5 * 3600 * 1e3;
    const d = new Date(tehranMs);
    const y = String(d.getUTCFullYear());
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return { dateKey: `${y}-${m}-${day}`, monthKey: `${y}-${m}`, yearKey: y };
  };
  const createEmptyAnalyticsState = () => ({
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    trackingStartedAt: (/* @__PURE__ */ new Date()).toISOString(),
    totalVisits: 0,
    totalUniqueVisitors: 0,
    lastVisitTime: "",
    dailyMap: {},
    monthlyMap: {},
    yearlyMap: {},
    recentLogs: [],
    knownVisitorHashes: [],
    recentSessionCooldowns: {}
  });
  let analyticsState = null;
  let knownVisitorHashSet = /* @__PURE__ */ new Set();
  let analyticsLoadPromise = null;
  let analyticsCloudSyncTimer = null;
  let lastAnalyticsCloudRefreshAt = 0;
  const ANALYTICS_CLOUD_REFRESH_TTL_MS = 15e3;
  const sanitizeNumericMap = (raw, keyPattern) => {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const [k, v] of Object.entries(raw)) {
      if (keyPattern.test(k)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) {
          out[k] = Math.floor(n);
        }
      }
    }
    return out;
  };
  const sanitizeAnalyticsLogs = (raw) => {
    if (!Array.isArray(raw)) return [];
    return raw.filter((item) => item && typeof item === "object" && typeof item.timestamp === "number").slice(0, 30).map((item) => ({
      id: String(item.id || `log_${item.timestamp}`),
      timestamp: Number(item.timestamp),
      dateStr: String(item.dateStr || ""),
      deviceType: String(item.deviceType || "\u062F\u0633\u06A9\u062A\u0627\u067E").slice(0, 24),
      browser: String(item.browser || "\u0645\u0631\u0648\u0631\u06AF\u0631 \u0648\u0628").slice(0, 40)
    }));
  };
  const persistAnalyticsToDisk = async (state) => {
    try {
      await import_fs.default.promises.mkdir(ANALYTICS_DIR, { recursive: true });
      const tmpPath = `${ANALYTICS_FILE}.tmp`;
      await import_fs.default.promises.writeFile(tmpPath, JSON.stringify(state), "utf-8");
      await import_fs.default.promises.rename(tmpPath, ANALYTICS_FILE);
    } catch (e) {
      console.warn("[Analytics Disk Persist Warning]:", e);
    }
  };
  const mergeRemoteAnalyticsIntoState = (state, remoteSummary, remoteHashes = []) => {
    if (!remoteSummary || Number(remoteSummary.schemaVersion) < ANALYTICS_SCHEMA_VERSION) {
      return false;
    }
    const remoteStarted = typeof remoteSummary.trackingStartedAt === "string" ? remoteSummary.trackingStartedAt : "";
    const remoteTotal = Math.max(0, Math.floor(Number(remoteSummary.totalVisits) || 0));
    if (remoteStarted && state.trackingStartedAt && remoteStarted > state.trackingStartedAt && remoteTotal === 0 && state.totalVisits > 0) {
      state.trackingStartedAt = remoteStarted;
      state.totalVisits = 0;
      state.totalUniqueVisitors = 0;
      state.lastVisitTime = "";
      state.dailyMap = {};
      state.monthlyMap = {};
      state.yearlyMap = {};
      state.recentLogs = [];
      state.knownVisitorHashes = [];
      knownVisitorHashSet = /* @__PURE__ */ new Set();
      return true;
    }
    let changed = false;
    const remoteDaily = sanitizeNumericMap(remoteSummary.dailyMap, /^\d{4}-\d{2}-\d{2}$/);
    const remoteMonthly = sanitizeNumericMap(remoteSummary.monthlyMap, /^\d{4}-\d{2}$/);
    const remoteYearly = sanitizeNumericMap(remoteSummary.yearlyMap, /^\d{4}$/);
    for (const [k, v] of Object.entries(remoteDaily)) {
      if (v > (state.dailyMap[k] || 0)) {
        state.dailyMap[k] = v;
        changed = true;
      }
    }
    for (const [k, v] of Object.entries(remoteMonthly)) {
      if (v > (state.monthlyMap[k] || 0)) {
        state.monthlyMap[k] = v;
        changed = true;
      }
    }
    for (const [k, v] of Object.entries(remoteYearly)) {
      if (v > (state.yearlyMap[k] || 0)) {
        state.yearlyMap[k] = v;
        changed = true;
      }
    }
    const remoteUnique = Math.max(0, Math.floor(Number(remoteSummary.totalUniqueVisitors) || 0));
    if (remoteTotal > state.totalVisits) {
      state.totalVisits = remoteTotal;
      changed = true;
    }
    if (remoteUnique > state.totalUniqueVisitors) {
      state.totalUniqueVisitors = remoteUnique;
      changed = true;
    }
    const remoteLast = typeof remoteSummary.lastVisitTime === "string" ? remoteSummary.lastVisitTime : "";
    if (remoteLast && (!state.lastVisitTime || remoteLast > state.lastVisitTime)) {
      state.lastVisitTime = remoteLast;
      changed = true;
    }
    const remoteLogs = sanitizeAnalyticsLogs(remoteSummary.recentLogs);
    if (remoteLogs.length > 0) {
      const logMap = /* @__PURE__ */ new Map();
      for (const l of [...state.recentLogs, ...remoteLogs]) {
        if (!logMap.has(l.id)) logMap.set(l.id, l);
      }
      const mergedLogs = Array.from(logMap.values()).sort((a, b) => b.timestamp - a.timestamp).slice(0, 30);
      if (mergedLogs.length !== state.recentLogs.length || mergedLogs[0]?.id !== state.recentLogs[0]?.id) {
        state.recentLogs = mergedLogs;
        changed = true;
      }
    }
    if (remoteHashes.length > 0) {
      for (const h of remoteHashes) {
        if (typeof h === "string" && !knownVisitorHashSet.has(h)) {
          knownVisitorHashSet.add(h);
          state.knownVisitorHashes.push(h);
          changed = true;
        }
      }
      if (state.knownVisitorHashes.length > 1e4) {
        state.knownVisitorHashes = state.knownVisitorHashes.slice(-1e4);
        knownVisitorHashSet = new Set(state.knownVisitorHashes);
      }
    }
    return changed;
  };
  const refreshAnalyticsFromFirestoreIfNeeded = async (state, force = false) => {
    if (!fbConfig || Date.now() < readQuotaCooldownUntil) return;
    if (!force && Date.now() - lastAnalyticsCloudRefreshAt < ANALYTICS_CLOUD_REFRESH_TTL_MS) return;
    try {
      lastAnalyticsCloudRefreshAt = Date.now();
      const remoteSummary = await firestoreGetDoc("analytics_visits", "summary");
      if (remoteSummary && Number(remoteSummary.schemaVersion) >= ANALYTICS_SCHEMA_VERSION) {
        let remoteHashes = [];
        if (Number(remoteSummary.totalVisits || 0) > state.totalVisits) {
          const idxDoc = await firestoreGetDoc("analytics_visits", "visitor_index").catch(() => null);
          if (Array.isArray(idxDoc?.hashes)) {
            remoteHashes = idxDoc.hashes;
          }
        }
        const changed = mergeRemoteAnalyticsIntoState(state, remoteSummary, remoteHashes);
        if (changed) {
          await persistAnalyticsToDisk(state);
        }
      }
    } catch (err) {
      if (err?.quotaExceeded) {
        readQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
      }
    }
  };
  const syncAnalyticsToFirestore = async (state, skipPreMerge = false) => {
    if (!fbConfig || Date.now() < writeQuotaCooldownUntil) return;
    try {
      if (!skipPreMerge) {
        await refreshAnalyticsFromFirestoreIfNeeded(state, false);
      }
      const dailyEntries = Object.entries(state.dailyMap || {}).sort(([a], [b]) => b.localeCompare(a)).slice(0, 120);
      const compactDailyMap = {};
      for (const [k, v] of dailyEntries) {
        compactDailyMap[k] = v;
      }
      await firestoreSetDoc(
        "analytics_visits",
        "summary",
        {
          schemaVersion: ANALYTICS_SCHEMA_VERSION,
          trackingStartedAt: state.trackingStartedAt,
          totalVisits: state.totalVisits,
          totalUniqueVisitors: state.totalUniqueVisitors,
          lastVisitTime: state.lastVisitTime,
          dailyMap: compactDailyMap,
          monthlyMap: state.monthlyMap,
          yearlyMap: state.yearlyMap,
          recentLogs: state.recentLogs.slice(0, 30)
        },
        false
      );
      await firestoreSetDoc(
        "analytics_visits",
        "visitor_index",
        {
          hashes: state.knownVisitorHashes.slice(-3e3),
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        },
        false
      );
      lastAnalyticsCloudRefreshAt = Date.now();
    } catch (err) {
      if (err?.quotaExceeded) {
        writeQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
      }
      console.warn("[Analytics Cloud Sync Warning]:", err?.message || err);
    }
  };
  const scheduleAnalyticsCloudSync = (immediate = false, skipPreMerge = false) => {
    if (!analyticsState) return;
    if (analyticsCloudSyncTimer) {
      clearTimeout(analyticsCloudSyncTimer);
      analyticsCloudSyncTimer = null;
    }
    if (immediate) {
      void syncAnalyticsToFirestore(analyticsState, skipPreMerge);
      return;
    }
    analyticsCloudSyncTimer = setTimeout(() => {
      analyticsCloudSyncTimer = null;
      if (analyticsState) {
        void syncAnalyticsToFirestore(analyticsState, false);
      }
    }, 15e3);
  };
  const ensureAnalyticsLoaded = async () => {
    if (analyticsState) return analyticsState;
    if (analyticsLoadPromise) return analyticsLoadPromise;
    analyticsLoadPromise = (async () => {
      let state = createEmptyAnalyticsState();
      let loadedFromDisk = false;
      try {
        if (import_fs.default.existsSync(ANALYTICS_FILE)) {
          const parsed = JSON.parse(await import_fs.default.promises.readFile(ANALYTICS_FILE, "utf-8"));
          if (parsed && Number(parsed.schemaVersion) >= ANALYTICS_SCHEMA_VERSION) {
            state = {
              schemaVersion: ANALYTICS_SCHEMA_VERSION,
              trackingStartedAt: typeof parsed.trackingStartedAt === "string" && parsed.trackingStartedAt ? parsed.trackingStartedAt : (/* @__PURE__ */ new Date()).toISOString(),
              totalVisits: Math.max(0, Math.floor(Number(parsed.totalVisits) || 0)),
              totalUniqueVisitors: Math.max(0, Math.floor(Number(parsed.totalUniqueVisitors) || 0)),
              lastVisitTime: typeof parsed.lastVisitTime === "string" ? parsed.lastVisitTime : "",
              dailyMap: sanitizeNumericMap(parsed.dailyMap, /^\d{4}-\d{2}-\d{2}$/),
              monthlyMap: sanitizeNumericMap(parsed.monthlyMap, /^\d{4}-\d{2}$/),
              yearlyMap: sanitizeNumericMap(parsed.yearlyMap, /^\d{4}$/),
              recentLogs: sanitizeAnalyticsLogs(parsed.recentLogs),
              knownVisitorHashes: Array.isArray(parsed.knownVisitorHashes) ? parsed.knownVisitorHashes.filter((h) => typeof h === "string").slice(-1e4) : [],
              recentSessionCooldowns: parsed.recentSessionCooldowns && typeof parsed.recentSessionCooldowns === "object" ? parsed.recentSessionCooldowns : {}
            };
            loadedFromDisk = true;
          }
        }
      } catch (e) {
        console.warn("[Analytics Disk Read Warning]:", e);
      }
      if (fbConfig && Date.now() >= readQuotaCooldownUntil) {
        try {
          const remoteSummary = await firestoreGetDoc("analytics_visits", "summary");
          if (remoteSummary && Number(remoteSummary.schemaVersion) >= ANALYTICS_SCHEMA_VERSION) {
            const remoteTotal = Math.max(0, Math.floor(Number(remoteSummary.totalVisits) || 0));
            if (!loadedFromDisk || remoteTotal > state.totalVisits) {
              const remoteIndex = await firestoreGetDoc("analytics_visits", "visitor_index").catch(() => null);
              const remoteHashes = Array.isArray(remoteIndex?.hashes) ? remoteIndex.hashes.filter((h) => typeof h === "string") : [];
              const mergedHashes = Array.from(/* @__PURE__ */ new Set([...state.knownVisitorHashes, ...remoteHashes])).slice(-1e4);
              state = {
                ...state,
                schemaVersion: ANALYTICS_SCHEMA_VERSION,
                trackingStartedAt: typeof remoteSummary.trackingStartedAt === "string" && remoteSummary.trackingStartedAt ? remoteSummary.trackingStartedAt : state.trackingStartedAt,
                totalVisits: remoteTotal,
                totalUniqueVisitors: Math.max(
                  state.totalUniqueVisitors,
                  Math.floor(Number(remoteSummary.totalUniqueVisitors) || 0)
                ),
                lastVisitTime: typeof remoteSummary.lastVisitTime === "string" ? remoteSummary.lastVisitTime : state.lastVisitTime,
                dailyMap: sanitizeNumericMap(remoteSummary.dailyMap, /^\d{4}-\d{2}-\d{2}$/),
                monthlyMap: sanitizeNumericMap(remoteSummary.monthlyMap, /^\d{4}-\d{2}$/),
                yearlyMap: sanitizeNumericMap(remoteSummary.yearlyMap, /^\d{4}$/),
                recentLogs: sanitizeAnalyticsLogs(remoteSummary.recentLogs),
                knownVisitorHashes: mergedHashes
              };
              await persistAnalyticsToDisk(state);
            }
          }
        } catch (err) {
          if (err?.quotaExceeded) {
            readQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
          }
        }
      }
      analyticsState = state;
      knownVisitorHashSet = new Set(state.knownVisitorHashes);
      return state;
    })().finally(() => {
      analyticsLoadPromise = null;
    });
    return analyticsLoadPromise;
  };
  const buildPublicAnalyticsPayload = (state) => {
    const { dateKey, monthKey, yearKey } = getTehranDateKeys(/* @__PURE__ */ new Date());
    return {
      schemaVersion: ANALYTICS_SCHEMA_VERSION,
      isRealAnalytics: true,
      trackingStartedAt: state.trackingStartedAt,
      totalVisits: state.totalVisits,
      totalUniqueVisitors: state.totalUniqueVisitors,
      todayVisits: state.dailyMap[dateKey] || 0,
      thisMonthVisits: state.monthlyMap[monthKey] || 0,
      thisYearVisits: state.yearlyMap[yearKey] || 0,
      lastVisitTime: state.lastVisitTime,
      dailyMap: state.dailyMap,
      monthlyMap: state.monthlyMap,
      yearlyMap: state.yearlyMap,
      recentLogs: state.recentLogs.slice(0, 30)
    };
  };
  const detectClientDeviceAndBrowser = (req, body) => {
    const ua = String(req.get("user-agent") || "");
    const allowedDevices = /* @__PURE__ */ new Set(["\u0645\u0648\u0628\u0627\u06CC\u0644", "\u062A\u0628\u0644\u062A", "\u062F\u0633\u06A9\u062A\u0627\u067E"]);
    let deviceType = typeof body?.deviceType === "string" && allowedDevices.has(body.deviceType) ? body.deviceType : "";
    if (!deviceType) {
      if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
        deviceType = "\u062A\u0628\u0644\u062A";
      } else if (/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle/i.test(ua)) {
        deviceType = "\u0645\u0648\u0628\u0627\u06CC\u0644";
      } else {
        deviceType = "\u062F\u0633\u06A9\u062A\u0627\u067E";
      }
    }
    const allowedBrowsers = /* @__PURE__ */ new Set([
      "\u06A9\u0631\u0648\u0645 (Chrome)",
      "\u0633\u0627\u0641\u0627\u0631\u06CC (Safari)",
      "\u0641\u0627\u06CC\u0631\u0641\u0627\u06A9\u0633 (Firefox)",
      "\u0645\u0627\u06CC\u06A9\u0631\u0648\u0633\u0627\u0641\u062A \u0627\u062C (Edge)",
      "\u0627\u067E\u0644\u06CC\u06A9\u06CC\u0634\u0646 \u0627\u0646\u062F\u0631\u0648\u06CC\u062F (APK)",
      "\u0645\u0631\u0648\u0631\u06AF\u0631 \u0648\u0628"
    ]);
    let browser = typeof body?.browser === "string" && allowedBrowsers.has(body.browser) ? body.browser : "";
    if (!browser) {
      if (ua.includes("Edg")) browser = "\u0645\u0627\u06CC\u06A9\u0631\u0648\u0633\u0627\u0641\u062A \u0627\u062C (Edge)";
      else if (ua.includes("Chrome")) browser = "\u06A9\u0631\u0648\u0645 (Chrome)";
      else if (ua.includes("Safari") && !ua.includes("Chrome")) browser = "\u0633\u0627\u0641\u0627\u0631\u06CC (Safari)";
      else if (ua.includes("Firefox")) browser = "\u0641\u0627\u06CC\u0631\u0641\u0627\u06A9\u0633 (Firefox)";
      else browser = "\u0645\u0631\u0648\u0631\u06AF\u0631 \u0648\u0628";
    }
    return { deviceType, browser };
  };
  app.get("/api/analytics/visits", async (req, res) => {
    setNoCacheHeaders(res);
    try {
      const state = await ensureAnalyticsLoaded();
      const forceRefresh = req.query.force === "1";
      await refreshAnalyticsFromFirestoreIfNeeded(state, forceRefresh);
      return res.json({
        ok: true,
        stats: buildPublicAnalyticsPayload(state)
      });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to read analytics" });
    }
  });
  app.post("/api/analytics/visit", async (req, res) => {
    setNoCacheHeaders(res);
    try {
      const state = await ensureAnalyticsLoaded();
      const now = /* @__PURE__ */ new Date();
      const nowMs = now.getTime();
      const { dateKey, monthKey, yearKey } = getTehranDateKeys(now);
      const rawVisitorId = typeof req.body?.visitorId === "string" ? req.body.visitorId.trim() : "";
      const validVisitorId = /^[a-zA-Z0-9_-]{4,80}$/.test(rawVisitorId) ? rawVisitorId : "";
      const rawSessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
      const validSessionId = /^[a-zA-Z0-9_-]{4,80}$/.test(rawSessionId) ? rawSessionId : "";
      const fallbackIdentity = `${req.ip || "unknown"}|${req.get("user-agent") || ""}|${dateKey}`;
      const visitorHash = import_crypto.default.createHash("sha256").update(validVisitorId || fallbackIdentity).digest("hex").slice(0, 20);
      for (const [k, ts] of Object.entries(state.recentSessionCooldowns)) {
        if (!Number.isFinite(ts) || nowMs - ts > 18e5) {
          delete state.recentSessionCooldowns[k];
        }
      }
      const sessionKey = validSessionId ? `s:${validSessionId}` : "";
      const visitorCooldownKey = `v:${visitorHash}`;
      const sessionSeenAt = sessionKey ? state.recentSessionCooldowns[sessionKey] : 0;
      const visitorSeenAt = state.recentSessionCooldowns[visitorCooldownKey] || 0;
      if (sessionSeenAt && nowMs - sessionSeenAt < 18e5 || visitorSeenAt && nowMs - visitorSeenAt < 6e5) {
        return res.json({
          ok: true,
          counted: false,
          stats: buildPublicAnalyticsPayload(state)
        });
      }
      if (Object.keys(state.recentSessionCooldowns).length > 5e3) {
        state.recentSessionCooldowns = {};
      }
      state.recentSessionCooldowns[visitorCooldownKey] = nowMs;
      if (sessionKey) {
        state.recentSessionCooldowns[sessionKey] = nowMs;
      }
      if (!knownVisitorHashSet.has(visitorHash)) {
        knownVisitorHashSet.add(visitorHash);
        state.knownVisitorHashes.push(visitorHash);
        if (state.knownVisitorHashes.length > 1e4) {
          state.knownVisitorHashes = state.knownVisitorHashes.slice(-1e4);
          knownVisitorHashSet = new Set(state.knownVisitorHashes);
        }
        state.totalUniqueVisitors += 1;
      }
      state.totalVisits += 1;
      state.dailyMap[dateKey] = (state.dailyMap[dateKey] || 0) + 1;
      state.monthlyMap[monthKey] = (state.monthlyMap[monthKey] || 0) + 1;
      state.yearlyMap[yearKey] = (state.yearlyMap[yearKey] || 0) + 1;
      state.lastVisitTime = now.toISOString();
      const { deviceType, browser } = detectClientDeviceAndBrowser(req, req.body);
      const newLog = {
        id: `log_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowMs,
        dateStr: dateKey,
        deviceType,
        browser
      };
      state.recentLogs = [newLog, ...state.recentLogs].slice(0, 30);
      await persistAnalyticsToDisk(state);
      scheduleAnalyticsCloudSync(false);
      return res.json({
        ok: true,
        counted: true,
        stats: buildPublicAnalyticsPayload(state)
      });
    } catch (e) {
      console.error("[Analytics Visit Record Error]:", e);
      return res.status(500).json({ ok: false, error: e?.message || "Failed to record visit" });
    }
  });
  app.post("/api/analytics/reset", async (req, res) => {
    setNoCacheHeaders(res);
    if (!requireSuperAdminReq(req)) {
      return res.status(403).json({ ok: false, error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u0628\u0627\u0632\u0646\u0634\u0627\u0646\u06CC \u0622\u0645\u0627\u0631 \u0628\u0627\u0632\u062F\u06CC\u062F \u0627\u0633\u062A." });
    }
    try {
      const fresh = createEmptyAnalyticsState();
      analyticsState = fresh;
      knownVisitorHashSet = /* @__PURE__ */ new Set();
      await persistAnalyticsToDisk(fresh);
      scheduleAnalyticsCloudSync(true, true);
      return res.json({
        ok: true,
        stats: buildPublicAnalyticsPayload(fresh)
      });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to reset analytics" });
    }
  });
  app.get("/api/twa-config", async (req, res) => {
    setNoCacheHeaders(res);
    const cfg = await resolveTwaConfig(true);
    const baseUrl = getBaseUrl(req);
    res.json({
      ok: true,
      packageName: cfg.packageName,
      sha256Fingerprints: cfg.rawFingerprints,
      parsedFingerprints: cfg.fingerprints,
      assetLinks: buildAssetLinksPayload(cfg.packageName, cfg.fingerprints),
      assetLinksUrl: `${baseUrl}/.well-known/assetlinks.json`,
      manifestUrl: `${baseUrl}/manifest.webmanifest`
    });
  });
  app.post("/api/twa-config", async (req, res) => {
    setNoCacheHeaders(res);
    if (!requireSuperAdminReq(req)) {
      return res.status(403).json({ ok: false, error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u062A\u063A\u06CC\u06CC\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0627\u067E\u0644\u06CC\u06A9\u06CC\u0634\u0646 \u0627\u0646\u062F\u0631\u0648\u06CC\u062F \u0627\u0633\u062A." });
    }
    try {
      const rawPackage = String(req.body?.packageName || "").trim();
      const rawFingerprints = String(req.body?.sha256Fingerprints || "").trim();
      const normalizedPkg = rawPackage ? normalizeTwaPackageName(rawPackage) : "";
      if (rawPackage && !normalizedPkg) {
        return res.status(400).json({
          ok: false,
          error: "\u0641\u0631\u0645\u062A \u0634\u0646\u0627\u0633\u0647 \u0628\u0633\u062A\u0647 \u0627\u0646\u062F\u0631\u0648\u06CC\u062F \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A (\u0645\u062B\u0627\u0644 \u0635\u062D\u06CC\u062D: app.sediqi.familytree)"
        });
      }
      const parsedFingerprints = parseTwaFingerprints(rawFingerprints);
      if (rawFingerprints && parsedFingerprints.length === 0) {
        return res.status(400).json({
          ok: false,
          error: "\u0627\u062B\u0631 \u0627\u0646\u06AF\u0634\u062A SHA-256 \u0645\u0639\u062A\u0628\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F (\u0628\u0627\u06CC\u062F \u06F6\u06F4 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0647\u06AF\u0632 \u06CC\u0627 \u0628\u0627 \u062C\u062F\u0627\u06A9\u0646\u0646\u062F\u0647 : \u0628\u0627\u0634\u062F)."
        });
      }
      const formattedFingerprints = parsedFingerprints.join("\n");
      twaConfigCache = {
        packageName: normalizedPkg,
        rawFingerprints: formattedFingerprints,
        fingerprints: parsedFingerprints,
        updatedAt: Date.now()
      };
      cachedCloudSnapshot = null;
      if (fbConfig) {
        await firestoreSetDoc(
          "app_settings",
          "global",
          {
            twaPackageName: normalizedPkg,
            twaSha256Fingerprints: formattedFingerprints,
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          },
          true
        ).catch(() => {
        });
      }
      const baseUrl = getBaseUrl(req);
      res.json({
        ok: true,
        packageName: normalizedPkg,
        sha256Fingerprints: formattedFingerprints,
        parsedFingerprints,
        assetLinks: buildAssetLinksPayload(normalizedPkg, parsedFingerprints),
        assetLinksUrl: `${baseUrl}/.well-known/assetlinks.json`
      });
    } catch (e) {
      res.status(500).json({ ok: false, error: e?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0630\u062E\u06CC\u0631\u0647 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A TWA" });
    }
  });
  app.post("/api/check-pwa-url", async (req, res) => {
    setNoCacheHeaders(res);
    try {
      const rawUrl = String(req.body?.url || "").trim();
      let parsedUrl;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        return res.status(400).json({ ok: false, status: 0, reason: "invalid_url" });
      }
      if (parsedUrl.protocol !== "https:") {
        return res.status(400).json({ ok: false, status: 0, reason: "https_required" });
      }
      const host = parsedUrl.hostname.toLowerCase();
      if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.startsWith("10.") || host.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) || host.startsWith("169.254.")) {
        return res.status(400).json({ ok: false, status: 0, reason: "private_host_blocked" });
      }
      const origin = `${parsedUrl.protocol}//${parsedUrl.host}`;
      const homeRes = await fetch(origin + "/", { redirect: "manual" }).catch(() => null);
      if (!homeRes) {
        return res.json({ ok: false, status: 0, reason: "unreachable" });
      }
      if (homeRes.status === 301 || homeRes.status === 302 || homeRes.status === 401 || homeRes.status === 403) {
        return res.json({ ok: false, status: homeRes.status, reason: "auth_redirect" });
      }
      if (homeRes.status === 404) {
        return res.json({ ok: false, status: 404, reason: "not_published_404" });
      }
      let manifestOk = false;
      for (const mPath of ["/manifest.webmanifest", "/manifest.json"]) {
        const mRes = await fetch(origin + mPath, { redirect: "manual" }).catch(() => null);
        if (mRes && mRes.status === 200) {
          const text = await mRes.text().catch(() => "");
          if (text.trimStart().startsWith("{")) {
            manifestOk = true;
            break;
          }
        }
      }
      return res.json({
        ok: homeRes.status === 200 && manifestOk,
        status: homeRes.status,
        manifestOk,
        reason: manifestOk ? "ready" : "manifest_missing"
      });
    } catch {
      return res.json({ ok: false, status: 0, reason: "check_failed" });
    }
  });
  app.post("/api/build-signed-apk", async (req, res) => {
    setNoCacheHeaders(res);
    let tmpZipPath = "";
    try {
      const rawUrl = String(req.body?.siteUrl || "https://mashayekhkarian.ir").trim();
      const requestedPkg = normalizeTwaPackageName(String(req.body?.packageName || "app.sediqi.familytree").trim()) || "app.sediqi.familytree";
      let parsedUrl;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        return res.status(400).json({ ok: false, error: "\u0622\u062F\u0631\u0633 \u0648\u0628\u200C\u0633\u0627\u06CC\u062A \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      if (parsedUrl.protocol !== "https:") {
        return res.status(400).json({ ok: false, error: "\u0622\u062F\u0631\u0633 \u0628\u0627\u06CC\u062F \u0628\u0627 https \u0634\u0631\u0648\u0639 \u0634\u0648\u062F." });
      }
      const host = parsedUrl.hostname.toLowerCase();
      if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.startsWith("10.") || host.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) || host.startsWith("169.254.")) {
        return res.status(400).json({ ok: false, error: "\u0646\u0634\u0627\u0646\u06CC \u0644\u0648\u06A9\u0627\u0644 \u0645\u062C\u0627\u0632 \u0646\u06CC\u0633\u062A." });
      }
      const origin = `${parsedUrl.protocol}//${parsedUrl.host}`;
      let manifest = null;
      let manifestUrl = `${origin}/manifest.webmanifest`;
      for (const mPath of ["/manifest.webmanifest", "/manifest.json"]) {
        const mRes = await fetch(origin + mPath).catch(() => null);
        if (mRes && mRes.ok) {
          const parsed = await mRes.json().catch(() => null);
          if (parsed && typeof parsed === "object") {
            manifest = parsed;
            manifestUrl = origin + mPath;
            break;
          }
        }
      }
      if (!manifest) {
        return res.status(400).json({ ok: false, error: "\u0641\u0627\u06CC\u0644 manifest \u0633\u0627\u06CC\u062A \u0627\u0632 \u0628\u06CC\u0631\u0648\u0646 \u0642\u0627\u0628\u0644 \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0628\u0648\u062F." });
      }
      const resolveAsset = (rel, fallback) => {
        const raw = rel || fallback || "";
        if (!raw) return "";
        try {
          return new URL(raw, origin).toString();
        } catch {
          return raw;
        }
      };
      const anyIcon = Array.isArray(manifest.icons) ? manifest.icons.find((ic) => String(ic?.purpose || "any").includes("any") && !String(ic?.src || "").endsWith(".svg")) || manifest.icons[0] : null;
      const maskableIcon = Array.isArray(manifest.icons) ? manifest.icons.find((ic) => String(ic?.purpose || "").includes("maskable")) : null;
      const versionCode = Math.max(2, Math.floor(Date.now() / 6e4));
      const payload = {
        additionalTrustedOrigins: [],
        appVersion: APP_VERSION,
        appVersionCode: versionCode,
        backgroundColor: manifest.background_color || "#122e23",
        display: manifest.display || "standalone",
        enableSiteSettingsShortcut: true,
        enableNotifications: false,
        includeSourceCode: false,
        fallbackType: "customtabs",
        features: { locationDelegation: { enabled: false }, playBilling: { enabled: false } },
        host: origin,
        iconUrl: resolveAsset(anyIcon?.src, "/pwa-512x512.png"),
        launcherName: String(manifest.short_name || "\u0634\u062C\u0631\u0647 \u0635\u062F\u06CC\u0642\u06CC").slice(0, 30),
        name: String(manifest.name || "\u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646"),
        maskableIconUrl: resolveAsset(maskableIcon?.src, "/pwa-maskable-512x512.png"),
        navigationColor: manifest.theme_color || "#122e23",
        navigationColorDark: manifest.theme_color || "#122e23",
        navigationDividerColor: manifest.theme_color || "#122e23",
        navigationDividerColorDark: manifest.theme_color || "#122e23",
        orientation: "default",
        packageId: requestedPkg,
        pwaUrl: `${origin}/`,
        shortcuts: [],
        signingMode: "new",
        signing: {
          file: null,
          alias: "sediqi-key",
          fullName: "Seddiqi Karian",
          organization: "Seddiqi Family",
          organizationalUnit: "Archive",
          countryCode: "IR",
          keyPassword: `Sediqi${versionCode}!`,
          storePassword: `Sediqi${versionCode}!`
        },
        splashScreenFadeOutDuration: 300,
        startUrl: manifest.start_url || "/",
        themeColor: manifest.theme_color || "#122e23",
        themeColorDark: manifest.theme_color || "#122e23",
        webManifestUrl: manifestUrl
      };
      const enqueueRes = await fetch("https://pwabuilder-cloudapk.azurewebsites.net/enqueuePackageJob", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "platform-identifier": "ServerUI",
          "platform-identifier-version": "1.0.0"
        },
        body: JSON.stringify(payload)
      });
      if (!enqueueRes.ok) {
        return res.status(502).json({ ok: false, error: `\u0633\u0631\u0648\u06CC\u0633 \u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u067E\u0627\u0633\u062E \u0646\u062F\u0627\u062F (${enqueueRes.status}).` });
      }
      const { id: jobId, accessToken } = await enqueueRes.json();
      if (!jobId || !accessToken) {
        return res.status(502).json({ ok: false, error: "\u0634\u0646\u0627\u0633\u0647 \u0633\u0627\u062E\u062A APK \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      }
      let completed = false;
      for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 2e3));
        const pollRes = await fetch(
          `https://pwabuilder-cloudapk.azurewebsites.net/getPackageJob?id=${encodeURIComponent(jobId)}`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!pollRes.ok) continue;
        const job = await pollRes.json();
        if (job.status === "Completed") {
          completed = true;
          break;
        }
        if (job.status === "Failed") {
          return res.status(502).json({ ok: false, error: "\u0633\u0627\u062E\u062A \u0641\u0627\u06CC\u0644 APK \u0628\u0627 \u062E\u0637\u0627 \u0645\u0648\u0627\u062C\u0647 \u0634\u062F." });
        }
      }
      if (!completed) {
        return res.status(504).json({ ok: false, error: "\u0632\u0645\u0627\u0646 \u0633\u0627\u062E\u062A APK \u0628\u0647 \u067E\u0627\u06CC\u0627\u0646 \u0631\u0633\u06CC\u062F\u061B \u0644\u0637\u0641\u0627\u064B \u0645\u062C\u062F\u062F\u0627\u064B \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F." });
      }
      const zipRes = await fetch(
        `https://pwabuilder-cloudapk.azurewebsites.net/downloadPackageZip?id=${encodeURIComponent(jobId)}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!zipRes.ok) {
        return res.status(502).json({ ok: false, error: "\u062F\u0627\u0646\u0644\u0648\u062F \u0628\u0633\u062A\u0647 APK \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F." });
      }
      const zipBuf = Buffer.from(await zipRes.arrayBuffer());
      tmpZipPath = `/tmp/shajareh-apk-${Date.now()}.zip`;
      import_fs.default.writeFileSync(tmpZipPath, zipBuf);
      const publicDownloadsDir = import_path.default.join(process.cwd(), "public", "downloads");
      const publicWellKnownDir = import_path.default.join(process.cwd(), "public", ".well-known");
      import_fs.default.mkdirSync(publicDownloadsDir, { recursive: true });
      import_fs.default.mkdirSync(publicWellKnownDir, { recursive: true });
      const targetApkPublic = import_path.default.join(publicDownloadsDir, "shajareh-sediqi-signed.apk");
      const targetAssetLinksPublic = import_path.default.join(publicWellKnownDir, "assetlinks.json");
      await execFileAsync("python3", [
        "-c",
        `import sys, zipfile
zpath, apk_out, al_out = sys.argv[1], sys.argv[2], sys.argv[3]
with zipfile.ZipFile(zpath) as z:
    signed_apks = [n for n in z.namelist() if n.lower().endswith('.apk') and 'unsigned' not in n.lower()]
    if not signed_apks:
        raise RuntimeError('No signed APK found in package (only unsigned APK returned)')
    # Prefer *-signed.apk if multiple APKs exist
    signed_apks.sort(key=lambda n: (0 if 'signed' in n.lower() else 1, len(n)))
    apk_bytes = z.read(signed_apks[0])
    # Validate APK structure and signature block before replacing existing file
    tmp_check = apk_out + '.tmp'
    with open(tmp_check, 'wb') as f:
        f.write(apk_bytes)
    with zipfile.ZipFile(tmp_check) as az:
        if az.testzip() is not None:
            raise RuntimeError('Corrupted APK archive')
        names = az.namelist()
        if 'AndroidManifest.xml' not in names or not any(n.endswith('.dex') for n in names):
            raise RuntimeError('Invalid APK contents (missing manifest or dex)')
        has_v1 = any(n.startswith('META-INF/') and n.upper().endswith(('.SF', '.RSA', '.DSA', '.EC')) for n in names)
        has_v2_v3 = b'APK Sig Block 42' in apk_bytes
        if not (has_v1 or has_v2_v3):
            raise RuntimeError('APK is missing V1/V2/V3 digital signature')
    import os
    os.replace(tmp_check, apk_out)
    if 'assetlinks.json' in z.namelist():
        with open(al_out, 'wb') as f:
            f.write(z.read('assetlinks.json'))
`,
        tmpZipPath,
        targetApkPublic,
        targetAssetLinksPublic
      ]);
      const distDir = import_path.default.join(process.cwd(), "dist");
      if (import_fs.default.existsSync(distDir)) {
        import_fs.default.mkdirSync(import_path.default.join(distDir, "downloads"), { recursive: true });
        import_fs.default.mkdirSync(import_path.default.join(distDir, ".well-known"), { recursive: true });
        import_fs.default.copyFileSync(targetApkPublic, import_path.default.join(distDir, "downloads", "shajareh-sediqi-signed.apk"));
        if (import_fs.default.existsSync(targetAssetLinksPublic)) {
          import_fs.default.copyFileSync(targetAssetLinksPublic, import_path.default.join(distDir, ".well-known", "assetlinks.json"));
        }
      }
      let sha256 = "";
      try {
        const alJson = JSON.parse(import_fs.default.readFileSync(targetAssetLinksPublic, "utf-8"));
        const fp = alJson?.[0]?.target?.sha256_cert_fingerprints?.[0];
        if (typeof fp === "string") sha256 = fp;
      } catch {
      }
      if (sha256) {
        twaConfigCache = {
          packageName: requestedPkg,
          rawFingerprints: sha256,
          fingerprints: [sha256],
          updatedAt: Date.now()
        };
        if (fbConfig) {
          await firestoreSetDoc(
            "app_settings",
            "global",
            {
              twaPackageName: requestedPkg,
              twaSha256Fingerprints: sha256,
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            },
            true
          ).catch(() => {
          });
        }
      }
      const sizeBytes = import_fs.default.statSync(targetApkPublic).size;
      const safeVer = String(APP_VERSION || "").trim().replace(/[^a-zA-Z0-9._-]+/g, "-");
      const versionedFilename = safeVer ? `shajareh-sediqi-signed-${safeVer}.apk` : "shajareh-sediqi-signed.apk";
      return res.json({
        ok: true,
        downloadUrl: `/downloads/shajareh-sediqi-signed.apk?v=${Date.now()}`,
        filename: versionedFilename,
        version: APP_VERSION,
        packageName: requestedPkg,
        sha256,
        sizeBytes,
        builtAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0633\u0627\u062E\u062A \u0641\u0627\u06CC\u0644 APK \u062C\u062F\u06CC\u062F" });
    } finally {
      if (tmpZipPath && import_fs.default.existsSync(tmpZipPath)) {
        try {
          import_fs.default.unlinkSync(tmpZipPath);
        } catch {
        }
      }
    }
  });
  app.get("/api/cloud/snapshot", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found on server" });
    }
    const includeProposals = req.query.includeProposals === "1" || req.query.includeProposals === "true";
    const force = req.query.force === "1" || req.query.force === "true";
    const now = Date.now();
    const callerCharityScope = resolveCallerCharityScope(req);
    const buildResponsePayload = (core, proposals) => {
      if (!core || typeof core !== "object") {
        return {
          ...core,
          proposals: includeProposals ? proposals : null
        };
      }
      const cSettings = core.charitySettings || null;
      return {
        ...core,
        charityTransactions: Array.isArray(core.charityTransactions) ? core.charityTransactions.map((tx) => sanitizeCharityTxForCaller(tx, cSettings, callerCharityScope)) : core.charityTransactions,
        charityLoans: Array.isArray(core.charityLoans) ? core.charityLoans.map((loan) => sanitizeCharityLoanForCaller(loan, cSettings, callerCharityScope)) : core.charityLoans,
        proposals: includeProposals ? proposals : null
      };
    };
    if (now < readQuotaCooldownUntil) {
      if (cachedCloudSnapshot) {
        const fallbackPropList = includeProposals ? mergeWithPendingMirror(cachedProposalsList || cachedPendingProposals || [], false) : null;
        return res.json(buildResponsePayload(cachedCloudSnapshot, fallbackPropList));
      }
      return res.status(200).json({
        ok: false,
        quotaExceeded: true,
        error: "Firestore daily quota exceeded"
      });
    }
    const coreValid = Boolean(!force && cachedCloudSnapshot && now - cachedCloudSnapshotAt < SNAPSHOT_CACHE_TTL_MS);
    const proposalsValid = !includeProposals || Boolean(!force && cachedProposalsList !== null && now - cachedProposalsAt < PROPOSALS_CACHE_TTL_MS);
    if (coreValid && proposalsValid) {
      return res.json(buildResponsePayload(cachedCloudSnapshot, cachedProposalsList));
    }
    try {
      let corePayload = coreValid ? cachedCloudSnapshot : null;
      let proposalsPayload = proposalsValid ? cachedProposalsList : null;
      const tasks = [];
      if (!coreValid) {
        if (!inFlightCoreSnapshotPromise) {
          inFlightCoreSnapshotPromise = (async () => {
            const [
              membersRes,
              settingsRes,
              featuresRes,
              deletedRes,
              quranSessionRes,
              quranVolunteersRes,
              quranReportsRes,
              reunionSettingsRes,
              reunionAttendeesRes,
              resemblanceVotesRes,
              securityPasscodesRes,
              charitySettingsRes,
              charityMembersRes,
              charityTransactionsRes,
              charityLoansRes,
              communityAdsSettingsRes,
              communityAdsRes
            ] = await Promise.allSettled([
              firestoreListCollection("members"),
              firestoreGetDoc("app_settings", "global"),
              firestoreGetDoc("app_settings", "features_visibility"),
              firestoreGetDoc("settings", "deleted_manifest"),
              firestoreGetDoc("quran_gatherings", "current-session"),
              firestoreListCollection("quran_host_volunteers"),
              firestoreListCollection("quran_session_reports"),
              firestoreGetDoc("app_settings", "reunion_settings"),
              firestoreListCollection("reunion_attendees"),
              firestoreGetDoc("app_settings", "resemblance_votes"),
              firestoreGetDoc("app_settings", "security_passcodes"),
              firestoreGetDoc("app_settings", "charity_fund_settings"),
              firestoreListCollection("charity_fund_members"),
              firestoreListCollection("charity_fund_transactions"),
              firestoreListCollection("charity_fund_loans"),
              firestoreGetDoc("app_settings", "community_ads_settings"),
              firestoreListCollection("community_ads")
            ]);
            const allResults = [
              membersRes,
              settingsRes,
              featuresRes,
              deletedRes,
              quranSessionRes,
              quranVolunteersRes,
              quranReportsRes,
              reunionSettingsRes,
              reunionAttendeesRes,
              resemblanceVotesRes,
              securityPasscodesRes,
              charitySettingsRes,
              charityMembersRes,
              charityTransactionsRes,
              charityLoansRes,
              communityAdsSettingsRes,
              communityAdsRes
            ];
            for (const r of allResults) {
              if (r.status === "rejected" && r.reason?.quotaExceeded) {
                const qErr = new Error("Firestore daily quota exceeded");
                qErr.quotaExceeded = true;
                throw qErr;
              }
            }
            let members = null;
            if (membersRes.status === "fulfilled") {
              members = {};
              for (const item of membersRes.value) {
                const mId = item.data?.id || item.id;
                if (mId) {
                  members[mId] = { ...item.data, id: mId };
                }
              }
            }
            const settings = settingsRes.status === "fulfilled" ? settingsRes.value : null;
            const featuresVisibility = featuresRes.status === "fulfilled" ? featuresRes.value : null;
            const deletedIds = deletedRes.status === "fulfilled" && deletedRes.value && Array.isArray(deletedRes.value.deletedIds) ? deletedRes.value.deletedIds : null;
            const quranSession = quranSessionRes.status === "fulfilled" ? quranSessionRes.value : null;
            const quranVolunteers = quranVolunteersRes.status === "fulfilled" ? quranVolunteersRes.value.map((item) => ({ ...item.data, id: item.data?.id || item.id })) : null;
            const quranReports = quranReportsRes.status === "fulfilled" ? quranReportsRes.value.map((item) => ({ ...item.data, id: item.data?.id || item.id })) : null;
            const reunionSettings = reunionSettingsRes.status === "fulfilled" ? reunionSettingsRes.value : null;
            const reunionAttendees = reunionAttendeesRes.status === "fulfilled" ? reunionAttendeesRes.value.map((item) => ({ ...item.data, id: item.data?.id || item.id })) : null;
            let resemblanceVotes = null;
            if (resemblanceVotesRes.status === "fulfilled" && resemblanceVotesRes.value) {
              resemblanceVotes = {};
              for (const [vk, vv] of Object.entries(resemblanceVotesRes.value)) {
                if (vk !== "updatedAt" && typeof vv === "number" && Number.isFinite(vv) && vv > 0) {
                  resemblanceVotes[vk] = Math.floor(vv);
                }
              }
            }
            if (securityPasscodesRes.status === "fulfilled" && securityPasscodesRes.value) {
              cachedSecurityPasscodesDoc = securityPasscodesRes.value;
              cachedSecurityPasscodesAt = Date.now();
            }
            const passcodeLocks = extractPasscodeLocks(
              securityPasscodesRes.status === "fulfilled" ? securityPasscodesRes.value : cachedSecurityPasscodesDoc
            );
            const charitySettings = charitySettingsRes.status === "fulfilled" ? charitySettingsRes.value : null;
            const charityMembers = charityMembersRes.status === "fulfilled" ? charityMembersRes.value.map((item) => sanitizeCharityMemberPublic(item.data || {}, item.id)).filter(Boolean) : null;
            const charityTransactions = charityTransactionsRes.status === "fulfilled" ? charityTransactionsRes.value.map((item) => ({ ...item.data, id: item.data?.id || item.id })) : null;
            const charityLoans = charityLoansRes.status === "fulfilled" ? charityLoansRes.value.map((item) => ({ ...item.data, id: item.data?.id || item.id })) : null;
            const communityAdsSettings = communityAdsSettingsRes.status === "fulfilled" ? communityAdsSettingsRes.value : null;
            const communityAds = communityAdsRes.status === "fulfilled" ? communityAdsRes.value.map((item) => ({ ...item.data, id: item.data?.id || item.id })) : null;
            if (settings) {
              let revChanged = false;
              if (typeof settings.dataRevision === "string" && settings.dataRevision.trim()) {
                if (!serverDataRevision || serverDataRevision === `rev_${BUILD_TIMESTAMP}`) {
                  serverDataRevision = settings.dataRevision.trim();
                  serverDataUpdatedAt = String(settings.dataUpdatedAt || settings.updatedAt || "");
                  revChanged = true;
                }
              }
              if (typeof settings.settingsRevision === "string" && settings.settingsRevision.trim()) {
                if (!serverSettingsRevision || serverSettingsRevision === `srev_${BUILD_TIMESTAMP}`) {
                  serverSettingsRevision = settings.settingsRevision.trim();
                  serverSettingsUpdatedAt = String(settings.settingsUpdatedAt || settings.updatedAt || "");
                  revChanged = true;
                }
              }
              if (revChanged) persistDataRevision();
            }
            const activeDataRevision = serverDataRevision || `rev_${BUILD_TIMESTAMP}`;
            const activeSettingsRevision = serverSettingsRevision || `srev_${BUILD_TIMESTAMP}`;
            if (!serverDataRevision || !serverSettingsRevision) {
              if (!serverDataRevision) serverDataRevision = activeDataRevision;
              if (!serverSettingsRevision) serverSettingsRevision = activeSettingsRevision;
              persistDataRevision();
            }
            const payload = {
              ok: true,
              serverTime: (/* @__PURE__ */ new Date()).toISOString(),
              version: APP_VERSION,
              buildTimestamp: BUILD_TIMESTAMP,
              dataRevision: activeDataRevision,
              settingsRevision: activeSettingsRevision,
              members,
              settings,
              featuresVisibility,
              deletedIds,
              quranSession,
              quranVolunteers,
              quranReports,
              reunionSettings,
              reunionAttendees,
              resemblanceVotes,
              passcodeLocks,
              charitySettings,
              charityMembers,
              charityTransactions,
              charityLoans,
              communityAdsSettings,
              communityAds
            };
            cachedCloudSnapshot = payload;
            cachedCloudSnapshotAt = Date.now();
            return payload;
          })().finally(() => {
            inFlightCoreSnapshotPromise = null;
          });
        }
        tasks.push(
          inFlightCoreSnapshotPromise.then((resPayload) => {
            corePayload = resPayload;
          })
        );
      }
      if (includeProposals && !proposalsValid) {
        if (!inFlightProposalsPromise) {
          inFlightProposalsPromise = (async () => {
            const list = await firestoreListPendingAndRecentProposals(100);
            const rawMapped = list.map((item) => ({ ...item.data, id: item.id }));
            const mapped = mergeWithPendingMirror(rawMapped, true);
            cachedProposalsList = mapped;
            cachedProposalsAt = Date.now();
            cachedPendingProposals = mapped.filter((p) => p?.status === "pending");
            cachedPendingProposalsAt = cachedProposalsAt;
            return mapped;
          })().finally(() => {
            inFlightProposalsPromise = null;
          });
        }
        tasks.push(
          inFlightProposalsPromise.then((pList) => {
            proposalsPayload = pList;
          })
        );
      }
      await Promise.all(tasks);
      return res.json(buildResponsePayload(corePayload, proposalsPayload));
    } catch (e) {
      if (e?.quotaExceeded) {
        readQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        if (cachedCloudSnapshot) {
          const fallbackPropList = includeProposals ? mergeWithPendingMirror(cachedProposalsList || cachedPendingProposals || [], false) : null;
          return res.json(buildResponsePayload(cachedCloudSnapshot, fallbackPropList));
        }
        return res.status(200).json({
          ok: false,
          quotaExceeded: true,
          error: "Firestore daily quota exceeded"
        });
      }
      console.warn("[Cloud Snapshot Relay Error]:", e?.message || e);
      return res.status(502).json({
        ok: false,
        quotaExceeded: false,
        error: e?.message || "Failed to fetch cloud snapshot"
      });
    }
  });
  app.get("/api/cloud/proposals", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found on server" });
    }
    const force = req.query.force === "1" || req.query.force === "true";
    const onlyPending = req.query.onlyPending === "1" || req.query.onlyPending === "true";
    const now = Date.now();
    const getFallbackProposals = (pendingOnlyFlag) => {
      if (pendingOnlyFlag) {
        const merged2 = mergeWithPendingMirror(
          cachedPendingProposals || cachedProposalsList?.filter((p) => p?.status === "pending") || [],
          false
        );
        return merged2.length > 0 ? merged2 : cachedPendingProposals !== null ? cachedPendingProposals : null;
      }
      const merged = mergeWithPendingMirror(cachedProposalsList || [], false);
      return merged.length > 0 ? merged : cachedProposalsList;
    };
    if (now < readQuotaCooldownUntil) {
      const fallbackList = getFallbackProposals(onlyPending);
      if (fallbackList !== null) {
        return res.json({ ok: true, proposals: fallbackList, onlyPending, cached: true, serverTime: (/* @__PURE__ */ new Date()).toISOString() });
      }
      return res.status(200).json({
        ok: false,
        quotaExceeded: true,
        error: "Firestore daily quota exceeded"
      });
    }
    if (onlyPending) {
      if (!force && cachedPendingProposals !== null && now - cachedPendingProposalsAt < PROPOSALS_CACHE_TTL_MS) {
        return res.json({ ok: true, proposals: mergeWithPendingMirror(cachedPendingProposals, false), onlyPending: true, cached: true, serverTime: (/* @__PURE__ */ new Date()).toISOString() });
      }
      try {
        if (!inFlightPendingProposalsPromise) {
          inFlightPendingProposalsPromise = (async () => {
            const list2 = await firestoreListPendingProposals();
            const rawMapped = list2.map((item) => ({ ...item.data, id: item.id }));
            const mapped = mergeWithPendingMirror(rawMapped, false);
            cachedPendingProposals = mapped;
            cachedPendingProposalsAt = Date.now();
            return mapped;
          })().finally(() => {
            inFlightPendingProposalsPromise = null;
          });
        }
        const list = await inFlightPendingProposalsPromise;
        return res.json({ ok: true, proposals: list || [], onlyPending: true, serverTime: (/* @__PURE__ */ new Date()).toISOString() });
      } catch (e) {
        if (e?.quotaExceeded) {
          readQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
          const fallbackList = getFallbackProposals(true);
          if (fallbackList !== null) {
            return res.json({ ok: true, proposals: fallbackList, onlyPending: true, cached: true, quotaFallback: true, serverTime: (/* @__PURE__ */ new Date()).toISOString() });
          }
          return res.status(200).json({ ok: false, quotaExceeded: true, error: "Firestore daily quota exceeded" });
        }
        return res.status(502).json({ ok: false, quotaExceeded: false, error: e?.message || "Failed to fetch pending proposals" });
      }
    }
    if (!force && cachedProposalsList !== null && now - cachedProposalsAt < PROPOSALS_CACHE_TTL_MS) {
      return res.json({ ok: true, proposals: mergeWithPendingMirror(cachedProposalsList, false), cached: true, serverTime: (/* @__PURE__ */ new Date()).toISOString() });
    }
    try {
      if (!inFlightProposalsPromise) {
        inFlightProposalsPromise = (async () => {
          const list2 = await firestoreListPendingAndRecentProposals(100);
          const rawMapped = list2.map((item) => ({ ...item.data, id: item.id }));
          const mapped = mergeWithPendingMirror(rawMapped, true);
          cachedProposalsList = mapped;
          cachedProposalsAt = Date.now();
          cachedPendingProposals = mapped.filter((p) => p?.status === "pending");
          cachedPendingProposalsAt = cachedProposalsAt;
          return mapped;
        })().finally(() => {
          inFlightProposalsPromise = null;
        });
      }
      const list = await inFlightProposalsPromise;
      return res.json({ ok: true, proposals: list || [], serverTime: (/* @__PURE__ */ new Date()).toISOString() });
    } catch (e) {
      if (e?.quotaExceeded) {
        readQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        const fallbackList = getFallbackProposals(false);
        if (fallbackList !== null) {
          return res.json({ ok: true, proposals: fallbackList, cached: true, quotaFallback: true, serverTime: (/* @__PURE__ */ new Date()).toISOString() });
        }
        return res.status(200).json({
          ok: false,
          quotaExceeded: true,
          error: "Firestore daily quota exceeded"
        });
      }
      return res.status(502).json({
        ok: false,
        quotaExceeded: false,
        error: e?.message || "Failed to fetch proposals"
      });
    }
  });
  app.get("/api/cloud/diagnostics", async (req, res) => {
    setNoCacheHeaders(res);
    const probe = req.query.probe === "1" || req.query.probe === "true";
    const probeWrite = req.query.probeWrite === "1" || req.query.probeWrite === "true";
    const now = Date.now();
    const mirrorItems = Array.from(pendingProposalsMirror.values()).sort((a, b) => new Date(b?.timestamp || 0).getTime() - new Date(a?.timestamp || 0).getTime()).slice(0, 50).map((p) => ({
      id: String(p?.id || ""),
      type: String(p?.type || "edit"),
      memberName: String(p?.memberName || p?.proposedData?.name || ""),
      submittedBy: String(
        p?.authorName || p?.submittedBy || (typeof p?.clientNote === "string" ? p.clientNote.match(/\[(?:نام فرستنده[^\]]*|فرستنده|ارسال‌کننده)\]:\s*([^\n]+)/)?.[1]?.trim() || "" : "")
      ),
      timestamp: String(p?.timestamp || ""),
      status: String(p?.status || "pending")
    }));
    const cachedMembersCount = cachedCloudSnapshot?.members && typeof cachedCloudSnapshot.members === "object" ? Object.keys(cachedCloudSnapshot.members).length : 0;
    const payload = {
      ok: true,
      runtime: "node-express",
      appVersion: APP_VERSION,
      serverTime: (/* @__PURE__ */ new Date()).toISOString(),
      firebaseConfigured: Boolean(fbConfig),
      databaseId: FB_DB_ID,
      quotas: {
        readBlocked: now < readQuotaCooldownUntil,
        readCooldownRemainingSec: now < readQuotaCooldownUntil ? Math.ceil((readQuotaCooldownUntil - now) / 1e3) : 0,
        writeBlocked: now < writeQuotaCooldownUntil,
        writeCooldownRemainingSec: now < writeQuotaCooldownUntil ? Math.ceil((writeQuotaCooldownUntil - now) / 1e3) : 0
      },
      caches: {
        snapshotCached: Boolean(cachedCloudSnapshot),
        snapshotAgeSec: cachedCloudSnapshotAt > 0 ? Math.round((now - cachedCloudSnapshotAt) / 1e3) : null,
        cachedMembersCount,
        proposalsCacheCount: Array.isArray(cachedProposalsList) ? cachedProposalsList.length : null,
        pendingProposalsCacheCount: Array.isArray(cachedPendingProposals) ? cachedPendingProposals.length : null,
        pendingProposalsAgeSec: cachedPendingProposalsAt > 0 ? Math.round((now - cachedPendingProposalsAt) / 1e3) : null
      },
      pendingMirror: {
        pendingCount: pendingProposalsMirror.size,
        resolvedHistoryCount: resolvedProposalIdsMirror.size,
        items: mirrorItems
      },
      probes: null
    };
    if (probe && fbConfig) {
      const readProbe = { status: "skipped", durationMs: 0, pendingCount: 0 };
      const tReadStart = Date.now();
      try {
        const list = await firestoreListPendingProposals();
        readQuotaCooldownUntil = 0;
        const rawMapped = list.map((item) => ({ ...item.data, id: item.id }));
        const merged = mergeWithPendingMirror(rawMapped, false);
        cachedPendingProposals = merged;
        cachedPendingProposalsAt = Date.now();
        readProbe.status = "ok";
        readProbe.durationMs = Date.now() - tReadStart;
        readProbe.pendingCount = list.length;
      } catch (e) {
        readProbe.durationMs = Date.now() - tReadStart;
        if (e?.quotaExceeded) {
          readQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
          readProbe.status = "quota_exceeded";
          readProbe.error = "Firestore daily read quota reached (429)";
        } else {
          readProbe.status = "error";
          readProbe.error = String(e?.message || e || "Read probe failed").slice(0, 200);
        }
      }
      let writeProbe = null;
      if (probeWrite) {
        writeProbe = { status: "skipped", durationMs: 0 };
        const tWriteStart = Date.now();
        const probeDocId = `diag_probe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        try {
          await firestoreSetDoc(
            "test",
            probeDocId,
            { ok: true, probeAt: (/* @__PURE__ */ new Date()).toISOString(), source: "admin_diagnostics" },
            false
          );
          await firestoreDeleteDoc("test", probeDocId).catch(() => {
          });
          writeQuotaCooldownUntil = 0;
          writeProbe.status = "ok";
          writeProbe.durationMs = Date.now() - tWriteStart;
        } catch (e) {
          writeProbe.durationMs = Date.now() - tWriteStart;
          if (e?.quotaExceeded) {
            writeQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
            writeProbe.status = "quota_exceeded";
            writeProbe.error = "Firestore daily write quota reached (429)";
          } else {
            writeProbe.status = "error";
            writeProbe.error = String(e?.message || e || "Write probe failed").slice(0, 200);
          }
        }
      }
      payload.quotas = {
        readBlocked: Date.now() < readQuotaCooldownUntil,
        readCooldownRemainingSec: Date.now() < readQuotaCooldownUntil ? Math.ceil((readQuotaCooldownUntil - Date.now()) / 1e3) : 0,
        writeBlocked: Date.now() < writeQuotaCooldownUntil,
        writeCooldownRemainingSec: Date.now() < writeQuotaCooldownUntil ? Math.ceil((writeQuotaCooldownUntil - Date.now()) / 1e3) : 0
      };
      payload.probes = { read: readProbe, write: writeProbe };
    }
    return res.json(payload);
  });
  app.get("/api/cloud/cemetery-map", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found on server" });
    }
    if (Date.now() < readQuotaCooldownUntil) {
      return res.status(200).json({
        ok: false,
        quotaExceeded: true,
        error: "Firestore daily quota exceeded"
      });
    }
    try {
      const meta = await firestoreGetDoc("app_settings", "cemetery_map_meta");
      if (!meta) {
        return res.json({ ok: true, record: null });
      }
      let fullUrl = typeof meta.url === "string" ? meta.url : "";
      const chunkCount = typeof meta.chunkCount === "number" ? meta.chunkCount : 0;
      if (!fullUrl && chunkCount > 0) {
        const chunkDocs = await Promise.all(
          Array.from(
            { length: chunkCount },
            (_, i) => firestoreGetDoc("cemetery_map_chunks", `chunk_${i}`)
          )
        );
        const parts = chunkDocs.map((d) => d && typeof d.data === "string" ? d.data : "");
        if (parts.some((p) => !p)) {
          return res.json({ ok: true, record: null });
        }
        fullUrl = parts.join("");
      }
      if (!fullUrl) {
        return res.json({ ok: true, record: null });
      }
      return res.json({
        ok: true,
        record: {
          url: fullUrl,
          fileType: meta.fileType === "pdf" ? "pdf" : "image",
          fileName: meta.fileName || (meta.fileType === "pdf" ? "cemetery-map.pdf" : "cemetery-map.jpg"),
          fileSize: meta.fileSize,
          fileSizeBytes: meta.fileSizeBytes,
          updatedAt: meta.updatedAt || (/* @__PURE__ */ new Date()).toISOString()
        }
      });
    } catch (e) {
      if (e?.quotaExceeded) {
        readQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        return res.status(200).json({
          ok: false,
          quotaExceeded: true,
          error: "Firestore daily quota exceeded"
        });
      }
      return res.status(502).json({
        ok: false,
        quotaExceeded: false,
        error: e?.message || "Failed to load cemetery map from cloud"
      });
    }
  });
  app.post("/api/cloud/write", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found on server" });
    }
    const reqAction = req.body?.action;
    const isCriticalProposalOp = reqAction === "submit_proposal" || reqAction === "approve_proposal" || reqAction === "reject_proposal";
    if (!isCriticalProposalOp && Date.now() < writeQuotaCooldownUntil) {
      return res.status(200).json({
        ok: false,
        quotaExceeded: true,
        error: "Firestore daily write quota exceeded"
      });
    }
    try {
      const { action, payload } = req.body || {};
      if (!action) {
        return res.status(400).json({ ok: false, error: "Missing write action" });
      }
      switch (action) {
        case "save_member": {
          const member = payload;
          if (!member || !member.id) {
            return res.status(400).json({ ok: false, error: "Invalid member payload" });
          }
          await firestoreSetDoc("members", String(member.id), member, false);
          break;
        }
        case "save_members_batch": {
          const list = Array.isArray(payload?.members) ? payload.members : payload?.members && typeof payload.members === "object" ? Object.values(payload.members) : [];
          const writes = list.filter((m) => m && m.id).map((m) => ({
            update: {
              name: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(String(m.id))}`,
              fields: plainObjectToFirestoreFields(m)
            }
          }));
          if (writes.length > 0) {
            await firestoreCommitWrites(writes);
          }
          break;
        }
        case "delete_member": {
          const memberId = typeof payload === "string" ? payload : payload?.id;
          if (!memberId) {
            return res.status(400).json({ ok: false, error: "Missing memberId" });
          }
          await firestoreDeleteDoc("members", String(memberId));
          break;
        }
        case "delete_members_batch": {
          const memberIds = Array.isArray(payload?.memberIds) ? payload.memberIds : [];
          if (memberIds.length > 0) {
            const writes = memberIds.map((id) => ({
              delete: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(String(id))}`
            }));
            await firestoreCommitWrites(writes);
          }
          break;
        }
        case "clear_all_members": {
          const existing = await firestoreListCollection("members");
          if (existing.length > 0) {
            const writes = existing.map((d) => ({
              delete: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(d.id)}`
            }));
            await firestoreCommitWrites(writes);
          }
          break;
        }
        case "save_all_members": {
          const membersObj = payload?.members || {};
          const clearExisting = Boolean(payload?.clearExisting);
          if (clearExisting) {
            const existing = await firestoreListCollection("members");
            if (existing.length > 0) {
              const delWrites = existing.map((d) => ({
                delete: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(d.id)}`
              }));
              await firestoreCommitWrites(delWrites);
            }
          }
          const entries = Object.entries(membersObj);
          if (entries.length > 0) {
            const setWrites = entries.map(([id, member]) => ({
              update: {
                name: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(id)}`,
                fields: plainObjectToFirestoreFields(member || {})
              }
            }));
            await firestoreCommitWrites(setWrites);
          }
          break;
        }
        case "save_settings": {
          const settings = payload || {};
          const nextSettingsRev = `srev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          const nowIso = (/* @__PURE__ */ new Date()).toISOString();
          serverSettingsRevision = nextSettingsRev;
          serverSettingsUpdatedAt = nowIso;
          persistDataRevision();
          await firestoreSetDoc(
            "app_settings",
            "global",
            { ...settings, settingsRevision: nextSettingsRev, settingsUpdatedAt: nowIso, updatedAt: nowIso },
            true
          );
          if (settings.twaPackageName !== void 0 || settings.twaSha256Fingerprints !== void 0) {
            twaConfigCache = {
              packageName: settings.twaPackageName !== void 0 ? normalizeTwaPackageName(settings.twaPackageName) : twaConfigCache.packageName,
              rawFingerprints: settings.twaSha256Fingerprints !== void 0 ? String(settings.twaSha256Fingerprints || "") : twaConfigCache.rawFingerprints,
              fingerprints: settings.twaSha256Fingerprints !== void 0 ? parseTwaFingerprints(settings.twaSha256Fingerprints) : twaConfigCache.fingerprints,
              updatedAt: Date.now()
            };
          }
          break;
        }
        case "save_features_visibility": {
          const config = payload || {};
          await firestoreSetDoc(
            "app_settings",
            "features_visibility",
            { ...config, updatedAt: (/* @__PURE__ */ new Date()).toISOString() },
            true
          );
          break;
        }
        case "save_deleted_ids": {
          const ids = Array.isArray(payload?.ids) ? payload.ids : [];
          if (ids.length > 0) {
            const existingDoc = await firestoreGetDoc("settings", "deleted_manifest").catch(() => null);
            const existingIds = Array.isArray(existingDoc?.deletedIds) ? existingDoc.deletedIds : [];
            const merged = Array.from(/* @__PURE__ */ new Set([...existingIds, ...ids]));
            await firestoreSetDoc(
              "settings",
              "deleted_manifest",
              { deletedIds: merged, updatedAt: (/* @__PURE__ */ new Date()).toISOString() },
              true
            );
          }
          break;
        }
        case "remove_deleted_ids": {
          const idsToRemove = new Set(Array.isArray(payload?.ids) ? payload.ids.map(String) : []);
          const clearAll = Boolean(payload?.clearAll);
          if (clearAll) {
            await firestoreSetDoc(
              "settings",
              "deleted_manifest",
              { deletedIds: [], updatedAt: (/* @__PURE__ */ new Date()).toISOString() },
              true
            );
          } else if (idsToRemove.size > 0) {
            const existingDoc = await firestoreGetDoc("settings", "deleted_manifest").catch(() => null);
            const existingIds = Array.isArray(existingDoc?.deletedIds) ? existingDoc.deletedIds : [];
            const filtered = existingIds.filter((id) => !idsToRemove.has(String(id)));
            if (filtered.length !== existingIds.length) {
              await firestoreSetDoc(
                "settings",
                "deleted_manifest",
                { deletedIds: filtered, updatedAt: (/* @__PURE__ */ new Date()).toISOString() },
                true
              );
            }
          }
          break;
        }
        case "submit_proposal":
        case "record_audit_log": {
          const entry = payload;
          if (!entry || !entry.id) {
            return res.status(400).json({ ok: false, error: "Invalid proposal/audit payload" });
          }
          await firestoreSetDoc("change_proposals", String(entry.id), entry, false);
          break;
        }
        case "approve_proposal": {
          const proposal = payload?.proposal || payload;
          if (!proposal || !proposal.id) {
            return res.status(400).json({ ok: false, error: "Invalid proposal payload" });
          }
          if (proposal.type === "add" || proposal.type === "edit") {
            if (proposal.proposedData?.id) {
              const cleanedPrimary = await restoreOmittedMediaBeforeSave(proposal.proposedData, cachedCloudSnapshot?.members);
              await firestoreSetDoc("members", String(cleanedPrimary.id), cleanedPrimary, false);
            }
            if (proposal.batchUpdates && typeof proposal.batchUpdates === "object") {
              for (const mData of Object.values(proposal.batchUpdates)) {
                if (mData && mData.id) {
                  const cleanedRel = await restoreOmittedMediaBeforeSave(mData, cachedCloudSnapshot?.members);
                  await firestoreSetDoc("members", String(cleanedRel.id), cleanedRel, false);
                }
              }
            }
          } else if (proposal.type === "delete" && proposal.memberId) {
            await firestoreDeleteDoc("members", String(proposal.memberId));
          } else if (proposal.type === "bulk" && proposal.proposedData) {
            const entries = Object.entries(proposal.proposedData);
            const setWrites = entries.map(([id, member]) => ({
              update: {
                name: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(id)}`,
                fields: plainObjectToFirestoreFields(member || {})
              }
            }));
            await firestoreCommitWrites(setWrites);
          } else if (proposal.type === "settings" && proposal.proposedData) {
            await firestoreSetDoc(
              "app_settings",
              "global",
              { ...proposal.proposedData, updatedAt: (/* @__PURE__ */ new Date()).toISOString() },
              true
            );
          }
          await firestoreSetDoc(
            "change_proposals",
            String(proposal.id),
            {
              status: "approved",
              approvedAt: (/* @__PURE__ */ new Date()).toISOString(),
              approvedBy: proposal.approvedBy || "\u0645\u062F\u06CC\u0631 \u0633\u0627\u0645\u0627\u0646\u0647 (\u062A\u0623\u06CC\u06CC\u062F \u0634\u062F\u0647)"
            },
            true
          );
          break;
        }
        case "reject_proposal": {
          const proposalId = typeof payload === "string" ? payload : payload?.proposalId;
          if (!proposalId) {
            return res.status(400).json({ ok: false, error: "Missing proposalId" });
          }
          await firestoreSetDoc(
            "change_proposals",
            String(proposalId),
            {
              status: "rejected",
              approvedAt: (/* @__PURE__ */ new Date()).toISOString(),
              approvedBy: "\u0645\u062F\u06CC\u0631 \u0633\u0627\u0645\u0627\u0646\u0647 (\u0631\u062F \u062F\u0631\u062E\u0648\u0627\u0633\u062A)"
            },
            true
          );
          break;
        }
        case "save_quran_session": {
          const session = payload;
          if (!session || !session.id) {
            return res.status(400).json({ ok: false, error: "Invalid quran session payload" });
          }
          await firestoreSetDoc("quran_gatherings", String(session.id), session, false);
          break;
        }
        case "save_quran_volunteer": {
          const volunteer = payload;
          if (!volunteer || !volunteer.id) {
            return res.status(400).json({ ok: false, error: "Invalid volunteer payload" });
          }
          await firestoreSetDoc("quran_host_volunteers", String(volunteer.id), volunteer, true);
          break;
        }
        case "delete_quran_volunteer": {
          const volunteerId = typeof payload === "string" ? payload : payload?.id;
          if (!volunteerId) {
            return res.status(400).json({ ok: false, error: "Missing volunteerId" });
          }
          await firestoreDeleteDoc("quran_host_volunteers", String(volunteerId));
          break;
        }
        case "save_quran_report": {
          const report = payload;
          if (!report || !report.id) {
            return res.status(400).json({ ok: false, error: "Invalid quran report payload" });
          }
          await firestoreSetDoc("quran_session_reports", String(report.id), report, true);
          break;
        }
        case "delete_quran_report": {
          const reportId = typeof payload === "string" ? payload : payload?.id;
          if (!reportId) {
            return res.status(400).json({ ok: false, error: "Missing reportId" });
          }
          await firestoreDeleteDoc("quran_session_reports", String(reportId));
          break;
        }
        case "save_cemetery_map": {
          const rec = payload || {};
          const rawUrl = typeof rec.url === "string" ? rec.url : "";
          if (!rawUrl) {
            return res.status(400).json({ ok: false, error: "Missing cemetery map url" });
          }
          const existingChunks = await firestoreListCollection("cemetery_map_chunks").catch(() => []);
          const CHUNK_SIZE = 45e4;
          const needsChunking = rawUrl.length > 55e4;
          const chunks = [];
          if (needsChunking) {
            for (let i = 0; i < rawUrl.length; i += CHUNK_SIZE) {
              chunks.push(rawUrl.slice(i, i + CHUNK_SIZE));
            }
          }
          if (existingChunks.length > 0) {
            const delWrites = existingChunks.map((d) => ({
              delete: `${FB_DOC_BASE_PATH}/cemetery_map_chunks/${encodeURIComponent(d.id)}`
            }));
            await firestoreCommitWrites(delWrites);
          }
          if (chunks.length > 0) {
            const chunkWrites = chunks.map((chunkStr, idx) => ({
              update: {
                name: `${FB_DOC_BASE_PATH}/cemetery_map_chunks/chunk_${idx}`,
                fields: plainObjectToFirestoreFields({ index: idx, data: chunkStr })
              }
            }));
            await firestoreCommitWrites(chunkWrites);
          }
          await firestoreSetDoc(
            "app_settings",
            "cemetery_map_meta",
            {
              url: needsChunking ? "" : rawUrl,
              chunkCount: chunks.length,
              fileType: rec.fileType === "pdf" ? "pdf" : "image",
              fileName: rec.fileName || (rec.fileType === "pdf" ? "cemetery-map.pdf" : "cemetery-map.jpg"),
              fileSize: rec.fileSize || null,
              fileSizeBytes: typeof rec.fileSizeBytes === "number" ? rec.fileSizeBytes : null,
              updatedAt: rec.updatedAt || (/* @__PURE__ */ new Date()).toISOString()
            },
            false
          );
          break;
        }
        case "delete_cemetery_map": {
          await firestoreDeleteDoc("app_settings", "cemetery_map_meta").catch(() => {
          });
          const existingChunks = await firestoreListCollection("cemetery_map_chunks").catch(() => []);
          if (existingChunks.length > 0) {
            const delWrites = existingChunks.map((d) => ({
              delete: `${FB_DOC_BASE_PATH}/cemetery_map_chunks/${encodeURIComponent(d.id)}`
            }));
            await firestoreCommitWrites(delWrites);
          }
          break;
        }
        case "save_reunion_settings": {
          const s = payload && typeof payload === "object" ? payload : {};
          await firestoreSetDoc(
            "app_settings",
            "reunion_settings",
            { ...s, updatedAt: (/* @__PURE__ */ new Date()).toISOString() },
            true
          );
          break;
        }
        case "save_reunion_attendee": {
          const att = payload;
          const attId = String(att?.id || "").trim();
          if (!att || !/^[a-zA-Z0-9_-]{3,80}$/.test(attId)) {
            return res.status(400).json({ ok: false, error: "Invalid reunion attendee id" });
          }
          const cleanAtt = {
            id: attId,
            name: String(att.name || "").trim().slice(0, 120),
            clanOrBranch: String(att.clanOrBranch || "").trim().slice(0, 120),
            guestCount: Math.max(1, Math.min(50, Math.floor(Number(att.guestCount) || 1))),
            contact: String(att.contact || "").trim().slice(0, 80),
            message: String(att.message || "").trim().slice(0, 500),
            registeredAt: String(att.registeredAt || "").trim().slice(0, 60),
            status: att.status === "approved" || att.status === "rejected" ? att.status : "pending",
            ...att.rejectionReason ? { rejectionReason: String(att.rejectionReason).trim().slice(0, 300) } : {},
            ...att.notes ? { notes: String(att.notes).trim().slice(0, 300) } : {},
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          await firestoreSetDoc("reunion_attendees", attId, cleanAtt, true);
          break;
        }
        case "approve_all_reunion_attendees": {
          const existingList = await firestoreListCollection("reunion_attendees");
          const pendingDocs = existingList.filter((item) => item.data?.status === "pending");
          if (pendingDocs.length > 0) {
            const nowIso = (/* @__PURE__ */ new Date()).toISOString();
            const writes = pendingDocs.map((item) => ({
              update: {
                name: `${FB_DOC_BASE_PATH}/reunion_attendees/${encodeURIComponent(item.id)}`,
                fields: plainObjectToFirestoreFields({ ...item.data, id: item.data?.id || item.id, status: "approved", updatedAt: nowIso })
              }
            }));
            await firestoreCommitWrites(writes);
          }
          break;
        }
        case "delete_reunion_attendee": {
          const rawId = typeof payload === "string" ? payload : payload?.id;
          const attId = String(rawId || "").trim();
          if (!/^[a-zA-Z0-9_-]{3,80}$/.test(attId)) {
            return res.status(400).json({ ok: false, error: "Missing or invalid attendeeId" });
          }
          await firestoreDeleteDoc("reunion_attendees", attId);
          break;
        }
        case "save_resemblance_vote": {
          const pairKey = String(payload?.pairKey || "").trim();
          if (!/^[a-zA-Z0-9_-]{3,140}$/.test(pairKey)) {
            return res.status(400).json({ ok: false, error: "Invalid resemblance pairKey" });
          }
          const existing = await firestoreGetDoc("app_settings", "resemblance_votes").catch(() => null);
          const currentVal = existing && typeof existing[pairKey] === "number" && Number.isFinite(existing[pairKey]) ? Math.max(0, Math.floor(existing[pairKey])) : 0;
          const nextVal = currentVal + 1;
          await firestoreSetDoc(
            "app_settings",
            "resemblance_votes",
            { [pairKey]: nextVal, updatedAt: (/* @__PURE__ */ new Date()).toISOString() },
            true
          );
          if (cachedCloudSnapshot) {
            cachedCloudSnapshot.resemblanceVotes = {
              ...cachedCloudSnapshot.resemblanceVotes || {},
              [pairKey]: nextVal
            };
            cachedCloudSnapshotAt = Date.now();
          }
          return res.json({ ok: true, pairKey, count: nextVal, serverTime: (/* @__PURE__ */ new Date()).toISOString() });
        }
        case "save_community_ads_settings": {
          const s = payload && typeof payload === "object" ? payload : {};
          const parsedMax = Number(s.maxDisplayedAds);
          const cleanAdsSettings = {
            sectionTitle: String(s.sectionTitle || "\u062A\u0628\u0644\u06CC\u063A\u0627\u062A \u0634\u0645\u0627").trim().slice(0, 120) || "\u062A\u0628\u0644\u06CC\u063A\u0627\u062A \u0634\u0645\u0627",
            sectionSubtitle: String(s.sectionSubtitle || "").trim().slice(0, 240),
            maxDisplayedAds: Number.isFinite(parsedMax) && parsedMax >= 1 ? Math.min(50, Math.floor(parsedMax)) : 3,
            enableGoogleSeo: s.enableGoogleSeo !== false,
            seoTitle: String(s.seoTitle || "").trim().slice(0, 140),
            seoDescription: String(s.seoDescription || "").trim().slice(0, 320),
            seoKeywords: String(s.seoKeywords || "").trim().slice(0, 500),
            allowImageAds: s.allowImageAds !== false,
            allowAudioAds: s.allowAudioAds !== false,
            allowVideoAds: s.allowVideoAds !== false,
            showAdvertiserContact: s.showAdvertiserContact !== false,
            showCategoryFilter: s.showCategoryFilter !== false,
            showTreeMemberBadge: s.showTreeMemberBadge !== false,
            defaultCtaLabel: String(s.defaultCtaLabel || "\u0645\u0634\u0627\u0647\u062F\u0647 \u0648 \u062A\u0645\u0627\u0633").trim().slice(0, 80),
            announcementText: String(s.announcementText || "").trim().slice(0, 600),
            adminContactPhone: String(s.adminContactPhone || "").trim().slice(0, 40),
            layoutStyle: s.layoutStyle === "carousel" ? "carousel" : "grid",
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          await firestoreSetDoc("app_settings", "community_ads_settings", cleanAdsSettings, true);
          break;
        }
        case "save_community_ad": {
          if (!payload?.id) return res.status(400).json({ ok: false, error: "Missing community ad id" });
          const safeMediaUrl = String(payload.mediaUrl || "").trim();
          if (safeMediaUrl.length > 75e4) {
            return res.status(400).json({ ok: false, error: "\u062D\u062C\u0645 \u0641\u0627\u06CC\u0644 \u0631\u0633\u0627\u0646\u0647 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u062A\u0635\u0648\u06CC\u0631 \u06A9\u0645\u200C\u062D\u062C\u0645\u200C\u062A\u0631 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F \u06CC\u0627 \u0641\u0627\u06CC\u0644 \u0631\u0627 \u0622\u067E\u0644\u0648\u062F \u0646\u0645\u0627\u06CC\u06CC\u062F." });
          }
          if (safeMediaUrl && !/^(https?:\/\/|\/api\/|\/uploads\/|data:(image|audio|video)\/)/i.test(safeMediaUrl)) {
            return res.status(400).json({ ok: false, error: "\u0622\u062F\u0631\u0633 \u0641\u0627\u06CC\u0644 \u0631\u0633\u0627\u0646\u0647 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
          }
          const webCheck = sanitizeHttpUrl(payload.websiteUrl);
          if (!webCheck.valid) {
            return res.status(400).json({ ok: false, error: "\u0622\u062F\u0631\u0633 \u0648\u0628\u200C\u0633\u0627\u06CC\u062A \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A (\u0641\u0642\u0637 http/https \u0645\u062C\u0627\u0632 \u0627\u0633\u062A)." });
          }
          const safeThumb = String(payload.thumbnailUrl || "").trim();
          if (safeThumb.length > 75e4) {
            return res.status(400).json({ ok: false, error: "\u062D\u062C\u0645 \u062A\u0635\u0648\u06CC\u0631 \u06A9\u0627\u0648\u0631 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A." });
          }
          const cleanAd = {
            id: String(payload.id).trim().slice(0, 100),
            title: String(payload.title || "").trim().slice(0, 140),
            description: String(payload.description || "").trim().slice(0, 1200),
            mediaType: payload.mediaType === "audio" ? "audio" : payload.mediaType === "video" ? "video" : "image",
            mediaUrl: safeMediaUrl,
            thumbnailUrl: safeThumb && /^(https?:\/\/|\/api\/|\/uploads\/|data:image\/)/i.test(safeThumb) ? safeThumb : "",
            ownerType: payload.ownerType === "member" ? "member" : "external",
            linkedMemberId: String(payload.linkedMemberId || "").trim().slice(0, 120),
            advertiserName: String(payload.advertiserName || "").trim().slice(0, 140),
            contactPhone: String(payload.contactPhone || "").trim().slice(0, 40),
            contactWhatsapp: String(payload.contactWhatsapp || "").trim().slice(0, 40),
            websiteUrl: webCheck.value || "",
            category: String(payload.category || "").trim().slice(0, 80),
            keywords: String(payload.keywords || "").trim().slice(0, 400),
            city: String(payload.city || "").trim().slice(0, 80),
            status: payload.status === "draft" ? "draft" : payload.status === "expired" ? "expired" : "active",
            isFeatured: Boolean(payload.isFeatured),
            sortOrder: Number.isFinite(Number(payload.sortOrder)) ? Math.max(0, Math.floor(Number(payload.sortOrder))) : 10,
            allowGoogleIndexing: payload.allowGoogleIndexing !== false,
            startDate: String(payload.startDate || "").trim().slice(0, 40),
            endDate: String(payload.endDate || "").trim().slice(0, 40),
            createdAt: String(payload.createdAt || (/* @__PURE__ */ new Date()).toISOString()),
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          await firestoreSetDoc("community_ads", cleanAd.id, cleanAd, true);
          break;
        }
        case "delete_community_ad": {
          const adId = typeof payload === "string" ? payload : payload?.id;
          if (!adId) return res.status(400).json({ ok: false, error: "Missing community ad id" });
          await firestoreDeleteDoc("community_ads", String(adId));
          break;
        }
        case "save_charity_settings": {
          const s = payload && typeof payload === "object" ? payload : {};
          const bankCheck = sanitizeHttpUrl(s.bankPaymentUrl);
          if (!bankCheck.valid) {
            return res.status(400).json({ ok: false, error: "\u0644\u06CC\u0646\u06A9 \u062F\u0631\u06AF\u0627\u0647 \u0628\u0627\u0646\u06A9\u06CC \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A (\u0641\u0642\u0637 http/https \u0645\u062C\u0627\u0632 \u0627\u0633\u062A)." });
          }
          const secCheck = sanitizeHttpUrl(s.secondaryPaymentUrl);
          if (!secCheck.valid) {
            return res.status(400).json({ ok: false, error: "\u0644\u06CC\u0646\u06A9 \u067E\u0631\u062F\u0627\u062E\u062A \u062F\u0648\u0645 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A (\u0641\u0642\u0637 http/https \u0645\u062C\u0627\u0632 \u0627\u0633\u062A)." });
          }
          const cleanCampaigns = Array.isArray(s.campaigns) ? s.campaigns.slice(0, 20).map((c) => ({
            id: String(c?.id || `ccamp_${Date.now().toString(36)}`).slice(0, 80),
            title: String(c?.title || "").trim().slice(0, 140),
            description: String(c?.description || "").trim().slice(0, 400),
            targetAmount: Math.max(0, Math.floor(Number(c?.targetAmount) || 0)),
            collectedAmount: Math.max(0, Math.floor(Number(c?.collectedAmount) || 0)),
            deadline: String(c?.deadline || "").trim().slice(0, 40),
            status: c?.status === "completed" ? "completed" : "active"
          })).filter((c) => Boolean(c.title)) : [];
          const cleanCharitySettings = {
            fundName: String(s.fundName || "").trim().slice(0, 140),
            subtitle: String(s.subtitle || "").trim().slice(0, 200),
            description: String(s.description || "").trim().slice(0, 800),
            currencyUnit: s.currencyUnit === "\u0631\u06CC\u0627\u0644" ? "\u0631\u06CC\u0627\u0644" : "\u062A\u0648\u0645\u0627\u0646",
            monthlyFeeAmount: Math.max(0, Math.floor(Number(s.monthlyFeeAmount) || 0)),
            annualFeeAmount: Math.max(0, Math.floor(Number(s.annualFeeAmount) || 0)),
            maxLoanAmount: Math.max(0, Math.floor(Number(s.maxLoanAmount) || 0)),
            maxLoanInstallments: Math.max(1, Math.min(240, Math.floor(Number(s.maxLoanInstallments) || 24))),
            monthlyDueDay: Math.max(1, Math.min(31, Math.floor(Number(s.monthlyDueDay) || 5))),
            loanRulesSummary: String(s.loanRulesSummary || "").trim().slice(0, 800),
            managerSupportPhone: String(s.managerSupportPhone || "").trim().slice(0, 40),
            committeeMember1Name: String(s.committeeMember1Name || "").trim().slice(0, 100),
            committeeMember2Name: String(s.committeeMember2Name || "").trim().slice(0, 100),
            announcementText: String(s.announcementText || "").trim().slice(0, 400),
            campaigns: cleanCampaigns,
            bankPaymentUrl: bankCheck.value,
            secondaryPaymentUrl: secCheck.value,
            cardNumber: String(s.cardNumber || "").trim().slice(0, 40),
            shabaNumber: String(s.shabaNumber || "").trim().slice(0, 40),
            accountHolderName: String(s.accountHolderName || "").trim().slice(0, 120),
            publicReportSections: s.publicReportSections && typeof s.publicReportSections === "object" ? s.publicReportSections : {},
            publicReportSectionsMobile: s.publicReportSectionsMobile && typeof s.publicReportSectionsMobile === "object" ? s.publicReportSectionsMobile : {},
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          await firestoreSetDoc("app_settings", "charity_fund_settings", cleanCharitySettings, true);
          break;
        }
        case "save_charity_member": {
          const raw = payload;
          const mId = String(raw?.id || "").trim();
          if (!raw || !/^[a-zA-Z0-9_-]{3,80}$/.test(mId)) {
            return res.status(400).json({ ok: false, error: "Invalid charity member id" });
          }
          const cleanMember = sanitizeCharityMemberPublic({ ...raw, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }, mId);
          if (!cleanMember || !cleanMember.fullName || !cleanMember.username) {
            return res.status(400).json({ ok: false, error: "Missing required member fields" });
          }
          await firestoreSetDoc("charity_fund_members", mId, cleanMember, true);
          break;
        }
        case "delete_charity_member": {
          const mId = String(typeof payload === "string" ? payload : payload?.id || "").trim();
          if (!/^[a-zA-Z0-9_-]{3,80}$/.test(mId)) {
            return res.status(400).json({ ok: false, error: "Invalid charity member id" });
          }
          await firestoreDeleteDoc("charity_fund_members", mId);
          break;
        }
        case "save_charity_transaction": {
          const raw = payload;
          const txId = String(raw?.id || "").trim();
          if (!raw || !/^[a-zA-Z0-9_-]{3,80}$/.test(txId)) {
            return res.status(400).json({ ok: false, error: "Invalid transaction id" });
          }
          const allowedTypes = ["membership_dues", "charity_donation", "loan_disbursement", "loan_repayment", "charity_grant", "fund_expense"];
          const resolvedType = allowedTypes.includes(raw.type) ? raw.type : "membership_dues";
          const resolvedBucket = raw.fundBucket === "qard" || raw.fundBucket === "zakat" ? raw.fundBucket : resolvedType === "membership_dues" || resolvedType === "loan_disbursement" || resolvedType === "loan_repayment" ? "qard" : "zakat";
          const rawComm = raw.investigationCommittee && typeof raw.investigationCommittee === "object" ? raw.investigationCommittee : null;
          const cleanCommittee = rawComm ? {
            ...rawComm.firstApprover ? { firstApprover: String(rawComm.firstApprover).trim().slice(0, 100) } : {},
            firstApproved: Boolean(rawComm.firstApproved),
            ...rawComm.secondApprover ? { secondApprover: String(rawComm.secondApprover).trim().slice(0, 100) } : {},
            secondApproved: Boolean(rawComm.secondApproved),
            ...rawComm.verifiedAt ? { verifiedAt: String(rawComm.verifiedAt).trim().slice(0, 60) } : {},
            ...rawComm.notes ? { notes: String(rawComm.notes).trim().slice(0, 300) } : {}
          } : void 0;
          const cleanTx = {
            id: txId,
            ...raw.memberId ? { memberId: String(raw.memberId).slice(0, 80) } : {},
            ...raw.memberName ? { memberName: String(raw.memberName).trim().slice(0, 120) } : {},
            type: resolvedType,
            fundBucket: resolvedBucket,
            amount: Math.max(0, Math.floor(Number(raw.amount) || 0)),
            dateStr: String(raw.dateStr || "").trim().slice(0, 40),
            ...raw.trackingCode ? { trackingCode: String(raw.trackingCode).trim().slice(0, 60) } : {},
            paymentMethod: raw.paymentMethod === "gateway" || raw.paymentMethod === "cash" ? raw.paymentMethod : "card",
            ...raw.planAtPayment ? { planAtPayment: raw.planAtPayment === "annual" ? "annual" : "monthly" } : {},
            status: raw.status === "approved" || raw.status === "rejected" ? raw.status : "pending",
            ...raw.notes ? { notes: String(raw.notes).trim().slice(0, 400) } : {},
            ...raw.loanId ? { loanId: String(raw.loanId).trim().slice(0, 80) } : {},
            ...typeof raw.isConfidential === "boolean" ? { isConfidential: raw.isConfidential } : {},
            ...raw.publicCategoryTitle ? { publicCategoryTitle: String(raw.publicCategoryTitle).trim().slice(0, 100) } : {},
            ...raw.confidentialCaseCode ? { confidentialCaseCode: String(raw.confidentialCaseCode).trim().slice(0, 40) } : {},
            ...cleanCommittee ? { investigationCommittee: cleanCommittee } : {},
            createdAt: String(raw.createdAt || (/* @__PURE__ */ new Date()).toISOString()),
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          await firestoreSetDoc("charity_fund_transactions", txId, cleanTx, true);
          break;
        }
        case "delete_charity_transaction": {
          const txId = String(typeof payload === "string" ? payload : payload?.id || "").trim();
          if (!/^[a-zA-Z0-9_-]{3,80}$/.test(txId)) {
            return res.status(400).json({ ok: false, error: "Invalid transaction id" });
          }
          await firestoreDeleteDoc("charity_fund_transactions", txId);
          break;
        }
        case "save_charity_loan": {
          const raw = payload;
          const loanId = String(raw?.id || "").trim();
          if (!raw || !/^[a-zA-Z0-9_-]{3,80}$/.test(loanId)) {
            return res.status(400).json({ ok: false, error: "Invalid loan id" });
          }
          const lType = raw.type === "loan" ? "loan" : raw.type === "grant" ? "grant" : "qard_al_hasan";
          const cleanLoan = {
            id: loanId,
            ...raw.borrowerMemberId ? { borrowerMemberId: String(raw.borrowerMemberId).slice(0, 80) } : {},
            borrowerName: String(raw.borrowerName || "").trim().slice(0, 120),
            ...raw.guarantorName && lType !== "grant" ? { guarantorName: String(raw.guarantorName).trim().slice(0, 120) } : {},
            type: lType,
            principalAmount: Math.max(0, Math.floor(Number(raw.principalAmount) || 0)),
            paidAmount: Math.max(0, Math.floor(Number(raw.paidAmount) || 0)),
            installmentCount: lType === "grant" ? 0 : Math.max(1, Math.min(240, Math.floor(Number(raw.installmentCount) || 12))),
            monthlyInstallmentAmount: lType === "grant" ? 0 : Math.max(0, Math.floor(Number(raw.monthlyInstallmentAmount) || 0)),
            startDate: String(raw.startDate || "").trim().slice(0, 40),
            status: raw.status === "active" || raw.status === "settled" || raw.status === "rejected" ? raw.status : "requested",
            ...raw.purpose ? { purpose: String(raw.purpose).trim().slice(0, 300) } : {},
            ...raw.notes ? { notes: String(raw.notes).trim().slice(0, 400) } : {},
            ...typeof raw.isConfidential === "boolean" ? { isConfidential: raw.isConfidential } : {},
            ...raw.confidentialCaseCode ? { confidentialCaseCode: String(raw.confidentialCaseCode).trim().slice(0, 40) } : {},
            createdAt: String(raw.createdAt || (/* @__PURE__ */ new Date()).toISOString()),
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          await firestoreSetDoc("charity_fund_loans", loanId, cleanLoan, true);
          break;
        }
        case "delete_charity_loan": {
          const loanId = String(typeof payload === "string" ? payload : payload?.id || "").trim();
          if (!/^[a-zA-Z0-9_-]{3,80}$/.test(loanId)) {
            return res.status(400).json({ ok: false, error: "Invalid loan id" });
          }
          await firestoreDeleteDoc("charity_fund_loans", loanId);
          break;
        }
        default:
          return res.status(400).json({ ok: false, error: `Unsupported action: ${action}` });
      }
      if (action === "clear_all_members" || action === "save_all_members") {
        cachedCloudSnapshot = null;
        cachedCloudSnapshotAt = 0;
      } else if (action === "submit_proposal" || action === "record_audit_log") {
        if (cachedProposalsList && payload?.id) {
          const idx = cachedProposalsList.findIndex((p) => p.id === payload.id);
          if (idx >= 0) cachedProposalsList[idx] = payload;
          else cachedProposalsList.unshift(payload);
          cachedProposalsAt = Date.now();
        } else {
          cachedProposalsList = null;
          cachedProposalsAt = 0;
        }
        if (action === "submit_proposal" && payload?.id && (payload?.status || "pending") === "pending") {
          mirrorUpsertPendingProposal(payload);
          if (cachedPendingProposals) {
            const pIdx = cachedPendingProposals.findIndex((p) => p.id === payload.id);
            if (pIdx >= 0) cachedPendingProposals[pIdx] = payload;
            else cachedPendingProposals.unshift(payload);
            cachedPendingProposalsAt = Date.now();
          } else {
            cachedPendingProposals = [payload];
            cachedPendingProposalsAt = Date.now();
          }
        }
      } else if (action === "approve_proposal") {
        const proposal = payload?.proposal || payload;
        if (proposal?.id) {
          mirrorResolveProposal(String(proposal.id));
        }
        if (cachedPendingProposals && proposal?.id) {
          cachedPendingProposals = cachedPendingProposals.filter((p) => p.id !== proposal.id);
          cachedPendingProposalsAt = Date.now();
        } else {
          cachedPendingProposals = null;
          cachedPendingProposalsAt = 0;
        }
        if (cachedProposalsList && proposal?.id) {
          cachedProposalsList = cachedProposalsList.map(
            (p) => p.id === proposal.id ? { ...p, status: "approved", approvedAt: (/* @__PURE__ */ new Date()).toISOString(), approvedBy: proposal.approvedBy || "\u0645\u062F\u06CC\u0631 \u0633\u0627\u0645\u0627\u0646\u0647 (\u062A\u0623\u06CC\u06CC\u062F \u0634\u062F\u0647)" } : p
          );
          cachedProposalsAt = Date.now();
        } else {
          cachedProposalsList = null;
          cachedProposalsAt = 0;
        }
        if (cachedCloudSnapshot?.members && proposal) {
          if ((proposal.type === "add" || proposal.type === "edit") && proposal.proposedData?.id) {
            const livePrev = cachedCloudSnapshot.members[proposal.proposedData.id] || {};
            const cleanedPrimary = { ...proposal.proposedData };
            if (Array.isArray(cleanedPrimary._omittedMediaFields)) {
              for (const f of cleanedPrimary._omittedMediaFields) {
                if (cleanedPrimary[f] === void 0 && livePrev[f] !== void 0) cleanedPrimary[f] = livePrev[f];
              }
              delete cleanedPrimary._omittedMediaFields;
            }
            cachedCloudSnapshot.members[cleanedPrimary.id] = cleanedPrimary;
            if (proposal.batchUpdates && typeof proposal.batchUpdates === "object") {
              Object.values(proposal.batchUpdates).forEach((m) => {
                if (m?.id) cachedCloudSnapshot.members[m.id] = m;
              });
            }
          } else if (proposal.type === "delete" && proposal.memberId) {
            delete cachedCloudSnapshot.members[proposal.memberId];
          } else if (proposal.type === "bulk" && proposal.proposedData) {
            Object.entries(proposal.proposedData).forEach(([id, m]) => {
              cachedCloudSnapshot.members[id] = m;
            });
          } else if (proposal.type === "settings" && proposal.proposedData) {
            cachedCloudSnapshot.settings = { ...cachedCloudSnapshot.settings || {}, ...proposal.proposedData };
          }
          cachedCloudSnapshotAt = Date.now();
        }
      } else if (action === "reject_proposal") {
        const proposalId = typeof payload === "string" ? payload : payload?.proposalId;
        if (proposalId) {
          mirrorResolveProposal(String(proposalId));
        }
        if (cachedPendingProposals && proposalId) {
          cachedPendingProposals = cachedPendingProposals.filter((p) => p.id !== proposalId);
          cachedPendingProposalsAt = Date.now();
        } else {
          cachedPendingProposals = null;
          cachedPendingProposalsAt = 0;
        }
        if (cachedProposalsList && proposalId) {
          cachedProposalsList = cachedProposalsList.map(
            (p) => p.id === proposalId ? { ...p, status: "rejected", approvedAt: (/* @__PURE__ */ new Date()).toISOString(), approvedBy: "\u0645\u062F\u06CC\u0631 \u0633\u0627\u0645\u0627\u0646\u0647 (\u0631\u062F \u062F\u0631\u062E\u0648\u0627\u0633\u062A)" } : p
          );
          cachedProposalsAt = Date.now();
        } else {
          cachedProposalsList = null;
          cachedProposalsAt = 0;
        }
      } else if (cachedCloudSnapshot) {
        if (action === "save_member" && payload?.id) {
          cachedCloudSnapshot.members = { ...cachedCloudSnapshot.members || {}, [payload.id]: payload };
        } else if (action === "save_members_batch") {
          const list = Array.isArray(payload?.members) ? payload.members : payload?.members && typeof payload.members === "object" ? Object.values(payload.members) : [];
          const nextMembers = { ...cachedCloudSnapshot.members || {} };
          list.forEach((m) => {
            if (m?.id) nextMembers[m.id] = m;
          });
          cachedCloudSnapshot.members = nextMembers;
        } else if (action === "delete_member") {
          const memberId = typeof payload === "string" ? payload : payload?.id;
          if (memberId && cachedCloudSnapshot.members) {
            delete cachedCloudSnapshot.members[memberId];
          }
        } else if (action === "delete_members_batch") {
          const ids = Array.isArray(payload?.memberIds) ? payload.memberIds : [];
          if (cachedCloudSnapshot.members) {
            ids.forEach((id) => delete cachedCloudSnapshot.members[id]);
          }
        } else if (action === "save_settings") {
          cachedCloudSnapshot.settings = { ...cachedCloudSnapshot.settings || {}, ...payload || {} };
        } else if (action === "save_features_visibility") {
          cachedCloudSnapshot.featuresVisibility = { ...cachedCloudSnapshot.featuresVisibility || {}, ...payload || {} };
        } else if (action === "save_deleted_ids") {
          const ids = Array.isArray(payload?.ids) ? payload.ids : [];
          cachedCloudSnapshot.deletedIds = Array.from(/* @__PURE__ */ new Set([...cachedCloudSnapshot.deletedIds || [], ...ids]));
        } else if (action === "remove_deleted_ids") {
          if (payload?.clearAll) {
            cachedCloudSnapshot.deletedIds = [];
          } else {
            const rem = new Set(Array.isArray(payload?.ids) ? payload.ids.map(String) : []);
            cachedCloudSnapshot.deletedIds = (cachedCloudSnapshot.deletedIds || []).filter((id) => !rem.has(String(id)));
          }
        } else if (action === "save_quran_session" && payload?.id === "current-session") {
          cachedCloudSnapshot.quranSession = payload;
        } else if (action === "save_quran_volunteer" && payload?.id) {
          const cur = Array.isArray(cachedCloudSnapshot.quranVolunteers) ? [...cachedCloudSnapshot.quranVolunteers] : [];
          const idx = cur.findIndex((v) => v.id === payload.id);
          if (idx >= 0) cur[idx] = payload;
          else cur.unshift(payload);
          cachedCloudSnapshot.quranVolunteers = cur;
        } else if (action === "delete_quran_volunteer") {
          const vId = typeof payload === "string" ? payload : payload?.id;
          if (vId && Array.isArray(cachedCloudSnapshot.quranVolunteers)) {
            cachedCloudSnapshot.quranVolunteers = cachedCloudSnapshot.quranVolunteers.filter((v) => v.id !== vId);
          }
        } else if (action === "save_quran_report" && payload?.id) {
          const cur = Array.isArray(cachedCloudSnapshot.quranReports) ? [...cachedCloudSnapshot.quranReports] : [];
          const idx = cur.findIndex((r) => r.id === payload.id);
          if (idx >= 0) cur[idx] = payload;
          else cur.unshift(payload);
          cachedCloudSnapshot.quranReports = cur;
        } else if (action === "delete_quran_report") {
          const rId = typeof payload === "string" ? payload : payload?.id;
          if (rId && Array.isArray(cachedCloudSnapshot.quranReports)) {
            cachedCloudSnapshot.quranReports = cachedCloudSnapshot.quranReports.filter((r) => r.id !== rId);
          }
        } else if (action === "save_reunion_settings") {
          cachedCloudSnapshot.reunionSettings = { ...cachedCloudSnapshot.reunionSettings || {}, ...payload || {} };
        } else if (action === "save_reunion_attendee" && payload?.id) {
          const cur = Array.isArray(cachedCloudSnapshot.reunionAttendees) ? [...cachedCloudSnapshot.reunionAttendees] : [];
          const idx = cur.findIndex((a) => a.id === payload.id);
          if (idx >= 0) cur[idx] = { ...cur[idx], ...payload };
          else cur.unshift(payload);
          cachedCloudSnapshot.reunionAttendees = cur;
        } else if (action === "approve_all_reunion_attendees") {
          if (Array.isArray(cachedCloudSnapshot.reunionAttendees)) {
            cachedCloudSnapshot.reunionAttendees = cachedCloudSnapshot.reunionAttendees.map(
              (a) => a?.status === "pending" ? { ...a, status: "approved" } : a
            );
          }
        } else if (action === "delete_reunion_attendee") {
          const aId = typeof payload === "string" ? payload : payload?.id;
          if (aId && Array.isArray(cachedCloudSnapshot.reunionAttendees)) {
            cachedCloudSnapshot.reunionAttendees = cachedCloudSnapshot.reunionAttendees.filter((a) => a.id !== aId);
          }
        } else if (action === "save_community_ads_settings") {
          cachedCloudSnapshot.communityAdsSettings = { ...cachedCloudSnapshot.communityAdsSettings || {}, ...payload || {} };
        } else if (action === "save_community_ad" && payload?.id) {
          const cur = Array.isArray(cachedCloudSnapshot.communityAds) ? [...cachedCloudSnapshot.communityAds] : [];
          const idx = cur.findIndex((a) => a.id === payload.id);
          if (idx >= 0) cur[idx] = { ...cur[idx], ...payload };
          else cur.unshift(payload);
          cachedCloudSnapshot.communityAds = cur;
        } else if (action === "delete_community_ad") {
          const adId = typeof payload === "string" ? payload : payload?.id;
          if (adId && Array.isArray(cachedCloudSnapshot.communityAds)) {
            cachedCloudSnapshot.communityAds = cachedCloudSnapshot.communityAds.filter((a) => a.id !== adId);
          }
        } else if (action === "save_charity_settings") {
          cachedCloudSnapshot.charitySettings = { ...cachedCloudSnapshot.charitySettings || {}, ...payload || {} };
        } else if (action === "save_charity_member" && payload?.id) {
          const safeM = sanitizeCharityMemberPublic(payload, payload.id);
          if (safeM) {
            const cur = Array.isArray(cachedCloudSnapshot.charityMembers) ? [...cachedCloudSnapshot.charityMembers] : [];
            const idx = cur.findIndex((m) => m.id === safeM.id);
            if (idx >= 0) cur[idx] = { ...cur[idx], ...safeM };
            else cur.unshift(safeM);
            cachedCloudSnapshot.charityMembers = cur;
          }
        } else if (action === "delete_charity_member") {
          const mId = typeof payload === "string" ? payload : payload?.id;
          if (mId && Array.isArray(cachedCloudSnapshot.charityMembers)) {
            cachedCloudSnapshot.charityMembers = cachedCloudSnapshot.charityMembers.filter((m) => m.id !== mId);
          }
        } else if (action === "save_charity_transaction" && payload?.id) {
          const cur = Array.isArray(cachedCloudSnapshot.charityTransactions) ? [...cachedCloudSnapshot.charityTransactions] : [];
          const idx = cur.findIndex((t) => t.id === payload.id);
          if (idx >= 0) cur[idx] = { ...cur[idx], ...payload };
          else cur.unshift(payload);
          cachedCloudSnapshot.charityTransactions = cur;
        } else if (action === "delete_charity_transaction") {
          const txId = typeof payload === "string" ? payload : payload?.id;
          if (txId && Array.isArray(cachedCloudSnapshot.charityTransactions)) {
            cachedCloudSnapshot.charityTransactions = cachedCloudSnapshot.charityTransactions.filter((t) => t.id !== txId);
          }
        } else if (action === "save_charity_loan" && payload?.id) {
          const cur = Array.isArray(cachedCloudSnapshot.charityLoans) ? [...cachedCloudSnapshot.charityLoans] : [];
          const idx = cur.findIndex((l) => l.id === payload.id);
          if (idx >= 0) cur[idx] = { ...cur[idx], ...payload };
          else cur.unshift(payload);
          cachedCloudSnapshot.charityLoans = cur;
        } else if (action === "delete_charity_loan") {
          const loanId = typeof payload === "string" ? payload : payload?.id;
          if (loanId && Array.isArray(cachedCloudSnapshot.charityLoans)) {
            cachedCloudSnapshot.charityLoans = cachedCloudSnapshot.charityLoans.filter((l) => l.id !== loanId);
          }
        } else {
          cachedCloudSnapshot = null;
          cachedCloudSnapshotAt = 0;
        }
        if (cachedCloudSnapshot) {
          cachedCloudSnapshotAt = Date.now();
        }
      }
      let updatedDataRevision;
      let updatedSettingsRevision;
      if (action === "save_settings") {
        updatedSettingsRevision = serverSettingsRevision || void 0;
        if (cachedCloudSnapshot) {
          cachedCloudSnapshot.settingsRevision = serverSettingsRevision;
          if (cachedCloudSnapshot.settings && typeof cachedCloudSnapshot.settings === "object") {
            cachedCloudSnapshot.settings.settingsRevision = serverSettingsRevision;
          }
        }
      } else if (SETTINGS_MUTATING_ACTIONS.has(action)) {
        updatedSettingsRevision = bumpServerSettingsRevision(action, true);
      } else if (action === "approve_proposal" && (payload?.proposal?.type === "settings" || payload?.type === "settings")) {
        updatedSettingsRevision = bumpServerSettingsRevision("approve_proposal_settings", false);
        updatedDataRevision = bumpServerDataRevision(action, true);
      } else if (CONTENT_MUTATING_ACTIONS.has(action)) {
        updatedDataRevision = bumpServerDataRevision(action, true);
      }
      return res.json({
        ok: true,
        serverTime: (/* @__PURE__ */ new Date()).toISOString(),
        ...updatedDataRevision ? { dataRevision: updatedDataRevision } : {},
        ...updatedSettingsRevision ? { settingsRevision: updatedSettingsRevision } : {}
      });
    } catch (e) {
      if (e?.quotaExceeded) {
        writeQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        return res.status(200).json({
          ok: false,
          quotaExceeded: true,
          error: "Firestore daily write quota exceeded"
        });
      }
      console.warn("[Cloud Write Relay Error]:", e?.message || e);
      const isNonRetryable = Boolean(e?.nonRetryable);
      return res.status(isNonRetryable ? 400 : 502).json({
        ok: false,
        quotaExceeded: false,
        nonRetryable: isNonRetryable,
        error: e?.message || "Failed to write to cloud database"
      });
    }
  });
  app.post("/api/notify-admin", async (req, res) => {
    if (!checkRateLimit("notify_admin", getClientIp(req), 12, 3e5)) {
      return res.status(429).json({ success: false, error: "\u062A\u0639\u062F\u0627\u062F \u0627\u0639\u0644\u0627\u0646\u200C\u0647\u0627\u06CC \u0627\u0631\u0633\u0627\u0644\u06CC \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A." });
    }
    try {
      const { type, memberName, message, timestamp, authorName, authorRelation, authorPhone, webhookUrl, telegramToken, telegramChatId } = req.body || {};
      console.log(`[Instant Notification] Proposal: ${memberName} (${type}) at ${timestamp}`);
      const results = {
        success: true,
        dispatchedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      const host = req.get("host") || "ais-pre-gc2mw65bwstjkcrctnijm2-64644908333.europe-west1.run.app";
      const protocol = req.get("x-forwarded-proto") || "https";
      const siteUrl = `${protocol}://${host}`;
      const changeTypeFa = type === "add" ? "\u0627\u0641\u0632\u0648\u062F\u0646 \u0639\u0636\u0648 \u062C\u062F\u06CC\u062F" : type === "edit" ? "\u0648\u06CC\u0631\u0627\u06CC\u0634 \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0634\u062E\u0635" : type === "delete" ? "\u062D\u0630\u0641 \u0639\u0636\u0648" : "\u062A\u063A\u06CC\u06CC\u0631 \u0627\u0637\u0644\u0627\u0639\u0627\u062A";
      const notificationText = `\u{1F514} \u0627\u0639\u0644\u0627\u0646 \u0641\u0648\u0631\u06CC \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC:
\u{1F464} \u0639\u0636\u0648: ${memberName || "\u0646\u0627\u0645\u0634\u062E\u0635"}
\u{1F4DD} \u0646\u0648\u0639 \u0639\u0645\u0644\u06CC\u0627\u062A: ${changeTypeFa}
\u23F0 \u0632\u0645\u0627\u0646 \u062B\u0628\u062A: ${timestamp || (/* @__PURE__ */ new Date()).toLocaleString("fa-IR")}
` + (authorName ? `\u270D\uFE0F \u0627\u0631\u0633\u0627\u0644\u200C\u06A9\u0646\u0646\u062F\u0647: ${authorName}
` : "") + (authorRelation ? `\u{1F46A} \u0646\u0633\u0628\u062A: ${authorRelation}
` : "") + (authorPhone ? `\u{1F4F1} \u0634\u0645\u0627\u0631\u0647 \u062A\u0645\u0627\u0633: ${authorPhone}
` : "") + (message ? `\u{1F4AC} \u06CC\u0627\u062F\u062F\u0627\u0634\u062A: ${message}
` : "") + `\u{1F310} \u0644\u06CC\u0646\u06A9 \u0628\u0631\u0631\u0633\u06CC: ${siteUrl}`;
      const targetWebhook = webhookUrl || process.env.ADMIN_WEBHOOK_URL;
      if (targetWebhook && typeof targetWebhook === "string" && isSafePublicWebhookUrl(targetWebhook)) {
        try {
          const whRes = await fetch(targetWebhook, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: notificationText,
              content: notificationText,
              memberName,
              type,
              timestamp,
              payload: req.body
            })
          });
          results.webhookSuccess = whRes.ok;
          results.webhookStatus = whRes.status;
        } catch (whErr) {
          console.warn("[Notify Admin] Webhook error:", whErr?.message);
          results.webhookError = whErr?.message;
        }
      }
      const tgToken = telegramToken || process.env.TELEGRAM_BOT_TOKEN;
      const tgChat = telegramChatId || process.env.TELEGRAM_CHAT_ID;
      if (tgToken && tgChat) {
        try {
          const tgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: tgChat,
              text: notificationText
            })
          });
          results.telegramSuccess = tgRes.ok;
        } catch (tgErr) {
          console.warn("[Notify Admin] Telegram error:", tgErr?.message);
          results.telegramError = tgErr?.message;
        }
      }
      res.json(results);
    } catch (e) {
      console.error("[Notify Admin API Error]:", e);
      res.status(500).json({ success: false, error: e?.message });
    }
  });
  app.post("/api/test-webhook", async (req, res) => {
    if (!requireAdminReq(req)) {
      return res.status(403).json({ success: false, message: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0633\u0627\u0645\u0627\u0646\u0647 \u0645\u062C\u0627\u0632 \u0628\u0647 \u062A\u0633\u062A \u0648\u0628\u200C\u0647\u0648\u06A9 \u0627\u0633\u062A." });
    }
    if (!checkRateLimit("test_webhook", getClientIp(req), 10, 3e5)) {
      return res.status(429).json({ success: false, message: "\u0644\u0637\u0641\u0627\u064B \u0686\u0646\u062F \u062F\u0642\u06CC\u0642\u0647 \u0628\u0639\u062F \u0645\u062C\u062F\u062F\u0627\u064B \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F." });
    }
    try {
      const { webhookUrl } = req.body || {};
      if (!webhookUrl || typeof webhookUrl !== "string" || !isSafePublicWebhookUrl(webhookUrl)) {
        return res.status(400).json({ success: false, message: "\u0622\u062F\u0631\u0633 \u0648\u0628\u200C\u0647\u0648\u06A9 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u06CC\u0627 \u063A\u06CC\u0631\u0645\u062C\u0627\u0632 \u0627\u0633\u062A." });
      }
      const testPayload = {
        text: "\u{1F514} \u062A\u0633\u062A \u0645\u0648\u0641\u0642 \u0627\u062A\u0635\u0627\u0644 \u0648\u0628\u200C\u0647\u0648\u06A9 \u0627\u0639\u0644\u0627\u0646\u200C\u0647\u0627\u06CC \u0641\u0648\u0631\u06CC \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC.",
        content: "\u{1F514} \u062A\u0633\u062A \u0645\u0648\u0641\u0642 \u0627\u062A\u0635\u0627\u0644 \u0648\u0628\u200C\u0647\u0648\u06A9 \u0627\u0639\u0644\u0627\u0646\u200C\u0647\u0627\u06CC \u0641\u0648\u0631\u06CC \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC.",
        time: (/* @__PURE__ */ new Date()).toISOString()
      };
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(testPayload)
      });
      if (response.ok) {
        res.json({ success: true, message: "\u067E\u06CC\u0627\u0645 \u062A\u0633\u062A \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0628\u0647 \u0648\u0628\u200C\u0647\u0648\u06A9 \u0627\u0631\u0633\u0627\u0644 \u06AF\u0631\u062F\u06CC\u062F." });
      } else {
        res.json({ success: false, message: `\u0648\u0628\u200C\u0647\u0648\u06A9 \u067E\u0627\u0633\u062E ${response.status} \u0631\u0627 \u0628\u0627\u0632\u06AF\u0631\u062F\u0627\u0646\u062F.` });
      }
    } catch (e) {
      res.json({ success: false, message: `\u062E\u0637\u0627 \u062F\u0631 \u0628\u0631\u0642\u0631\u0627\u0631\u06CC \u0627\u0631\u062A\u0628\u0627\u0637 \u0628\u0627 \u0648\u0628\u200C\u0647\u0648\u06A9: ${e?.message}` });
    }
  });
  app.get("/api/auth/locks", async (_req, res) => {
    setNoCacheHeaders(res);
    const secDoc = await loadSecurityPasscodesDoc(false);
    return res.json({ ok: true, locks: extractPasscodeLocks(secDoc) });
  });
  app.post("/api/auth/verify-passcode", async (req, res) => {
    setNoCacheHeaders(res);
    if (!checkRateLimit("verify_passcode", getClientIp(req), 12, 3e5)) {
      return res.status(429).json({ ok: false, valid: false, error: "\u062A\u0639\u062F\u0627\u062F \u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0648\u0631\u0648\u062F \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06F5 \u062F\u0642\u06CC\u0642\u0647 \u062F\u06CC\u06AF\u0631 \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646\u06CC\u062F." });
    }
    try {
      const section = String(req.body?.section || "admin_login");
      const passcode = String(req.body?.passcode || "");
      const secDoc = await loadSecurityPasscodesDoc(false);
      const locks = extractPasscodeLocks(secDoc);
      if (section === "admin_login") {
        const superCheck = verifySingleSectionPasscode(secDoc, "super", passcode);
        if (superCheck.valid) {
          return res.json({
            ok: true,
            valid: true,
            role: "super",
            bypass: false,
            locks,
            token: signScopedToken({ scope: "admin", role: "super" }, 43200)
          });
        }
        const editorCheck = verifySingleSectionPasscode(secDoc, "editor", passcode);
        if (editorCheck.valid) {
          return res.json({
            ok: true,
            valid: true,
            role: "editor",
            bypass: editorCheck.bypass,
            locks,
            token: signScopedToken({ scope: "admin", role: "editor" }, 43200)
          });
        }
        return res.json({ ok: true, valid: false, locks });
      }
      if (section === "super" || section === "editor" || section === "privacy" || section === "charity") {
        const check = verifySingleSectionPasscode(secDoc, section, passcode);
        const superOverride = !check.valid && (section === "charity" || section === "editor") ? verifySingleSectionPasscode(secDoc, "super", passcode).valid : false;
        const valid = check.valid || superOverride;
        const resolvedRole = superOverride ? "super" : section;
        const resolvedScope = superOverride || section === "super" || section === "editor" ? "admin" : section;
        return res.json({
          ok: true,
          valid,
          bypass: check.bypass,
          role: resolvedRole,
          locks,
          ...valid ? { token: signScopedToken({ scope: resolvedScope, role: resolvedRole }, 43200) } : {}
        });
      }
      return res.status(400).json({ ok: false, error: "Invalid passcode section" });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Verification failed" });
    }
  });
  app.post("/api/auth/update-passcode", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    try {
      const authHeader = String(req.get("authorization") || "");
      const headerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const altHeaderToken = String(req.get("x-admin-token") || req.get("x-auth-token") || "").trim();
      const bodyToken = String(req.body?.adminToken || "").trim();
      const bearerToken = headerToken || altHeaderToken || bodyToken;
      const tokenClaims = verifyScopedToken(bearerToken);
      const secDoc = await loadSecurityPasscodesDoc(true);
      const currentSuperPasscode = String(req.body?.currentSuperPasscode || "");
      const hasValidSuperToken = (tokenClaims?.scope === "admin" || tokenClaims?.scope === "super") && tokenClaims?.role === "super";
      const hasValidSuperPass = currentSuperPasscode !== "" && verifySingleSectionPasscode(secDoc, "super", currentSuperPasscode).valid;
      const isSuperAuthorized = hasValidSuperToken || hasValidSuperPass;
      if (!isSuperAuthorized) {
        return res.status(403).json({
          ok: false,
          requiresSuperAuth: true,
          error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u062A\u063A\u06CC\u06CC\u0631 \u06CC\u0627 \u062D\u0630\u0641 \u0631\u0645\u0632 \u0628\u062E\u0634\u200C\u0647\u0627 \u0627\u0633\u062A."
        });
      }
      const section = String(req.body?.section || "");
      const mode = String(req.body?.mode || "set");
      if (!["super", "editor", "privacy", "charity"].includes(section)) {
        return res.status(400).json({ ok: false, error: "\u0628\u062E\u0634 \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      if (section === "super" && mode === "remove") {
        return res.status(400).json({
          ok: false,
          error: "\u0628\u0631\u0627\u06CC \u062D\u0641\u0638 \u0627\u0645\u0646\u06CC\u062A \u06A9\u0644 \u067E\u0627\u06CC\u06AF\u0627\u0647 \u062F\u0627\u062F\u0647\u060C \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0642\u0627\u0628\u0644 \u062D\u0630\u0641 \u06A9\u0627\u0645\u0644 \u0646\u06CC\u0633\u062A \u0627\u0645\u0627 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u0622\u0646 \u0631\u0627 \u062A\u063A\u06CC\u06CC\u0631 \u062F\u0647\u06CC\u062F."
        });
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      let updatedEntry;
      if (mode === "remove") {
        updatedEntry = { enabled: false, salt: "", hash: "", updatedAt: nowIso };
      } else if (mode === "reset_default") {
        const defPlain = DEFAULT_SECTION_PASSCODES[section];
        const { salt, hash } = hashPasswordPBKDF2(defPlain);
        updatedEntry = { enabled: true, salt, hash, updatedAt: nowIso };
      } else {
        const newPasscode = String(req.body?.newPasscode || "").trim();
        if (newPasscode.length < 4 || newPasscode.length > 64) {
          return res.status(400).json({
            ok: false,
            error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062C\u062F\u06CC\u062F \u0628\u0627\u06CC\u062F \u0628\u06CC\u0646 \u06F4 \u062A\u0627 \u06F6\u06F4 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F."
          });
        }
        const { salt, hash } = hashPasswordPBKDF2(newPasscode);
        updatedEntry = { enabled: true, salt, hash, updatedAt: nowIso };
      }
      const nextDoc = {
        ...secDoc,
        [section]: updatedEntry,
        updatedAt: nowIso
      };
      await firestoreSetDoc("app_settings", "security_passcodes", nextDoc, true);
      cachedSecurityPasscodesDoc = nextDoc;
      cachedSecurityPasscodesAt = Date.now();
      const locks = extractPasscodeLocks(nextDoc);
      if (cachedCloudSnapshot) {
        cachedCloudSnapshot.passcodeLocks = locks;
        cachedCloudSnapshotAt = Date.now();
      }
      bumpServerDataRevision(`update_passcode_${section}`, true);
      return res.json({
        ok: true,
        section,
        locks,
        updatedAt: nowIso,
        ...hasValidSuperPass && !hasValidSuperToken ? { token: signScopedToken({ scope: "admin", role: "super" }, 43200) } : {}
      });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to update passcode" });
    }
  });
  app.post("/api/charity/auth/register", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    try {
      const fullName = String(req.body?.fullName || "").trim().slice(0, 120);
      const rawUsername = String(req.body?.username || "").trim();
      const username = rawUsername.toLowerCase();
      const password = String(req.body?.password || "");
      const phone = String(req.body?.phone || "").trim().slice(0, 40);
      const linkedTreeMemberId = String(req.body?.linkedTreeMemberId || "").trim().slice(0, 80);
      const membershipPlan = req.body?.membershipPlan === "annual" ? "annual" : "monthly";
      const commitmentAmount = typeof req.body?.commitmentAmount === "number" && Number.isFinite(req.body.commitmentAmount) ? Math.max(0, Math.floor(req.body.commitmentAmount)) : void 0;
      const notes = String(req.body?.notes || "").trim().slice(0, 400);
      if (fullName.length < 2) {
        return res.status(400).json({ ok: false, error: "\u0644\u0637\u0641\u0627\u064B \u0646\u0627\u0645 \u0648 \u0646\u0627\u0645 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC \u0645\u0639\u062A\u0628\u0631 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F." });
      }
      if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
        return res.status(400).json({
          ok: false,
          error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0628\u0627\u06CC\u062F \u0628\u06CC\u0646 \u06F3 \u062A\u0627 \u06F4\u06F0 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0648 \u0634\u0627\u0645\u0644 \u062D\u0631\u0648\u0641 \u0627\u0646\u06AF\u0644\u06CC\u0633\u06CC\u060C \u0639\u062F\u062F \u06CC\u0627 . _ - \u0628\u0627\u0634\u062F."
        });
      }
      if (password.length < 4 || password.length > 64) {
        return res.status(400).json({ ok: false, error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F4 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      }
      const existingMembers = await firestoreListCollection("charity_fund_members");
      const duplicate = existingMembers.find(
        (m) => String(m.data?.username || "").trim().toLowerCase() === username
      );
      if (duplicate) {
        return res.status(409).json({ ok: false, error: "\u0627\u06CC\u0646 \u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0642\u0628\u0644\u0627\u064B \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A. \u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F." });
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const memberId = `cmem_${Date.now().toString(36)}_${import_crypto.default.randomBytes(4).toString("hex")}`;
      const { salt, hash } = hashPasswordPBKDF2(password);
      const managerEncryptedPassword = encryptCredentialForManager(password);
      const fullDoc = {
        id: memberId,
        fullName,
        username,
        passwordHash: hash,
        salt,
        managerEncryptedPassword,
        passwordUpdatedAt: nowIso,
        ...linkedTreeMemberId ? { linkedTreeMemberId } : {},
        ...phone ? { phone } : {},
        membershipPlan,
        ...commitmentAmount !== void 0 ? { commitmentAmount } : {},
        status: "active",
        ...notes ? { notes } : {},
        joinedAt: nowIso,
        updatedAt: nowIso
      };
      await firestoreSetDoc("charity_fund_members", memberId, fullDoc, false);
      const publicMember = sanitizeCharityMemberPublic(fullDoc, memberId);
      if (cachedCloudSnapshot) {
        const list = Array.isArray(cachedCloudSnapshot.charityMembers) ? [...cachedCloudSnapshot.charityMembers] : [];
        list.unshift(publicMember);
        cachedCloudSnapshot.charityMembers = list;
        cachedCloudSnapshotAt = Date.now();
      }
      bumpServerDataRevision("charity_member_register", true);
      const memberToken = signScopedToken({ scope: "charity_member", memberId, username }, 2592e3);
      return res.json({ ok: true, member: publicMember, memberToken });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Registration failed" });
    }
  });
  app.post("/api/charity/auth/login", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    try {
      const username = String(req.body?.username || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      if (!username || !password) {
        return res.status(400).json({ ok: false, error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0648 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
      }
      const existingMembers = await firestoreListCollection("charity_fund_members");
      const matched = existingMembers.find(
        (m) => String(m.data?.username || "").trim().toLowerCase() === username
      );
      if (!matched || !matched.data) {
        return res.status(401).json({ ok: false, error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u06CC\u0627 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A." });
      }
      const data = matched.data;
      if (data.status === "suspended") {
        return res.status(403).json({ ok: false, error: "\u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0634\u0645\u0627 \u062A\u0648\u0633\u0637 \u0645\u062F\u06CC\u0631 \u0635\u0646\u062F\u0648\u0642 \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      const ok = verifyPasswordPBKDF2(password, String(data.salt || ""), String(data.passwordHash || ""));
      if (!ok) {
        return res.status(401).json({ ok: false, error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u06CC\u0627 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A." });
      }
      const publicMember = sanitizeCharityMemberPublic(data, matched.id);
      const memberToken = signScopedToken({ scope: "charity_member", memberId: publicMember.id, username }, 2592e3);
      return res.json({ ok: true, member: publicMember, memberToken });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Login failed" });
    }
  });
  app.post("/api/charity/auth/reset-password", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    try {
      const memberId = String(req.body?.memberId || "").trim();
      const newPassword = String(req.body?.newPassword || "");
      const oldPassword = String(req.body?.oldPassword || "");
      if (!/^[a-zA-Z0-9_-]{3,80}$/.test(memberId)) {
        return res.status(400).json({ ok: false, error: "\u0634\u0646\u0627\u0633\u0647 \u0639\u0636\u0648 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      if (newPassword.length < 4 || newPassword.length > 64) {
        return res.status(400).json({ ok: false, error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062C\u062F\u06CC\u062F \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F4 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      }
      const authHeader = String(req.get("authorization") || "");
      const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const claims = verifyScopedToken(bearer);
      const isManager = claims?.scope === "charity" || claims?.scope === "admin" && claims?.role === "super";
      const isSelfMember = claims?.scope === "charity_member" && claims?.memberId === memberId;
      if (!isManager && !isSelfMember) {
        return res.status(403).json({ ok: false, error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632 \u0628\u0631\u0627\u06CC \u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632." });
      }
      const existing = await firestoreGetDoc("charity_fund_members", memberId);
      if (!existing) {
        return res.status(404).json({ ok: false, error: "\u0639\u0636\u0648 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      }
      if (!isManager) {
        const oldOk = verifyPasswordPBKDF2(oldPassword, String(existing.salt || ""), String(existing.passwordHash || ""));
        if (!oldOk) {
          return res.status(401).json({ ok: false, error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0641\u0639\u0644\u06CC \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A." });
        }
      }
      const { salt, hash } = hashPasswordPBKDF2(newPassword);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const managerEncryptedPassword = encryptCredentialForManager(newPassword);
      await firestoreSetDoc(
        "charity_fund_members",
        memberId,
        { salt, passwordHash: hash, managerEncryptedPassword, passwordUpdatedAt: nowIso, updatedAt: nowIso },
        true
      );
      return res.json({
        ok: true,
        updatedAt: nowIso,
        ...isManager ? { recoveredPassword: newPassword } : {}
      });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Password reset failed" });
    }
  });
  app.get("/api/charity/authorized-records", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    const scope = resolveCallerCharityScope(req);
    if (!scope.isManager && !scope.selfMemberId) {
      return res.status(401).json({ ok: false, error: "\u0646\u06CC\u0627\u0632 \u0628\u0647 \u0627\u062D\u0631\u0627\u0632 \u0647\u0648\u06CC\u062A \u0645\u062F\u06CC\u0631 \u06CC\u0627 \u0639\u0636\u0648 \u0635\u0646\u062F\u0648\u0642 \u0628\u0631\u0627\u06CC \u0645\u0634\u0627\u0647\u062F\u0647 \u062C\u0632\u0626\u06CC\u0627\u062A \u0645\u062D\u0631\u0645\u0627\u0646\u0647 \u0627\u0633\u062A." });
    }
    try {
      const cacheFresh = Boolean(
        cachedCloudSnapshot && Date.now() - cachedCloudSnapshotAt < SNAPSHOT_CACHE_TTL_MS && Array.isArray(cachedCloudSnapshot.charityTransactions) && Array.isArray(cachedCloudSnapshot.charityLoans)
      );
      let charitySettings = null;
      let rawTxs = [];
      let rawLoans = [];
      if (cacheFresh && cachedCloudSnapshot) {
        charitySettings = cachedCloudSnapshot.charitySettings || null;
        rawTxs = cachedCloudSnapshot.charityTransactions || [];
        rawLoans = cachedCloudSnapshot.charityLoans || [];
      } else {
        const [sDoc, txList, loanList] = await Promise.all([
          firestoreGetDoc("app_settings", "charity_fund_settings"),
          firestoreListCollection("charity_fund_transactions"),
          firestoreListCollection("charity_fund_loans")
        ]);
        charitySettings = sDoc || null;
        rawTxs = txList.map((item) => ({ ...item.data, id: item.data?.id || item.id }));
        rawLoans = loanList.map((item) => ({ ...item.data, id: item.data?.id || item.id }));
      }
      const charityTransactions = rawTxs.map((tx) => sanitizeCharityTxForCaller(tx, charitySettings, scope));
      const charityLoans = rawLoans.map((loan) => sanitizeCharityLoanForCaller(loan, charitySettings, scope));
      let charityMemberCredentials = void 0;
      if (scope.isManager) {
        try {
          const rawMembers = await firestoreListCollection("charity_fund_members");
          charityMemberCredentials = rawMembers.map((item) => {
            const d = item.data || {};
            const pub = sanitizeCharityMemberPublic(d, item.id);
            if (!pub) return null;
            return {
              id: pub.id,
              fullName: pub.fullName,
              username: pub.username,
              ...pub.phone ? { phone: pub.phone } : {},
              membershipPlan: pub.membershipPlan,
              status: pub.status,
              recoveredPassword: decryptCredentialForManager(d.managerEncryptedPassword),
              ...d.passwordUpdatedAt ? { passwordUpdatedAt: String(d.passwordUpdatedAt) } : {},
              joinedAt: pub.joinedAt
            };
          }).filter(Boolean);
        } catch {
          charityMemberCredentials = [];
        }
      }
      return res.json({
        ok: true,
        scope: scope.isManager ? "manager" : "member",
        charityTransactions,
        charityLoans,
        ...scope.isManager ? { charityMemberCredentials } : {}
      });
    } catch (e) {
      if (e?.quotaExceeded && cachedCloudSnapshot) {
        const cSettings = cachedCloudSnapshot.charitySettings || null;
        return res.json({
          ok: true,
          scope: scope.isManager ? "manager" : "member",
          charityTransactions: (cachedCloudSnapshot.charityTransactions || []).map(
            (tx) => sanitizeCharityTxForCaller(tx, cSettings, scope)
          ),
          charityLoans: (cachedCloudSnapshot.charityLoans || []).map(
            (loan) => sanitizeCharityLoanForCaller(loan, cSettings, scope)
          ),
          ...scope.isManager ? { charityMemberCredentials: [] } : {}
        });
      }
      return res.status(500).json({ ok: false, error: e?.message || "Failed to load authorized charity records" });
    }
  });
  const CHAT_DEFAULT_SETTINGS = {
    enabled: true,
    allowDirectChats: true,
    allowGroupCreation: true,
    allowReplies: true,
    allowMessageDeletion: true,
    allowCalls: true,
    callRelayMode: "auto",
    customTurnUrl: "",
    customTurnUsername: "",
    customTurnCredential: "",
    readOnlyMode: false,
    requireTreeMemberLink: false,
    hideProtectedFemalesWhenLocked: true,
    maxGroupMembers: 30,
    maxMessageLength: 1e3,
    welcomeNotice: "\u0628\u0647 \u062A\u0627\u0644\u0627\u0631 \u06AF\u0641\u062A\u06AF\u0648\u06CC \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC \u0635\u062F\u06CC\u0642\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646 \u062E\u0648\u0634 \u0622\u0645\u062F\u06CC\u062F. \u0644\u0637\u0641\u0627\u064B \u0628\u0627 \u0627\u062D\u062A\u0631\u0627\u0645 \u0648 \u0627\u062F\u0628 \u06AF\u0641\u062A\u06AF\u0648 \u06A9\u0646\u06CC\u062F.",
    pinnedAnnouncement: ""
  };
  const sanitizeChatProfilePublic = (data, fallbackId) => {
    if (!data) return null;
    const id = String(data.id || fallbackId || "").trim();
    if (!id) return null;
    const validColors = ["emerald", "amber", "teal", "indigo", "rose", "slate"];
    const avatarColor = validColors.includes(String(data.avatarColor || "")) ? String(data.avatarColor) : "emerald";
    return {
      id,
      username: String(data.username || "").trim().toLowerCase().slice(0, 40),
      displayName: String(data.displayName || "").trim().slice(0, 80),
      ...data.linkedMemberId ? { linkedMemberId: String(data.linkedMemberId).trim().slice(0, 80) } : {},
      ...data.bio ? { bio: String(data.bio).trim().slice(0, 220) } : {},
      ...data.statusNote ? { statusNote: String(data.statusNote).trim().slice(0, 80) } : {},
      ...data.e2eePublicKey ? { e2eePublicKey: String(data.e2eePublicKey).slice(0, 600) } : {},
      ...data.e2eeFingerprint ? { e2eeFingerprint: String(data.e2eeFingerprint).slice(0, 60) } : {},
      ...data.e2eeUpdatedAt ? { e2eeUpdatedAt: String(data.e2eeUpdatedAt) } : {},
      avatarColor,
      isProtectedFemale: Boolean(data.isProtectedFemale),
      role: data.role === "admin" ? "admin" : "member",
      status: data.status === "muted" || data.status === "suspended" ? data.status : "active",
      lastSeenAt: String(data.lastSeenAt || data.createdAt || (/* @__PURE__ */ new Date()).toISOString()),
      createdAt: String(data.createdAt || (/* @__PURE__ */ new Date()).toISOString()),
      ...data.updatedAt ? { updatedAt: String(data.updatedAt) } : {}
    };
  };
  let cachedChatSettings = null;
  const isSuperAdminBearer = (req) => {
    const authHeader = String(req.get("authorization") || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const claims = verifyScopedToken(bearer);
    return Boolean((claims?.scope === "admin" || claims?.scope === "super") && claims?.role === "super");
  };
  app.get("/api/chat/settings", async (_req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.json({ ok: true, settings: cachedChatSettings || CHAT_DEFAULT_SETTINGS });
    }
    try {
      const docData = await firestoreGetDoc("app_settings", "chat_settings");
      if (!docData) {
        return res.json({ ok: true, settings: cachedChatSettings || CHAT_DEFAULT_SETTINGS });
      }
      const normalized = {
        ...CHAT_DEFAULT_SETTINGS,
        enabled: docData.enabled !== false,
        allowDirectChats: docData.allowDirectChats !== false,
        allowGroupCreation: docData.allowGroupCreation !== false,
        allowReplies: docData.allowReplies !== false,
        allowMessageDeletion: docData.allowMessageDeletion !== false,
        allowCalls: docData.allowCalls !== false,
        callRelayMode: ["auto", "domestic_host", "webrtc"].includes(docData.callRelayMode) ? docData.callRelayMode : "auto",
        customTurnUrl: String(docData.customTurnUrl || "").trim().slice(0, 400),
        customTurnUsername: String(docData.customTurnUsername || "").trim().slice(0, 200),
        customTurnCredential: String(docData.customTurnCredential || "").trim().slice(0, 300),
        readOnlyMode: Boolean(docData.readOnlyMode),
        requireTreeMemberLink: Boolean(docData.requireTreeMemberLink),
        hideProtectedFemalesWhenLocked: docData.hideProtectedFemalesWhenLocked !== false,
        maxGroupMembers: Math.min(50, Math.max(2, Math.floor(Number(docData.maxGroupMembers) || 30))),
        maxMessageLength: Math.min(2e3, Math.max(100, Math.floor(Number(docData.maxMessageLength) || 1e3))),
        welcomeNotice: String(docData.welcomeNotice ?? CHAT_DEFAULT_SETTINGS.welcomeNotice).slice(0, 400),
        pinnedAnnouncement: String(docData.pinnedAnnouncement || "").slice(0, 500),
        ...docData.updatedAt ? { updatedAt: String(docData.updatedAt) } : {}
      };
      cachedChatSettings = normalized;
      return res.json({ ok: true, settings: normalized });
    } catch {
      return res.json({
        ok: true,
        settings: cachedChatSettings || CHAT_DEFAULT_SETTINGS,
        cached: true
      });
    }
  });
  app.post("/api/chat/settings", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    if (!isSuperAdminBearer(req)) {
      return res.status(403).json({
        ok: false,
        error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u062A\u063A\u06CC\u06CC\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0686\u062A \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06CC\u06A9 \u0628\u0627\u0631 \u062F\u06CC\u06AF\u0631 \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F."
      });
    }
    try {
      const body = req.body || {};
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const nextSettings = {
        enabled: body.enabled !== false,
        allowDirectChats: body.allowDirectChats !== false,
        allowGroupCreation: body.allowGroupCreation !== false,
        allowReplies: body.allowReplies !== false,
        allowMessageDeletion: body.allowMessageDeletion !== false,
        allowCalls: body.allowCalls !== false,
        callRelayMode: ["auto", "domestic_host", "webrtc"].includes(body.callRelayMode) ? body.callRelayMode : "auto",
        customTurnUrl: String(body.customTurnUrl || "").trim().slice(0, 400),
        customTurnUsername: String(body.customTurnUsername || "").trim().slice(0, 200),
        customTurnCredential: String(body.customTurnCredential || "").trim().slice(0, 300),
        readOnlyMode: Boolean(body.readOnlyMode),
        requireTreeMemberLink: Boolean(body.requireTreeMemberLink),
        hideProtectedFemalesWhenLocked: body.hideProtectedFemalesWhenLocked !== false,
        maxGroupMembers: Math.min(50, Math.max(2, Math.floor(Number(body.maxGroupMembers) || 30))),
        maxMessageLength: Math.min(2e3, Math.max(100, Math.floor(Number(body.maxMessageLength) || 1e3))),
        welcomeNotice: String(body.welcomeNotice || "").trim().slice(0, 400),
        pinnedAnnouncement: String(body.pinnedAnnouncement || "").trim().slice(0, 500),
        updatedAt: nowIso
      };
      cachedChatSettings = nextSettings;
      await firestoreSetDoc("app_settings", "chat_settings", nextSettings, false);
      return res.json({ ok: true, settings: nextSettings });
    } catch (e) {
      if (e?.quotaExceeded) {
        return res.status(429).json({
          ok: false,
          error: "\u0633\u0647\u0645\u06CC\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u0641\u0627\u06CC\u0631\u0628\u06CC\u0633 \u0645\u0648\u0642\u062A\u0627\u064B \u067E\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A. \u062A\u063A\u06CC\u06CC\u0631\u0627\u062A \u0631\u0648\u06CC \u0627\u06CC\u0646 \u0633\u0631\u0648\u0631 \u0645\u0648\u0642\u062A\u0627\u064B \u0646\u06AF\u0647 \u062F\u0627\u0634\u062A\u0647 \u0634\u062F \u0648 \u067E\u0633 \u0627\u0632 \u0634\u0627\u0631\u0698 \u0633\u0647\u0645\u06CC\u0647 \u0630\u062E\u06CC\u0631\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.",
          settings: cachedChatSettings
        });
      }
      return res.status(500).json({ ok: false, error: e?.message || "Failed to save chat settings" });
    }
  });
  app.post("/api/chat/auth/register", async (req, res) => {
    setNoCacheHeaders(res);
    if (!checkRateLimit("chat_register", getClientIp(req), 8, 9e5)) {
      return res.status(429).json({ ok: false, error: "\u062A\u0639\u062F\u0627\u062F \u062B\u0628\u062A\u200C\u0646\u0627\u0645\u200C\u0647\u0627\u06CC \u0627\u062E\u06CC\u0631 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06A9\u0645\u06CC \u0628\u0639\u062F \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F." });
    }
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    try {
      const displayName = String(req.body?.displayName || "").trim().slice(0, 80);
      const username = String(req.body?.username || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      const linkedMemberId = String(req.body?.linkedMemberId || "").trim().slice(0, 80);
      const isProtectedFemale = Boolean(req.body?.isProtectedFemale);
      if (displayName.length < 2) {
        return res.status(400).json({ ok: false, error: "\u0644\u0637\u0641\u0627\u064B \u0646\u0627\u0645 \u0646\u0645\u0627\u06CC\u0634\u06CC \u0645\u0639\u062A\u0628\u0631 (\u062D\u062F\u0627\u0642\u0644 \u06F2 \u062D\u0631\u0641) \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F." });
      }
      if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
        return res.status(400).json({
          ok: false,
          error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0628\u0627\u06CC\u062F \u0628\u06CC\u0646 \u06F3 \u062A\u0627 \u06F4\u06F0 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0648 \u0634\u0627\u0645\u0644 \u062D\u0631\u0648\u0641 \u0627\u0646\u06AF\u0644\u06CC\u0633\u06CC\u060C \u0639\u062F\u062F \u06CC\u0627 . _ - \u0628\u0627\u0634\u062F."
        });
      }
      if (password.length < 4 || password.length > 64) {
        return res.status(400).json({ ok: false, error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0628\u0627\u06CC\u062F \u0628\u06CC\u0646 \u06F4 \u062A\u0627 \u06F6\u06F4 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      }
      let settingsDoc = cachedChatSettings;
      if (!settingsDoc) {
        try {
          settingsDoc = await firestoreGetDoc("app_settings", "chat_settings");
        } catch (settingsErr) {
          if (!settingsErr?.quotaExceeded) throw settingsErr;
          settingsDoc = CHAT_DEFAULT_SETTINGS;
        }
      }
      if (settingsDoc && settingsDoc.enabled === false) {
        return res.status(403).json({ ok: false, error: "\u0628\u062E\u0634 \u0686\u062A \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC \u062F\u0631 \u062D\u0627\u0644 \u062D\u0627\u0636\u0631 \u062A\u0648\u0633\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0627\u0633\u062A." });
      }
      if (settingsDoc && settingsDoc.requireTreeMemberLink && !linkedMemberId) {
        return res.status(400).json({ ok: false, error: "\u0627\u0646\u062A\u062E\u0627\u0628 \u0639\u0636\u0648 \u0645\u0631\u062A\u0628\u0637 \u0627\u0632 \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u0628\u0631\u0627\u06CC \u0639\u0636\u0648\u06CC\u062A \u062F\u0631 \u0686\u062A \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
      }
      const existingProfiles = await firestoreListCollection("chat_profiles");
      const duplicate = existingProfiles.find(
        (p) => String(p.data?.username || "").trim().toLowerCase() === username
      );
      if (duplicate) {
        return res.status(409).json({ ok: false, error: "\u0627\u06CC\u0646 \u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0642\u0628\u0644\u0627\u064B \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0646\u0627\u0645 \u062F\u06CC\u06AF\u0631\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F \u06CC\u0627 \u0648\u0627\u0631\u062F \u0634\u0648\u06CC\u062F." });
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const profileId = `chat_${Date.now().toString(36)}_${import_crypto.default.randomBytes(4).toString("hex")}`;
      const { salt, hash } = hashPasswordPBKDF2(password);
      const publicProfileDoc = {
        id: profileId,
        username,
        displayName,
        ...linkedMemberId ? { linkedMemberId } : {},
        isProtectedFemale,
        role: "member",
        status: "active",
        lastSeenAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      const managerEncryptedPassword = encryptCredentialForManager(password);
      const credentialDoc = {
        profileId,
        username,
        salt,
        passwordHash: hash,
        ...managerEncryptedPassword ? { managerEncryptedPassword } : {},
        passwordUpdatedAt: nowIso,
        updatedAt: nowIso
      };
      await firestoreSetDoc("chat_profiles", profileId, publicProfileDoc, false);
      await firestoreSetDoc("chat_credentials", profileId, credentialDoc, false);
      const profile = sanitizeChatProfilePublic(publicProfileDoc, profileId);
      const token = signScopedToken({ scope: "chat_member", profileId: profile.id, username: profile.username }, 2592e3);
      return res.json({ ok: true, profile, token });
    } catch (e) {
      if (e?.quotaExceeded) {
        return res.status(429).json({
          ok: false,
          error: "\u0633\u0647\u0645\u06CC\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u062E\u0648\u0627\u0646\u062F\u0646 \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0641\u0627\u06CC\u0631\u0628\u06CC\u0633 \u0645\u0648\u0642\u062A\u0627\u064B \u067E\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u067E\u0633 \u0627\u0632 \u0628\u0627\u0632\u0646\u0634\u0627\u0646\u06CC \u0633\u0647\u0645\u06CC\u0647 (\u0646\u06CC\u0645\u0647\u200C\u0634\u0628 \u0628\u0647 \u0648\u0642\u062A \u0627\u0642\u06CC\u0627\u0646\u0648\u0633 \u0622\u0631\u0627\u0645) \u062F\u0648\u0628\u0627\u0631\u0647 \u0628\u0631\u0627\u06CC \u062B\u0628\u062A\u200C\u0646\u0627\u0645 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
        });
      }
      return res.status(500).json({ ok: false, error: e?.message || "Chat registration failed" });
    }
  });
  app.post("/api/chat/auth/login", async (req, res) => {
    setNoCacheHeaders(res);
    const loginIp = getClientIp(req);
    const loginUser = String(req.body?.username || "").trim().toLowerCase().slice(0, 40);
    if (!checkRateLimit("chat_login_ip", loginIp, 15, 3e5) || loginUser && !checkRateLimit("chat_login_user", loginUser, 10, 3e5)) {
      return res.status(429).json({ ok: false, error: "\u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0648\u0631\u0648\u062F \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0628\u0639\u062F \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F." });
    }
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    try {
      const username = String(req.body?.username || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      if (!username || !password) {
        return res.status(400).json({ ok: false, error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0648 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
      }
      const existingProfiles = await firestoreListCollection("chat_profiles");
      const matched = existingProfiles.find(
        (p) => String(p.data?.username || "").trim().toLowerCase() === username
      );
      if (!matched || !matched.data) {
        return res.status(401).json({ ok: false, error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u06CC\u0627 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A." });
      }
      const profileId = String(matched.data.id || matched.id);
      const credDoc = await firestoreGetDoc("chat_credentials", profileId);
      if (!credDoc || !verifyPasswordPBKDF2(password, String(credDoc.salt || ""), String(credDoc.passwordHash || ""))) {
        return res.status(401).json({ ok: false, error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u06CC\u0627 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A." });
      }
      if (matched.data.status === "suspended") {
        return res.status(403).json({ ok: false, error: "\u062D\u0633\u0627\u0628 \u0686\u062A \u0634\u0645\u0627 \u062A\u0648\u0633\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u0633\u062F\u0648\u062F \u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      if (!decryptCredentialForManager(credDoc.managerEncryptedPassword)) {
        const managerEncryptedPassword = encryptCredentialForManager(password);
        if (managerEncryptedPassword) {
          await firestoreSetDoc(
            "chat_credentials",
            profileId,
            { managerEncryptedPassword, updatedAt: nowIso },
            true
          ).catch(() => {
          });
        }
      }
      await firestoreSetDoc("chat_profiles", profileId, { ...matched.data, lastSeenAt: nowIso, updatedAt: nowIso }, true);
      const profile = sanitizeChatProfilePublic({ ...matched.data, lastSeenAt: nowIso, updatedAt: nowIso }, profileId);
      const token = signScopedToken({ scope: "chat_member", profileId: profile.id, username: profile.username }, 2592e3);
      return res.json({ ok: true, profile, token });
    } catch (e) {
      if (e?.quotaExceeded) {
        return res.status(429).json({
          ok: false,
          error: "\u0633\u0647\u0645\u06CC\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u062E\u0648\u0627\u0646\u062F\u0646 \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0641\u0627\u06CC\u0631\u0628\u06CC\u0633 \u0645\u0648\u0642\u062A\u0627\u064B \u067E\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u067E\u0633 \u0627\u0632 \u0628\u0627\u0632\u0646\u0634\u0627\u0646\u06CC \u0633\u0647\u0645\u06CC\u0647 (\u0646\u06CC\u0645\u0647\u200C\u0634\u0628 \u0628\u0647 \u0648\u0642\u062A \u0627\u0642\u06CC\u0627\u0646\u0648\u0633 \u0622\u0631\u0627\u0645) \u062F\u0648\u0628\u0627\u0631\u0647 \u0628\u0631\u0627\u06CC \u0648\u0631\u0648\u062F \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
        });
      }
      return res.status(500).json({ ok: false, error: e?.message || "Chat login failed" });
    }
  });
  app.get("/api/chat/auth/me", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    const authHeader = String(req.get("authorization") || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const claims = verifyScopedToken(bearer);
    if (!claims || claims.scope !== "chat_member" || !claims.profileId) {
      return res.status(401).json({ ok: false, error: "\u0646\u0634\u0633\u062A \u06A9\u0627\u0631\u0628\u0631\u06CC \u0686\u062A \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
    }
    try {
      const docData = await firestoreGetDoc("chat_profiles", String(claims.profileId));
      const profile = sanitizeChatProfilePublic(docData, String(claims.profileId));
      if (!profile) {
        return res.status(404).json({ ok: false, error: "\u062D\u0633\u0627\u0628 \u0686\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      }
      if (profile.status === "suspended") {
        return res.status(403).json({ ok: false, error: "\u062D\u0633\u0627\u0628 \u0686\u062A \u0634\u0645\u0627 \u0645\u0633\u062F\u0648\u062F \u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      return res.json({ ok: true, profile });
    } catch (e) {
      if (e?.quotaExceeded) {
        return res.status(429).json({ ok: false, error: "\u0633\u0647\u0645\u06CC\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u062E\u0648\u0627\u0646\u062F\u0646 \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0641\u0627\u06CC\u0631\u0628\u06CC\u0633 \u0645\u0648\u0642\u062A\u0627\u064B \u067E\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      return res.status(500).json({ ok: false, error: e?.message || "Failed to verify session" });
    }
  });
  app.post("/api/chat/auth/update-profile", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    const claims = getBearerClaims(req);
    if (!claims || claims.scope !== "chat_member" || !claims.profileId) {
      return res.status(401).json({ ok: false, error: "\u0644\u0637\u0641\u0627\u064B \u0627\u0628\u062A\u062F\u0627 \u0648\u0627\u0631\u062F \u062D\u0633\u0627\u0628 \u0686\u062A \u062E\u0648\u062F \u0634\u0648\u06CC\u062F." });
    }
    try {
      const profileId = String(claims.profileId);
      const existing = await firestoreGetDoc("chat_profiles", profileId);
      if (!existing) {
        return res.status(404).json({ ok: false, error: "\u062D\u0633\u0627\u0628 \u0686\u062A \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      }
      if (existing.status === "suspended") {
        return res.status(403).json({ ok: false, error: "\u062D\u0633\u0627\u0628 \u0634\u0645\u0627 \u0645\u0633\u062F\u0648\u062F \u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      const displayName = String(req.body?.displayName ?? existing.displayName ?? "").trim().slice(0, 80);
      if (displayName.length < 2) {
        return res.status(400).json({ ok: false, error: "\u0646\u0627\u0645 \u0646\u0645\u0627\u06CC\u0634\u06CC \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F2 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      }
      const bio = String(req.body?.bio ?? "").trim().slice(0, 220);
      const statusNote = String(req.body?.statusNote ?? "").trim().slice(0, 80);
      const validColors = ["emerald", "amber", "teal", "indigo", "rose", "slate"];
      const requestedColor = String(req.body?.avatarColor || existing.avatarColor || "emerald");
      const avatarColor = validColors.includes(requestedColor) ? requestedColor : "emerald";
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const updated = {
        ...existing,
        displayName,
        bio,
        statusNote,
        avatarColor,
        updatedAt: nowIso
      };
      await firestoreSetDoc("chat_profiles", profileId, updated, true);
      return res.json({ ok: true, profile: sanitizeChatProfilePublic(updated, profileId) });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to update profile" });
    }
  });
  app.post("/api/chat/auth/change-password", async (req, res) => {
    setNoCacheHeaders(res);
    if (!checkRateLimit("chat_pw_change", getClientIp(req), 8, 3e5)) {
      return res.status(429).json({ ok: false, error: "\u062A\u0639\u062F\u0627\u062F \u062A\u0644\u0627\u0634\u200C\u0647\u0627 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A." });
    }
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    const claims = getBearerClaims(req);
    if (!claims || claims.scope !== "chat_member" || !claims.profileId) {
      return res.status(401).json({ ok: false, error: "\u0644\u0637\u0641\u0627\u064B \u0627\u0628\u062A\u062F\u0627 \u0648\u0627\u0631\u062F \u062D\u0633\u0627\u0628 \u0686\u062A \u062E\u0648\u062F \u0634\u0648\u06CC\u062F." });
    }
    try {
      const profileId = String(claims.profileId);
      const currentPassword = String(req.body?.currentPassword || "");
      const newPassword = String(req.body?.newPassword || "");
      if (newPassword.length < 6 || newPassword.length > 64) {
        return res.status(400).json({ ok: false, error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062C\u062F\u06CC\u062F \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F6 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      }
      const credDoc = await firestoreGetDoc("chat_credentials", profileId);
      if (!credDoc || !verifyPasswordPBKDF2(currentPassword, String(credDoc.salt || ""), String(credDoc.passwordHash || ""))) {
        return res.status(401).json({ ok: false, error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0641\u0639\u0644\u06CC \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A." });
      }
      const { salt, hash } = hashPasswordPBKDF2(newPassword);
      const managerEncryptedPassword = encryptCredentialForManager(newPassword);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      await firestoreSetDoc(
        "chat_credentials",
        profileId,
        {
          profileId,
          username: String(credDoc.username || claims.username || ""),
          salt,
          passwordHash: hash,
          ...managerEncryptedPassword ? { managerEncryptedPassword } : {},
          passwordUpdatedAt: nowIso,
          updatedAt: nowIso
        },
        false
      );
      return res.json({ ok: true });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to change password" });
    }
  });
  app.get("/api/chat/admin/member-credentials", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    if (!isSuperAdminBearer(req)) {
      return res.status(403).json({ ok: false, error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u0645\u0634\u0627\u0647\u062F\u0647 \u0631\u0645\u0632 \u0627\u0639\u0636\u0627\u06CC \u0686\u062A \u0627\u0633\u062A." });
    }
    try {
      const [profilesList, credsList] = await Promise.all([
        firestoreListCollection("chat_profiles"),
        firestoreListCollection("chat_credentials")
      ]);
      const credMap = /* @__PURE__ */ new Map();
      for (const c of credsList) {
        const d = c.data || {};
        const cid = String(d.profileId || d.id || c.id || "");
        if (cid) credMap.set(cid, d);
      }
      const credentials = profilesList.map((p) => {
        const d = p.data || {};
        const pid = String(d.id || p.id || "");
        const cred = credMap.get(pid);
        return {
          id: pid,
          username: String(d.username || ""),
          displayName: String(d.displayName || ""),
          recoveredPassword: cred ? decryptCredentialForManager(cred.managerEncryptedPassword) : null,
          ...cred?.passwordUpdatedAt || cred?.updatedAt ? { passwordUpdatedAt: String(cred.passwordUpdatedAt || cred.updatedAt) } : {}
        };
      });
      return res.json({ ok: true, credentials });
    } catch (e) {
      if (e?.quotaExceeded) {
        return res.status(429).json({
          ok: false,
          error: "\u0633\u0647\u0645\u06CC\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u062E\u0648\u0627\u0646\u062F\u0646 \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0641\u0627\u06CC\u0631\u0628\u06CC\u0633 \u0645\u0648\u0642\u062A\u0627\u064B \u067E\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A."
        });
      }
      return res.status(500).json({ ok: false, error: e?.message || "Failed to load chat credentials" });
    }
  });
  app.post("/api/chat/admin/reset-member-password", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    if (!isSuperAdminBearer(req)) {
      return res.status(403).json({ ok: false, error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u0628\u0627\u0632\u0646\u0634\u0627\u0646\u06CC \u0631\u0645\u0632 \u0627\u0639\u0636\u0627\u06CC \u0686\u062A \u0627\u0633\u062A." });
    }
    try {
      const profileId = String(req.body?.profileId || "").trim();
      const newPassword = String(req.body?.newPassword || "");
      if (!/^[a-zA-Z0-9._-]{3,120}$/.test(profileId)) {
        return res.status(400).json({ ok: false, error: "\u0634\u0646\u0627\u0633\u0647 \u0639\u0636\u0648 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      if (newPassword.length < 6 || newPassword.length > 64) {
        return res.status(400).json({ ok: false, error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062C\u062F\u06CC\u062F \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F6 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      }
      const profileDoc = await firestoreGetDoc("chat_profiles", profileId);
      if (!profileDoc) {
        return res.status(404).json({ ok: false, error: "\u0639\u0636\u0648 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      }
      const { salt, hash } = hashPasswordPBKDF2(newPassword);
      const managerEncryptedPassword = encryptCredentialForManager(newPassword);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      await firestoreSetDoc(
        "chat_credentials",
        profileId,
        {
          profileId,
          username: String(profileDoc.username || ""),
          salt,
          passwordHash: hash,
          ...managerEncryptedPassword ? { managerEncryptedPassword } : {},
          passwordUpdatedAt: nowIso,
          updatedAt: nowIso
        },
        false
      );
      return res.json({
        ok: true,
        recoveredPassword: newPassword,
        passwordUpdatedAt: nowIso
      });
    } catch (e) {
      if (e?.quotaExceeded) {
        return res.status(429).json({
          ok: false,
          error: "\u0633\u0647\u0645\u06CC\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u0641\u0627\u06CC\u0631\u0628\u06CC\u0633 \u0645\u0648\u0642\u062A\u0627\u064B \u067E\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A."
        });
      }
      return res.status(500).json({ ok: false, error: e?.message || "Failed to reset member password" });
    }
  });
  const CHAT_UPLOADS_DIR = import_path.default.join(process.cwd(), "uploads", "chat");
  const CHAT_ALLOWED_MIME_MAP = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    mp4: "video/mp4",
    m4v: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    ogg: "audio/ogg",
    oga: "audio/ogg",
    wav: "audio/wav",
    aac: "audio/aac",
    opus: "audio/opus",
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain",
    zip: "application/zip",
    rar: "application/x-rar-compressed"
  };
  app.post(
    "/api/chat/upload",
    import_express.default.raw({ type: "*/*", limit: "35mb" }),
    async (req, res) => {
      setNoCacheHeaders(res);
      const authHeader = String(req.get("authorization") || "");
      const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const claims = verifyScopedToken(bearer);
      if (!claims || claims.scope !== "chat_member" || !claims.profileId) {
        return res.status(401).json({ ok: false, error: "\u0646\u0634\u0633\u062A \u06A9\u0627\u0631\u0628\u0631\u06CC \u0686\u062A \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
        if (!buf || buf.length === 0 || buf.length > 35 * 1024 * 1024) {
          return res.status(400).json({ ok: false, error: "\u0641\u0627\u06CC\u0644 \u062E\u0627\u0644\u06CC \u06CC\u0627 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 (\u06F3\u06F5 \u0645\u06AF\u0627\u0628\u0627\u06CC\u062A) \u0627\u0633\u062A." });
        }
        const origName = import_path.default.basename(String(req.query.name || "file"));
        const rawMime = String(req.query.mime || "").trim().toLowerCase();
        let ext = import_path.default.extname(origName).replace(/^\./, "").toLowerCase();
        if (!ext || !CHAT_ALLOWED_MIME_MAP[ext]) {
          if (rawMime.startsWith("image/jpeg")) ext = "jpg";
          else if (rawMime.startsWith("image/png")) ext = "png";
          else if (rawMime.startsWith("image/webp")) ext = "webp";
          else if (rawMime.startsWith("image/gif")) ext = "gif";
          else if (rawMime.startsWith("audio/webm") || rawMime.startsWith("video/webm")) ext = "webm";
          else if (rawMime.startsWith("audio/ogg")) ext = "ogg";
          else if (rawMime.startsWith("audio/mpeg")) ext = "mp3";
          else if (rawMime.startsWith("audio/mp4")) ext = "m4a";
          else if (rawMime.startsWith("audio/wav")) ext = "wav";
          else if (rawMime.startsWith("video/mp4")) ext = "mp4";
          else if (rawMime.startsWith("video/quicktime")) ext = "mov";
          else if (rawMime.startsWith("application/pdf")) ext = "pdf";
        }
        if (!ext || !CHAT_ALLOWED_MIME_MAP[ext]) {
          return res.status(400).json({ ok: false, error: "\u0641\u0631\u0645\u062A \u0641\u0627\u06CC\u0644 \u0645\u062C\u0627\u0632 \u0646\u06CC\u0633\u062A." });
        }
        const safeMime = ext === "webm" && rawMime.startsWith("audio/") ? "audio/webm" : CHAT_ALLOWED_MIME_MAP[ext];
        await import_fs.default.promises.mkdir(CHAT_UPLOADS_DIR, { recursive: true });
        const fileId = `cm_${Date.now().toString(36)}_${import_crypto.default.randomBytes(5).toString("hex")}`;
        const storedName = `${fileId}.${ext}`;
        const destPath = import_path.default.join(CHAT_UPLOADS_DIR, storedName);
        await import_fs.default.promises.writeFile(destPath, buf);
        const safeOrigName = origName.replace(/[^\p{L}\p{N}._\- ]/gu, "_").slice(0, 120) || storedName;
        return res.json({
          ok: true,
          url: `/api/chat/media/${storedName}`,
          mimeType: safeMime,
          fileName: safeOrigName,
          fileSize: buf.length
        });
      } catch (e) {
        return res.status(500).json({ ok: false, error: e?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0630\u062E\u06CC\u0631\u0647 \u0641\u0627\u06CC\u0644 \u067E\u06CC\u0648\u0633\u062A." });
      }
    }
  );
  app.get("/api/chat/media/:fileName", (req, res) => {
    const rawName = import_path.default.basename(String(req.params.fileName || ""));
    const match = rawName.match(/^([a-zA-Z0-9_-]{6,80})\.([a-z0-9]{2,6})$/);
    if (!match || !CHAT_ALLOWED_MIME_MAP[match[2]]) {
      return res.status(400).json({ ok: false, error: "\u0646\u0627\u0645 \u0641\u0627\u06CC\u0644 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
    }
    const ext = match[2];
    const filePath = import_path.default.join(CHAT_UPLOADS_DIR, rawName);
    if (!import_fs.default.existsSync(filePath)) {
      return res.status(404).json({ ok: false, error: "\u0641\u0627\u06CC\u0644 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
    }
    const stat = import_fs.default.statSync(filePath);
    const mimeType = CHAT_ALLOWED_MIME_MAP[ext];
    const isInlineMedia = mimeType.startsWith("image/") || mimeType.startsWith("video/") || mimeType.startsWith("audio/");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=604800");
    res.setHeader("Content-Type", mimeType);
    if (!isInlineMedia) {
      res.setHeader("Content-Disposition", `attachment; filename="${rawName}"`);
    }
    const range = req.headers.range;
    if (range && (mimeType.startsWith("video/") || mimeType.startsWith("audio/"))) {
      const m = /^bytes=(\d+)-(\d*)$/.exec(String(range));
      if (m) {
        const start = parseInt(m[1], 10);
        const end = m[2] ? Math.min(stat.size - 1, parseInt(m[2], 10)) : stat.size - 1;
        if (start >= 0 && start <= end && start < stat.size) {
          res.status(206);
          res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
          res.setHeader("Accept-Ranges", "bytes");
          res.setHeader("Content-Length", String(end - start + 1));
          return import_fs.default.createReadStream(filePath, { start, end }).pipe(res);
        }
      }
    }
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Length", String(stat.size));
    return import_fs.default.createReadStream(filePath).pipe(res);
  });
  app.post("/api/chat/admin/member-status", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    if (!isSuperAdminBearer(req)) {
      return res.status(403).json({ ok: false, error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u0645\u062F\u06CC\u0631\u06CC\u062A \u0627\u0639\u0636\u0627\u06CC \u0686\u062A \u0627\u0633\u062A." });
    }
    try {
      const profileId = String(req.body?.profileId || "").trim();
      const status = String(req.body?.status || "").trim();
      if (!/^[a-zA-Z0-9._-]{3,120}$/.test(profileId)) {
        return res.status(400).json({ ok: false, error: "\u0634\u0646\u0627\u0633\u0647 \u0639\u0636\u0648 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      if (!["active", "muted", "suspended"].includes(status)) {
        return res.status(400).json({ ok: false, error: "\u0648\u0636\u0639\u06CC\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      const existing = await firestoreGetDoc("chat_profiles", profileId);
      if (!existing) {
        return res.status(404).json({ ok: false, error: "\u0639\u0636\u0648 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const updated = { ...existing, status, updatedAt: nowIso };
      await firestoreSetDoc("chat_profiles", profileId, updated, true);
      return res.json({ ok: true, profile: sanitizeChatProfilePublic(updated, profileId) });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to update member status" });
    }
  });
  app.post("/api/chat/admin/delete-room", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) {
      return res.status(500).json({ ok: false, error: "Firebase config not found" });
    }
    if (!isSuperAdminBearer(req)) {
      return res.status(403).json({ ok: false, error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u062D\u0630\u0641 \u06A9\u0627\u0645\u0644 \u06AF\u0641\u062A\u06AF\u0648 \u0627\u0633\u062A." });
    }
    try {
      const roomId = String(req.body?.roomId || "").trim();
      if (!/^[a-zA-Z0-9._-]{3,120}$/.test(roomId)) {
        return res.status(400).json({ ok: false, error: "\u0634\u0646\u0627\u0633\u0647 \u06AF\u0641\u062A\u06AF\u0648 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      for (const sub of ["messages", "read_states"]) {
        const listUrl = `${FB_REST_BASE}/chat_rooms/${encodeURIComponent(roomId)}/${sub}?pageSize=100&key=${encodeURIComponent(fbConfig.apiKey)}`;
        const listRes = await firestoreFetch(listUrl);
        if (listRes.ok) {
          const listJson = await listRes.json();
          const docs = Array.isArray(listJson?.documents) ? listJson.documents : [];
          for (const d of docs) {
            const docName = String(d?.name || "");
            const subId = decodeURIComponent(docName.split("/").pop() || "");
            if (subId) {
              const delUrl = `${FB_REST_BASE}/chat_rooms/${encodeURIComponent(roomId)}/${sub}/${encodeURIComponent(subId)}?key=${encodeURIComponent(fbConfig.apiKey)}`;
              await firestoreFetch(delUrl, { method: "DELETE" }).catch(() => {
              });
            }
          }
        }
      }
      await firestoreDeleteDoc("chat_rooms", roomId);
      return res.json({ ok: true, roomId });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to delete room" });
    }
  });
  let inFlightHostPackageBuildPromise = null;
  app.post("/api/host-package/download", async (req, res) => {
    setNoCacheHeaders(res);
    let tmpZipPath = "";
    let tmpDbCfgPath = "";
    try {
      const authHeader = String(req.get("authorization") || "");
      const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const claims = verifyScopedToken(bearer);
      const superPasscode = String(req.body?.superPasscode || "").trim();
      let isSuper = Boolean(claims?.scope === "admin" && claims?.role === "super");
      if (!isSuper && superPasscode) {
        const secDoc = await loadSecurityPasscodesDoc(false);
        isSuper = verifySingleSectionPasscode(secDoc, "super", superPasscode).valid;
      }
      if (!isSuper) {
        return res.status(403).json({
          ok: false,
          error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u062F\u0631\u06CC\u0627\u0641\u062A \u067E\u06A9\u06CC\u062C \u06A9\u0627\u0645\u0644 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0647\u0627\u0633\u062A \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F."
        });
      }
      const distDir = import_path.default.join(process.cwd(), "dist");
      const distIndex = import_path.default.join(distDir, "index.html");
      if (!import_fs.default.existsSync(distIndex)) {
        const viteBin = import_path.default.join(process.cwd(), "node_modules", "vite", "bin", "vite.js");
        if (!import_fs.default.existsSync(viteBin)) {
          return res.status(503).json({
            ok: false,
            error: "\u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0628\u06CC\u0644\u062F \u0622\u0645\u0627\u062F\u0647 \u062F\u0631 \u0633\u0631\u0648\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F \u0648 \u0627\u0628\u0632\u0627\u0631 \u0628\u06CC\u0644\u062F (Vite) \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A."
          });
        }
        try {
          if (!inFlightHostPackageBuildPromise) {
            inFlightHostPackageBuildPromise = execFileAsync(
              process.execPath,
              [viteBin, "build"],
              {
                cwd: process.cwd(),
                timeout: 18e4,
                maxBuffer: 10 * 1024 * 1024
              }
            ).then(() => void 0).finally(() => {
              inFlightHostPackageBuildPromise = null;
            });
          }
          await inFlightHostPackageBuildPromise;
        } catch (buildErr) {
          return res.status(500).json({
            ok: false,
            error: `\u0633\u0627\u062E\u062A \u062E\u0648\u062F\u06A9\u0627\u0631 \u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0628\u06CC\u0644\u062F \u0631\u0648\u06CC \u0633\u0631\u0648\u0631 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F: ${buildErr?.message || "Build failed"}`
          });
        }
        if (!import_fs.default.existsSync(distIndex)) {
          return res.status(503).json({
            ok: false,
            error: "\u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0628\u06CC\u0644\u062F \u0622\u0645\u0627\u062F\u0647 \u062F\u0631 \u0633\u0631\u0648\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F. \u0644\u0637\u0641\u0627\u064B \u0627\u0628\u062A\u062F\u0627 \u067E\u0631\u0648\u0698\u0647 \u0631\u0627 \u0628\u06CC\u0644\u062F \u06A9\u0646\u06CC\u062F."
          });
        }
      }
      const mode = req.body?.mode === "upgrade" ? "upgrade" : "full";
      const dbHostRaw = String(req.body?.dbHost || "localhost").trim().slice(0, 120) || "localhost";
      if (!/^[a-zA-Z0-9._:-]+$/.test(dbHostRaw)) {
        return res.status(400).json({ ok: false, error: "\u0622\u062F\u0631\u0633 \u0633\u0631\u0648\u0631 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 (DB_HOST) \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      const parsedPort = Number(req.body?.dbPort || 3306);
      const dbPort = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3306;
      const dbName = String(req.body?.dbName || "").replace(/\0/g, "").trim().slice(0, 128);
      const dbUser = String(req.body?.dbUser || "").replace(/\0/g, "").trim().slice(0, 128);
      const dbPass = String(req.body?.dbPass ?? "").replace(/\0/g, "").slice(0, 256);
      let appVersion = "";
      try {
        const verRaw = import_fs.default.readFileSync(import_path.default.join(process.cwd(), "src", "version.ts"), "utf8");
        const verMatch = verRaw.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
        if (verMatch?.[1]) {
          appVersion = verMatch[1].trim().replace(/[^0-9A-Za-z._-]/g, "");
        }
      } catch {
      }
      const versionSuffix = appVersion ? `-${appVersion}` : "";
      const nonce = `${Date.now()}_${import_crypto.default.randomBytes(4).toString("hex")}`;
      const zipFilename = mode === "upgrade" ? `shajareh-site-upgrade-only${versionSuffix}.zip` : `shajareh-host-ready${versionSuffix}.zip`;
      tmpZipPath = `/tmp/${zipFilename.replace(".zip", "")}-${nonce}.zip`;
      let tmpReadmePath = "";
      if (mode === "full" && dbName && dbUser) {
        const cfgObj = {
          ENABLED: true,
          DB_HOST: dbHostRaw,
          DB_PORT: dbPort,
          DB_NAME: dbName,
          DB_USER: dbUser,
          DB_PASS: dbPass,
          DB_CHARSET: "utf8mb4",
          AUTH_SECRET: import_crypto.default.randomBytes(32).toString("hex")
        };
        const b64Cfg = Buffer.from(JSON.stringify(cfgObj), "utf-8").toString("base64");
        const phpCfgContent = `<?php
if (PHP_SAPI !== 'cli' && isset($_SERVER['SCRIPT_FILENAME']) && realpath(__FILE__) === realpath($_SERVER['SCRIPT_FILENAME'])) {
    http_response_code(403);
    exit('Forbidden');
}
$cfg = json_decode(base64_decode('${b64Cfg}'), true);
return is_array($cfg) ? $cfg : ['ENABLED' => false];
`;
        tmpDbCfgPath = `/tmp/shajareh-dbcfg-${nonce}.php`;
        import_fs.default.writeFileSync(tmpDbCfgPath, phpCfgContent, { mode: 384 });
      }
      if (mode === "upgrade") {
        tmpReadmePath = `/tmp/shajareh-upgrade-readme-${nonce}.txt`;
        import_fs.default.writeFileSync(
          tmpReadmePath,
          [
            "\u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0627\u0631\u062A\u0642\u0627\u06CC \u0627\u0645\u0646 \u0634\u062C\u0631\u0647\u200C\u0646\u0627\u0645\u0647 \u062E\u0627\u0646\u0648\u0627\u062F\u06AF\u06CC (\u0628\u062F\u0648\u0646 \u062D\u0630\u0641 \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0647\u0627\u0633\u062A)",
            "================================================================",
            "",
            "\u0627\u06CC\u0646 \u0641\u0627\u06CC\u0644 \u0641\u0642\u0637 \u062D\u0627\u0648\u06CC \u06A9\u062F\u0647\u0627\u06CC \u062C\u062F\u06CC\u062F \u0628\u0631\u0646\u0627\u0645\u0647 (index.html, assets, api/cloud-relay.php, api/mysql-adapter.php) \u0627\u0633\u062A",
            "\u0648 \u0639\u0645\u062F\u0627\u064B \u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u062F\u0627\u062F\u0647\u200C\u0627\u06CC \u0648 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u0631\u0627 \u062F\u0631 \u062E\u0648\u062F \u0646\u062F\u0627\u0631\u062F \u062A\u0627 \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0634\u0645\u0627 \u062F\u0633\u062A\u200C\u0646\u062E\u0648\u0631\u062F\u0647 \u0628\u0645\u0627\u0646\u062F.",
            "",
            "\u0645\u0631\u0627\u062D\u0644 \u0622\u067E\u062F\u06CC\u062A \u0631\u0648\u06CC \u0647\u0627\u0633\u062A (cPanel \u06CC\u0627 DirectAdmin):",
            "\u06F1) \u0648\u0627\u0631\u062F File Manager \u0634\u0648\u06CC\u062F \u0648 \u0628\u0647 \u067E\u0648\u0634\u0647 public_html \u0628\u0631\u0648\u06CC\u062F.",
            "\u06F2) \u0641\u0627\u06CC\u0644\u200C\u0647\u0627 \u0648 \u067E\u0648\u0634\u0647\u200C\u0647\u0627\u06CC \u0642\u0628\u0644\u06CC \u0631\u0627 \u062D\u0630\u0641 \u0646\u06A9\u0646\u06CC\u062F! \u0628\u0647\u200C\u062E\u0635\u0648\u0635 \u0627\u06CC\u0646 \u0645\u0648\u0627\u0631\u062F \u0628\u0627\u06CC\u062F \u0633\u0631 \u062C\u0627\u06CC \u062E\u0648\u062F \u0628\u0645\u0627\u0646\u0646\u062F:",
            "   - \u0641\u0627\u06CC\u0644 api/db-config.php    (\u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0627\u062A\u0635\u0627\u0644 MySQL \u0648 \u06A9\u0644\u06CC\u062F \u0627\u0645\u0646\u06CC\u062A\u06CC)",
            "   - \u067E\u0648\u0634\u0647 api/host-storage/   (\u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u062F\u0627\u062E\u0644\u06CC SQLite \u062E\u0648\u062F\u06A9\u0627\u0631 \u0647\u0627\u0633\u062A \u062F\u0631 \u0635\u0648\u0631\u062A \u0639\u062F\u0645 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 MySQL)",
            "   - \u067E\u0648\u0634\u0647 uploads/ \u0648 downloads/ (\u0648\u06CC\u062F\u06CC\u0648\u0647\u0627 \u0648 \u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0622\u067E\u0644\u0648\u062F\u0634\u062F\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646)",
            "   - \u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC initial_data.json \u0648 sitemap.xml \u0648 robots.txt \u0631\u0648\u06CC \u0647\u0627\u0633\u062A",
            "   - \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 MySQL \u062F\u0631 phpMyAdmin (\u062F\u0631 \u0635\u0648\u0631\u062A \u0627\u062A\u0635\u0627\u0644 MySQL\u060C \u062A\u0645\u0627\u0645 \u0627\u0639\u0636\u0627 \u0648 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u062F\u0631 \u0622\u0646 \u0630\u062E\u06CC\u0631\u0647 \u0627\u0633\u062A)",
            "\u06F3) \u0647\u0645\u06CC\u0646 \u0641\u0627\u06CC\u0644 ZIP \u0631\u0627 \u062F\u0627\u062E\u0644 public_html \u0622\u067E\u0644\u0648\u062F \u0648 Extract (Overwrite) \u06A9\u0646\u06CC\u062F.",
            "\u06F4) \u0628\u0639\u062F \u0627\u0632 Extract\u060C \u0645\u0631\u0648\u0631\u06AF\u0631 \u062E\u0648\u062F \u0631\u0627 \u06CC\u06A9 \u0628\u0627\u0631 Refresh \u06A9\u0646\u06CC\u062F \u062A\u0627 \u0646\u0633\u062E\u0647 \u062C\u062F\u06CC\u062F \u0628\u0627\u0631\u06AF\u0630\u0627\u0631\u06CC \u0634\u0648\u062F."
          ].join("\n"),
          "utf-8"
        );
      }
      const pyScript = `import os, sys, zipfile
dist_dir, out_zip, db_cfg_path, mode, readme_path = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
skip_rel = {'server.cjs', 'server.cjs.map', 'api/db-config.php'}
if mode == 'upgrade':
    skip_rel.update({'api/db-config.example.php', 'initial_data.json', 'sitemap.xml', 'robots.txt'})
skip_exts = ('.zip', '.sqlite', '.sqlite3', '.sqlite-wal', '.sqlite-shm', '.db', '.db-wal', '.db-shm')
with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for root, _, files in os.walk(dist_dir):
        for fname in files:
            full = os.path.join(root, fname)
            rel = os.path.relpath(full, dist_dir).replace('\\\\', '/')
            rel_lower = rel.lower()
            if rel in skip_rel or rel_lower in skip_rel or rel_lower.endswith(skip_exts):
                continue
            if mode == 'upgrade' and (rel_lower.startswith('uploads/') or (rel_lower.startswith('downloads/') and rel_lower != 'downloads/shajareh-sediqi-signed.apk') or rel_lower.startswith('api/host-storage/') or '/host-storage/' in rel_lower or rel_lower.endswith('/db-config.php')):
                continue
            zf.write(full, rel)
    if mode == 'full' and db_cfg_path and os.path.isfile(db_cfg_path):
        zf.write(db_cfg_path, 'api/db-config.php')
    if readme_path and os.path.isfile(readme_path):
        zf.write(readme_path, 'README_UPGRADE_FA.txt')
`;
      try {
        await execFileAsync(
          "python3",
          ["-c", pyScript, distDir, tmpZipPath, tmpDbCfgPath, mode, tmpReadmePath],
          { timeout: 3e4 }
        );
      } finally {
        if (tmpReadmePath) {
          try {
            import_fs.default.unlinkSync(tmpReadmePath);
          } catch {
          }
        }
      }
      const zipBuf = import_fs.default.readFileSync(tmpZipPath);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${zipFilename}"`);
      res.setHeader("Content-Length", String(zipBuf.length));
      return res.status(200).send(zipBuf);
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0633\u0627\u062E\u062A \u0641\u0627\u06CC\u0644 ZIP \u0647\u0627\u0633\u062A" });
    } finally {
      if (tmpZipPath) {
        try {
          import_fs.default.unlinkSync(tmpZipPath);
        } catch {
        }
      }
      if (tmpDbCfgPath) {
        try {
          import_fs.default.unlinkSync(tmpDbCfgPath);
        } catch {
        }
      }
    }
  });
  const BRANCH_MODULES = ["charity", "quran", "cemetery"];
  const DEFAULT_BRANCH_RECORDS = {
    charity: {
      id: "karian",
      module: "charity",
      cityName: "\u06A9\u0627\u0631\u06CC\u0627\u0646",
      title: "\u0635\u0646\u062F\u0648\u0642 \u062E\u06CC\u0631\u06CC\u0647 \u0648 \u0642\u0631\u0636\u200C\u0627\u0644\u062D\u0633\u0646\u0647 \u062E\u0627\u0646\u062F\u0627\u0646 \u0635\u062F\u06CC\u0642\u06CC",
      titleAr: "\u0635\u0646\u062F\u0648\u0642 \u0627\u0644\u062E\u064A\u0631\u064A\u0629 \u0648\u0627\u0644\u0642\u0631\u0636 \u0627\u0644\u062D\u0633\u0646 \u0644\u0639\u0627\u0626\u0644\u0629 \u0627\u0644\u0635\u062F\u064A\u0642\u064A",
      titleEn: "Seddiqi Family Charity & Loan Fund",
      regionLabel: "\u0628\u062E\u0634 \u0645\u0631\u06A9\u0632\u06CC",
      isDefault: true,
      hasPasscode: true
    },
    quran: {
      id: "karian",
      module: "quran",
      cityName: "\u06A9\u0627\u0631\u06CC\u0627\u0646",
      title: "\u0645\u062D\u0641\u0644 \u0647\u0641\u062A\u06AF\u06CC \u0642\u0631\u0622\u0646\u200C\u062E\u0648\u0627\u0646\u06CC \u062E\u0627\u0646\u062F\u0627\u0646",
      titleAr: "\u0645\u062C\u0644\u0633 \u062A\u0644\u0627\u0648\u0629 \u0627\u0644\u0642\u0631\u0622\u0646 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064A \u0644\u0644\u0639\u0627\u0626\u0644\u0629",
      titleEn: "Weekly Family Quran Gathering",
      regionLabel: "\u0628\u062E\u0634 \u0645\u0631\u06A9\u0632\u06CC",
      isDefault: true,
      hasPasscode: false
    },
    cemetery: {
      id: "karian",
      module: "cemetery",
      cityName: "\u06A9\u0627\u0631\u06CC\u0627\u0646",
      title: "\u0622\u0631\u0627\u0645\u0633\u062A\u0627\u0646 \u0648 \u0645\u0632\u0627\u0631 \u062F\u0631\u06AF\u0630\u0634\u062A\u06AF\u0627\u0646 \u06A9\u0627\u0631\u06CC\u0627\u0646",
      titleAr: "\u0645\u0642\u0628\u0631\u0629 \u0648\u0623\u0636\u0631\u062D\u0629 \u0627\u0644\u0645\u062A\u0648\u0641\u064A\u0646 \u2013 \u0643\u0627\u0631\u064A\u0627\u0646",
      titleEn: "Karian Cemetery & Graves Map",
      regionLabel: "\u0628\u062E\u0634 \u0645\u0631\u06A9\u0632\u06CC",
      isDefault: true,
      hasPasscode: false,
      coords: { lat: 28.055825, lng: 53.702447 }
    }
  };
  const buildDefaultBranchTitleServer = (mod, cityName) => {
    const clean = cityName.trim();
    if (mod === "charity") return `\u0635\u0646\u062F\u0648\u0642 \u062E\u06CC\u0631\u06CC\u0647 \u0648 \u0642\u0631\u0636\u200C\u0627\u0644\u062D\u0633\u0646\u0647 ${clean}`;
    if (mod === "quran") return `\u0645\u062D\u0641\u0644 \u0647\u0641\u062A\u06AF\u06CC \u0642\u0631\u0622\u0646\u200C\u062E\u0648\u0627\u0646\u06CC ${clean}`;
    return `\u0622\u0631\u0627\u0645\u0633\u062A\u0627\u0646 \u0648 \u0645\u0632\u0627\u0631 \u062F\u0631\u06AF\u0630\u0634\u062A\u06AF\u0627\u0646 ${clean}`;
  };
  const sanitizeBranchId = (raw) => {
    const cleaned = String(raw || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 28);
    return cleaned;
  };
  const generateBranchId = (cityName) => {
    const asciiSlug = cityName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 14);
    const rand = import_crypto.default.randomBytes(3).toString("hex");
    const id = asciiSlug ? `${asciiSlug}_${rand}` : `b_${rand}`;
    return id === "karian" ? `b_${rand}` : id;
  };
  const branchPassKey = (mod, branchId) => `${mod}__${branchId}`;
  const getBranchRequestToken = (req) => {
    const authHeader = String(req.get("authorization") || "");
    const headerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const altToken = String(req.get("x-admin-token") || req.get("x-auth-token") || req.get("x-branch-token") || "").trim();
    const bodyToken = String(req.body?.adminToken || req.body?.branchToken || "").trim();
    return headerToken || altToken || bodyToken;
  };
  const isSuperClaimsValid = (claims) => Boolean(claims && (claims.scope === "admin" || claims.scope === "super") && claims.role === "super");
  const isBranchManagerClaimsValid = (claims, mod, branchId) => {
    if (!claims) return false;
    if (isSuperClaimsValid(claims)) return true;
    return claims.scope === "branch_manager" && String(claims.module || "") === mod && String(claims.branchId || "") === branchId;
  };
  const loadBranchRegistryDoc = async () => {
    const [regDoc, passDoc] = await Promise.all([
      firestoreGetDoc("app_settings", "regional_branches").catch(() => null),
      firestoreGetDoc("app_settings", "regional_branch_passcodes").catch(() => null)
    ]);
    const rawList = Array.isArray(regDoc?.branches) ? regDoc.branches : [];
    const passEntries = passDoc?.entries && typeof passDoc.entries === "object" ? passDoc.entries : {};
    const sanitized = rawList.filter((b) => b && typeof b === "object" && BRANCH_MODULES.includes(b.module) && b.id && b.id !== "karian").map((b) => {
      const mod = b.module;
      const id = sanitizeBranchId(b.id);
      const cityName = String(b.cityName || "").trim() || id;
      const title = String(b.title || "").trim() || buildDefaultBranchTitleServer(mod, cityName);
      const passEntry = passEntries[branchPassKey(mod, id)];
      const out = {
        id,
        module: mod,
        cityName,
        title,
        regionLabel: String(b.regionLabel || "").trim() || void 0,
        titleAr: String(b.titleAr || "").trim() || void 0,
        titleEn: String(b.titleEn || "").trim() || void 0,
        isDefault: false,
        hasPasscode: Boolean(passEntry && passEntry.enabled !== false && passEntry.hash),
        clonedFromId: String(b.clonedFromId || "karian"),
        createdAt: b.createdAt || void 0,
        updatedAt: b.updatedAt || void 0
      };
      if (b.coords && typeof b.coords === "object" && Number.isFinite(Number(b.coords.lat)) && Number.isFinite(Number(b.coords.lng))) {
        out.coords = { lat: Number(b.coords.lat), lng: Number(b.coords.lng) };
      }
      return out;
    });
    return { branches: sanitized, passcodes: passEntries };
  };
  const buildPublicBranchesList = (customBranches, filterMod) => {
    const mods = filterMod && BRANCH_MODULES.includes(filterMod) ? [filterMod] : [...BRANCH_MODULES];
    const out = [];
    for (const m of mods) {
      out.push({ ...DEFAULT_BRANCH_RECORDS[m] });
      for (const b of customBranches) {
        if (b.module === m) out.push(b);
      }
    }
    return out;
  };
  app.get("/api/branches", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) return res.json({ ok: true, branches: buildPublicBranchesList([], String(req.query.module || "")) });
    try {
      const { branches } = await loadBranchRegistryDoc();
      const filterMod = String(req.query.module || "");
      return res.json({ ok: true, branches: buildPublicBranchesList(branches, filterMod) });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to load branches" });
    }
  });
  app.post("/api/branches/save", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) return res.status(500).json({ ok: false, error: "Firebase config not found" });
    try {
      const tokenClaims = verifyScopedToken(getBranchRequestToken(req));
      const secDoc = await loadSecurityPasscodesDoc(true);
      const currentSuperPasscode = String(req.body?.currentSuperPasscode || "");
      const hasSuperToken = isSuperClaimsValid(tokenClaims);
      const hasSuperPass = currentSuperPasscode !== "" && verifySingleSectionPasscode(secDoc, "super", currentSuperPasscode).valid;
      if (!hasSuperToken && !hasSuperPass) {
        return res.status(403).json({
          ok: false,
          requiresSuperAuth: true,
          error: "\u0628\u0631\u0627\u06CC \u0627\u06CC\u062C\u0627\u062F \u06CC\u0627 \u0648\u06CC\u0631\u0627\u06CC\u0634 \u0634\u0647\u0631 \u0648 \u0634\u0639\u0628\u0647 \u062C\u062F\u06CC\u062F\u060C \u062A\u0623\u06CC\u06CC\u062F \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A."
        });
      }
      const mod = String(req.body?.module || "");
      if (!BRANCH_MODULES.includes(mod)) {
        return res.status(400).json({ ok: false, error: "\u0628\u062E\u0634 \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      const cityName = String(req.body?.cityName || "").trim().slice(0, 60);
      if (cityName.length < 2) {
        return res.status(400).json({ ok: false, error: "\u0646\u0627\u0645 \u0634\u0647\u0631 \u06CC\u0627 \u0631\u0648\u0633\u062A\u0627 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F2 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      }
      const rawTitle = String(req.body?.title || "").trim().slice(0, 120);
      const title = rawTitle || buildDefaultBranchTitleServer(mod, cityName);
      const regionLabel = String(req.body?.regionLabel || "").trim().slice(0, 80);
      const titleAr = String(req.body?.titleAr || "").trim().slice(0, 120);
      const titleEn = String(req.body?.titleEn || "").trim().slice(0, 120);
      const requestedId = sanitizeBranchId(req.body?.id || "");
      if (requestedId === "karian") {
        return res.status(400).json({ ok: false, error: "\u0634\u0639\u0628\u0647 \u0627\u0635\u0644\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646 \u0627\u0632 \u0628\u062E\u0634 \u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0644 \u0642\u0627\u0628\u0644 \u062A\u0646\u0638\u06CC\u0645 \u0627\u0633\u062A." });
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const { branches, passcodes } = await loadBranchRegistryDoc();
      const existingIdx = requestedId ? branches.findIndex((b) => b.module === mod && b.id === requestedId) : -1;
      const isCreate = existingIdx === -1;
      const branchId = isCreate ? requestedId && requestedId !== "karian" ? requestedId : generateBranchId(cityName) : requestedId;
      const managerPasscode = String(req.body?.managerPasscode || "").trim();
      const clearPasscode = Boolean(req.body?.clearPasscode);
      if (managerPasscode && (managerPasscode.length < 4 || managerPasscode.length > 64)) {
        return res.status(400).json({ ok: false, error: "\u0631\u0645\u0632 \u0645\u062F\u06CC\u0631 \u0634\u0639\u0628\u0647 \u0628\u0627\u06CC\u062F \u0628\u06CC\u0646 \u06F4 \u062A\u0627 \u06F6\u06F4 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F." });
      }
      const coordsRaw = req.body?.coords;
      const coords = coordsRaw && typeof coordsRaw === "object" && Number.isFinite(Number(coordsRaw.lat)) && Number.isFinite(Number(coordsRaw.lng)) ? { lat: Number(coordsRaw.lat), lng: Number(coordsRaw.lng) } : existingIdx >= 0 ? branches[existingIdx].coords : void 0;
      const record = {
        id: branchId,
        module: mod,
        cityName,
        title,
        regionLabel: regionLabel || void 0,
        titleAr: titleAr || void 0,
        titleEn: titleEn || void 0,
        isDefault: false,
        clonedFromId: isCreate ? String(req.body?.cloneFromId || "karian") : branches[existingIdx].clonedFromId || "karian",
        createdAt: isCreate ? nowIso : branches[existingIdx].createdAt || nowIso,
        updatedAt: nowIso
      };
      if (coords) record.coords = coords;
      const nextPasscodes = { ...passcodes };
      const pKey = branchPassKey(mod, branchId);
      if (clearPasscode) {
        delete nextPasscodes[pKey];
        record.hasPasscode = false;
      } else if (managerPasscode) {
        const { salt, hash } = hashPasswordPBKDF2(managerPasscode);
        nextPasscodes[pKey] = { enabled: true, salt, hash, updatedAt: nowIso };
        record.hasPasscode = true;
      } else {
        const prev = nextPasscodes[pKey];
        record.hasPasscode = Boolean(prev && prev.enabled !== false && prev.hash);
      }
      const nextBranches = [...branches];
      if (isCreate) {
        nextBranches.push(record);
      } else {
        nextBranches[existingIdx] = record;
      }
      await firestoreSetDoc("app_settings", "regional_branches", { branches: nextBranches, updatedAt: nowIso }, false);
      if (clearPasscode || managerPasscode) {
        await firestoreSetDoc("app_settings", "regional_branch_passcodes", { entries: nextPasscodes, updatedAt: nowIso }, false);
      }
      if (isCreate && req.body?.cloneTemplate !== false) {
        if (mod === "charity") {
          const baseSettings = await firestoreGetDoc("app_settings", "charity_fund_settings").catch(() => null);
          const clonedSettings = {
            ...baseSettings && typeof baseSettings === "object" ? baseSettings : {},
            fundName: title,
            fundNameAr: titleAr || `${cityName} - \u0635\u0646\u062F\u0648\u0642 \u0627\u0644\u062E\u064A\u0631\u064A\u0629 \u0648\u0627\u0644\u0642\u0631\u0636 \u0627\u0644\u062D\u0633\u0646`,
            fundNameEn: titleEn || `${cityName} Charity & Loan Fund`,
            // Clear sensitive/bank details of Karian unless explicitly kept
            cardNumber: "",
            shabaNumber: "",
            iban: "",
            accountNumber: "",
            accountHolderName: "",
            cardHolderName: "",
            bankName: "",
            bankPaymentUrl: "",
            secondaryPaymentUrl: "",
            paymentGatewayUrl: "",
            onlinePaymentUrl: "",
            gatewayUrl: "",
            managerPhone: "",
            managerTelegram: "",
            managerWhatsapp: "",
            updatedAt: nowIso
          };
          await firestoreSetDoc("app_settings", `charity_settings__${branchId}`, clonedSettings, false);
        } else if (mod === "quran") {
          const baseSession = await firestoreGetDoc("quran_gatherings", "current").catch(() => null);
          await firestoreSetDoc(
            "quran_gatherings",
            `branch_${branchId}`,
            {
              id: `branch_${branchId}`,
              sessionNumber: 1,
              title,
              hostName: "",
              location: `${cityName}`,
              dateStr: "",
              timeStr: baseSession?.timeStr || "\u06F1\u06F9:\u06F3\u06F0",
              startPage: 1,
              surahName: baseSession?.surahName || "\u0633\u0648\u0631\u0647 \u0641\u0627\u062A\u062D\u0647",
              currentJuz: 1,
              hostReportNotes: "",
              participants: [],
              updatedAt: nowIso
            },
            false
          );
        } else if (mod === "cemetery") {
          await firestoreSetDoc(
            "app_settings",
            `cemetery_meta_${branchId}`,
            {
              title,
              cityName,
              coords: coords || null,
              fileName: "",
              fileType: "",
              totalSize: 0,
              totalChunks: 0,
              pins: [],
              updatedAt: nowIso
            },
            false
          );
        }
      }
      return res.json({
        ok: true,
        branch: record,
        branches: buildPublicBranchesList(nextBranches, mod),
        ...hasSuperPass && !hasSuperToken ? { token: signScopedToken({ scope: "admin", role: "super" }, 43200) } : {}
      });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to save branch" });
    }
  });
  app.post("/api/branches/delete", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) return res.status(500).json({ ok: false, error: "Firebase config not found" });
    try {
      const tokenClaims = verifyScopedToken(getBranchRequestToken(req));
      const secDoc = await loadSecurityPasscodesDoc(true);
      const currentSuperPasscode = String(req.body?.currentSuperPasscode || "");
      const hasSuperToken = isSuperClaimsValid(tokenClaims);
      const hasSuperPass = currentSuperPasscode !== "" && verifySingleSectionPasscode(secDoc, "super", currentSuperPasscode).valid;
      if (!hasSuperToken && !hasSuperPass) {
        return res.status(403).json({
          ok: false,
          requiresSuperAuth: true,
          error: "\u0641\u0642\u0637 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0645\u062C\u0627\u0632 \u0628\u0647 \u062D\u0630\u0641 \u0634\u0639\u0628\u0647 \u0627\u0633\u062A."
        });
      }
      const mod = String(req.body?.module || "");
      const branchId = sanitizeBranchId(req.body?.branchId || "");
      if (!BRANCH_MODULES.includes(mod) || !branchId || branchId === "karian") {
        return res.status(400).json({ ok: false, error: "\u0634\u0639\u0628\u0647 \u0627\u0635\u0644\u06CC \u06A9\u0627\u0631\u06CC\u0627\u0646 \u0642\u0627\u0628\u0644 \u062D\u0630\u0641 \u0646\u06CC\u0633\u062A." });
      }
      const { branches, passcodes } = await loadBranchRegistryDoc();
      const nextBranches = branches.filter((b) => !(b.module === mod && b.id === branchId));
      const nextPasscodes = { ...passcodes };
      delete nextPasscodes[branchPassKey(mod, branchId)];
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      await firestoreSetDoc("app_settings", "regional_branches", { branches: nextBranches, updatedAt: nowIso }, false);
      await firestoreSetDoc("app_settings", "regional_branch_passcodes", { entries: nextPasscodes, updatedAt: nowIso }, false);
      return res.json({
        ok: true,
        branches: buildPublicBranchesList(nextBranches, mod),
        ...hasSuperPass && !hasSuperToken ? { token: signScopedToken({ scope: "admin", role: "super" }, 43200) } : {}
      });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to delete branch" });
    }
  });
  app.post("/api/branches/verify-passcode", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) return res.status(500).json({ ok: false, error: "Firebase config not found" });
    try {
      const mod = String(req.body?.module || "");
      const branchId = sanitizeBranchId(req.body?.branchId || "");
      const passcode = String(req.body?.passcode || "").trim();
      if (!BRANCH_MODULES.includes(mod) || !branchId) {
        return res.status(400).json({ ok: false, error: "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0634\u0639\u0628\u0647 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." });
      }
      const secDoc = await loadSecurityPasscodesDoc(true);
      if (passcode && verifySingleSectionPasscode(secDoc, "super", passcode).valid) {
        return res.json({
          ok: true,
          role: "super",
          token: signScopedToken({ scope: "branch_manager", module: mod, branchId, role: "super" }, 43200)
        });
      }
      const { passcodes } = await loadBranchRegistryDoc();
      const entry = passcodes[branchPassKey(mod, branchId)];
      if (!entry || entry.enabled === false || !entry.hash || !entry.salt) {
        return res.status(403).json({
          ok: false,
          error: "\u0628\u0631\u0627\u06CC \u0627\u06CC\u0646 \u0634\u0639\u0628\u0647 \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631\u06CC\u062A\u06CC \u062C\u062F\u0627\u06AF\u0627\u0646\u0647 \u062A\u0639\u06CC\u06CC\u0646 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A\u061B \u0628\u0627 \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0648\u0627\u0631\u062F \u0634\u0648\u06CC\u062F."
        });
      }
      if (!verifyPasswordPBKDF2(passcode, String(entry.salt), String(entry.hash))) {
        return res.status(403).json({ ok: false, error: "\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0645\u062F\u06CC\u0631 \u0627\u06CC\u0646 \u0634\u0639\u0628\u0647 \u0646\u0627\u062F\u0631\u0633\u062A \u0627\u0633\u062A." });
      }
      return res.json({
        ok: true,
        role: "branch_manager",
        token: signScopedToken({ scope: "branch_manager", module: mod, branchId, role: "branch_manager" }, 43200)
      });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Verification failed" });
    }
  });
  app.get("/api/branches/data", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) return res.status(500).json({ ok: false, error: "Firebase config not found" });
    try {
      const mod = String(req.query.module || "");
      const branchId = sanitizeBranchId(String(req.query.branchId || ""));
      if (!BRANCH_MODULES.includes(mod) || !branchId || branchId === "karian") {
        return res.status(400).json({ ok: false, error: "Invalid branch module or id" });
      }
      const claims = verifyScopedToken(getBranchRequestToken(req));
      const isManager = isBranchManagerClaimsValid(claims, mod, branchId);
      if (mod === "charity") {
        const [settingsDoc, rawMembers, rawTxs, rawLoans] = await Promise.all([
          firestoreGetDoc("app_settings", `charity_settings__${branchId}`).catch(() => null),
          firestoreListCollection(`charity_m_${branchId}`).catch(() => []),
          firestoreListCollection(`charity_tx_${branchId}`).catch(() => []),
          firestoreListCollection(`charity_l_${branchId}`).catch(() => [])
        ]);
        const cSettings = settingsDoc && typeof settingsDoc === "object" ? settingsDoc : {};
        const scope = { isManager, selfMemberId: "" };
        const members = rawMembers.map((item) => isManager ? { ...item.data || {}, id: item.id } : sanitizeCharityMemberPublic(item.data || {}, item.id)).filter(Boolean);
        const transactions = rawTxs.map((item) => ({ ...item.data || {}, id: item.id })).map((tx) => isManager ? tx : sanitizeCharityTxForCaller(tx, cSettings, scope)).filter(Boolean);
        const loans = rawLoans.map((item) => ({ ...item.data || {}, id: item.id })).map((loan) => isManager ? loan : sanitizeCharityLoanForCaller(loan, cSettings, scope)).filter(Boolean);
        return res.json({
          ok: true,
          module: mod,
          branchId,
          isManager,
          settings: cSettings,
          members,
          transactions,
          loans
        });
      }
      if (mod === "quran") {
        const [sessionDoc, rawVols, rawReps] = await Promise.all([
          firestoreGetDoc("quran_gatherings", `branch_${branchId}`).catch(() => null),
          firestoreListCollection(`quran_vol_${branchId}`).catch(() => []),
          firestoreListCollection(`quran_rep_${branchId}`).catch(() => [])
        ]);
        return res.json({
          ok: true,
          module: mod,
          branchId,
          isManager,
          session: sessionDoc || null,
          volunteers: rawVols.map((i) => ({ ...i.data || {}, id: i.id })),
          reports: rawReps.map((i) => ({ ...i.data || {}, id: i.id }))
        });
      }
      const metaDoc = await firestoreGetDoc("app_settings", `cemetery_meta_${branchId}`).catch(() => null);
      const includeMap = String(req.query.includeMap || "0") === "1";
      let mapDataUrl = "";
      if (includeMap && metaDoc && Number(metaDoc.totalChunks) > 0) {
        const rawChunks = await firestoreListCollection(`cemetery_ch_${branchId}`).catch(() => []);
        const ordered = rawChunks.map((c) => ({ idx: Number(c.data?.index ?? c.id.replace("chunk_", "")), chunk: String(c.data?.chunk || "") })).filter((c) => Number.isFinite(c.idx)).sort((a, b) => a.idx - b.idx);
        if (ordered.length > 0) {
          mapDataUrl = ordered.map((c) => c.chunk).join("");
        }
      }
      return res.json({
        ok: true,
        module: mod,
        branchId,
        isManager,
        meta: metaDoc || null,
        pins: Array.isArray(metaDoc?.pins) ? metaDoc.pins : [],
        mapDataUrl
      });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to load branch data" });
    }
  });
  app.post("/api/branches/data/save", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) return res.status(500).json({ ok: false, error: "Firebase config not found" });
    try {
      const mod = String(req.body?.module || "");
      const branchId = sanitizeBranchId(req.body?.branchId || "");
      const kind = String(req.body?.kind || "");
      const id = String(req.body?.id || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
      const data = req.body?.data && typeof req.body.data === "object" ? { ...req.body.data } : {};
      if (!BRANCH_MODULES.includes(mod) || !branchId || branchId === "karian") {
        return res.status(400).json({ ok: false, error: "Invalid branch module or id" });
      }
      const claims = verifyScopedToken(getBranchRequestToken(req));
      const isManager = isBranchManagerClaimsValid(claims, mod, branchId);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      data.updatedAt = nowIso;
      if (mod === "charity") {
        if (kind === "settings") {
          if (!isManager) return res.status(403).json({ ok: false, error: "\u0646\u06CC\u0627\u0632 \u0628\u0647 \u0648\u0631\u0648\u062F \u0645\u062F\u06CC\u0631 \u0634\u0639\u0628\u0647 \u062F\u0627\u0631\u062F." });
          await firestoreSetDoc("app_settings", `charity_settings__${branchId}`, data, true);
          return res.json({ ok: true });
        }
        if (kind === "member") {
          if (!isManager) return res.status(403).json({ ok: false, error: "\u0646\u06CC\u0627\u0632 \u0628\u0647 \u0648\u0631\u0648\u062F \u0645\u062F\u06CC\u0631 \u0634\u0639\u0628\u0647 \u062F\u0627\u0631\u062F." });
          const docId = id || `m_${Date.now()}_${import_crypto.default.randomBytes(2).toString("hex")}`;
          await firestoreSetDoc(`charity_m_${branchId}`, docId, { ...data, id: docId }, true);
          return res.json({ ok: true, id: docId });
        }
        if (kind === "transaction") {
          const docId = id || `tx_${Date.now()}_${import_crypto.default.randomBytes(2).toString("hex")}`;
          if (!isManager) {
            data.status = "pending";
          }
          await firestoreSetDoc(`charity_tx_${branchId}`, docId, { ...data, id: docId }, true);
          return res.json({ ok: true, id: docId });
        }
        if (kind === "loan") {
          if (!isManager) return res.status(403).json({ ok: false, error: "\u0646\u06CC\u0627\u0632 \u0628\u0647 \u0648\u0631\u0648\u062F \u0645\u062F\u06CC\u0631 \u0634\u0639\u0628\u0647 \u062F\u0627\u0631\u062F." });
          const docId = id || `l_${Date.now()}_${import_crypto.default.randomBytes(2).toString("hex")}`;
          await firestoreSetDoc(`charity_l_${branchId}`, docId, { ...data, id: docId }, true);
          return res.json({ ok: true, id: docId });
        }
      }
      if (mod === "quran") {
        if (kind === "session") {
          await firestoreSetDoc("quran_gatherings", `branch_${branchId}`, data, true);
          return res.json({ ok: true });
        }
        if (kind === "volunteer") {
          const docId = id || `v_${Date.now()}_${import_crypto.default.randomBytes(2).toString("hex")}`;
          await firestoreSetDoc(`quran_vol_${branchId}`, docId, { ...data, id: docId }, true);
          return res.json({ ok: true, id: docId });
        }
        if (kind === "report") {
          const docId = id || `r_${Date.now()}_${import_crypto.default.randomBytes(2).toString("hex")}`;
          await firestoreSetDoc(`quran_rep_${branchId}`, docId, { ...data, id: docId }, true);
          return res.json({ ok: true, id: docId });
        }
      }
      if (mod === "cemetery") {
        if (!isManager) return res.status(403).json({ ok: false, error: "\u0648\u06CC\u0631\u0627\u06CC\u0634 \u0646\u0642\u0634\u0647 \u0648 \u0645\u0632\u0627\u0631\u0647\u0627\u06CC \u0627\u06CC\u0646 \u0634\u0639\u0628\u0647 \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631 \u0634\u0639\u0628\u0647 \u0627\u0633\u062A." });
        if (kind === "meta") {
          await firestoreSetDoc("app_settings", `cemetery_meta_${branchId}`, data, true);
          return res.json({ ok: true });
        }
        if (kind === "chunk") {
          const idx = Number(data.index ?? 0);
          await firestoreSetDoc(`cemetery_ch_${branchId}`, `chunk_${idx}`, { index: idx, chunk: String(data.chunk || ""), updatedAt: nowIso }, false);
          return res.json({ ok: true });
        }
        if (kind === "pins") {
          const pins = Array.isArray(data.pins) ? data.pins : [];
          await firestoreSetDoc("app_settings", `cemetery_meta_${branchId}`, { pins, updatedAt: nowIso }, true);
          return res.json({ ok: true });
        }
      }
      return res.status(400).json({ ok: false, error: "Unsupported branch data kind" });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to save branch data" });
    }
  });
  app.post("/api/branches/data/delete", async (req, res) => {
    setNoCacheHeaders(res);
    if (!fbConfig) return res.status(500).json({ ok: false, error: "Firebase config not found" });
    try {
      const mod = String(req.body?.module || "");
      const branchId = sanitizeBranchId(req.body?.branchId || "");
      const kind = String(req.body?.kind || "");
      const id = String(req.body?.id || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
      if (!BRANCH_MODULES.includes(mod) || !branchId || branchId === "karian") {
        return res.status(400).json({ ok: false, error: "Invalid branch module or id" });
      }
      const claims = verifyScopedToken(getBranchRequestToken(req));
      if (!isBranchManagerClaimsValid(claims, mod, branchId)) {
        return res.status(403).json({ ok: false, error: "\u062D\u0630\u0641 \u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0646\u06CC\u0627\u0632\u0645\u0646\u062F \u0648\u0631\u0648\u062F \u0645\u062F\u06CC\u0631 \u0634\u0639\u0628\u0647 \u06CC\u0627 \u0645\u062F\u06CC\u0631 \u0627\u0631\u0634\u062F \u0627\u0633\u062A." });
      }
      if (mod === "charity") {
        if (kind === "member") await firestoreDeleteDoc(`charity_m_${branchId}`, id);
        else if (kind === "transaction") await firestoreDeleteDoc(`charity_tx_${branchId}`, id);
        else if (kind === "loan") await firestoreDeleteDoc(`charity_l_${branchId}`, id);
        else return res.status(400).json({ ok: false, error: "Invalid kind" });
        return res.json({ ok: true });
      }
      if (mod === "quran") {
        if (kind === "volunteer") await firestoreDeleteDoc(`quran_vol_${branchId}`, id);
        else if (kind === "report") await firestoreDeleteDoc(`quran_rep_${branchId}`, id);
        else return res.status(400).json({ ok: false, error: "Invalid kind" });
        return res.json({ ok: true });
      }
      if (mod === "cemetery" && kind === "map") {
        const existing = await firestoreListCollection(`cemetery_ch_${branchId}`).catch(() => []);
        await Promise.all(existing.map((c) => firestoreDeleteDoc(`cemetery_ch_${branchId}`, c.id)));
        await firestoreSetDoc(
          "app_settings",
          `cemetery_meta_${branchId}`,
          { fileName: "", fileType: "", totalSize: 0, totalChunks: 0, updatedAt: (/* @__PURE__ */ new Date()).toISOString() },
          true
        );
        return res.json({ ok: true });
      }
      return res.status(400).json({ ok: false, error: "Invalid delete target" });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e?.message || "Failed to delete branch data" });
    }
  });
  const isFreshDistAvailable = () => {
    try {
      const distIndexPath = import_path.default.join(process.cwd(), "dist", "index.html");
      const distAssetsDir = import_path.default.join(process.cwd(), "dist", "assets");
      if (!import_fs.default.existsSync(distIndexPath) || !import_fs.default.existsSync(distAssetsDir)) return false;
      const distMtime = import_fs.default.statSync(distIndexPath).mtimeMs;
      const checkFile = (fp) => {
        try {
          if (import_fs.default.existsSync(fp) && import_fs.default.statSync(fp).mtimeMs > distMtime) return false;
        } catch {
        }
        return true;
      };
      if (!checkFile(import_path.default.join(process.cwd(), "index.html"))) return false;
      if (!checkFile(import_path.default.join(process.cwd(), "vite.config.ts"))) return false;
      const walkCheck = (dir) => {
        const entries = import_fs.default.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = import_path.default.join(dir, entry.name);
          if (entry.isDirectory()) {
            if (!walkCheck(full)) return false;
          } else if (import_fs.default.statSync(full).mtimeMs > distMtime) {
            return false;
          }
        }
        return true;
      };
      const srcDir = import_path.default.join(process.cwd(), "src");
      if (import_fs.default.existsSync(srcDir) && !walkCheck(srcDir)) return false;
      return true;
    } catch {
      return false;
    }
  };
  const usePrebuiltInDev = process.env.NODE_ENV !== "production" && process.env.FORCE_VITE_DEV !== "true" && isFreshDistAvailable();
  if (process.env.NODE_ENV !== "production" && !usePrebuiltInDev) {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true, hmr: false, ws: false, allowedHosts: true },
      appType: "custom"
    });
    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (result?.code) {
          const patched = result.code.replace(
            "transport.connect(createHMRHandler(handleMessage));",
            "/* HMR disabled: skipped WebSocket connect */"
          ).replace('throw new Error("send was called before connect");', "return;").replace('throw new Error("invoke was called before connect");', "return undefined;");
          res.status(200).set({
            "Content-Type": "application/javascript; charset=utf-8",
            "Cache-Control": "no-cache"
          }).end(patched);
          return;
        }
      } catch {
      }
      next();
    });
    app.get("/manifest.webmanifest", (_req, res) => {
      setNoCacheHeaders(res);
      const devManifestPath = import_path.default.resolve(process.cwd(), "public", "manifest.json");
      res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
      if (import_fs.default.existsSync(devManifestPath)) {
        res.sendFile(devManifestPath);
      } else {
        res.status(404).json({ error: "Manifest not found" });
      }
    });
    app.get(["/sw.js", "/service-worker.js"], (_req, res) => {
      setNoCacheHeaders(res);
      res.status(200).set({ "Content-Type": "application/javascript; charset=utf-8" }).send(
        `self.addEventListener('install',function(){self.skipWaiting();});self.addEventListener('activate',function(e){e.waitUntil((self.caches?caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k);}));}):Promise.resolve()).then(function(){return self.registration.unregister();}).then(function(){return self.clients.matchAll({type:'window'});}).then(function(cs){cs.forEach(function(c){try{c.navigate(c.url);}catch(err){}});}));});`
      );
    });
    app.use(vite.middlewares);
    app.use("*", async (req, res, next) => {
      const url = req.originalUrl;
      const cleanPath = ((url || req.path || "").split("?")[0] || "").toLowerCase();
      if (cleanPath.startsWith("/assets/") || cleanPath.startsWith("/src/") || cleanPath.startsWith("/node_modules/") || cleanPath.startsWith("/@") || cleanPath === "/sw.js" || cleanPath === "/service-worker.js" || cleanPath === "/registersw.js" || /\.(?:js|mjs|cjs|css|map|woff2?|ttf|eot|png|jpg|jpeg|webp|gif|svg|ico|wasm|json)$/.test(cleanPath)) {
        return res.status(404).type("text/plain").send("Not Found");
      }
      try {
        const indexPath = import_path.default.resolve(process.cwd(), "index.html");
        if (import_fs.default.existsSync(indexPath)) {
          let template = import_fs.default.readFileSync(indexPath, "utf-8");
          template = await vite.transformIndexHtml(url, template);
          if (!/rel=["']manifest["']/i.test(template)) {
            template = template.replace("</head>", '  <link rel="manifest" href="/manifest.webmanifest" />\n  </head>');
          }
          template = injectDynamicSeoHtml(template, req, cachedCloudSnapshot);
          setNoCacheHeaders(res);
          res.setHeader("X-Robots-Tag", "index, follow, max-image-preview:large, max-snippet:-1");
          res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).end(template);
          return;
        }
      } catch (e) {
        vite.ssrFixStacktrace(e);
        next(e);
        return;
      }
      next();
    });
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    const assetsPath = import_path.default.join(distPath, "assets");
    if (process.env.NODE_ENV !== "production") {
      app.get(["/sw.js", "/service-worker.js"], (_req, res) => {
        setNoCacheHeaders(res);
        res.status(200).set({ "Content-Type": "application/javascript; charset=utf-8" }).send(
          `self.addEventListener('install',function(){self.skipWaiting();});self.addEventListener('activate',function(e){e.waitUntil((self.caches?caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k);}));}):Promise.resolve()).then(function(){return self.registration.unregister();}).then(function(){return self.clients.matchAll({type:'window'});}).then(function(cs){cs.forEach(function(c){try{c.navigate(c.url);}catch(err){}});}));});`
        );
      });
    }
    app.use("/assets", import_express.default.static(assetsPath, {
      maxAge: "1y",
      immutable: true
    }));
    app.use(import_express.default.static(distPath, {
      index: false,
      dotfiles: "allow",
      maxAge: "7d",
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".html") || filePath.endsWith("service-worker.js") || filePath.endsWith("sw.js") || filePath.endsWith("registerSW.js") || filePath.endsWith("manifest.webmanifest") || filePath.endsWith("initial_data.json") || filePath.endsWith("manifest.json")) {
          setNoCacheHeaders(res);
        } else if (/\.(png|jpg|jpeg|svg|webp|woff2?|ttf|ico)$/.test(filePath)) {
          res.setHeader("Cache-Control", "public, max-age=604800, immutable");
        } else if (/\.json$/.test(filePath)) {
          setNoCacheHeaders(res);
        }
      }
    }));
    app.get("*", (req, res) => {
      const cleanPath = (req.path || "").toLowerCase();
      if (cleanPath.startsWith("/assets/") || cleanPath.startsWith("/src/") || cleanPath.startsWith("/node_modules/") || cleanPath.startsWith("/@") || cleanPath === "/sw.js" || cleanPath === "/service-worker.js" || cleanPath === "/registersw.js" || /\.(?:js|mjs|cjs|css|map|woff2?|ttf|eot|png|jpg|jpeg|webp|gif|svg|ico|wasm|json)$/.test(cleanPath)) {
        return res.status(404).type("text/plain").send("Not Found");
      }
      setNoCacheHeaders(res);
      res.setHeader("X-Robots-Tag", "index, follow, max-image-preview:large, max-snippet:-1");
      const indexPath = import_path.default.join(distPath, "index.html");
      if (import_fs.default.existsSync(indexPath)) {
        let template = import_fs.default.readFileSync(indexPath, "utf-8");
        template = injectDynamicSeoHtml(template, req, cachedCloudSnapshot);
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).end(template);
      } else {
        res.status(200).send('<!DOCTYPE html><html><head><meta http-equiv="refresh" content="2"></head><body>Loading...</body></html>');
      }
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}
startServer();
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
//# sourceMappingURL=server.cjs.map
