import { DigitalSignatureRecord } from '../types/pdf';

const STORAGE_KEY = 'pdf-lover-digital-id';

export interface StoredDigitalIdentity {
  id: string;
  signerName: string;
  signerEmail: string;
  organization: string;
  createdAt: string;
  fingerprint: string;
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function computeSha256Hex(data: Uint8Array): Promise<string> {
  const cleanCopy = new Uint8Array(data);
  const digest = await crypto.subtle.digest('SHA-256', cleanCopy);
  return bytesToHex(new Uint8Array(digest));
}

export async function computePublicKeyFingerprint(publicKeyJwk: JsonWebKey): Promise<string> {
  const canonical = JSON.stringify({
    crv: publicKeyJwk.crv,
    kty: publicKeyJwk.kty,
    x: publicKeyJwk.x,
    y: publicKeyJwk.y,
  });
  const encoded = new TextEncoder().encode(canonical);
  return await computeSha256Hex(encoded);
}

export function formatFingerprintShort(fingerprint: string): string {
  if (!fingerprint) return 'UNVERIFIED';
  const clean = fingerprint.replace(/[^A-Fa-f0-9]/g, '');
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}`;
}

export async function createDigitalIdentity(profile: {
  signerName: string;
  signerEmail?: string;
  organization?: string;
}): Promise<StoredDigitalIdentity> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );

  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const fingerprint = await computePublicKeyFingerprint(publicKeyJwk);

  const identity: StoredDigitalIdentity = {
    id: `cert_${Date.now()}`,
    signerName: profile.signerName.trim() || 'Document Signer',
    signerEmail: (profile.signerEmail || '').trim(),
    organization: (profile.organization || '').trim(),
    createdAt: new Date().toISOString(),
    fingerprint,
    publicKeyJwk,
    privateKeyJwk,
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(identity));
  } catch {
    // ignore storage limits
  }

  return identity;
}

export async function loadOrCreateDigitalIdentity(defaults?: {
  signerName?: string;
  signerEmail?: string;
  organization?: string;
}): Promise<StoredDigitalIdentity> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredDigitalIdentity;
      if (parsed?.publicKeyJwk && parsed?.privateKeyJwk && parsed?.fingerprint) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted storage
  }

  return await createDigitalIdentity({
    signerName: defaults?.signerName || 'Authorized Signer',
    signerEmail: defaults?.signerEmail || '',
    organization: defaults?.organization || '',
  });
}

export function saveDigitalIdentityProfile(identity: StoredDigitalIdentity): StoredDigitalIdentity {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(identity));
  } catch {
    // ignore
  }
  return identity;
}

function buildCanonicalPayload(params: {
  documentHash: string;
  signerName: string;
  signerEmail?: string;
  organization?: string;
  reason: string;
  location: string;
  signedAt: string;
  certificateFingerprint: string;
}): Uint8Array {
  const json = JSON.stringify({
    algorithm: 'ECDSA-P256-SHA256',
    certificateFingerprint: params.certificateFingerprint,
    documentHash: params.documentHash,
    location: params.location,
    organization: params.organization || '',
    reason: params.reason,
    signedAt: params.signedAt,
    signerEmail: params.signerEmail || '',
    signerName: params.signerName,
  });
  return new TextEncoder().encode(json);
}

export async function signDocumentWithIdentity(params: {
  pdfBytes: Uint8Array | null;
  identity: StoredDigitalIdentity;
  signerName: string;
  signerEmail?: string;
  organization?: string;
  reason: string;
  location: string;
  visibleOnPage?: number;
}): Promise<DigitalSignatureRecord> {
  const targetBytes = params.pdfBytes ?? new TextEncoder().encode('PDF-LOVER-EMPTY-DOCUMENT');
  const documentHash = await computeSha256Hex(targetBytes);
  const signedAt = new Date().toISOString();

  const privateKey = await crypto.subtle.importKey(
    'jwk',
    params.identity.privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const payload = buildCanonicalPayload({
    documentHash,
    signerName: params.signerName.trim(),
    signerEmail: (params.signerEmail || '').trim(),
    organization: (params.organization || '').trim(),
    reason: params.reason.trim() || 'Document Approval',
    location: params.location.trim() || 'Digital Workspace',
    signedAt,
    certificateFingerprint: params.identity.fingerprint,
  });

  const sigBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    new Uint8Array(payload)
  );

  return {
    id: `dsig_${Date.now()}`,
    signerName: params.signerName.trim(),
    signerEmail: (params.signerEmail || '').trim() || undefined,
    organization: (params.organization || '').trim() || undefined,
    reason: params.reason.trim() || 'Document Approval',
    location: params.location.trim() || 'Digital Workspace',
    signedAt,
    algorithm: 'ECDSA-P256-SHA256',
    certificateFingerprint: params.identity.fingerprint,
    documentHash,
    signatureValue: bytesToBase64(new Uint8Array(sigBuffer)),
    publicKeyJwk: params.identity.publicKeyJwk,
    visibleOnPage: params.visibleOnPage,
  };
}

export async function verifyDigitalSignature(
  record: DigitalSignatureRecord,
  currentPdfBytes?: Uint8Array | null
): Promise<{
  signatureValid: boolean;
  fingerprintMatches: boolean;
  documentUnchanged: boolean | null;
}> {
  try {
    const expectedFingerprint = await computePublicKeyFingerprint(record.publicKeyJwk);
    const fingerprintMatches = expectedFingerprint === record.certificateFingerprint;

    const publicKey = await crypto.subtle.importKey(
      'jwk',
      record.publicKeyJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );

    const payload = buildCanonicalPayload({
      documentHash: record.documentHash,
      signerName: record.signerName,
      signerEmail: record.signerEmail,
      organization: record.organization,
      reason: record.reason,
      location: record.location,
      signedAt: record.signedAt,
      certificateFingerprint: record.certificateFingerprint,
    });

    const sigBytes = base64ToBytes(record.signatureValue);
    const signatureValid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      new Uint8Array(sigBytes),
      new Uint8Array(payload)
    );

    let documentUnchanged: boolean | null = null;
    if (currentPdfBytes) {
      const currentHash = await computeSha256Hex(currentPdfBytes);
      documentUnchanged = currentHash === record.documentHash;
    }

    return { signatureValid, fingerprintMatches, documentUnchanged };
  } catch {
    return {
      signatureValid: false,
      fingerprintMatches: false,
      documentUnchanged: null,
    };
  }
}

export function buildPublicCertificateBundle(identity: StoredDigitalIdentity): string {
  return JSON.stringify(
    {
      format: 'PDF-LOVER-ECDSA-P256-PUBLIC-CERTIFICATE',
      version: 1,
      id: identity.id,
      signerName: identity.signerName,
      signerEmail: identity.signerEmail || undefined,
      organization: identity.organization || undefined,
      createdAt: identity.createdAt,
      algorithm: 'ECDSA-P256-SHA256',
      fingerprint: identity.fingerprint,
      publicKeyJwk: identity.publicKeyJwk,
    },
    null,
    2
  );
}
