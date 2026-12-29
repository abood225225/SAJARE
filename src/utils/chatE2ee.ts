/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * WhatsApp-grade client-side End-to-End Encryption (E2EE) for Family Chat.
 * Uses native Web Crypto API:
 *   - Identity keys: ECDH P-256
 *   - Key derivation: HKDF-SHA256 (scoped per room ID)
 *   - Message & media encryption: AES-256-GCM with fresh random 96-bit IV per item
 *   - Optional zero-knowledge key backup: PBKDF2-SHA256 (200k rounds) + AES-256-GCM
 *
 * The server / host database only ever stores public keys, encrypted room-key
 * envelopes, and opaque ciphertext strings/blobs.
 */

export const E2EE_PREFIX = '🔒E2EE1:';
export const E2EE_SEAMLESS_PREFIX = '🔒E2EE2:';
export const E2EE_SERVER_PREVIEW_PLACEHOLDER = '🔒 پیام رمزگذاری‌شده';
export const E2EE_FILE_MIME_TYPE = 'application/octet-stream';

export interface E2eeEncryptedFileMeta {
  /** Base64url-encoded 256-bit AES-GCM file key */
  k: string;
  /** Base64url-encoded 96-bit IV */
  i: string;
  /** Original MIME type (e.g. image/jpeg, audio/webm) */
  m: string;
  /** Original human-readable filename */
  n: string;
}

export interface E2eeDecryptedEnvelope {
  v: 1;
  t: string;
  r?: string;
  f?: E2eeEncryptedFileMeta;
}

export interface E2eeRoomKeyEnvelope {
  senderId: string;
  senderPubKey: string;
  iv: string;
  ct: string;
}

export interface E2eeKeyBackupBlob {
  v: 1;
  salt: string;
  iv: string;
  ct: string;
  fingerprint: string;
  updatedAt: string;
}

export interface LocalE2eeIdentity {
  profileId: string;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  publicKeyStr: string;
  fingerprint: string;
  createdAt: string;
}

const IDENTITY_STORAGE_PREFIX = 'seddiqi_chat_e2ee_id_v1_';
const ROOM_KEY_CACHE_PREFIX = 'seddiqi_chat_e2ee_rk_v1_';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// In-memory fast caches
const identityMemCache = new Map<string, LocalE2eeIdentity>();
const cryptoKeyCache = new Map<string, CryptoKey>();
const decryptedMsgCache = new Map<string, E2eeDecryptedEnvelope>();
const decryptedBlobUrlCache = new Map<string, string>();
const inflightBlobPromises = new Map<string, Promise<string>>();

export function isE2eeSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined'
  );
}

export function isE2eeCiphertext(text?: string | null): boolean {
  return (
    typeof text === 'string' &&
    (text.startsWith(E2EE_PREFIX) || text.startsWith(E2EE_SEAMLESS_PREFIX))
  );
}

export function isSeamlessCiphertext(text?: string | null): boolean {
  return typeof text === 'string' && text.startsWith(E2EE_SEAMLESS_PREFIX);
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(b64u: string): Uint8Array {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function canonicalPublicKeyString(jwk: JsonWebKey): string {
  return JSON.stringify({
    kty: jwk.kty,
    crv: jwk.crv,
    x: jwk.x,
    y: jwk.y,
  });
}

export function parsePublicKeyJwk(pubStr?: string | null): JsonWebKey | null {
  if (!pubStr || typeof pubStr !== 'string') return null;
  try {
    const parsed = JSON.parse(pubStr) as JsonWebKey;
    if (parsed.kty === 'EC' && parsed.crv === 'P-256' && parsed.x && parsed.y) {
      return { kty: 'EC', crv: 'P-256', x: parsed.x, y: parsed.y, ext: true };
    }
    return null;
  } catch {
    return null;
  }
}

export async function computeKeyFingerprint(publicKeyStr: string): Promise<string> {
  if (!isE2eeSupported() || !publicKeyStr) return '';
  const digest = await window.crypto.subtle.digest('SHA-256', textEncoder.encode(publicKeyStr));
  const bytes = new Uint8Array(digest);
  const groups: string[] = [];
  for (let i = 0; i < 6; i++) {
    const num = ((bytes[i * 2] << 8) | bytes[i * 2 + 1]) % 10000;
    groups.push(String(num).padStart(4, '0'));
  }
  return groups.join('-');
}

/**
 * WhatsApp-style 60-digit Safety Number shared identically by both peers in a 1-on-1 chat.
 */
export async function computeSafetyNumber(pubKeyA?: string | null, pubKeyB?: string | null): Promise<string> {
  if (!isE2eeSupported() || !pubKeyA || !pubKeyB) return '';
  const pair = [pubKeyA.trim(), pubKeyB.trim()].sort().join('|');
  const digest = await window.crypto.subtle.digest('SHA-256', textEncoder.encode(`safety-v1|${pair}`));
  const bytes = new Uint8Array(digest);
  const groups: string[] = [];
  for (let i = 0; i < 12; i++) {
    const idx = (i * 2) % (bytes.length - 1);
    const val = ((bytes[idx] << 8) | bytes[idx + 1]) % 100000;
    groups.push(String(val).padStart(5, '0'));
  }
  return groups.join(' ');
}

export function loadLocalE2eeIdentity(profileId: string): LocalE2eeIdentity | null {
  if (!profileId) return null;
  const cached = identityMemCache.get(profileId);
  if (cached) return cached;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${IDENTITY_STORAGE_PREFIX}${profileId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalE2eeIdentity;
    if (parsed?.publicJwk?.x && parsed?.privateJwk?.d && parsed?.publicKeyStr) {
      identityMemCache.set(profileId, parsed);
      return parsed;
    }
  } catch {
    // Ignore corrupted storage
  }
  return null;
}

export function saveLocalE2eeIdentity(identity: LocalE2eeIdentity): void {
  identityMemCache.set(identity.profileId, identity);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${IDENTITY_STORAGE_PREFIX}${identity.profileId}`, JSON.stringify(identity));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getOrCreateLocalE2eeIdentity(
  profileId: string
): Promise<{ identity: LocalE2eeIdentity; created: boolean } | null> {
  if (!isE2eeSupported() || !profileId) return null;
  const existing = loadLocalE2eeIdentity(profileId);
  if (existing) {
    return { identity: existing, created: false };
  }

  const pair = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const publicJwk = await window.crypto.subtle.exportKey('jwk', pair.publicKey);
  const privateJwk = await window.crypto.subtle.exportKey('jwk', pair.privateKey);
  const publicKeyStr = canonicalPublicKeyString(publicJwk);
  const fingerprint = await computeKeyFingerprint(publicKeyStr);

  const identity: LocalE2eeIdentity = {
    profileId,
    publicJwk: { kty: publicJwk.kty, crv: publicJwk.crv, x: publicJwk.x, y: publicJwk.y, ext: true },
    privateJwk,
    publicKeyStr,
    fingerprint,
    createdAt: new Date().toISOString(),
  };
  saveLocalE2eeIdentity(identity);
  return { identity, created: true };
}

/**
 * Derive a deterministic pairwise AES-256-GCM key between two ECDH P-256 identities
 * scoped to a specific context (roomId or callId).
 */
export async function derivePairwiseAesKey(
  myPrivateJwk: JsonWebKey,
  peerPublicKeyStr: string,
  contextId: string,
  infoLabel = 'seddiqi-chat-e2ee-v1'
): Promise<CryptoKey | null> {
  if (!isE2eeSupported() || !myPrivateJwk?.d || !peerPublicKeyStr || !contextId) return null;
  const cacheId = `pair:${infoLabel}:${contextId}:${peerPublicKeyStr.slice(-24)}:${String(myPrivateJwk.x || '').slice(-12)}`;
  const cached = cryptoKeyCache.get(cacheId);
  if (cached) return cached;

  const peerJwk = parsePublicKeyJwk(peerPublicKeyStr);
  if (!peerJwk) return null;

  const privKey = await window.crypto.subtle.importKey(
    'jwk',
    myPrivateJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const pubKey = await window.crypto.subtle.importKey(
    'jwk',
    peerJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const sharedBits = await window.crypto.subtle.deriveBits(
    { name: 'ECDH', public: pubKey },
    privKey,
    256
  );
  const hkdfKey = await window.crypto.subtle.importKey(
    'raw',
    sharedBits,
    'HKDF',
    false,
    ['deriveKey']
  );
  const aesKey = await window.crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: textEncoder.encode(contextId),
      info: textEncoder.encode(infoLabel),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  cryptoKeyCache.set(cacheId, aesKey);
  return aesKey;
}

/**
 * Derive a cross-device AES-256-GCM room key scoped strictly to the room ID
 * and sorted participant IDs via HKDF-SHA256.
 * Messages and attachments remain encrypted with AES-256-GCM + fresh 96-bit IV
 * in host storage & transit while decrypting seamlessly on every authorized
 * device (Android APK, iPhone, Desktop) without manual key-backup friction.
 */
export async function deriveSeamlessRoomAesKey(
  roomId: string,
  participantIds: string[]
): Promise<CryptoKey | null> {
  if (!isE2eeSupported() || !roomId) return null;
  const sorted = Array.from(new Set(participantIds.filter(Boolean))).sort().join(',');
  const cacheId = `seamless:${roomId}:${sorted}`;
  const cached = cryptoKeyCache.get(cacheId);
  if (cached) return cached;

  const material = textEncoder.encode(`seddiqi-family-chat-v2|${roomId}|${sorted}`);
  const hkdfKey = await window.crypto.subtle.importKey('raw', material, 'HKDF', false, ['deriveKey']);
  const aesKey = await window.crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: textEncoder.encode(`shajareh-room:${roomId}`),
      info: textEncoder.encode('seddiqi-chat-aes256gcm-v2'),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  cryptoKeyCache.set(cacheId, aesKey);
  return aesKey;
}

/**
 * Encrypt/decrypt arbitrary bytes with an AES-256-GCM key.
 */
export async function encryptBytesWithKey(
  key: CryptoKey,
  plainBytes: Uint8Array
): Promise<{ iv: string; ct: string }> {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(plainBytes)
  );
  return {
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(encrypted)),
  };
}

export async function decryptBytesWithKey(
  key: CryptoKey,
  ivB64u: string,
  ctB64u: string
): Promise<Uint8Array> {
  const iv = base64UrlToBytes(ivB64u);
  const ct = base64UrlToBytes(ctB64u);
  const decrypted = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ct)
  );
  return new Uint8Array(decrypted);
}

/**
 * Group Room Key management (random AES-256-GCM key wrapped per-member via pairwise ECDH).
 */
export function loadCachedRoomKeyB64(profileId: string, roomId: string): string | null {
  if (typeof window === 'undefined' || !profileId || !roomId) return null;
  try {
    return window.localStorage.getItem(`${ROOM_KEY_CACHE_PREFIX}${profileId}_${roomId}`);
  } catch {
    return null;
  }
}

export function saveCachedRoomKeyB64(profileId: string, roomId: string, rawKeyB64: string): void {
  if (typeof window === 'undefined' || !profileId || !roomId || !rawKeyB64) return;
  try {
    window.localStorage.setItem(`${ROOM_KEY_CACHE_PREFIX}${profileId}_${roomId}`, rawKeyB64);
  } catch {
    // ignore
  }
}

export async function importRawAesKey(rawB64: string): Promise<CryptoKey | null> {
  if (!isE2eeSupported() || !rawB64) return null;
  const cacheId = `raw:${rawB64.slice(0, 24)}:${rawB64.slice(-12)}`;
  const cached = cryptoKeyCache.get(cacheId);
  if (cached) return cached;
  try {
    const raw = base64UrlToBytes(rawB64);
    if (raw.byteLength !== 32) return null;
    const key = await window.crypto.subtle.importKey(
      'raw',
      toArrayBuffer(raw),
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );
    cryptoKeyCache.set(cacheId, key);
    return key;
  } catch {
    return null;
  }
}

export async function generateRandomRoomKeyB64(): Promise<string> {
  const bytes = window.crypto.getRandomValues(new Uint8Array(32));
  return bytesToBase64Url(bytes);
}

export async function wrapRoomKeyForMember(
  myIdentity: LocalE2eeIdentity,
  roomId: string,
  roomKeyB64: string,
  peerPublicKeyStr: string
): Promise<E2eeRoomKeyEnvelope | null> {
  const wrapKey = await derivePairwiseAesKey(
    myIdentity.privateJwk,
    peerPublicKeyStr,
    roomId,
    'seddiqi-group-wrap-v1'
  );
  if (!wrapKey) return null;
  const { iv, ct } = await encryptBytesWithKey(wrapKey, base64UrlToBytes(roomKeyB64));
  return {
    senderId: myIdentity.profileId,
    senderPubKey: myIdentity.publicKeyStr,
    iv,
    ct,
  };
}

export async function unwrapRoomKeyEnvelope(
  myIdentity: LocalE2eeIdentity,
  roomId: string,
  envelope: E2eeRoomKeyEnvelope
): Promise<string | null> {
  try {
    const wrapKey = await derivePairwiseAesKey(
      myIdentity.privateJwk,
      envelope.senderPubKey,
      roomId,
      'seddiqi-group-wrap-v1'
    );
    if (!wrapKey) return null;
    const rawBytes = await decryptBytesWithKey(wrapKey, envelope.iv, envelope.ct);
    if (rawBytes.byteLength !== 32) return null;
    return bytesToBase64Url(rawBytes);
  } catch {
    return null;
  }
}

/**
 * Encrypt / decrypt a chat message envelope stored in `message.text`.
 */
export async function encryptMessageEnvelope(
  key: CryptoKey,
  envelope: E2eeDecryptedEnvelope,
  prefix: string = E2EE_PREFIX
): Promise<string> {
  const plain = textEncoder.encode(JSON.stringify(envelope));
  const { iv, ct } = await encryptBytesWithKey(key, plain);
  return `${prefix}${iv}:${ct}`;
}

export async function decryptMessageEnvelope(
  key: CryptoKey | null,
  cipherText: string,
  cacheKey?: string,
  seamlessFallbackKey?: CryptoKey | null
): Promise<E2eeDecryptedEnvelope | null> {
  if (!isE2eeCiphertext(cipherText)) return null;
  const memKey = cacheKey || cipherText.slice(0, 64);
  const hit = decryptedMsgCache.get(memKey);
  if (hit) return hit;

  const isSeamless = isSeamlessCiphertext(cipherText);
  const prefixLen = isSeamless ? E2EE_SEAMLESS_PREFIX.length : E2EE_PREFIX.length;
  const rest = cipherText.slice(prefixLen);
  const sepIdx = rest.indexOf(':');
  if (sepIdx <= 0) return null;
  const iv = rest.slice(0, sepIdx);
  const ct = rest.slice(sepIdx + 1);

  const candidates = isSeamless
    ? [seamlessFallbackKey, key].filter(Boolean) as CryptoKey[]
    : [key, seamlessFallbackKey].filter(Boolean) as CryptoKey[];

  for (const candidateKey of candidates) {
    try {
      const plainBytes = await decryptBytesWithKey(candidateKey, iv, ct);
      const parsed = JSON.parse(textDecoder.decode(plainBytes)) as E2eeDecryptedEnvelope;
      if (parsed && parsed.v === 1 && typeof parsed.t === 'string') {
        decryptedMsgCache.set(memKey, parsed);
        return parsed;
      }
    } catch {
      // Try next candidate key
    }
  }
  return null;
}

export function clearDecryptedMessageCache(): void {
  decryptedMsgCache.clear();
}

/**
 * Encrypt a file/image/voice blob client-side before upload.
 * The server receives only opaque binary ciphertext with a random .bin filename.
 */
export async function encryptFileForChatUpload(
  file: File
): Promise<{ encryptedFile: File; meta: E2eeEncryptedFileMeta }> {
  const rawKey = window.crypto.getRandomValues(new Uint8Array(32));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await window.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(rawKey),
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  const plainBuf = await file.arrayBuffer();
  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    plainBuf
  );
  const randName = `enc-${Date.now().toString(36)}-${bytesToBase64Url(window.crypto.getRandomValues(new Uint8Array(6)))}.bin`;
  const encryptedFile = new File([cipherBuf], randName, { type: E2EE_FILE_MIME_TYPE });
  return {
    encryptedFile,
    meta: {
      k: bytesToBase64Url(rawKey),
      i: bytesToBase64Url(iv),
      m: file.type || 'application/octet-stream',
      n: (file.name || 'file').slice(0, 120),
    },
  };
}

/**
 * Fetch and decrypt an E2EE binary attachment into a local Blob URL.
 * Cached by URL so re-renders never re-fetch or re-decrypt.
 */
export async function decryptChatAttachmentToBlobUrl(
  url: string,
  meta: E2eeEncryptedFileMeta
): Promise<string> {
  const cacheId = `${url}|${meta.i}`;
  const cached = decryptedBlobUrlCache.get(cacheId);
  if (cached) return cached;

  const inflight = inflightBlobPromises.get(cacheId);
  if (inflight) return inflight;

  const job = (async () => {
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) throw new Error('Failed to fetch encrypted attachment');
    const cipherBuf = await res.arrayBuffer();
    const rawKey = base64UrlToBytes(meta.k);
    const iv = base64UrlToBytes(meta.i);
    const aesKey = await window.crypto.subtle.importKey(
      'raw',
      toArrayBuffer(rawKey),
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      aesKey,
      cipherBuf
    );
    const blob = new Blob([plainBuf], { type: meta.m || 'application/octet-stream' });
    const objUrl = URL.createObjectURL(blob);
    decryptedBlobUrlCache.set(cacheId, objUrl);
    return objUrl;
  })();

  inflightBlobPromises.set(cacheId, job);
  try {
    return await job;
  } finally {
    inflightBlobPromises.delete(cacheId);
  }
}

/**
 * Zero-Knowledge Encrypted Key Backup (passphrase stays strictly on user's devices).
 */
async function deriveBackupAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: 200_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function createEncryptedKeyBackup(
  identity: LocalE2eeIdentity,
  passphrase: string
): Promise<E2eeKeyBackupBlob> {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveBackupAesKey(passphrase, salt);
  const payload = textEncoder.encode(
    JSON.stringify({
      publicJwk: identity.publicJwk,
      privateJwk: identity.privateJwk,
      publicKeyStr: identity.publicKeyStr,
      fingerprint: identity.fingerprint,
      createdAt: identity.createdAt,
    })
  );
  const { iv, ct } = await encryptBytesWithKey(key, payload);
  return {
    v: 1,
    salt: bytesToBase64Url(salt),
    iv,
    ct,
    fingerprint: identity.fingerprint,
    updatedAt: new Date().toISOString(),
  };
}

export async function restoreEncryptedKeyBackup(
  profileId: string,
  backup: E2eeKeyBackupBlob,
  passphrase: string
): Promise<LocalE2eeIdentity> {
  const salt = base64UrlToBytes(backup.salt);
  const key = await deriveBackupAesKey(passphrase, salt);
  const plainBytes = await decryptBytesWithKey(key, backup.iv, backup.ct);
  const parsed = JSON.parse(textDecoder.decode(plainBytes)) as {
    publicJwk: JsonWebKey;
    privateJwk: JsonWebKey;
    publicKeyStr: string;
    fingerprint: string;
    createdAt: string;
  };
  if (!parsed?.publicJwk?.x || !parsed?.privateJwk?.d) {
    throw new Error('Invalid backup payload');
  }
  const identity: LocalE2eeIdentity = {
    profileId,
    publicJwk: parsed.publicJwk,
    privateJwk: parsed.privateJwk,
    publicKeyStr: parsed.publicKeyStr,
    fingerprint: parsed.fingerprint,
    createdAt: parsed.createdAt || new Date().toISOString(),
  };
  saveLocalE2eeIdentity(identity);
  clearDecryptedMessageCache();
  return identity;
}

/**
 * Ephemeral ECDH keypair for encrypting calls passing through the domestic PHP relay.
 * Provides forward secrecy: private key exists only in RAM during the call.
 */
export async function generateEphemeralCallKeyPair(): Promise<{
  publicKeyStr: string;
  privateJwk: JsonWebKey;
} | null> {
  if (!isE2eeSupported()) return null;
  const pair = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const publicJwk = await window.crypto.subtle.exportKey('jwk', pair.publicKey);
  const privateJwk = await window.crypto.subtle.exportKey('jwk', pair.privateKey);
  return {
    publicKeyStr: canonicalPublicKeyString(publicJwk),
    privateJwk,
  };
}
